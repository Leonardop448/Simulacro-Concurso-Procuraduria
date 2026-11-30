# Etapa 1: Build de dependencias
FROM node:20-alpine AS builder
WORKDIR /app
COPY package-backend.json package.json
COPY server.js server.js
RUN npm install --production

# Etapa 2: Imagen final optimizada para Easypanel / Docker
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/server.js ./server.js

EXPOSE 3000

CMD ["node", "server.js"]
