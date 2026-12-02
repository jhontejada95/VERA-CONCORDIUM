# VERA Backend + Concordium Bridge (Hugging Face Spaces / Render compatible)
# PENDIENTE (requiere red): fijar la base por digest para builds reproducibles, p. ej.
#   FROM python:3.11-slim@sha256:<digest>
# obtenido con `docker buildx imagetools inspect python:3.11-slim`. Actualizar el
# digest de forma explícita (Renovate/Dependabot) para seguir recibiendo parches.
FROM python:3.11-slim

# Install Node.js 22 for concordium-bridge (@concordium/web-sdk)
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl ca-certificates gnupg \
    && mkdir -p /etc/apt/keyrings \
    && curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key | gpg --dearmor -o /etc/apt/keyrings/nodesource.gpg \
    && echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_22.x nodistro main" > /etc/apt/sources.list.d/nodesource.list \
    && apt-get update && apt-get install -y --no-install-recommends nodejs \
    && rm -rf /var/lib/apt/lists/*

# Non-root user required by Hugging Face Spaces (uid 1000)
RUN useradd -m -u 1000 verauser
WORKDIR /app

# Install Python dependencies (versiones exactas, cierre transitivo completo)
COPY pyproject.toml requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

# Install & build concordium-bridge (TypeScript -> dist/)
COPY concordium-bridge/package.json concordium-bridge/package-lock.json ./concordium-bridge/
# --ignore-scripts: ninguna dependencia necesita install scripts para `tsc` ni en
# runtime (esbuild/tsx solo se usan en dev; fsevents es de macOS; el postinstall
# de protobufjs solo emite avisos de versión).
RUN cd concordium-bridge && npm ci --ignore-scripts
COPY concordium-bridge ./concordium-bridge
RUN cd concordium-bridge && npm run build

# Copy backend core, entrypoint, seed data and static hardware images
COPY main.py ./
COPY vera_core ./vera_core
COPY data ./data
COPY img ./img

RUN chown -R verauser:verauser /app
USER verauser

# Hugging Face Spaces expects port 7860; Render injects $PORT automatically
ENV HOST=0.0.0.0
ENV PORT=7860
ENV USE_SQLITE=true
ENV SQLITE_DB_PATH=/tmp/vera_storage.db
ENV VERA_SEED_DEMO_TELEMETRY=true
ENV VERA_SENSOR_BATCH_PATH=./data/sample_sensor_batch.json

EXPOSE 7860

CMD ["sh", "-c", "uvicorn main:app --host ${HOST:-0.0.0.0} --port ${PORT:-7860}"]
