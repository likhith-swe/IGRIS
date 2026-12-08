FROM node:20-bookworm-slim

WORKDIR /app

# Copy package manifests and install dependencies deterministically
COPY backend/package.json backend/package-lock.json* ./backend/
WORKDIR /app/backend
RUN npm ci --omit=dev

# Copy canonical Prisma schema and backend source
WORKDIR /app
COPY database/prisma ./database/prisma
COPY backend/ ./backend/

WORKDIR /app/backend
RUN npm install --include=dev typescript @types/node && \
    npx prisma generate --schema=../database/prisma/schema.prisma && \
    npm run build && \
    chmod +x start.sh

ENV NODE_ENV=production
ENV PORT=5000

EXPOSE 5000

CMD ["./start.sh"]
