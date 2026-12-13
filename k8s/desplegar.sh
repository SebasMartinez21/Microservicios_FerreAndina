#!/usr/bin/env bash
# Despliega FerreAndina en el clúster al que apunta kubectl.
# Se ejecuta desde la raíz del repositorio: ./k8s/desplegar.sh
set -euo pipefail
cd "$(dirname "$0")/.."

kubectl apply -f k8s/00-namespace.yaml

# Los init.sql de cada servicio se cargan como ConfigMap (MySQL los ejecuta la primera vez)
for servicio in catalogo inventario compras; do
  kubectl create configmap "$servicio-db-init" -n ferreandina \
    --from-file=init.sql="app/$servicio/db/init.sql" \
    --dry-run=client -o yaml | kubectl apply -f -
done

# Si existe app/.env (SMTP local, ignorado en git), lo sincroniza como Secret ferreandina-smtp
if [ -f "app/.env" ]; then
  kubectl create secret generic ferreandina-smtp -n ferreandina \
    --from-env-file="app/.env" \
    --dry-run=client -o yaml | kubectl apply -f -
fi

kubectl apply -f k8s/

echo
echo "Esperando a que los pods estén listos (la primera vez tarda unos minutos)..."
kubectl wait --for=condition=available deployment --all -n ferreandina --timeout=1320s
kubectl get pods,svc,hpa -n ferreandina
