# Happy Pages on Render: static web app + Claude teacher + child-voice TTS. Render sets PORT.
FROM node:22-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 python3-venv ca-certificates ffmpeg \
 && rm -rf /var/lib/apt/lists/* \
 && python3 -m venv /opt/venv \
 && /opt/venv/bin/pip install --no-cache-dir edge-tts \
 && npm install -g @anthropic-ai/claude-code
ENV PATH="/opt/venv/bin:$PATH"
WORKDIR /app
COPY server.js ./
COPY tools/tts.py tools/sing.py tools/lift.py ./tools/
COPY www ./www
COPY downloads ./downloads
ENV NODE_ENV=production CACHE_DIR=/tmp/claude-cache
EXPOSE 5190
CMD ["node", "server.js"]
