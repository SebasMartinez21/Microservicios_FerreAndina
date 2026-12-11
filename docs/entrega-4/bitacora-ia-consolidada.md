# Bitácora de uso de IA consolidada

Proyecto: Sistema de Gestión de Inventarios, FerreAndina S.A.S. Equipo: Felipe Giraldo, Jhoan Sebastián Martínez y Steven López. Periodo: 15/09/2026 al 11/12/2026.

Reúne las bitácoras de las entregas 1, 2 y 3 (anexos de los PDF en `docs/entrega-1`, `docs/entrega-2` y `docs/entrega-3`, transcritas sin cambiar su contenido, solo reordenadas en tablas) y agrega la fase 4. Cierra con la reflexión final.

**Cómo se llenó la fase 4.** A diferencia de las otras tres, esta fase no la anotó cada integrante en el momento. La reconstruimos a partir del historial de git y del informe de la prueba final de extremo a extremo. Las fechas son las de los commits o del informe, y no tenemos los prompts originales, por lo que la columna de tarea resume lo que se pidió. Cada integrante debe revisar sus filas antes de la sustentación.

Intervención humana: **Baja** = se aceptó casi tal cual; **Media** = se revisó y corrigió en parte; **Alta** = se reescribió o se decidió sobre lo que propuso la IA.

## Fase 1. Investigación y fundamentación (15/09 al 28/09/2026)

| Fecha | Integrante | Herramienta | Tarea apoyada | Interv. | Resultado y aprendizaje |
| --- | --- | --- | --- | --- | --- |
| 19/09 | Felipe | Claude | Plan de la entrega: leer el enunciado y listar lo que pide la Entrega 1. | Media | Lista de entregables. El equipo eligió una empresa ficticia. |
| 21/09 | Sebastián | Claude con búsqueda web | Investigación de sistemas similares: funciones, precios y arquitectura en sus páginas oficiales. | Media | Datos para el comparativo (después rectificados). Lo que las páginas no dicen se dejó como "no publicado". |
| 23/09 | Felipe | NotebookLM | Verificación del comparativo: cada celda contra las páginas oficiales cargadas en el cuaderno. | Alto | Encontró un precio de Odoo mal extraído (7,25 en vez de 31,10 USD) y se corrigió. Aprendimos a no confiar en un solo resumen de IA. |
| 24/09 | Sebastián | Claude con búsqueda web | Justificación, microservicios y ampliación de los RF y RNF del enunciado (tipo, prioridad, origen, descripción). | Alto | Se revisó uno a uno cómo se amplió cada requisito, se eliminó lo que sobraba y se adaptó al caso de estudio. |
| 26/09 | Steven | Claude | Simplificación del documento a lo que pide la entrega. | Media | Se quitó el material de diseño (Saga, resiliencia, casos de industria) y se dejó para la Entrega 2. |
| 27/09 | Steven | Claude | Búsqueda de escalabilidad, mantenibilidad y tolerancia a fallos de cada herramienta consultada. | Alto | Una información mal referenciada sobre la tolerancia a fallos de Alegra (decía que no había documentación). El resto fue veraz y se contrastó a mano. |

**Reflexión de la fase.** Usamos la IA para buscar y resumir sistemas existentes y para el primer borrador. Las decisiones (empresa, alcance, qué dejar para la siguiente entrega) fueron nuestras. El error principal fue un dato mal extraído, que detectamos al verificarlo con otra herramienta y contra la fuente. La IA tiende a producir más de lo necesario, así que recortamos el documento.

## Fase 2. Diseño y arquitectura (30/09 al 26/10/2026)

