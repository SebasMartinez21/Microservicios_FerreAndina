# Pruebas de rendimiento: Steven López (Inventario)

Son 15 pruebas con [Locust](https://locust.io/): cinco endpoints de Inventario, cada uno en tres escenarios.
Todas pasan por el API Gateway, como cualquier cliente real (RNF09). Miden las consultas de stock y kardex
y el registro de movimientos, que además llama a Catálogo por REST y publica un evento en RabbitMQ.

**Métricas:** tiempo de respuesta (promedio y percentil 95), peticiones por segundo y tasa de error.
Una petición cuenta como error si no devuelve el código esperado o si tarda más de 2 s (RNF06).

**Escenarios:** los mismos casos de las pruebas, para poder compararlas.
Carga normal = 20 usuarios (los 15 internos con margen). Carga pico = 100. Estrés = 300.

**Nota:** aquí se inicia sesión una sola vez al empezar y todos los usuarios
simulados comparten el token. Si cada usuario iniciara sesión, en estrés fallaría el login del gateway
(ya medido) y no se sabría cuánto aguanta Inventario.

## Cómo correrlas

1. Levantar el sistema con datos limpios (en `app/`):
   ```
   docker compose down -v
   docker compose up --build -d
   ```
2. Si existe la cola `prueba.q` de RabbitMQ, borrarla: las pruebas 13 a 15 publican miles de eventos.
3. Instalar Locust en un entorno virtual. En Ubuntu 24.04, `pip install` fuera de un entorno virtual
   falla con `externally-managed-environment`:
   ```
   sudo apt install python3-venv   # solo la primera vez
   python3 -m venv .venv
   source .venv/bin/activate
   pip install -r requirements.txt
   ```
4. Correr las pruebas en orden (unos 20 minutos):
   ```
   ./correr_todas.sh
   ```
   O una sola, con el comando de la tabla. Cada prueba deja sus CSV en `resultados/`.
5. Ver los resultados listos para pegar en la tabla: `python3 resumen.py`

Para guardar otra corrida sin pisar `resultados/`, se le pasa la carpeta de salida al script:
`./correr_todas.sh resultados-despues`. Después, `python3 comparar.py` muestra cada prueba antes y después
(lee `resultados/` y `resultados-despues/`).

Las pruebas 13 a 15 registran entradas de 1 unidad, así que suben el stock y alargan el kardex.
Por eso van de últimas. Para repetir las demás con los mismos datos, volver al paso 1.

En el repositorio solo se guardan los archivos `NN_stats.csv` (de `resultados/` y de `resultados-despues/`). Los demás CSV que genera Locust
(`_failures`, `_exceptions` y `_stats_history`)
se ignoran.

## Pruebas

La columna Resultado muestra el tiempo promedio, el percentil 95, las peticiones por segundo y la tasa de error.
Esos valores se leen de `resultados/NN_stats.csv`, en la fila `Aggregated`.

| # | Endpoint | Escenario | Usuarios | Llegada | Duración | Comando | Resultado |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 01 | GET /api/inventario/stock/{productoId} | Carga normal | 20 | 5/s | 1m | `locust -f locustfile.py --host http://localhost:8000 --headless --tags stock -u 20 -r 5 -t 1m --csv resultados/01` | 31 ms / 34 ms / 9.4 req/s / 0.0% |
| 02 | GET /api/inventario/stock/{productoId} | Carga pico | 100 | 20/s | 1m | `locust -f locustfile.py --host http://localhost:8000 --headless --tags stock -u 100 -r 20 -t 1m --csv resultados/02` | 109 ms / 29 ms / 46.3 req/s / 2.5% |
| 03 | GET /api/inventario/stock/{productoId} | Estrés | 300 | 50/s | 2m | `locust -f locustfile.py --host http://localhost:8000 --headless --tags stock -u 300 -r 50 -t 2m --csv resultados/03` | 42 ms / 24 ms / 73.5 req/s / 0.4% |
| 04 | GET /api/inventario/bodegas/{bodegaId}/stock | Carga normal | 20 | 5/s | 1m | `locust -f locustfile.py --host http://localhost:8000 --headless --tags stock-bodega -u 20 -r 5 -t 1m --csv resultados/04` | 26 ms / 32 ms / 9.8 req/s / 0.0% |
| 05 | GET /api/inventario/bodegas/{bodegaId}/stock | Carga pico | 100 | 20/s | 1m | `locust -f locustfile.py --host http://localhost:8000 --headless --tags stock-bodega -u 100 -r 20 -t 1m --csv resultados/05` | 40 ms / 27 ms / 48.1 req/s / 0.4% |
| 06 | GET /api/inventario/bodegas/{bodegaId}/stock | Estrés | 300 | 50/s | 2m | `locust -f locustfile.py --host http://localhost:8000 --headless --tags stock-bodega -u 300 -r 50 -t 2m --csv resultados/06` | 44 ms / 26 ms / 73.3 req/s / 0.4% |
| 07 | GET /api/inventario/kardex | Carga normal | 20 | 5/s | 1m | `locust -f locustfile.py --host http://localhost:8000 --headless --tags kardex -u 20 -r 5 -t 1m --csv resultados/07` | 26 ms / 31 ms / 9.7 req/s / 0.0% |
| 08 | GET /api/inventario/kardex | Carga pico | 100 | 20/s | 1m | `locust -f locustfile.py --host http://localhost:8000 --headless --tags kardex -u 100 -r 20 -t 1m --csv resultados/08` | 40 ms / 29 ms / 48.3 req/s / 0.4% |
| 09 | GET /api/inventario/kardex | Estrés | 300 | 50/s | 2m | `locust -f locustfile.py --host http://localhost:8000 --headless --tags kardex -u 300 -r 50 -t 2m --csv resultados/09` | 44 ms / 25 ms / 73.1 req/s / 0.4% |
| 10 | GET /api/inventario/movimientos | Carga normal | 20 | 5/s | 1m | `locust -f locustfile.py --host http://localhost:8000 --headless --tags movimientos -u 20 -r 5 -t 1m --csv resultados/10` | 26 ms / 32 ms / 10.0 req/s / 0.0% |
| 11 | GET /api/inventario/movimientos | Carga pico | 100 | 20/s | 1m | `locust -f locustfile.py --host http://localhost:8000 --headless --tags movimientos -u 100 -r 20 -t 1m --csv resultados/11` | 39 ms / 28 ms / 48.2 req/s / 0.4% |
| 12 | GET /api/inventario/movimientos | Estrés | 300 | 50/s | 2m | `locust -f locustfile.py --host http://localhost:8000 --headless --tags movimientos -u 300 -r 50 -t 2m --csv resultados/12` | 43 ms / 25 ms / 72.9 req/s / 0.4% |
| 13 | POST /api/inventario/movimientos | Carga normal | 20 | 5/s | 1m | `locust -f locustfile.py --host http://localhost:8000 --headless --tags registrar -u 20 -r 5 -t 1m --csv resultados/13` | 43 ms / 52 ms / 9.7 req/s / 0.2% |
| 14 | POST /api/inventario/movimientos | Carga pico | 100 | 20/s | 1m | `locust -f locustfile.py --host http://localhost:8000 --headless --tags registrar -u 100 -r 20 -t 1m --csv resultados/14` | 53 ms / 53 ms / 47.4 req/s / 1.8% |
| 15 | POST /api/inventario/movimientos | Estrés | 300 | 50/s | 2m | `locust -f locustfile.py --host http://localhost:8000 --headless --tags registrar -u 300 -r 50 -t 2m --csv resultados/15` | 1194 ms / 57 ms / 74.0 req/s / 4.8% |


### Resumen

- **Las consultas de Inventario cumplen RNF06 en los tres escenarios.** En stock, stock por bodega, kardex y
  movimientos, la mediana se mantiene entre 21 y 25 ms y el percentil 95 no pasa de 34 ms, aun con 300 usuarios.
  Con carga normal (pruebas 01, 04, 07 y 10) no hubo ningún error.
- **El registro de movimientos (POST) es el único endpoint que falla por Inventario.** Con carga normal
  responde en 43 ms en promedio, pero con 100 y 300 usuarios devuelve errores HTTP 500 por bloqueos mutuos
  en MySQL. En estrés la tasa de error llega a 4.8%.
- **En estrés el límite lo pone el gateway, no Inventario.** Las pruebas con 300 usuarios no pasan de unas
  74 peticiones por segundo, lo mismo que 150 usuarios.

### Picos al inicio de las pruebas de carga pico y estrés

Todos los errores de las consultas (pruebas 02, 03, 05, 06, 08, 09, 11 y 12) son respuestas de más de 2 s,
y todos ocurren en los primeros 15 segundos, mientras Locust sube los usuarios. Después no hay ni un error más.
Los números son casi idénticos en los cuatro endpoints: 12 errores en las pruebas de 100 usuarios
(68 en la 02, por ser la primera) y 39 en las de 300. Por eso el problema no es de ningún endpoint en particular.

La causa más probable es el gateway. Apache (`mpm_prefork`) empieza con pocos procesos y crea los demás
de a poco. Mientras llegan los usuarios nuevos, algunas peticiones esperan de 3 a 5 s un proceso libre.
Esto también explica que en las pruebas 02, 03 y 15 el promedio sea mayor que el percentil 95: unas pocas
peticiones muy lentas suben el promedio, pero el 95% de las peticiones responde en menos de 35 ms.

### Límite de 150 usuarios en estrés

Cada usuario simulado espera entre 1 y 3 s entre peticiones, así que hace unas 0.5 peticiones por segundo.
Con 20 y 100 usuarios se obtienen unas 10 y 48 req/s, lo esperado. Con 300 usuarios deberían ser unas 150 req/s,
pero ninguna prueba de estrés pasa de 74 req/s.

En pruebas anteriores se encontró el mismo límite: Apache atiende máximo 150 conexiones a la vez (`MaxRequestWorkers`).
El log del gateway lo confirma (`server reached MaxRequestWorkers setting`). Los usuarios que no consiguen
conexión esperan en cola. Así que las pruebas de estrés miden en realidad unos 150 usuarios simultáneos
contra Inventario, y no 300.

### Errores del registro de movimientos (pruebas 13 a 15)

| Prueba | Usuarios | HTTP 500 | Más de 2 s | Tasa de error |
| --- | --- | --- | --- | --- |
| 13 | 20 | 1 | 0 | 0.2% |
| 14 | 100 | 39 | 10 | 1.8% |
| 15 | 300 | 205 | 222 | 4.8% |

**Los HTTP 500 son bloqueos mutuos (deadlocks) de MySQL.** El log de Inventario muestra
`Deadlock found when trying to get lock; try restarting transaction` (error 1213) en el `UPDATE` de
`Stock.aplicarCambio` ([stock.js](../../app/inventario/src/modelos/stock.js)). La prueba solo usa 4 productos
y 3 bodegas, así que hay apenas 12 filas de stock y muchas transacciones chocan en la misma fila.
Dentro de la transacción, el `INSERT IGNORE` deja un bloqueo compartido sobre la fila. Cuando dos
transacciones lo tienen y ambas intentan el `UPDATE`, MySQL cancela una de ellas.

`guardar()` ([movimientos.js](../../app/inventario/src/servicios/movimientos.js)) solo reintenta cuando el
bloqueo optimista detecta otra versión (`conflictoVersion`). El deadlock no se reintenta y llega al cliente
como HTTP 500. En el log no aparece ningún conflicto de versión, así que en la práctica el reintento nunca se usa.

**Los tiempos de más de 2 s solo crecen en estrés.** En la prueba 15 el percentil 95 sigue en 57 ms y la
mediana en 35 ms, pero el 1% más lento tarda entre 59 y 97 s. El tiempo máximo crece casi un segundo por
cada segundo de prueba, así que algunas peticiones quedaron en cola desde el inicio hasta casi el final.
Esto coincide con el límite de 150 conexiones del gateway. Con este endpoint la cola pesa más porque cada
petición ocupa la conexión más tiempo: llama a Catálogo, hace la transacción y publica en RabbitMQ.
El pool de MySQL de Inventario usa el valor por defecto de `mysql2` (10 conexiones), que también puede
sumar espera. Con estos datos no se puede separar cuánto aporta cada uno.

## Optimización: deadlock en el registro de movimientos

La tabla de arriba es la corrida **antes** del arreglo. Después se corrigieron los deadlocks de `POST /movimientos`
y se repitieron las 15 pruebas con `./correr_todas.sh resultados-despues`.

### Qué se cambió

- **Bloqueo pesimista en vez de optimista** ([stock.js](../../app/inventario/src/modelos/stock.js)). La nueva
  función `Stock.bloquear()` hace `INSERT ... ON DUPLICATE KEY UPDATE version = version`, que crea la fila si no
  existe y, si existe, toma de una vez el bloqueo **exclusivo**. Luego lee el saldo con `SELECT ... FOR UPDATE`.
  Así, dos movimientos sobre la misma fila ya no comparten un bloqueo que después no pueden subir: el segundo
  espera a que el primero haga commit. El `UPDATE` ya no compara `version`, porque con la fila bloqueada nadie
  puede cambiarla en medio.
- **Traslados en orden** ([movimientos.js](../../app/inventario/src/servicios/movimientos.js)). Un `TRASLADO`
  bloquea sus dos filas de menor a mayor `bodegaId`, para que un traslado A→B y otro B→A no se esperen entre sí.
- **Reintento del deadlock.** Si MySQL igual corta la transacción con `ER_LOCK_DEADLOCK` (1213), `guardar()` la
  repite hasta 5 veces, esperando un poco más en cada intento y con algo de azar.
- **Idempotency-Key repetida.** Cuando dos peticiones con la misma clave chocan, el movimiento ganador se busca
  después de soltar la conexión. Si se busca antes, con 10 o más peticiones con la misma clave se agota el pool
  de `mysql2` y el servicio se cuelga.

Las respuestas HTTP no cambiaron (201, 200 con clave repetida, 409 `STOCK_INSUFICIENTE` y 409 `CONFLICTO_CONCURRENCIA`).
También se verificó con 300 movimientos simultáneos llamando directo al servicio: antes daba 29 deadlocks y
después ninguno, y cada saldo de `stock` coincide con la suma del kardex.

### Resultados antes y después (`python3 comparar.py`)

Solo las pruebas del registro de movimientos; las consultas (01 a 12) no cambiaron de comportamiento y quedaron
con 0% de error.

| # | Usuarios | Corrida | p50 | p95 | Fallos / peticiones | req/s |
| --- | --- | --- | --- | --- | --- | --- |
| 13 | 20 | Antes | 38 ms | 52 ms | 1 / 574 (0.2%) | 9.7 |
| 13 | 20 | Después | 39 ms | 50 ms | 0 / 565 (0.0%) | 9.6 |
| 14 | 100 | Antes | 35 ms | 53 ms | 49 / 2798 (1.8%) | 47.4 |
| 14 | 100 | Después | 36 ms | 48 ms | 0 / 2830 (0.0%) | 47.9 |
| 15 | 300 | Antes | 35 ms | 57 ms | 427 / 8827 (4.8%) | 74.0 |
| 15 | 300 | Después | 37 ms | 2200 ms | 845 / 15673 (5.4%) | 131.5 |

| Prueba 15 | HTTP 500 | Más de 2 s |
| --- | --- | --- |
| Antes | 205 | 222 |
| Después | **0** | 845 |

- **Los deadlocks desaparecieron.** No hubo ningún HTTP 500 en las tres pruebas, y en el log de Inventario no
  aparece ni un reintento por deadlock. Con 20 y 100 usuarios la tasa de error bajó a 0%.
- **En estrés los fallos que quedan son del gateway.** Los 845 fallos de la prueba 15 son todos respuestas de más
  de 2 s. En MySQL de Inventario la espera más larga por un bloqueo fue de 557 ms (34 ms en promedio), así que no
  explican respuestas de 3 a 4 s. El log del gateway vuelve a mostrar `server reached MaxRequestWorkers setting`
  justo cuando empiezan los fallos, y la prueba se congela en ráfagas de unos 10 s.
- **La carga en estrés no fue la misma.** En la corrida después, las pruebas de 300 usuarios llegaron a unas
  146 req/s (lo esperado para 300 usuarios), contra 74 req/s en la de antes. Pasa también en las consultas, que el
  arreglo no toca: entre las dos corridas se optimizó el login del gateway, que dejó Apache con 24 procesos y
  sin conexiones persistentes (ver [comparacion-antes-despues.md](../comparacion-antes-despues.md)). La prueba 15 recibió 1.8 veces más
  peticiones que antes y aun así no dio ningún HTTP 500; por eso su porcentaje no se puede comparar directamente.
- El siguiente límite es `MaxRequestWorkers` de Apache en el gateway, que queda fuera de Inventario.
