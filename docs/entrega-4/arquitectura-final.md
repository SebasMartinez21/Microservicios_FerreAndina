# Arquitectura final

FerreAndina funciona como seis procesos de aplicación (un API Gateway y cinco microservicios), cada uno con su propia base de datos, más RabbitMQ como broker de eventos. Todo se ejecuta en contenedores: en Docker Compose para desarrollo y en Kubernetes (minikube) para el despliegue final. Los contratos de cada API están en [`docs/contratos-api/`](../contratos-api) y el diseño original (modelos ER y eventos) en [`docs/entrega-2/`](../entrega-2).

> **Estado de los manifiestos de Kubernetes.** Están en `k8s/`: parten del trabajo de Steven (`Rama_Steven`, commit `b466121`) y la rama `entrega4/mysql-k8s` les agrega los márgenes de arranque y la limpieza de volúmenes de MySQL descrita abajo. Este documento los describe tal como están allí.

## 1. Diagrama de despliegue

```mermaid
flowchart TB
    cliente["Cliente<br/>curl, Swagger UI o Locust"]

    subgraph k8s["Clúster Kubernetes, namespace ferreandina"]
        cfg["ConfigMap ferreandina-config<br/>Secret ferreandina-secret"]

        gwsvc["Service gateway-svc<br/>NodePort 30080"]
        gw["Deployment gateway<br/>Laravel 11, Apache, JWT"]
        gwdb[("MySQL gateway-db<br/>PVC 1 Gi")]

        subgraph ms["Microservicios, Services ClusterIP en el puerto 3000"]
            cat["catalogo<br/>Express"]
            inv["inventario<br/>Express"]
            com["compras<br/>Express"]
            not["notificaciones<br/>Express"]
            rep["reportes<br/>Express"]
        end

        hpa{{"HPA inventario<br/>1 a 5 pods, CPU 50 %"}}

        catdb[("MySQL catalogo-db<br/>PVC 1 Gi")]
        invdb[("MySQL inventario-db<br/>PVC 1 Gi")]
        comdb[("MySQL compras-db<br/>PVC 1 Gi")]
        notdb[("MongoDB notificaciones-db<br/>PVC 1 Gi")]
        repdb[("MongoDB reportes-db<br/>PVC 1 Gi")]

        mq[["RabbitMQ rabbitmq-svc<br/>exchange ferreandina.events<br/>PVC 1 Gi"]]
    end

    cliente -->|"HTTP /api"| gwsvc --> gw
    gw --- gwdb
    gw -->|"proxy con X-Gateway-Token"| cat
    gw --> inv
    gw --> com
    gw --> not
    gw --> rep

    cat --- catdb
    inv --- invdb
    com --- comdb
    not --- notdb
    rep --- repdb

    com -.->|"REST: valida producto"| cat
    inv -.->|"REST: valida producto"| cat
    com -.->|"REST: ENTRADA con Idempotency-Key"| inv

    inv ==>|"movimiento.registrado<br/>stock.bajo<br/>reabastecimiento.requerido"| mq
    cat ==>|"producto.actualizado"| mq
    com ==>|"orden.sugerida"| mq
    mq ==> rep
    mq ==> not
    mq ==> com

    hpa -.->|"escala"| inv
    cfg -.->|"variables de entorno"| ms
```

Los servicios `*-db-svc` (3306 para MySQL, 27017 para MongoDB) son `ClusterIP`, igual que las bases de datos y RabbitMQ: solo el Gateway se publica fuera del clúster. En Compose el esquema es el mismo, con volúmenes de Docker en lugar de PVC y el puerto `8000` del Gateway publicado.

### Objetos de Kubernetes

