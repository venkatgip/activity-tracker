# syntax=docker/dockerfile:1
# One file, three targets:  build (compile everything), api, web.
# Build from the repository root:  docker build -f docker/Dockerfile --target api -t tracker-api .

FROM node:24-alpine AS base
# openssl is needed by Prisma's migration engine on Alpine
RUN apk add --no-cache openssl libc6-compat && npm install -g pnpm@12
WORKDIR /app
ENV CI=true NEXT_TELEMETRY_DISABLED=1

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile
COPY . .
# `prisma generate` reads DATABASE_URL from prisma.config.ts but never connects to it.
ENV DATABASE_URL=postgresql://build:build@localhost:5432/build
RUN pnpm --filter @tracker/shared build \
 && pnpm --filter @tracker/api db:generate \
 && pnpm --filter @tracker/api build \
 && pnpm --filter @tracker/web build

FROM build AS api
ENV NODE_ENV=production PORT=3001
WORKDIR /app/apps/api
EXPOSE 3001
CMD ["node", "dist/main.js"]

FROM build AS web
ENV NODE_ENV=production
WORKDIR /app/apps/web
EXPOSE 3000
CMD ["pnpm", "exec", "next", "start", "-p", "3000"]
