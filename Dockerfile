# AI Museum — single container for AlemPlus (Kubernetes): Next.js on port 80.
# Storage (SQLite + uploads) lives in /app/storage inside the container; the demo exhibits
# from data/exhibits load automatically into an empty database on start.

FROM node:24-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=80
COPY --from=build /app ./
# AlemPlus shows logs from /applogs/app.logs (https://<login>-<project>.gitlabapp.alem.ai/logs)
RUN mkdir -p /applogs storage && touch /applogs/app.logs
EXPOSE 80
# API keys and PUBLIC_BASE_URL come from the deploy trigger as environment variables (see .gitlab-ci.yml).
CMD ["sh", "-c", "node_modules/.bin/next start -p 80 -H 0.0.0.0 2>&1 | tee -a /applogs/app.logs"]
