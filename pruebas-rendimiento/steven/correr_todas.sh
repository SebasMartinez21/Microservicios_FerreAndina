#!/bin/bash
# Corre las 15 pruebas en orden. Tarda unos 20 minutos.
# Sin "set -e": Locust termina con error si hubo fallos, y la siguiente prueba debe correr igual
# Carpeta de salida opcional, para guardar otra corrida sin pisar la anterior:
#   ./correr_todas.sh resultados-despues
# Sin argumento guarda en resultados/, como siempre
DESTINO="${1:-resultados}"
cd "$(dirname "$0")"
mkdir -p "$DESTINO"

echo "Prueba 01 de 15"
locust -f locustfile.py --host http://localhost:8000 --headless --tags stock -u 20 -r 5 -t 1m --csv "$DESTINO"/01

echo "Prueba 02 de 15"
locust -f locustfile.py --host http://localhost:8000 --headless --tags stock -u 100 -r 20 -t 1m --csv "$DESTINO"/02

echo "Prueba 03 de 15"
locust -f locustfile.py --host http://localhost:8000 --headless --tags stock -u 300 -r 50 -t 2m --csv "$DESTINO"/03

echo "Prueba 04 de 15"
locust -f locustfile.py --host http://localhost:8000 --headless --tags stock-bodega -u 20 -r 5 -t 1m --csv "$DESTINO"/04

echo "Prueba 05 de 15"
locust -f locustfile.py --host http://localhost:8000 --headless --tags stock-bodega -u 100 -r 20 -t 1m --csv "$DESTINO"/05

echo "Prueba 06 de 15"
locust -f locustfile.py --host http://localhost:8000 --headless --tags stock-bodega -u 300 -r 50 -t 2m --csv "$DESTINO"/06

echo "Prueba 07 de 15"
locust -f locustfile.py --host http://localhost:8000 --headless --tags kardex -u 20 -r 5 -t 1m --csv "$DESTINO"/07

echo "Prueba 08 de 15"
locust -f locustfile.py --host http://localhost:8000 --headless --tags kardex -u 100 -r 20 -t 1m --csv "$DESTINO"/08

echo "Prueba 09 de 15"
locust -f locustfile.py --host http://localhost:8000 --headless --tags kardex -u 300 -r 50 -t 2m --csv "$DESTINO"/09

echo "Prueba 10 de 15"
locust -f locustfile.py --host http://localhost:8000 --headless --tags movimientos -u 20 -r 5 -t 1m --csv "$DESTINO"/10

echo "Prueba 11 de 15"
locust -f locustfile.py --host http://localhost:8000 --headless --tags movimientos -u 100 -r 20 -t 1m --csv "$DESTINO"/11

echo "Prueba 12 de 15"
locust -f locustfile.py --host http://localhost:8000 --headless --tags movimientos -u 300 -r 50 -t 2m --csv "$DESTINO"/12

echo "Prueba 13 de 15"
locust -f locustfile.py --host http://localhost:8000 --headless --tags registrar -u 20 -r 5 -t 1m --csv "$DESTINO"/13

echo "Prueba 14 de 15"
locust -f locustfile.py --host http://localhost:8000 --headless --tags registrar -u 100 -r 20 -t 1m --csv "$DESTINO"/14

echo "Prueba 15 de 15"
locust -f locustfile.py --host http://localhost:8000 --headless --tags registrar -u 300 -r 50 -t 2m --csv "$DESTINO"/15
