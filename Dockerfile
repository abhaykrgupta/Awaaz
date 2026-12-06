# syntax=docker/dockerfile:1

# ---- builder: install deps, build the React app ----
FROM node:22-slim AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY web/package.json web/package-lock.json ./web/
RUN npm ci --prefix web

COPY . .
RUN npm run build

# ---- runtime: slim image with only the server, its deps, the built web app,
# and the pre-computed KB embeddings (server/src/kb/index.json) ----
FROM node:22-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY server ./server
COPY --from=builder /app/web/dist ./web/dist

EXPOSE 8080
CMD ["node", "server/src/index.js"]
