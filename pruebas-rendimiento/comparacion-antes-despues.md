# Comparación del login antes y después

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