| Objeto | Qué hay | Para qué |
| --- | --- | --- |
| Namespace | `ferreandina` | Aísla todo el sistema. |
| ConfigMap y Secret | `ferreandina-config`, `ferreandina-secret` | URLs internas `*-svc`, contraseñas de bases, `GATEWAY_TOKEN`, `JWT_SECRET`, `APP_KEY` (valores de desarrollo). Los `init.sql` se cargan además como ConfigMap por servicio. |
| Deployments | 6 aplicaciones, 4 MySQL, 2 MongoDB, 1 RabbitMQ | Los MySQL usan estrategia `Recreate` porque el volumen es `ReadWriteOnce` y un `initContainer` (`limpiar-volumen`) vacía el volumen si una inicialización anterior quedó a medias (ver la nota de abajo). Cada aplicación espera a su base con un `initContainer` y tiene sondas `readiness` y `liveness` en `/health`. |
| Services | `gateway-svc` (NodePort 30080), `*-svc` y `*-db-svc` (ClusterIP), `rabbitmq-svc` | Red interna por nombre; solo el Gateway sale del clúster. |
| PersistentVolumeClaims | Uno de 1 Gi por base de datos y uno para RabbitMQ | Los datos y las colas durables sobreviven al reinicio de un pod. |
| HorizontalPodAutoscaler | `inventario-hpa` | Escala Inventario de 1 a 5 pods cuando la CPU promedio supera el 50 % (requiere `metrics-server`). |

### Primer arranque de MySQL en Kubernetes

En minikube, los cuatro MySQL entraron en `CrashLoopBackOff` con `Cannot create redo log files because data files are corrupt or the database was not shut down cleanly`. **Causa:** el aprovisionador `hostpath` de minikube nombra el directorio del volumen con el nombre del PVC (`/tmp/hostpath-provisioner/ferreandina/gateway-db-pvc`) y no lo borra al eliminar el namespace; los PV quedan en `Released`. Un despliegue nuevo reutilizaba el directorio de uno anterior cuya inicialización se había cortado, y MySQL se negaba a arrancar sobre esos datos a medias. **Arreglo:** el `startupProbe` crea la marca `.inicializado` en el volumen cuando MySQL responde por primera vez, y el `initContainer` `limpiar-volumen` vacía el volumen si tiene archivos pero no la marca. Los datos de una base ya inicializada se conservan: reiniciar el pod de `gateway-db` mantuvo sus dos usuarios.

**Verificado:** con el namespace borrado y volúmenes obsoletos en el nodo, `./k8s/desplegar.sh` dejó los 13 despliegues listos sin reinicios y sin borrar ningún PVC a mano. La inicialización en frío tarda unos 12 minutos en esta máquina, porque los cuatro MySQL arrancan a la vez. Los volúmenes de bases que ya estaban inicializadas antes de este cambio no tienen la marca y se reinicializan una vez.

## 2. Cómo viaja una petición

1. El cliente llama a `/api/...` en el Gateway (`localhost:8000` en Compose; el `NodePort` 30080 o el túnel de `minikube service` en Kubernetes).
2. El Gateway valida el JWT, comprueba que el token no esté revocado y verifica el rol (`ADMIN` u `OPERADOR`). Reportes es solo para administradores.
3. Reenvía la petición al microservicio con las cabeceras `X-Usuario-Id`, `X-Usuario-Email`, `X-Usuario-Rol` y `X-Gateway-Token`. Si el servicio no responde a tiempo devuelve 504.
4. El microservicio comprueba `X-Gateway-Token`; sin él responde 401. Por eso un acceso directo a un servicio, sin pasar por el Gateway, falla.
5. Si necesita datos de otro servicio, lo llama por REST (Compras e Inventario consultan a Catálogo; Compras registra la entrada en Inventario con una `Idempotency-Key` determinista).
6. Los cambios que otros servicios necesitan conocer salen como eventos al exchange `ferreandina.events` de RabbitMQ y cada consumidor los procesa desde su cola durable, de forma idempotente:

| Evento | Origen | Destino | Efecto |
| --- | --- | --- | --- |
| `inventario.movimiento.registrado` | Inventario | Reportes | Actualiza existencias y el histórico de movimientos. |
| `inventario.stock.bajo` | Inventario | Notificaciones | Alerta de stock bajo o traslado sugerido, y correo. |
| `inventario.reabastecimiento.requerido` | Inventario | Compras | Crea una orden de compra sugerida en `BORRADOR`. |
| `compras.orden.sugerida` | Compras | Notificaciones | Avisa que hay una orden para aprobar. |
| `catalogo.producto.actualizado` | Catálogo | Reportes | Actualiza nombre, categoría y costo de referencia. |

## 3. Requerimientos y evidencia

