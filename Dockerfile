ARG NODE_IMAGE=node:24.22.1-alpine
FROM ${NODE_IMAGE} AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY tsconfig.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev --no-audit --no-fund

FROM ${NODE_IMAGE}
RUN apk add --no-cache chromium ffmpeg font-noto-cjk
ENV NODE_ENV=production
WORKDIR /app
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/build ./build
COPY package.json ./
COPY dist ./dist
COPY migrations ./migrations
COPY deploy/register-production-client.mjs ./deploy/register-production-client.mjs
COPY skills/courseware ./skills/courseware
EXPOSE 4317
CMD ["sh", "-c", "node build/migrate.js && node build/seed.js && exec node build/server.js"]
