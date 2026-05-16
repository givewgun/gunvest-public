# ── Stage 1: Build frontend ──
FROM node:20-alpine AS frontend-build
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# ── Stage 2: Backend + serve frontend dist ──
FROM node:20-alpine
# Install tzdata to support timezone configuration
RUN apk add --no-cache tzdata
ENV TZ=UTC

WORKDIR /app
COPY backend/package*.json ./
RUN npm ci --only=production
COPY backend/ ./
COPY --from=frontend-build /app/frontend/dist ./frontend/dist
RUN mkdir -p data logs
EXPOSE 3001
CMD ["node", "src/index.js"]