La evidencia viene de la prueba de extremo a extremo de la Entrega 4 (Compose y minikube, 104 solicitudes del recorrido funcional con el estado HTTP esperado), de una segunda verificación de las correcciones (Compose, minikube y un humo de Locust) y de las pruebas de rendimiento ([resultados](resultados-rendimiento.md)). Los estados de abajo ya incluyen esas correcciones. **Funciona** = probado y correcto; **Parcial** = probado, con una falla conocida; **Sin evidencia** = no lo probamos o no está implementado.

### Funcionales

| RF | Estado | Evidencia |
| --- | --- | --- |
| RF01 Productos | Funciona | Alta, consulta, edición y baja por el Gateway. |
| RF02 Categorías | Funciona | Categoría y subcategoría, árbol `?arbol=true`, edición y baja. |
| RF03 Proveedores | Funciona | CRUD y asociación producto–proveedor verificada. |
| RF04 Stock | Funciona | Entrada, ajuste, traslado y salida correctos con saldos por bodega. El Gateway ahora reenvía `Idempotency-Key`: dos `POST /movimientos` iguales dieron 201 y luego 200 con el mismo movimiento (ID 13) y el stock subió una sola vez (30 a 33). Antes de la corrección creaban dos (IDs 22 y 23). |
| RF05 Bodegas | Funciona | CRUD, stock por bodega; DELETE da 204 si está vacía y 409 si tiene stock. |
| RF06 Órdenes de compra | Funciona | Crear, enviar y dos recepciones (`RECIBIDA_PARCIAL` y luego `RECIBIDA`) que sumaron 5 unidades. |
| RF07 Usuarios y roles | Funciona | CRUD y cambio de rol; el operador recibe 403 al listar usuarios y consultar indicadores. |
| RF08 Autenticación | Funciona, con SMTP configurado | Login, logout, cambio y recuperación de contraseña. El Gateway entrega el código a Notificaciones, que lo envía por correo: `POST /auth/recuperar` dio 202, el correo con el código llegó a un servidor SMTP de prueba y `POST /auth/restablecer` dio 204 con login correcto después. Sin `SMTP_HOST` Notificaciones responde 503 y no se envía nada. Se probó en Compose; en Kubernetes el manifiesto lee las variables de un Secret opcional `ferreandina-smtp` que no ejercimos. |
| RF09 Alertas | Funciona | Al bajar el stock de un producto por debajo del mínimo apareció una alerta nueva de traslado sugerido. |
| RF10 Kardex | Funciona | El kardex devolvió tipo, fecha, usuario y saldo. |
| RF11 Reportes | Funciona | Existencias, valorización (11 unidades por 11.000) y rotación en ambos órdenes. |
| RF12 Filtros | Funciona | Búsqueda por texto, código, categoría y proveedor; las cuatro encontraron el producto. |
| RF13 Devoluciones | Funciona | La de cliente sumó 2 y la de proveedor restó 1 al stock. |
| RF14 Indicadores | Funciona | La API devuelve valor, rotación y quiebres, y el Gateway sirve un panel web en `/indicadores` (inicio de sesión en `/indicadores/login`). El administrador lo ve con datos (200); el operador recibe 403 `SIN_PERMISO` y un visitante sin sesión es enviado al inicio de sesión (302). |
| RF15 Consulta de stock para canal en línea | Funciona | Se ejerció con `GET /api/inventario/stock/{productoId}` (pruebas de rendimiento de Steven y recorrido funcional). |
| RF16 Sugerencia de reabastecimiento | Parcial | Se vio la alerta de traslado sugerido (RF09). La orden de compra sugerida por el evento `reabastecimiento.requerido` no se verificó en esta prueba final. |

### No funcionales