| Fecha | Integrante | Herramienta | Tarea apoyada | Interv. | Resultado y aprendizaje |
| --- | --- | --- | --- | --- | --- |
| 17/10 | Sebastián | Claude | Validar y corregir el diagrama de arquitectura hecho en Lucidchart, explicando los cambios. | Media | Identificó la forma correcta de manejar eventos con RabbitMQ y corrigió algunas relaciones directas entre microservicios, con su explicación. |
| 18/10 | Sebastián | Claude | Crear el modelo de datos de cada microservicio según los RF y RNF. | Alta | Se revisó con detalle: había tablas innecesarias (se eliminaron) y llaves foráneas y referencias lógicas fuera de lugar (se corrigieron). |
| 18/10 | Steven | Claude | Explicar cómo se manejan los eventos asíncronos con RabbitMQ. | Baja | Explicación del manejo de eventos y de los eventos principales del proyecto. |
| 19/10 | Felipe | Claude | Revisar las tablas de los seis servicios contra el enunciado y los RF y RNF de la Entrega 1. | Media | Encontró la llave primaria de stock incompleta (solo `producto_id`), datos de Reportes sin origen y campos repetidos en devoluciones. Decidimos fusionar devoluciones en movimientos y valorizar a costo estándar, y cada cambio se verificó contra los RF antes de pasarlo a Lucidchart. |
| 20/10 | Felipe | Claude | Redactar los contratos de API de cada servicio y justificar las bases MongoDB de Reportes y Notificaciones. | Media | Cada endpoint se revisó contra los RF y los roles del Gateway. Ajustamos la justificación de MongoDB tras discutirla: MySQL también serviría y la ventaja real es la flexibilidad del esquema. |
| 23/10 | Steven | Claude | Analizar los diagramas de base de datos frente a los RF y proponer correcciones, explicando cada decisión. | Alta | Se validó el esquema ya corregido contra sus RF y RNF. Reforzó el uso de RabbitMQ para eventos con idempotencia (sin duplicados). |

**Reflexión de la fase.** Delegamos borradores y contraste: validar el diagrama, proponer y revisar los modelos de datos y redactar los contratos OpenAPI. Nada se aceptó sin revisión manual contra el enunciado y la Entrega 1, y los contratos se validaron con una herramienta de OpenAPI 3.0. Las decisiones fueron nuestras: fusionar devoluciones en movimientos, valorizar a costo estándar, mantener base propia en Reportes y Notificaciones y conservar el evento de actualización de productos. La revisión encontró errores que habíamos pasado por alto: la llave primaria de stock solo permitía un producto en una bodega, y la rotación necesitaba un stock promedio que el modelo no guardaba. También hubo sobrediseño (colecciones que sobraban) y posibles duplicados por reintentos, que resolvimos con índices únicos y una clave de idempotencia. Además, la IA citó una vez un requerimiento que no existe y dejó contratos desalineados con el modelo.

## Fase 3. Implementación e integración (01/11 al 23/11/2026)

| Fecha | Integrante | Herramienta | Tarea apoyada | Interv. | Resultado y aprendizaje |
| --- | --- | --- | --- | --- | --- |
| 11/11 | Felipe | Claude | API Gateway (Laravel) con JWT, revocación de tokens, usuarios y roles, proxy a los servicios, y microservicio de Catálogo (Express) con su Dockerfile. | Alta | Estructura base del monorepo y del `docker-compose.yml`. Al revisar contra el contrato OpenAPI y el modelo ER corregimos códigos HTTP (409 en duplicados, autodesactivación del admin) y la validación de categorías raíz con `padre_id` nulo. |
| 14/11 | Felipe | Claude | 15 pruebas de rendimiento del Gateway y Catálogo en Locust (login, perfil, usuarios, productos y rechazo sin token). | Alta | Las consultas respondieron en menos de 150 ms (p95), pero en pico y estrés el login falló: bcrypt pesa en CPU y Apache llegó a su límite de 150 conexiones (`MaxRequestWorkers`). |
| 15/11 | Sebastián | Antigravity y Gemini | Validar que Gateway, Catálogo e Inventario cumplieran modelos ER y contratos, e implementar Compras (proveedores, órdenes, recepciones con `Idempotency-Key` y consumidor de órdenes sugeridas). | Alta | Compras quedó conectado con Catálogo e Inventario por REST y con RabbitMQ. Se cuidó que la recepción parcial o total usara una clave de idempotencia determinista para no duplicar entradas ante un fallo de red. |
| 16/11 | Steven | Claude | Microservicio de Inventario (Express y MySQL): bodegas, stock con bloqueo optimista (`version`), movimientos con `Idempotency-Key`, kardex con `UNION ALL`, devoluciones y sugerencias de reabastecimiento. | Alta | Se validó la lógica transaccional de saldos y la publicación de los 3 eventos en RabbitMQ, ajustando que la alerta salga solo cuando el saldo cruza el mínimo. |
| 19/11 | Steven | Claude | 15 pruebas de Locust de Inventario (stock, stock por bodega, kardex y registro concurrente de movimientos) evitando el cuello de botella del login. | Alta | Se cambió el script para iniciar sesión una sola vez (`@events.test_start`) y compartir el token. Así descubrimos deadlocks de MySQL (error 1213) en `POST /movimientos` con 100 y 300 usuarios, por el `INSERT IGNORE` previo al `UPDATE` sobre las mismas filas. |
| 21/11 | Sebastián | Antigravity y Gemini | Notificaciones y Reportes en MongoDB (alertas con reintentos de correo, preferencias, existencias, valorización, rotación e indicadores) y sus 15 pruebas en Locust. | Alta | Sin experiencia previa con MongoDB, revisamos cómo crear colecciones, índices únicos (`evento_id`, `usuario_id`, `movimiento_id`) y semillas al arrancar, y normalizamos el objeto `categoria` de los eventos para que las agregaciones del dashboard cuadraran con el contrato. |

