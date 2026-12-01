FROM node:20-alpine
WORKDIR /app

# Como Easypanel construye desde la raíz del repo (la "Ruta de compilación" que pusiste en '/'),
# tenemos que copiar desde la subcarpeta 'backend'
COPY backend/package.json package.json
COPY backend/server.js server.js
COPY backend/questions-seed.json questions-seed.json

# Crear carpeta de datos
RUN mkdir -p /app/data

RUN npm install --production

ENV PORT=3000
EXPOSE 3000

CMD ["node", "server.js"]