| RNF | Estado | Evidencia |
| --- | --- | --- |
| RNF01 Microservicios | Funciona | Seis procesos independientes que se comunican por REST y por eventos de RabbitMQ. |
| RNF02 Persistencia independiente | Funciona | Cuatro MySQL y dos MongoDB, uno por servicio; los chequeos de las cuatro MySQL y de MongoDB pasaron. |
| RNF03 Contenerización | Funciona | Compose levantó los 13 contenedores. |
| RNF04 Kubernetes | Funciona | Con el namespace borrado, `desplegar.sh` dejó los 13 despliegues listos sin reinicios ni intervención manual (unos 12 minutos en frío). El fallo de primer arranque de MySQL tenía causa conocida y está corregido (ver arriba). |
| RNF05 Escalabilidad | Funciona | Con 100 usuarios de Locust sobre el kardex el HPA de Inventario pasó de 1 a 5 réplicas (162 % de CPU frente al objetivo de 50 %); con 16 usuarios no escaló (43 %). En la primera prueba, 16 clientes de kardex habían llegado a 5 réplicas (268 %). No repetimos esta medición después de cambiar los manifiestos de MySQL. |
| RNF06 Rendimiento | Parcial | Las consultas tienen p95 de 20 a 150 ms con 20, 100 y 300 usuarios. El login con Argon2id mejoró (p95 de 12 s a 6 s con 300 usuarios) pero **sigue por encima de 2 s**: 6.217 de 6.484 solicitudes (95,9 %) superaron el límite. El registro de movimientos en estrés también incumple (ver [resultados](resultados-rendimiento.md) y la [comparación antes y después](../../pruebas-rendimiento/comparacion-antes-despues.md)). |
| RNF07 Seguridad | Parcial | JWT, contraseñas con Argon2id (los hashes bcrypt existentes se actualizan en el siguiente inicio de sesión del usuario), límite de 5 solicitudes por minuto en la recuperación de contraseña, revocación de tokens y token interno entre Gateway y servicios (401 en acceso directo). Los secretos del repositorio son valores de desarrollo y la comunicación interna va sin TLS. |
| RNF08 Documentación de API | Funciona | Las seis páginas Swagger cargan con sus contratos, que ahora declaran el servidor como `/api` (relativo). En el navegador, «Try it out» sobre `POST /auth/login` llamó a `http://127.0.0.1:18080/api/auth/login` (el origen de la página, no `localhost:8000`) y devolvió 200 con token. |
| RNF09 API Gateway propio | Funciona | El Gateway (Laravel) es el único punto de entrada; los servicios rechazan el acceso directo. |
| RNF10 Observabilidad | Parcial | Los logs de todos los servicios salen por la salida del contenedor (`docker compose logs` o `kubectl logs`). No hay agregación centralizada ni métricas más allá del HPA. |
| RNF11 Pruebas de rendimiento | Funciona | 45 pruebas (15 por integrante) con resultados versionados. |
| RNF12 GitHub | Funciona | Commits de los tres integrantes en el historial y en ramas propias (`Rama_Felipe`, `Rama_Steven`, `Rama_Sebas`). |
| RNF13 Mantenibilidad | Sin evidencia de medición | Código separado en rutas, controladores y modelos/servicios; no lo medimos con herramientas. |
| RNF14 Portabilidad | Funciona | El mismo código corrió en Compose y en minikube sin cambios. |
| RNF15 Tecnologías permitidas | Por confirmar | Usamos Laravel, Express, MySQL, MongoDB, RabbitMQ, Docker, Kubernetes y Locust; falta confirmar con el docente cuáles se vieron en clase. |
| RNF16 Uso documentado de IA | Funciona | [Bitácora consolidada](bitacora-ia-consolidada.md). |
| RNF17 Respaldo y recuperación | Sin evidencia | Requisito que añadimos en la Entrega 1. No hay backups programados; los PVC solo protegen contra el reinicio de un pod. |
| RNF18 Usabilidad móvil | Sin evidencia | También añadido por nosotros. No hay interfaz de usuario, solo API. |

## 4. Limitaciones conocidas

- **Login bajo estrés (RNF06):** con 300 usuarios sigue fuera del objetivo de 2 s (p95 de 6 s, 95,9 % de solicitudes lentas). Argon2id y el ajuste de Apache lo mejoraron, no lo resolvieron.
- **Registro de movimientos bajo estrés (RNF06):** deadlocks de MySQL y respuestas lentas con 100 y 300 usuarios; no se tocó.
- **Correo de recuperación:** requiere configurar SMTP (`SMTP_HOST` y compañía). Sin eso la recuperación no entrega el código.
- **Arranque en frío lento:** MySQL tarda unos 12 a 15 minutos en inicializar los cuatro volúmenes la primera vez. En Kubernetes ya no falla; en Compose todavía puede aparecer `dependency failed to start: ... is unhealthy` y se retoma con `up --no-build`. Ver el [README](../../README.md).
- **Orden de compra sugerida (RF16):** sin verificar en la prueba final.

