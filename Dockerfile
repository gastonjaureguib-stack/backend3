FROM node:24-bookworm-slim

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev \
    && mkdir -p /app/uploads /app/logs \
    && chown node:node /app/uploads /app/logs

COPY src/ ./src/

ENV NODE_ENV=production
EXPOSE 8080

USER node
CMD ["npm", "start"]
