FROM node:20-alpine
WORKDIR /app

# Copiar archivos de configuración
COPY package.json package.json
COPY server.js server.js
COPY questions-seed.json questions-seed.json

# Crear carpeta de datos
RUN mkdir -p /app/data

RUN npm install --production

ENV PORT=3000
EXPOSE 3000

CMD ["node", "server.js"]
