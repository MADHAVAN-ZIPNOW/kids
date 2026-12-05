# Happy Pages: a static web app served by a tiny Node server (no packages to install). Render sets PORT.
FROM node:22-slim
WORKDIR /app
COPY server.js ./
COPY www ./www
ENV NODE_ENV=production
EXPOSE 5190
CMD ["node", "server.js"]