**Reflexión de la fase.** La IA sirvió de contraste y aceleración para el diagrama, la coherencia entre modelos y contratos, la contenerización y los scripts de Locust. Detectamos límites: una llave primaria incompleta en stock, consultas de rotación que pedían datos no almacenados, nombres de columnas distintos entre el ER y las migraciones, y un diseño de Locust donde cada usuario virtual hacía login en cada prueba y saturaba los 150 procesos de Apache antes de medir los servicios de negocio.

## Fase 4. Cierre y sustentación final (24/11 al 12/12/2026)

Reconstruida desde git y desde el informe de la prueba final, como se explicó arriba.

| Fecha | Integrante | Herramienta | Tarea apoyada | Interv. | Resultado y aprendizaje |
| --- | --- | --- | --- | --- | --- |
| 06/12 | Sebastián | No registrada | Pruebas de rendimiento de Compras, Notificaciones y Reportes: ejecución y resultados (commit `7458c25`). | Por confirmar | 15 CSV versionados. El README de la carpeta se quedó marcando las pruebas como pendientes hasta la Entrega 4. |
| 10/12 | Steven | No registrada | Manifiestos de Kubernetes: namespace, ConfigMap y Secret, PVC, Deployments y Services por servicio, HPA de Inventario y scripts de despliegue (commit `b466121`, `Rama_Steven`). | Por confirmar | Despliegue completo en minikube, con Gateway por `NodePort` 30080 y solo ese servicio expuesto. |
| 11/12 | Felipe | Claude Code | Prueba de extremo a extremo en Compose y minikube: 104 solicitudes del recorrido funcional, Swagger, aislamiento de servicios, Locust breve y escalado del HPA. | Media | Confirmó 13 contenedores y 13 despliegues, 401 ante acceso directo y escalado de 1 a 5 réplicas. Encontró fallas reales que no habíamos visto: idempotencia que no llega por el Gateway, código de recuperación solo en el log y Swagger fijo en `localhost:8000`. |
| 11/12 | Felipe | Claude Code | Corregir el arranque en Kubernetes tras el primer intento fallido (commits `dddfe66`, `28d0d1d` y `c5595e8`): finales de línea LF en los scripts, más margen de arranque de MySQL y de las migraciones del Gateway. | Media | El primer despliegue agotó la espera por reinicios de MySQL (errores "Cannot create redo log files") y Bash falló por CRLF. Se verificó repitiendo el despliegue con volúmenes nuevos. |
| 11/12 | Felipe | Claude Code (agentes) | Documentación de la Entrega 4: resumen de los 45 CSV, arquitectura final, README y esta bitácora. | Media | Los números se calcularon desde los CSV. Cada afirmación sobre el estado de un RF viene del informe de prueba, no de lo que dice el código; el equipo debe revisarlos antes de entregar. |

## Reflexión final

