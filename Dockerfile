FROM node:24-bookworm-slim AS dependencies

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM node:24-bookworm-slim AS runtime

WORKDIR /app

RUN mkdir -p /app/uploads /app/logs \
    && chown node:node /app/uploads /app/logs

COPY --from=dependencies /app/node_modules ./node_modules
COPY package.json ./
COPY src/ ./src/

ENV NODE_ENV=production
EXPOSE 8080

USER node
CMD ["node", "src/server.js"]
