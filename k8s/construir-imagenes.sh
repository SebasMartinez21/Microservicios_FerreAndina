#!/usr/bin/env bash
# Construye las imágenes de los 6 microservicios y el frontend con la etiqueta que usan los manifiestos.
# Las imágenes se construyen dentro de minikube, que debe estar iniciado (minikube start).
# Se ejecuta desde la raíz del repositorio: ./k8s/construir-imagenes.sh
set -euo pipefail
cd "$(dirname "$0")/.."

for servicio in gateway catalogo inventario compras notificaciones reportes; do
  echo "== $servicio"
  minikube image build -t "ferreandina/$servicio:1.0" -f "app/$servicio/Dockerfile" .
done

echo "== frontend"
minikube image build -t "ferreandina/frontend:1.0" -f "app/frontend-ferreandina/Dockerfile" .
