# Arquitectura final

FerreAndina funciona como seis procesos de aplicación (un API Gateway y cinco microservicios), cada uno con su propia base de datos, más RabbitMQ como broker de eventos. Todo se ejecuta en contenedores: en Docker Compose para desarrollo y en Kubernetes (minikube) para el despliegue final. Los contratos de cada API están en [`docs/contratos-api/`](../contratos-api) y el diseño original (modelos ER y eventos) en [`docs/entrega-2/`](../entrega-2).

> **Estado de los manifiestos de Kubernetes.** Están en `k8s/` de la rama de Steven (`Rama_Steven`, commit `b466121`) y entran a `main` con su pull request. Este documento los describe tal como están allí.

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
| Deployments | 6 aplicaciones, 4 MySQL, 2 MongoDB, 1 RabbitMQ | Los MySQL usan estrategia `Recreate` porque el volumen es `ReadWriteOnce`. Cada aplicación espera a su base con un `initContainer` y tiene sondas `readiness` y `liveness` en `/health`. |
| Services | `gateway-svc` (NodePort 30080), `*-svc` y `*-db-svc` (ClusterIP), `rabbitmq-svc` | Red interna por nombre; solo el Gateway sale del clúster. |
| PersistentVolumeClaims | Uno de 1 Gi por base de datos y uno para RabbitMQ | Los datos y las colas durables sobreviven al reinicio de un pod. |
| HorizontalPodAutoscaler | `inventario-hpa` | Escala Inventario de 1 a 5 pods cuando la CPU promedio supera el 50 % (requiere `metrics-server`). |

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

La evidencia viene de la prueba de extremo a extremo de la Entrega 4 (Compose y minikube, 104 solicitudes del recorrido funcional con el estado HTTP esperado) y de las pruebas de rendimiento ([resultados](resultados-rendimiento.md)). **Funciona** = probado y correcto; **Parcial** = probado, con una falla conocida; **Sin evidencia** = no lo probamos o no está implementado.

### Funcionales

| RF | Estado | Evidencia |
| --- | --- | --- |
| RF01 Productos | Funciona | Alta, consulta, edición y baja por el Gateway. |
| RF02 Categorías | Funciona | Categoría y subcategoría, árbol `?arbol=true`, edición y baja. |
| RF03 Proveedores | Funciona | CRUD y asociación producto–proveedor verificada. |
| RF04 Stock | Parcial | Entrada, ajuste, traslado y salida correctos con saldos por bodega. Falla: dos `POST /movimientos` con la misma `Idempotency-Key` por el Gateway crearon dos movimientos (IDs 22 y 23; saldo de 669 a 671) y el contrato espera 200 y uno solo. |
| RF05 Bodegas | Funciona | CRUD, stock por bodega; DELETE da 204 si está vacía y 409 si tiene stock. |
| RF06 Órdenes de compra | Funciona | Crear, enviar y dos recepciones (`RECIBIDA_PARCIAL` y luego `RECIBIDA`) que sumaron 5 unidades. |
| RF07 Usuarios y roles | Funciona | CRUD y cambio de rol; el operador recibe 403 al listar usuarios y consultar indicadores. |
| RF08 Autenticación | Parcial | Login, logout, cambio y recuperación de contraseña funcionan, pero el código de recuperación solo llega al log del Gateway, no al usuario. |
| RF09 Alertas | Funciona | Al bajar el stock de un producto por debajo del mínimo apareció una alerta nueva de traslado sugerido. |
| RF10 Kardex | Funciona | El kardex devolvió tipo, fecha, usuario y saldo. |
| RF11 Reportes | Funciona | Existencias, valorización (11 unidades por 11.000) y rotación en ambos órdenes. |
| RF12 Filtros | Funciona | Búsqueda por texto, código, categoría y proveedor; las cuatro encontraron el producto. |
| RF13 Devoluciones | Funciona | La de cliente sumó 2 y la de proveedor restó 1 al stock. |
| RF14 Indicadores | Parcial | La API devuelve valor, rotación y quiebres. No hay panel visual. |
| RF15 Consulta de stock para canal en línea | Funciona | Se ejerció con `GET /api/inventario/stock/{productoId}` (pruebas de rendimiento de Steven y recorrido funcional). |
| RF16 Sugerencia de reabastecimiento | Parcial | Se vio la alerta de traslado sugerido (RF09). La orden de compra sugerida por el evento `reabastecimiento.requerido` no se verificó en esta prueba final. |

### No funcionales

| RNF | Estado | Evidencia |
| --- | --- | --- |
| RNF01 Microservicios | Funciona | Seis procesos independientes que se comunican por REST y por eventos de RabbitMQ. |
| RNF02 Persistencia independiente | Funciona | Cuatro MySQL y dos MongoDB, uno por servicio; los chequeos de las cuatro MySQL y de MongoDB pasaron. |
| RNF03 Contenerización | Funciona | Compose levantó los 13 contenedores. |
| RNF04 Kubernetes | Parcial | En el segundo intento quedaron disponibles los 13 despliegues. El primero agotó la espera por los reinicios de MySQL con la sonda; se ajustaron márgenes de arranque. Hace falta ensayar el despliegue completo antes de la demo. |
| RNF05 Escalabilidad | Funciona | Con 16 clientes de kardex el HPA de Inventario pasó de 1 a 5 réplicas (268 % de CPU frente al objetivo de 50 %). |
| RNF06 Rendimiento | Parcial | Las consultas tienen p95 de 20 a 150 ms con 20, 100 y 300 usuarios. Incumplen el login con 100 y 300 usuarios y el registro de movimientos en estrés (ver [resultados](resultados-rendimiento.md)). |
| RNF07 Seguridad | Parcial | JWT, contraseñas con bcrypt, revocación de tokens y token interno entre Gateway y servicios (401 en acceso directo). Los secretos del repositorio son valores de desarrollo y la comunicación interna va sin TLS. |
| RNF08 Documentación de API | Parcial | Las seis páginas Swagger cargan con sus contratos. «Try it out» siempre apunta a `localhost:8000`, aunque se use minikube o un puerto alternativo. |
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

- Idempotencia de movimientos a través del Gateway (RF04).
- Entrega del código de recuperación de contraseña al usuario (RF08).
- Sin panel visual de indicadores (RF14).
- Arranque en frío lento: MySQL puede tardar unos 15 minutos la primera vez. Ver el [README](../../README.md).
- Swagger «Try it out» fijo en `localhost:8000`.
