# Comparación antes y después de las optimizaciones

## 1. Login del Gateway

Repetimos el escenario de estrés de Felipe en Docker Compose sobre Debian/WSL. Locust 2.48.0 ejecutó `felipe/locustfile.py` con 300 usuarios, una llegada de 50 usuarios por segundo y 2 minutos de carga. Usamos el mismo equipo, puerto del Gateway y volúmenes en ambas corridas. Para el después, el primer inicio de sesión del administrador actualizó su hash antes de medir.

| Endpoint | Corrida | Usuarios lanzados | p50 | p95 | Fallos | req/s |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| `POST /api/auth/login` | Antes | 300 | 6.400 ms | 12.000 ms | 1.586/1.592 (99,62 %) | 13,34 |
| `POST /api/auth/login` | Después | 300 | 2.800 ms | 6.000 ms | 6.217/6.484 (95,88 %) | 53,88 |

La tabla toma la fila `POST /api/auth/login` de cada CSV. Locust registra aparte `login inicial`, que completaron con éxito 150 usuarios antes y los 300 después. Los fallos de la tabla corresponden a solicitudes que superaron los 2 segundos del RNF06. Dentro de ese límite terminaron 6 solicitudes antes y 267 después.

En una muestra bajo carga, el Gateway usó el 576 % de CPU y MySQL el 4,86 %. La mediana de 12 verificaciones aisladas en PHP pasó de 238,8 ms con bcrypt de coste 12 a 21,2 ms con Argon2id (7 MiB, 5 iteraciones y un hilo). Apache usaba `prefork` y retenía procesos mientras Locust mantenía conexiones abiertas entre solicitudes. Ahora limita la concurrencia a 24 procesos y cierra la conexión al terminar cada solicitud. [Parámetros de Argon2id de OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#argon2id)

El p95 bajó a la mitad y Locust completó cuatro veces más solicitudes por segundo. El escenario de estrés sigue por encima del objetivo de 2 segundos.

Para repetir la prueba desde la raíz con Compose publicado en `18080`, ejecute el mismo comando en ambas versiones y cambie el prefijo de salida en la segunda corrida.

```bash
locust -f pruebas-rendimiento/felipe/locustfile.py --host http://127.0.0.1:18080 \
  --headless --tags login -u 300 -r 50 -t 2m --csv /tmp/ferreandina-antes
```

## 2. Registro de movimientos en Inventario (deadlock)

Repetimos las 15 pruebas de Steven en Docker Compose sobre Ubuntu, con el Gateway en el puerto `8000`. Locust 2.47.0 ejecutó `steven/locustfile.py` con `./correr_todas.sh resultados-despues` y datos limpios (`docker compose down -v`). El antes son los CSV de `steven/resultados/`. La comparación completa sale con `python3 steven/comparar.py`.

| Endpoint | Corrida | Usuarios | p50 | p95 | Fallos | req/s |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| `POST /api/inventario/movimientos` | Antes | 20 | 38 ms | 52 ms | 1/574 (0,17 %) | 9,7 |
| `POST /api/inventario/movimientos` | Después | 20 | 39 ms | 50 ms | 0/565 (0 %) | 9,6 |
| `POST /api/inventario/movimientos` | Antes | 100 | 35 ms | 53 ms | 49/2.798 (1,75 %) | 47,4 |
| `POST /api/inventario/movimientos` | Después | 100 | 36 ms | 48 ms | 0/2.830 (0 %) | 47,9 |
| `POST /api/inventario/movimientos` | Antes | 300 | 35 ms | 57 ms | 427/8.827 (4,84 %) | 74,0 |
| `POST /api/inventario/movimientos` | Después | 300 | 37 ms | 2.200 ms | 845/15.673 (5,39 %) | 131,5 |

En la prueba de 300 usuarios, los fallos de antes eran 205 respuestas HTTP 500 y 222 solicitudes de más de 2 segundos. Después hubo 0 respuestas HTTP 500 y 845 solicitudes de más de 2 segundos.

Los HTTP 500 eran bloqueos mutuos de MySQL (error 1213). `Stock.aplicarCambio` hacía un `INSERT IGNORE`, que sobre una fila existente toma un bloqueo compartido, y luego un `UPDATE` que necesita subirlo a exclusivo. Dos transacciones sobre la misma fila (producto, bodega) quedaban esperándose y MySQL cancelaba una. `guardar()` solo reintentaba el conflicto de versión, así que el deadlock llegaba al cliente como error 500.

Ahora cada movimiento bloquea su fila con `INSERT ... ON DUPLICATE KEY UPDATE version = version`, que toma de una vez el bloqueo exclusivo, y lee el saldo con `SELECT ... FOR UPDATE`. Un traslado bloquea sus dos filas de menor a mayor bodega. Si igual ocurre un deadlock, `guardar()` reintenta hasta 5 veces con espera creciente. Las respuestas HTTP del endpoint no cambiaron. En una prueba directa contra el servicio con 300 movimientos simultáneos hubo 29 deadlocks antes y ninguno después, y cada saldo coincidió con la suma del kardex.

Con 20 y 100 usuarios la tasa de error bajó a 0 %. En la corrida de 300 usuarios no apareció ningún HTTP 500 ni ningún reintento por deadlock en el log de Inventario. Las 845 solicitudes lentas no vienen de la base: la espera más larga por un bloqueo en MySQL fue de 557 ms y el promedio de 34 ms. El log del Gateway muestra `server reached MaxRequestWorkers setting` justo cuando empiezan los fallos, y la prueba se congela en ráfagas de unos 10 segundos.

Las dos corridas de 300 usuarios no recibieron la misma carga. Entre una y otra se aplicó la optimización del login (sección 1), que dejó Apache con 24 procesos y sin conexiones persistentes. Con ese cambio, todas las pruebas de 300 usuarios de Inventario subieron de unas 74 a unas 146 solicitudes por segundo, también las consultas. La prueba de registro recibió 1,8 veces más solicitudes que antes y aun así no devolvió errores 500, así que su porcentaje de fallos no se compara directamente con el de antes. El escenario de estrés sigue por encima del objetivo de 2 segundos por el límite de procesos del Gateway.

Para repetir la corrida desde `pruebas-rendimiento/steven` con Compose en `8000`:

```bash
./correr_todas.sh resultados-despues
python3 comparar.py
```