**Para qué la usamos.** Casi toda la IA se concentró en tres tipos de trabajo: investigar y resumir fuentes (fase 1), producir borradores de diseño que luego revisábamos (fase 2) y generar código repetitivo y scripts (fase 3), además de ejecutar y documentar la prueba final (fase 4). Nos ahorró el trabajo de partir de una hoja en blanco: estructura del monorepo, CRUD, contratos OpenAPI, los `locustfile.py`, los Dockerfile y los manifiestos. Las decisiones de diseño (empresa, alcance, microservicios, devolver en movimientos, costo estándar, idempotencia, base propia por servicio) las tomamos nosotros, y en la mayoría de las filas la intervención humana fue Media o Alta.

**Qué estuvo mal y cómo lo detectamos.**

| Error de la IA o del proceso | Cómo lo detectamos |
| --- | --- |
| Precio de Odoo mal extraído (7,25 en vez de 31,10 USD) y una afirmación falsa sobre Alegra. | Verificar cada celda del comparativo contra las páginas oficiales en NotebookLM. |
| Llave primaria de stock incompleta (solo `producto_id`), datos de Reportes sin origen y un requerimiento citado que no existe. | Revisar cada tabla y contrato contra el enunciado y la Entrega 1. |
| Rotación que exigía un stock promedio que no se guardaba. | Intentar escribir la consulta contra el modelo real. |
| Locust con login en cada usuario virtual: medía bcrypt y no los servicios. | Los tiempos del login ahogaban todo lo demás; se cambió a un solo login compartido. |
| Deadlocks de MySQL en `POST /movimientos` bajo concurrencia, que ninguna revisión de código mostró. | Solo aparecieron al correr la prueba de 100 y 300 usuarios. |
| Código "completo" con fallas en el uso real: idempotencia perdida en el Gateway, código de recuperación solo en el log, Swagger fijo en `localhost:8000`. | La prueba de extremo a extremo con 104 solicitudes. Los tests y las revisiones previas no lo habían detectado. |
| Despliegue en Kubernetes que funcionaba en un equipo y no en otro (CRLF, tiempos de MySQL). | Repetir el despliegue con volúmenes nuevos. |

**Lo que nos dejó claro el proyecto.**

- Un resultado plausible de la IA no es una prueba. Los errores más costosos no se veían en el código sino al ejecutarlo; verificar significó ejecutar, medir y comparar contra el enunciado.
- La IA tiende a producir de más: tablas, colecciones y documentos que sobraban y hubo que recortar.
- Una parte de lo que reportamos en las bitácoras es lo que la IA afirmó y nosotros confirmamos de forma parcial. Para la fase 4 no llevamos el registro en el momento y tuvimos que reconstruirlo, y eso se nota en el nivel de detalle. Es una falla nuestra de proceso.
- Dos RF quedaron parciales (RF04 y RF08) y uno sin panel visual (RF14) aun con IA disponible: no sustituye el tiempo de revisión, y lo dejamos para la entrega final porque lo descubrimos tarde.

**Qué aprendió cada integrante.** Esto sale de lo que cada uno registró en las fases anteriores. Cada uno debe ajustarlo con sus palabras antes de la sustentación.

- **Felipe.** A contrastar el código generado contra el contrato y el modelo ER (códigos HTTP, validaciones), y a leer el costo real de una prueba de carga: el login con bcrypt y el límite de 150 conexiones de Apache dominaban lo que medíamos. En la última fase, que una prueba de extremo a extremo encuentra lo que la revisión no.
- **Steven.** Que la concurrencia se prueba y no se razona: los deadlocks de `POST /movimientos` solo aparecieron bajo 100 y 300 usuarios. A verificar la lógica transaccional (bloqueo optimista, alerta solo al cruzar el mínimo) y a llevar el diseño de Inventario a Kubernetes con HPA.
- **Sebastián.** A no confiar en un solo resumen de IA (el precio de Odoo) y a revisar el modelo de datos tabla por tabla, quitando lo que sobraba. Trabajó MongoDB por primera vez y tuvo que entender índices únicos, colecciones y agregaciones, no solo copiarlos.
