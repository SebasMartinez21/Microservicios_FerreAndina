# FerreAndina S.A.S. ~ Sistema de Gestión de Inventarios en Microservicios

Proyecto de Final de **Ingeniería de Software II** (Universidad Nacional de Colombia ~ Sede Manizales, 2026-2).
Sistema de gestión de inventarios multi-bodega (Manizales, Pereira y Armenia) para la distribuidora mayorista de ferretería **FerreAndina S.A.S.**, diseñado bajo una arquitectura de microservicios con persistencia políglota e independiente por servicio, comunicación híbrida (REST síncrono y eventos asíncronos con RabbitMQ) y un **API Gateway propio** como único punto de entrada.

> **Rendimiento del login:** la comparación antes y después de la optimización está en [`pruebas-rendimiento/comparacion-antes-despues.md`](pruebas-rendimiento/comparacion-antes-despues.md): con 300 usuarios mejoró, pero sigue por encima de los 2 s de RNF06.
>
> **Rendimiento de Inventario:** el registro de movimientos (`POST /api/inventario/movimientos`) ya no falla por bloqueos mutuos (deadlocks) de MySQL. El análisis y la comparación antes y después están en [`pruebas-rendimiento/steven/README.md`](pruebas-rendimiento/steven/README.md#optimización-deadlock-en-el-registro-de-movimientos).

### Equipo de Desarrollo

- **Luis Felipe Giraldo Ortega**
- **Steven López Parra**
- **Jhoan Sebastián Martínez Martínez**

---

## 1. Arquitectura del Sistema

Todas las peticiones externas ingresan únicamente por el **API Gateway** (`http://localhost:8000/api`), que valida el token JWT, verifica la lista de tokens revocados, comprueba los permisos por rol (`ADMIN` u `OPERADOR`) y enruta la solicitud al microservicio correspondiente inyectando las cabeceras de identidad (`X-Usuario-Id`, `X-Usuario-Email`, `X-Usuario-Rol` y `X-Gateway-Token`).

| Componente               | Tecnología          | Base de Datos | Responsabilidad Principal                                                                                                                       | Requerimientos                     |
| :----------------------- | :------------------- | :------------ | :---------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------- |
| **API Gateway**    | Laravel 11 (PHP 8.2) | MySQL 8.0     | Punto único de entrada (proxy), autenticación JWT, gestión de usuarios, roles y recuperación de contraseña.                                | RF07, RF08, RNF07, RNF09           |
| **Catálogo**      | Node.js + Express    | MySQL 8.0     | Gestión de productos, categorías y subcategorías, búsqueda/filtrado, costo de referencia y asociación producto–proveedor.                 | RF01, RF02, RF12                   |
| **Inventario**     | Node.js + Express    | MySQL 8.0     | Gestión de bodegas, control de stock con bloqueo pesimista por fila (`SELECT ... FOR UPDATE`), movimientos, kardex, devoluciones y sugerencias de reabastecimiento. | RF04, RF05, RF10, RF13, RF15, RF16 |
| **Compras**        | Node.js + Express    | MySQL 8.0     | Gestión de proveedores, órdenes de compra (manuales y sugeridas en borrador) y recepción parcial o total de mercancía.                      | RF03, RF06, RF16                   |
| **Notificaciones** | Node.js + Express    | MongoDB 7     | Alertas de stock bajo, traslados sugeridos y órdenes sugeridas (en interfaz y por correo con reintentos) y preferencias por usuario.           | RF09, RF16                         |
| **Reportes**       | Node.js + Express    | MongoDB 7     | Modelo de lectura alimentado por eventos: existencias actuales, valorización del inventario, rotación y panel de indicadores (dashboard).     | RF11, RF14                         |
| **RabbitMQ**       | RabbitMQ 3           | —            | Broker de mensajería asíncrona (exchange tipo *topic* `ferreandina.events` con colas durables e idempotencia en consumidores).            | RNF01                              |

### Comunicación entre Microservicios

- **Llamadas REST internas (síncronas, cuando se requiere la respuesta inmediata para continuar):**

  1. `Compras → Catálogo`: valida que el producto exista y esté activo, y obtiene su proveedor y costo de referencia.
  2. `Inventario → Catálogo`: valida que el producto exista y esté activo, y obtiene código, nombre, categoría y costo de referencia.
  3. `Compras → Inventario`: registra un movimiento de tipo `ENTRADA` (`POST /movimientos`) por cada línea recibida, enviando una cabecera `Idempotency-Key` determinista para evitar entradas duplicadas ante reintentos.
- **Eventos asíncronos por RabbitMQ (exchange `ferreandina.events`):**

  1. `inventario.movimiento.registrado` (**Inventario → Reportes**): actualiza saldos en `existencias` y registra el histórico en `movimientos_resumen`.
  2. `inventario.stock.bajo` (**Inventario → Notificaciones**): genera alerta de stock bajo (o de traslado sugerido si otra sede tiene excedente) y envía correos a los suscriptores de la bodega.
  3. `inventario.reabastecimiento.requerido` (**Inventario → Compras**): cuando el stock cruza el mínimo y ninguna otra sede tiene excedente, solicita generar una orden de compra sugerida.
  4. `compras.orden.sugerida` (**Compras → Notificaciones**): notifica que se creó una orden de compra en estado `BORRADOR` lista para revisión y aprobación del administrador.
  5. `catalogo.producto.actualizado` (**Catálogo → Reportes**): actualiza nombre, categoría, costo de referencia y valorización en la base de lectura de Reportes.

---

## 2. Estructura del Repositorio

```text
Microservicios_FerreAndina/
├── app/
│   ├── docker-compose.yml       # Orquestación local (6 servicios + 6 BDs + RabbitMQ)
│   ├── gateway/                 # API Gateway + Autenticación y Usuarios (Laravel + MySQL)
│   ├── catalogo/                # Microservicio de Catálogo (Express + MySQL)
│   ├── inventario/              # Microservicio de Inventario (Express + MySQL)
│   ├── compras/                 # Microservicio de Compras (Express + MySQL)
│   ├── notificaciones/          # Microservicio de Notificaciones (Express + MongoDB)
│   ├── reportes/                # Microservicio de Reportes (Express + MongoDB)
│   └── frontend-ferreandina/    # Interfaz web (React + Vite servido con Nginx)
├── docs/
│   ├── entrega-1/               # Investigación del estado del arte y requerimientos (RF y RNF)
│   ├── entrega-2/               # Diagrama de arquitectura, modelos ER y diseño de eventos
│   ├── entrega-3/               # Estrategia de contenerización, plan de pruebas y bitácora de IA
│   ├── entrega-4/               # Documento final: despliegue, resultados, requerimientos y bitácora de IA
│   └── contratos-api/           # 6 contratos OpenAPI 3.0.3 validados (*-openapi.yaml)
├── k8s/                         # Manifiestos de Kubernetes (Deployments, Services, ConfigMap, Secret, PVC, HPA)
└── pruebas-rendimiento/         # Suites de 15 pruebas de rendimiento en Locust por integrante
    ├── felipe/                  # Pruebas de API Gateway y Catálogo
    ├── steven/                  # Pruebas de Inventario
    └── sebas/                   # Pruebas de Compras, Notificaciones y Reportes
```

---

## 3. Cómo Ejecutar el Sistema (Entorno Local con Docker)

Requisito único: tener **Docker** y **Docker Compose** instalados.

Desde la carpeta `app/`:

```bash
cd app
docker compose up --build
```

> **Nota:** Si se actualizaron esquemas de base de datos (`init.sql` o migraciones) y ya existían contenedores previos, recrear los volúmenes con:
>
> ```bash
> docker compose down -v
> docker compose up --build
> ```

### Arranque en frío

La primera vez que se levanta el sistema, con volúmenes vacíos, **MySQL puede tardar unos 15 minutos** en inicializar los cuatro volúmenes. Durante ese tiempo Compose puede mostrar `dependency failed to start: ... is unhealthy`; no es un error del código. Cuando pase, se retoma sin reconstruir con:

```bash
docker compose up --no-build
```

En Kubernetes este arranque ya no falla (ver más abajo); en Compose el mensaje sigue apareciendo porque el chequeo de salud espera menos que lo que tarda MySQL. Después de la primera vez el arranque es mucho más rápido, siempre que no se borren los volúmenes (`down -v`). Si `npm` falla en el build con `EAI_AGAIN` (no resuelve `registry.npmjs.org`), es un problema de DNS de Docker Desktop; en nuestras pruebas se resolvió construyendo desde Debian/WSL.

### Puerto alternativo

Si el puerto `8000` ya está ocupado en la máquina (nos pasó con Coolify), cambiar el número de la izquierda en el servicio `gateway` de `app/docker-compose.yml`, por ejemplo `"18080:80"`, y usar ese puerto en todas las URLs de abajo. El botón *Try it out* de Swagger UI usa el mismo origen de la página, así que funciona con cualquier puerto.

### URLs reales según el entorno

| Entorno | Base de la API (Gateway) | Swagger del Gateway |
| :------ | :----------------------- | :------------------ |
| Docker Compose | `http://localhost:8000/api` | `http://localhost:8000/api/docs` |
| Compose con puerto alternativo | `http://localhost:18080/api` (el puerto que se haya puesto) | `http://localhost:18080/api/docs` |
| Minikube | La URL que imprime `minikube service gateway-svc -n ferreandina --url` (el Gateway es `NodePort` 30080; con el driver de Docker en Windows o macOS es un túnel `http://127.0.0.1:<puerto>` y hay que dejar esa terminal abierta) | `<URL>/api/docs` |

En Kubernetes los manifiestos y el despliegue están descritos en la sección 5.

### Accesos y Documentación Interactiva (Swagger UI)

Solo el **API Gateway** (`8000`) y el frontend (`3000`) exponen su puerto hacia el exterior; todos los microservicios y bases de datos corren aislados en la red interna de Docker.

- **Frontend web:** `http://localhost:3000` (reenvía `/api` al Gateway; usar los usuarios de la sección 4)
- **Punto de entrada de la API (Gateway):** `http://localhost:8000/api`
- **Swagger UI — API Gateway:** `http://localhost:8000/api/docs`
- **Swagger UI — Catálogo:** `http://localhost:8000/api/catalogo/api-docs`
- **Swagger UI — Inventario:** `http://localhost:8000/api/inventario/api-docs`
- **Swagger UI — Compras:** `http://localhost:8000/api/compras/api-docs`
- **Swagger UI — Notificaciones:** `http://localhost:8000/api/notificaciones/api-docs`
- **Swagger UI — Reportes:** `http://localhost:8000/api/reportes/api-docs`
- **Panel de indicadores (solo `ADMIN`):** `http://localhost:8000/indicadores` (pide iniciar sesión en `/indicadores/login`; un `OPERADOR` recibe 403).
- **Panel de administración de RabbitMQ:** `http://localhost:15672` (usuario: `guest` / contraseña: `guest`)

---

## 4. Usuarios y Datos de Prueba Iniciales

Al levantar el sistema se cargan automáticamente usuarios, roles, categorías, productos, proveedores, las 3 bodegas (Manizales, Pereira y Armenia), saldos iniciales, suscripciones y existencias de reporte:

| Rol          | Correo (`email`)           | Contraseña (`password`) | Permisos                                                                                                                   |
| :----------- | :--------------------------- | :------------------------- | :------------------------------------------------------------------------------------------------------------------------- |
| `ADMIN`    | `admin@ferreandina.com`    | `admin1234`              | Acceso total (gestión de usuarios, catálogo, bodegas, proveedores, órdenes, sugerencias y reportes).                    |
| `OPERADOR` | `operador@ferreandina.com` | `operador1234`           | Operación de bodega (consulta de catálogo/stock/órdenes, registro de movimientos, devoluciones, recepciones y alertas). |

### Recuperación de contraseña por correo

`POST /api/auth/recuperar` genera un código y el Gateway se lo entrega a Notificaciones, que lo envía por correo. Para que salga hay que definir `SMTP_HOST` (y, si hace falta, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` y `MAIL_FROM`) antes de `docker compose up`. Sin `SMTP_HOST` no se envía nada. En Kubernetes, Notificaciones lee esas variables de un Secret opcional `ferreandina-smtp`.

### Ejemplo rápido de uso

1. **Iniciar sesión y obtener el token JWT:**

   ```bash
   curl -X POST http://localhost:8000/api/auth/login \
     -H "Content-Type: application/json" \
     -d '{"email": "admin@ferreandina.com", "password": "admin1234"}'
   ```
2. **Consultar endpoints a través del Gateway (reemplazar `<TOKEN>`):**

   ```bash
   # Catálogo de productos
   curl http://localhost:8000/api/catalogo/productos -H "Authorization: Bearer <TOKEN>"

   # Stock del producto 1 en todas las bodegas
   curl http://localhost:8000/api/inventario/stock/1 -H "Authorization: Bearer <TOKEN>"

   # Proveedores registrados en Compras
   curl http://localhost:8000/api/compras/proveedores -H "Authorization: Bearer <TOKEN>"

   # Alertas y notificaciones
   curl http://localhost:8000/api/notificaciones/alertas -H "Authorization: Bearer <TOKEN>"

   # Panel de indicadores ejecutivos (solo ADMIN)
   curl http://localhost:8000/api/reportes/indicadores -H "Authorization: Bearer <TOKEN>"
   ```

---

## 5. Despliegue en Kubernetes (minikube)

Los manifiestos están en `k8s/` y reproducen lo mismo que el `docker-compose.yml`, pero en un clúster:

| Archivo | Contenido |
| :------ | :-------- |
| `00-namespace.yaml` | Namespace `ferreandina` para todo el sistema. |
| `01-config.yaml` | `ConfigMap` con las URLs internas (`*-svc`) y `Secret` con contraseñas, `GATEWAY_TOKEN`, `JWT_SECRET` y `APP_KEY`. |
| `02-rabbitmq.yaml` | `PersistentVolumeClaim` de RabbitMQ, su `Deployment` y su `Service` (`rabbitmq-svc`, puertos 5672 y 15672). |
| `10-gateway.yaml` … `15-reportes.yaml` | Por servicio: `PersistentVolumeClaim` de su base, `Deployment` y `Service` de la base (`*-db-svc`), `Deployment` del microservicio con *readiness* y *liveness probes* en `/health` y su `Service` (`*-svc`). |
| `16-frontend.yaml` | `Deployment` del frontend (React + Vite servido con Nginx, que reenvía `/api` a `gateway-svc`) y su `Service` `frontend-svc` (`NodePort` 30081). |
| `20-hpa-inventario.yaml` | `HorizontalPodAutoscaler` de Inventario: de 1 a 5 pods cuando la CPU promedio pasa del 50 %. |
| `construir-imagenes.sh` | Construye las 6 imágenes de los servicios y la del frontend dentro de minikube (`minikube image build`) con la etiqueta `ferreandina/<servicio>:1.0`. |
| `desplegar.sh` | Carga los `init.sql` como ConfigMap, aplica todos los manifiestos y espera a que los pods estén listos. |

**Redes:** solo el Gateway (puerto `30080`) y el frontend (puerto `30081`) son `NodePort`; los microservicios, las bases y RabbitMQ son `ClusterIP` y solo se ven dentro del clúster.
**Volúmenes:** cada base de datos y RabbitMQ tienen su `PersistentVolumeClaim` de 1 Gi, así que los datos y las colas durables con sus mensajes pendientes sobreviven si el pod se reinicia.
**Escalado:** Inventario no fija `replicas`; el HPA decide cuántos pods hay.

### 5.1 Desplegar

Requisitos: [minikube](https://minikube.sigs.k8s.io/docs/start/), `kubectl` y Docker. Todo se ejecuta desde la **raíz del repositorio**.

```bash
# 1. Iniciar el clúster y activar metrics-server (lo necesita el HPA)
minikube start --cpus=4 --memory=6g
minikube addons enable metrics-server

# 2. Construir las imágenes dentro de minikube (no hace falta subirlas a un registro)
./k8s/construir-imagenes.sh

# 3. Desplegar (la primera vez tarda unos minutos mientras MySQL ejecuta los init.sql)
./k8s/desplegar.sh

# 4. Obtener la URL del Gateway
minikube service gateway-svc -n ferreandina --url
```

El primer despliegue tarda unos 12 minutos porque los cuatro MySQL se inicializan a la vez. Si un despliegue anterior se cortó a medias, no hace falta borrar los volúmenes a mano: un `initContainer` de cada MySQL limpia el volumen cuando detecta una inicialización incompleta (los datos de una base ya inicializada se conservan).

Con la URL del paso 4 (por ejemplo `http://192.168.49.2:30080`) se usa la API igual que en Docker: `<URL>/api/auth/login`, `<URL>/api/docs`, etc.
En Windows o macOS con el driver de Docker, `minikube service` abre un túnel y muestra una URL tipo `http://127.0.0.1:<puerto>`; hay que dejar esa terminal abierta.

Comandos útiles:

```bash
kubectl get pods,svc,pvc,hpa -n ferreandina                       # Estado general
kubectl logs -n ferreandina deploy/inventario -f                   # Logs de un servicio
kubectl port-forward -n ferreandina svc/rabbitmq-svc 15672:15672   # Panel de RabbitMQ en http://localhost:15672
kubectl delete namespace ferreandina                               # Borrar el namespace y los PVC (minikube deja los archivos en el nodo; el initContainer los limpia si estaban a medias)
```

> Si `./k8s/construir-imagenes.sh` responde `Permiso denegado`, darle permiso de ejecución con `chmod +x k8s/*.sh` o ejecutarlo con `bash k8s/construir-imagenes.sh`.
>
> Si se cambia el código de un servicio, volver a construir su imagen y reiniciar sus pods (con la misma etiqueta, los pods en ejecución no toman la imagen nueva por sí solos):
> ```bash
> minikube image build -t ferreandina/<servicio>:1.0 -f app/<servicio>/Dockerfile .
> kubectl rollout restart deploy/<servicio> -n ferreandina
> ```

### 5.2 Ejecutar el frontend con minikube

El frontend se despliega junto con el resto del sistema: `construir-imagenes.sh` construye su imagen (`ferreandina/frontend:1.0`) y `desplegar.sh` aplica `16-frontend.yaml`. Nginx sirve la aplicación y reenvía las llamadas a `/api` al Gateway dentro del clúster, así que no hay que configurar ninguna URL.

```bash
# 1. Iniciar el clúster (si no está corriendo) y activar metrics-server
minikube start --cpus=4 --memory=6g
minikube addons enable metrics-server

# 2. Construir las imágenes, incluida la del frontend
./k8s/construir-imagenes.sh

# 3. Desplegar todo el sistema
./k8s/desplegar.sh

# 4. Comprobar que el pod del frontend está listo (READY 1/1)
kubectl get pods -n ferreandina -l app=frontend

# 5. Obtener la URL del frontend y abrirla en el navegador
minikube service frontend-svc -n ferreandina --url
```

La URL tiene la forma `http://<IP de minikube>:30081` (por ejemplo `http://192.168.49.2:30081`). En Windows o macOS con el driver de Docker es un túnel `http://127.0.0.1:<puerto>` y hay que dejar esa terminal abierta. Para entrar se usan los usuarios de la sección 4 (`admin@ferreandina.com` / `admin1234`).

Si solo cambió el código del frontend, basta con reconstruir su imagen y reiniciar su pod:

```bash
minikube image build -t ferreandina/frontend:1.0 -f app/frontend-ferreandina/Dockerfile .
kubectl rollout restart deploy/frontend -n ferreandina
```

### 5.3 Detener el sistema en minikube

Según si se quieren conservar los datos:

```bash
# Pausar: apaga el clúster y conserva imágenes, pods y datos de las bases
minikube stop
# Para retomar: minikube start (los pods vuelven solos; esperar a que estén READY)

# Borrar solo FerreAndina: elimina pods, servicios y volúmenes del namespace
kubectl delete namespace ferreandina
# Para volver a desplegar: ./k8s/desplegar.sh (las imágenes siguen en minikube)

# Borrar todo el clúster de minikube (imágenes incluidas)
minikube delete
```

Si en la terminal quedó abierto un túnel de `minikube service ... --url`, se cierra con `Ctrl+C`.

### 5.4 Demostrar el escalado de Inventario

1. En una terminal, observar el HPA y los pods:

   ```bash
   kubectl get hpa inventario-hpa -n ferreandina -w
   ```

   Al inicio debe mostrar `cpu: 1%/50%` (o `<unknown>` el primer minuto, mientras metrics-server recoge datos) y `REPLICAS 1`.

2. En otra terminal, generar carga contra Inventario desde dentro del clúster:

   ```bash
   kubectl run carga -n ferreandina --image=busybox:1.36 --restart=Never -- sh -c \
     'while true; do wget -q -O /dev/null --header "X-Gateway-Token: token-interno-ferreandina" http://inventario-svc:3000/kardex?productoId=1; done'
   ```

   También sirven las pruebas de Locust de `pruebas-rendimiento/steven`, apuntando `--host` a la URL del Gateway.

3. En uno o dos minutos la CPU pasa del 50 % y el HPA sube las réplicas (2, 3… hasta 5). Se comprueba con:

   ```bash
   kubectl get pods -n ferreandina -l app=inventario
   kubectl describe hpa inventario-hpa -n ferreandina    # La sección Events muestra "New size: N"
   ```

4. Detener la carga y ver cómo vuelve a 1 pod (unos 60 s después de bajar la CPU):

   ```bash
   kubectl delete pod carga -n ferreandina
   ```

---

## 6. Configuración de correo SMTP (`app/.env` y Kubernetes)

El microservicio **Notificaciones** envía correos HTML (recuperación de contraseña y alertas automáticas de stock/traslados/compras) mediante **Nodemailer**. Por seguridad, las credenciales SMTP **no se suben al repositorio** (`app/.env` está en `.gitignore`), así que deben crearse localmente en cada máquina donde se ejecute el proyecto.

### 6.1 Crear el archivo `app/.env`

Crea el archivo `app/.env` (desde la raíz del repositorio) con la siguiente estructura:

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=tu-correo@gmail.com
SMTP_PASS=xxxxxxxxxxxxxxxx
MAIL_FROM=tu-correo@gmail.com
```

> **Si usas Gmail:** activa la **Verificación en 2 pasos** en tu cuenta de Google y genera una **Contraseña de aplicación** de 16 letras (sin espacios) en *Cuenta de Google → Seguridad → Contraseñas de aplicaciones*.

### 6.2 Activación en Docker Compose y Kubernetes

- **Docker Compose:** el servicio `notificaciones` carga automáticamente `app/.env` mediante `env_file`. Si ya estaba corriendo, recrea el contenedor:
  ```bash
  cd app && docker compose up --build -d notificaciones
  ```
- **Kubernetes (minikube):** `./k8s/desplegar.sh` detecta automáticamente `app/.env` y crea/actualiza el `Secret` `ferreandina-smtp`. Si el clúster ya está arriba, puedes crearlo o actualizarlo directamente y reiniciar el pod:
  ```bash
  kubectl create secret generic ferreandina-smtp -n ferreandina \
    --from-env-file=app/.env --dry-run=client -o yaml | kubectl apply -f -
  kubectl rollout restart deployment/notificaciones -n ferreandina
  ```

### 6.3 Verificación rápida

1. Revisa los logs de Notificaciones; al iniciar debe aparecer:
   `[SMTP] Configurado: smtp.gmail.com:587 (usuario: tu-correo@gmail.com)`.
2. Como los usuarios semilla usan el dominio ficticio `@ferreandina.com`, para probar la recuperación crea un usuario con un correo real desde el módulo **Usuarios** (con sesión `ADMIN`) y luego solicita *"¿Olvidaste tu contraseña?"* en el login (revisa también la carpeta de **Spam** en el primer envío).
