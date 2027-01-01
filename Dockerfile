FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202
RUN apt-get update && apt-get install -y --no-install-recommends git openssh-client curl ca-certificates util-linux && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY src/engine.sh src/quartz-lock.patch src/
RUN sh src/engine.sh && mkdir -p .engine/quartz/.quartz-cache /data && chown node .engine/quartz/.quartz-cache /data && npm cache clean --force
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY src src
COPY web web
COPY examples/demo-vault examples/demo-vault
COPY LICENSE ./
COPY docs/FLEXSEARCH-LICENSE.txt docs/
ENV DATA_DIR=/data
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=60s CMD curl -fsS http://127.0.0.1:8080/healthz || exit 1
ENTRYPOINT ["sh","src/start.sh"]
