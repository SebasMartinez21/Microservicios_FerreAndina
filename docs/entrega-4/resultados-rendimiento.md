# Resultados de las pruebas de rendimiento

Resumen de las 45 pruebas de carga con [Locust](https://locust.io/) (15 por integrante) de la Entrega 4. Los datos salen de la fila de cada endpoint en los `NN_stats.csv` de `pruebas-rendimiento/*/resultados`; no se incluyó la fila `login inicial` ni la de `Aggregated`, que mezcla el login único del arranque.

## Cómo se midió

- **Escenarios:** carga normal = 20 usuarios (5/s, 1 min), carga pico = 100 usuarios (20/s, 1 min) y estrés = 300 usuarios (50/s, 2 min).
- Todas las peticiones pasan por el API Gateway (RNF09). Las pruebas de Sebastián y Steven inician sesión una sola vez y comparten el token; las pruebas 01 a 03 de Felipe sí miden el login.
- Locust marca como fallo una respuesta con código inesperado **o que tarda más de 2 s**. Por eso un fallo puede ser lento y no necesariamente un error HTTP.
- **Criterio RNF06:** en el documento de requerimientos es "al menos el 95 % de las consultas de stock y catálogo responden en menos de 2 s con 40 usuarios concurrentes". Ese punto cae entre nuestra carga normal (20) y la pico (100). En la última columna, "Sí" significa p95 < 2 s y menos de 1 % de fallos; "p95 sí, errores no" significa p95 < 2 s pero con 1 % o más de fallos.
- Las tablas por integrante son la corrida original, **antes** de las optimizaciones del Gateway (login con bcrypt y Apache sin límite de procesos). Lo que cambió después se resume en la última sección.
- Se corrió en Docker Compose, en una sola máquina que también ejecutaba Locust, así que las cifras sirven para comparar entre pruebas y no como capacidad de un despliegue real.

### Felipe Giraldo (API Gateway y Catálogo)

Resultados en [`pruebas-rendimiento/felipe/resultados`](../../pruebas-rendimiento/felipe/resultados) y descripción de las pruebas en el [README](../../pruebas-rendimiento/felipe/README.md).

| # | Endpoint | Escenario | Usuarios | Peticiones | p50 | p95 | Fallos | req/s | RNF06 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 01 | POST /api/auth/login | Carga normal | 20 | 510 | 230 ms | 300 ms | 0 (0,0 %) | 8.6 | Sí |
| 02 | POST /api/auth/login | Carga pico | 100 | 1203 | 2,4 s | 3,6 s | 864 (71,8 %) | 20.2 | No |
| 03 | POST /api/auth/login | Estrés | 300 | 1973 | 5,8 s | 11,0 s | 1964 (99,5 %) | 16.6 | No |
| 04 | GET /api/auth/perfil | Carga normal | 20 | 570 | 16 ms | 31 ms | 0 (0,0 %) | 9.8 | Sí |
| 05 | GET /api/auth/perfil | Carga pico | 100 | 2812 | 16 ms | 33 ms | 0 (0,0 %) | 47.4 | Sí |
| 06 | GET /api/auth/perfil | Estrés | 300 | 8431 | 17 ms | 54 ms | 0 (0,0 %) | 71.0 | Sí |
| 07 | GET /api/usuarios | Carga normal | 20 | 563 | 25 ms | 59 ms | 0 (0,0 %) | 9.6 | Sí |
| 08 | GET /api/usuarios | Carga pico | 100 | 2793 | 22 ms | 52 ms | 0 (0,0 %) | 46.9 | Sí |
| 09 | GET /api/usuarios | Estrés | 300 | 8354 | 26 ms | 96 ms | 0 (0,0 %) | 70.3 | Sí |
| 10 | GET /api/catalogo/productos | Carga normal | 20 | 573 | 21 ms | 44 ms | 0 (0,0 %) | 9.7 | Sí |
| 11 | GET /api/catalogo/productos | Carga pico | 100 | 2762 | 21 ms | 68 ms | 0 (0,0 %) | 46.6 | Sí |
| 12 | GET /api/catalogo/productos | Estrés | 300 | 8347 | 29 ms | 150 ms | 0 (0,0 %) | 70.3 | Sí |
| 13 | GET /api/catalogo/productos sin token | Carga normal | 20 | 593 | 9 ms | 17 ms | 0 (0,0 %) | 10.0 | Sí |
| 14 | GET /api/catalogo/productos sin token | Carga pico | 100 | 2814 | 10 ms | 25 ms | 0 (0,0 %) | 47.5 | Sí |
| 15 | GET /api/catalogo/productos sin token | Estrés | 300 | 8508 | 9 ms | 22 ms | 0 (0,0 %) | 71.6 | Sí |

### Steven López (Inventario)

Resultados en [`pruebas-rendimiento/steven/resultados`](../../pruebas-rendimiento/steven/resultados) y descripción de las pruebas en el [README](../../pruebas-rendimiento/steven/README.md).

| # | Endpoint | Escenario | Usuarios | Peticiones | p50 | p95 | Fallos | req/s | RNF06 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 01 | GET /api/inventario/stock/{productoId} | Carga normal | 20 | 556 | 24 ms | 34 ms | 0 (0,0 %) | 9.4 | Sí |
| 02 | GET /api/inventario/stock/{productoId} | Carga pico | 100 | 2735 | 21 ms | 29 ms | 68 (2,5 %) | 46.3 | p95 sí, errores no |
| 03 | GET /api/inventario/stock/{productoId} | Estrés | 300 | 8763 | 21 ms | 24 ms | 39 (0,4 %) | 73.5 | Sí |
| 04 | GET /api/inventario/bodegas/{bodegaId}/stock | Carga normal | 20 | 579 | 25 ms | 32 ms | 0 (0,0 %) | 9.8 | Sí |
| 05 | GET /api/inventario/bodegas/{bodegaId}/stock | Carga pico | 100 | 2841 | 22 ms | 27 ms | 12 (0,4 %) | 48.1 | Sí |
| 06 | GET /api/inventario/bodegas/{bodegaId}/stock | Estrés | 300 | 8732 | 22 ms | 26 ms | 39 (0,4 %) | 73.3 | Sí |
| 07 | GET /api/inventario/kardex | Carga normal | 20 | 572 | 25 ms | 31 ms | 0 (0,0 %) | 9.7 | Sí |
| 08 | GET /api/inventario/kardex | Carga pico | 100 | 2854 | 23 ms | 29 ms | 12 (0,4 %) | 48.3 | Sí |
| 09 | GET /api/inventario/kardex | Estrés | 300 | 8709 | 22 ms | 25 ms | 39 (0,4 %) | 73.1 | Sí |
| 10 | GET /api/inventario/movimientos | Carga normal | 20 | 591 | 25 ms | 32 ms | 0 (0,0 %) | 10.0 | Sí |
| 11 | GET /api/inventario/movimientos | Carga pico | 100 | 2849 | 22 ms | 28 ms | 12 (0,4 %) | 48.2 | Sí |
| 12 | GET /api/inventario/movimientos | Estrés | 300 | 8684 | 22 ms | 25 ms | 39 (0,4 %) | 72.9 | Sí |
| 13 | POST /api/inventario/movimientos | Carga normal | 20 | 574 | 38 ms | 52 ms | 1 (0,2 %) | 9.7 | Sí |
| 14 | POST /api/inventario/movimientos | Carga pico | 100 | 2798 | 35 ms | 53 ms | 49 (1,8 %) | 47.4 | p95 sí, errores no |
| 15 | POST /api/inventario/movimientos | Estrés | 300 | 8827 | 35 ms | 57 ms | 427 (4,8 %) | 74.0 | p95 sí, errores no |

### Sebastián Martínez (Compras, Notificaciones y Reportes)

Resultados en [`pruebas-rendimiento/sebas/resultados`](../../pruebas-rendimiento/sebas/resultados) y descripción de las pruebas en el [README](../../pruebas-rendimiento/sebas/README.md).

| # | Endpoint | Escenario | Usuarios | Peticiones | p50 | p95 | Fallos | req/s | RNF06 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 01 | GET /api/compras/proveedores | Carga normal | 20 | 588 | 19 ms | 30 ms | 0 (0,0 %) | 9.8 | Sí |
| 02 | GET /api/compras/proveedores | Carga pico | 100 | 2811 | 16 ms | 24 ms | 67 (2,4 %) | 47.0 | p95 sí, errores no |
| 03 | GET /api/compras/proveedores | Estrés | 300 | 8823 | 14 ms | 20 ms | 38 (0,4 %) | 73.6 | Sí |
| 04 | GET /api/compras/ordenes-compra | Carga normal | 20 | 586 | 19 ms | 26 ms | 0 (0,0 %) | 9.8 | Sí |
| 05 | GET /api/compras/ordenes-compra | Carga pico | 100 | 2879 | 16 ms | 23 ms | 11 (0,4 %) | 48.2 | Sí |
| 06 | GET /api/compras/ordenes-compra | Estrés | 300 | 8808 | 14 ms | 20 ms | 39 (0,4 %) | 73.5 | Sí |
| 07 | GET /api/notificaciones/alertas | Carga normal | 20 | 589 | 21 ms | 28 ms | 0 (0,0 %) | 9.9 | Sí |
| 08 | GET /api/notificaciones/alertas | Carga pico | 100 | 2853 | 18 ms | 26 ms | 11 (0,4 %) | 47.7 | Sí |
| 09 | GET /api/notificaciones/alertas | Estrés | 300 | 8787 | 15 ms | 21 ms | 39 (0,4 %) | 73.3 | Sí |
| 10 | GET /api/reportes/indicadores | Carga normal | 20 | 582 | 25 ms | 31 ms | 0 (0,0 %) | 9.7 | Sí |
| 11 | GET /api/reportes/indicadores | Carga pico | 100 | 2889 | 19 ms | 27 ms | 11 (0,4 %) | 48.3 | Sí |
| 12 | GET /api/reportes/indicadores | Estrés | 300 | 8840 | 15 ms | 22 ms | 39 (0,4 %) | 73.7 | Sí |
| 13 | POST /api/compras/ordenes-compra | Carga normal | 20 | 591 | 27 ms | 40 ms | 0 (0,0 %) | 9.9 | Sí |
| 14 | POST /api/compras/ordenes-compra | Carga pico | 100 | 2892 | 22 ms | 36 ms | 11 (0,4 %) | 48.3 | Sí |
| 15 | POST /api/compras/ordenes-compra | Estrés | 300 | 8723 | 19 ms | 38 ms | 41 (0,5 %) | 72.7 | Sí |

## Qué cumple y qué no

- **p95 < 2 s:** 43 de 45 pruebas. Las únicas que lo incumplen son el login de Felipe en carga pico (3,6 s) y en estrés (11 s).
- **p95 < 2 s y menos de 1 % de fallos:** 39 de 45 pruebas.
- **Carga normal (20 usuarios):** las 15 pruebas de cada integrante pasan, con una sola excepción menor (Steven 13, 1 fallo de 574).
- **Carga pico y estrés en consultas (GET):** el p95 queda entre 20 y 150 ms, muy por debajo de 2 s. Se cumple RNF06 con margen incluso a 100 y 300 usuarios.
- **Login (Felipe 02 y 03):** no cumple. 864 de 1.203 peticiones fallaron en pico y 1.964 de 1.973 en estrés.
- **Registro de movimientos (Steven 15):** el p95 es de 57 ms, pero hubo 427 fallos de 8.827 (4,8 %) y una petición tardó 59 s.

## Análisis

1. **El cuello de botella es el login, no los microservicios.** `bcrypt` (coste 12) consume mucha CPU y el Gateway corría sobre Apache con 150 procesos (`MaxRequestWorkers`). Con 100 usuarios iniciando sesión a la vez las peticiones hacen cola y superan los 2 s; con 300 casi todas fallan. Las demás rutas del Gateway (perfil, usuarios, productos, sin token) mantienen p95 por debajo de 150 ms incluso en estrés, así que el proxy en sí no es el problema.
2. **Los fallos de Steven y Sebastián en consultas son un efecto del arranque.** En pico son 11 o 12 fallos (68 en la primera prueba de Steven, que corrió con todo frío) y en estrés entre 38 y 41, con p95 de 20 a 30 ms y un máximo entre 3 y 6 s. Steven comprobó que todos son respuestas de más de 2 s y ocurren en los primeros 15 s, mientras Locust sube los usuarios; después no hay ni un error más. La causa más probable es Apache (`mpm_prefork`), que crea procesos de a poco y hace esperar a las primeras peticiones. Se repite igual en MySQL y MongoDB, así que no es de ningún endpoint. No lo confirmamos con una prueba aparte.
3. **El límite de 150 conexiones del Gateway aplana el estrés.** Con 300 usuarios y 0,5 peticiones por segundo cada uno deberían salir unas 150 req/s, pero ninguna prueba pasa de unas 74. El log del Gateway muestra `server reached MaxRequestWorkers setting`: en la práctica el estrés mide unos 150 usuarios simultáneos y no 300.
4. **POST /api/inventario/movimientos es la operación frágil.** Con 100 y 300 usuarios hay 49 y 427 fallos. De los 427 de estrés, 205 son HTTP 500 por deadlocks de MySQL (error 1213, el `INSERT IGNORE` deja un bloqueo compartido y luego dos `UPDATE` chocan en la misma fila de stock) y 222 son respuestas de más de 2 s; la cola larga llega a 59 s. La prueba usa solo 4 productos y 3 bodegas (12 filas de stock), mucho más concentrado que el uso real. Además `guardar()` solo reintenta los conflictos de versión, no los deadlocks.
5. **Compras (crear órdenes) sí escala.** El POST `/api/compras/ordenes-compra`, que además llama a Catálogo por REST, tuvo p95 de 38 ms en estrés y la misma tasa de fallos de las consultas (41 de 8.723).
6. **El rendimiento de MongoDB y MySQL en consultas es parecido.** Alertas e indicadores (MongoDB, con agregaciones) tienen p95 de 21 a 31 ms, similar a proveedores y órdenes (MySQL). Con los volúmenes de datos de prueba no hay diferencia apreciable.
7. **Límites de lo que medimos.** Los datos iniciales son pequeños (el dataset de arranque, no las 3.800 referencias del caso) y todo corrió en una máquina. En Kubernetes solo hicimos corridas cortas: 2 usuarios sin fallos en la primera prueba y, después, 100 usuarios de kardex a través de `kubectl port-forward` (8.425 solicitudes, 8 fallos, 324 ms de promedio) para ejercitar el HPA, no para medir capacidad. Que el p95 sea tan bajo no garantiza el mismo comportamiento con las 3.800 referencias del caso de estudio.

## Antes y después de la optimización

La optimización aplicada fue en el login: Argon2id (7 MiB, 5 iteraciones) en lugar de bcrypt de coste 12, y Apache con `MaxRequestWorkers 24` y `KeepAlive Off`. Los hashes bcrypt existentes se actualizan solos en el siguiente inicio de sesión. El detalle y el comando para repetirla están en [`pruebas-rendimiento/comparacion-antes-despues.md`](../../pruebas-rendimiento/comparacion-antes-despues.md). Mismo escenario de estrés de Felipe (300 usuarios, 50/s, 2 min), mismo equipo:

| Endpoint | Corrida | p50 | p95 | Fallos | req/s |
| --- | --- | ---: | ---: | ---: | ---: |
| `POST /api/auth/login` | Antes | 6,4 s | 12,0 s | 1.586/1.592 (99,6 %) | 13,3 |
| `POST /api/auth/login` | Después | 2,8 s | 6,0 s | 6.217/6.484 (95,9 %) | 53,9 |

**El login con 300 usuarios sigue sin cumplir RNF06.** El p95 bajó a la mitad y se completan cuatro veces más solicitudes por segundo, pero 95,9 % de las solicitudes superan los 2 s (apenas 267 de 6.484 terminaron dentro del límite). No repetimos el escenario de 100 usuarios (Felipe 02), que sigue siendo la corrida original: p95 de 3,6 s y 71,8 % de fallos. La verificación de una contraseña pasó de 238,8 ms a 21,2 ms (mediana de 12 en PHP), así que el cuello restante es la cola de solicitudes en un solo Gateway con 24 procesos.

**Verificación posterior a las correcciones** (Docker Compose, 3 usuarios, 30 s por prueba): Felipe (`productos`) 47 solicitudes y 0 fallos, Steven (`stock`) 45 y 0, Sebastián (`proveedores`) 43 y 0. Es una prueba de humo del funcionamiento, no una medición de capacidad.
