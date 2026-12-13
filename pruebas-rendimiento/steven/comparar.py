"""
Compara cada prueba antes y después del arreglo del deadlock en POST /movimientos.
Lee resultados/NN_stats.csv y resultados-despues/NN_stats.csv (01 a 15) y muestra una tabla Markdown.

Uso: python comparar.py
"""

import csv
from pathlib import Path

# Las pruebas van en grupos de tres: 20, 100 y 300 usuarios
USUARIOS = [20, 100, 300]
CORRIDAS = [("Antes", "resultados"), ("Después", "resultados-despues")]


def leer(carpeta, numero):
    """Devuelve la fila del endpoint de la prueba, o None si no hay CSV."""
    archivo = Path(carpeta) / f"{numero:02d}_stats.csv"
    if not archivo.exists():
        return None
    with open(archivo, newline="") as f:
        for fila in csv.DictReader(f):
            if fila["Name"] not in ("Aggregated", "login inicial"):
                return fila
    return None


print("| # | Endpoint | Usuarios | Corrida | p50 (ms) | p95 (ms) | Fallos / peticiones | req/s |")
print("|---|---|---|---|---|---|---|---|")

for numero in range(1, 16):
    usuarios = USUARIOS[(numero - 1) % 3]
    filas = {nombre: leer(carpeta, numero) for nombre, carpeta in CORRIDAS}
    # El nombre del endpoint sale de la corrida que tenga datos
    endpoint = next((f["Name"] for f in filas.values() if f), "sin datos")

    for nombre, _ in CORRIDAS:
        fila = filas[nombre]
        if fila is None:
            print(f"| {numero:02d} | {endpoint} | {usuarios} | {nombre} | sin datos | sin datos | sin datos | sin datos |")
            continue

        peticiones = int(fila["Request Count"])
        fallos = int(fila["Failure Count"])
        tasa = 100 * fallos / peticiones if peticiones else 0
        print(f"| {numero:02d} | {endpoint} | {usuarios} | {nombre} | {fila['50%']} | {fila['95%']} | "
              f"{fallos} / {peticiones} ({tasa:.1f}%) | {float(fila['Requests/s']):.1f} |")
