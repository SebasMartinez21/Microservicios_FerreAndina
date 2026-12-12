# Se construye desde la raíz del repositorio (ver app/docker-compose.yml y k8s/construir-imagenes.sh)

# Etapa 1: compilación de la SPA con Vite + TypeScript
FROM node:20-alpine AS builder

WORKDIR /app
COPY app/frontend-ferreandina/package.json app/frontend-ferreandina/package-lock.json ./
RUN npm ci

COPY app/frontend-ferreandina/ ./
RUN npm run build

# Etapa 2: servidor de estáticos + proxy inverso portable hacia el API Gateway
FROM nginx:alpine

# Valor por defecto; sobrescrito por GATEWAY_UPSTREAM en Docker Compose o Kubernetes
ENV GATEWAY_UPSTREAM=gateway:80
ENV NGINX_ENVSUBST_FILTER=^GATEWAY_UPSTREAM$

COPY --from=builder /app/dist /usr/share/nginx/html
COPY app/frontend-ferreandina/nginx.conf.template /etc/nginx/templates/default.conf.template

EXPOSE 80
