# Happy Pages on Render: backend (Claude teacher + child-voice TTS) + static web app. Render sets PORT.
# Build context = repo root.
FROM node:22-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 python3-venv ca-certificates ffmpeg \
 && rm -rf /var/lib/apt/lists/* \
 && python3 -m venv /opt/venv \
 && /opt/venv/bin/pip install --no-cache-dir edge-tts \
 && npm install -g @anthropic-ai/claude-code
ENV PATH="/opt/venv/bin:$PATH"
WORKDIR /app/backend
COPY backend/server.js backend/claudePool.js ./
COPY backend/tools/tts.py backend/tools/sing.py backend/tools/lift.py ./tools/
COPY backend/downloads ./downloads
COPY web /app/web
ENV NODE_ENV=production CACHE_DIR=/tmp/claude-cache
EXPOSE 5190
CMD ["node", "server.js"]
