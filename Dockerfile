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
# API keys: the AlemPlus deploy trigger does not forward custom variables to the container, so
# CI passes them as build args (from masked GitLab CI/CD variables) and they are written to
# .env.production.local, which `next start` reads. The image stays in the project's private
# registry; values never enter git. Empty args are skipped, and the app then names the missing key.
# Local builds without args work the same as before.
ARG OPENAI_API_KEY=""
ARG OPENAI_MODEL=""
ARG ELEVENLABS_API_KEY=""
ARG NVIDIA_API_KEY=""
ARG PUBLIC_BASE_URL=""
RUN : > .env.production.local; \
    for v in OPENAI_API_KEY OPENAI_MODEL ELEVENLABS_API_KEY NVIDIA_API_KEY PUBLIC_BASE_URL; do \
      eval "val=\${$v}"; [ -n "$val" ] && echo "$v=$val" >> .env.production.local; \
    done; \
    echo "ELEVENLABS_MODEL=eleven_v3" >> .env.production.local; \
    sed 's/=.*/=<set>/' .env.production.local
EXPOSE 80
CMD ["sh", "-c", "node_modules/.bin/next start -p 80 -H 0.0.0.0 2>&1 | tee -a /applogs/app.logs"]
