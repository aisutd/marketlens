# MarketLens website image.
#
# Builds the frontend and serves it with `vite preview`, which reuses the
# Vite proxy in frontend/vite.config.js: /api and /api/forecasting are
# forwarded to the two live Cloud Run APIs, exactly as in `npm run dev`.
# The container therefore needs outbound internet access, and needs no
# model files. Firebase config is read from frontend/.env.local at build
# time when that file is present (see "AIM submission build" in README.md).
FROM node:24-alpine

WORKDIR /app

COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY frontend/ ./
RUN npm run build

EXPOSE 8080
CMD ["sh", "-c", "exec npx vite preview --host 0.0.0.0 --port ${PORT:-8080} --strictPort"]
