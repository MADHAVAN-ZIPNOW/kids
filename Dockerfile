# Happy Pages: a static web app served by a tiny Node server (no packages to install). Render sets PORT.
FROM node:22-slim
# Claude Code CLI: the Happy Pages server asks it (with your subscription token) to plan each page like a teacher
RUN npm install -g @anthropic-ai/claude-code
WORKDIR /app
COPY server.js ./
COPY www ./www
COPY downloads ./downloads
ENV NODE_ENV=production CACHE_DIR=/tmp/claude-cache
EXPOSE 5190
CMD ["node", "server.js"]
