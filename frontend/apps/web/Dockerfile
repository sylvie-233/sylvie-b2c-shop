# syntax=docker/dockerfile:1
#
# Sylvie B2C 商城前台（Next.js 15 App Router，standalone 输出）。
# 构建上下文为 frontend/：
#   docker build -f apps/web/Dockerfile -t sylvie-b2c-shop-web:local frontend

# ---------- 构建阶段 ----------
FROM node:24-alpine AS build

WORKDIR /app

ARG NPM_REGISTRY=https://registry.npmmirror.com
# 构建期 Next rewrites 与运行时 RSC 访问后端的地址（compose 中为 http://api:8081）
ARG API_BASE_URL=http://api:8081

RUN npm config set registry "$NPM_REGISTRY" \
    && npm install -g pnpm@10.17.1 --no-fund --no-audit \
    && pnpm config set registry "$NPM_REGISTRY"

# 先复制 workspace 清单与 lockfile，最大化依赖安装层缓存
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc turbo.json tsconfig.base.json ./
COPY apps/web/package.json apps/web/package.json
COPY apps/admin/package.json apps/admin/package.json
COPY packages/api-client/package.json packages/api-client/package.json
COPY packages/config-eslint/package.json packages/config-eslint/package.json
COPY packages/config-tailwind/package.json packages/config-tailwind/package.json
COPY packages/config-tsconfig/package.json packages/config-tsconfig/package.json
COPY packages/shared/package.json packages/shared/package.json
COPY packages/ui/package.json packages/ui/package.json

# 项目级 .npmrc 会覆盖用户级 registry 配置，这里按构建参数改写后再安装
RUN if grep -q '^registry=' .npmrc; then \
        sed -i "s#^registry=.*#registry=$NPM_REGISTRY#" .npmrc; \
    else \
        echo "registry=$NPM_REGISTRY" >> .npmrc; \
    fi \
    && pnpm install --frozen-lockfile

COPY . .

ENV NEXT_STANDALONE=1 \
    NEXT_TELEMETRY_DISABLED=1 \
    API_BASE_URL=$API_BASE_URL
RUN pnpm --filter @sylvie/web... build

# ---------- 运行阶段 ----------
FROM node:24-alpine AS runner

ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    TZ=Asia/Shanghai \
    NEXT_TELEMETRY_DISABLED=1

WORKDIR /app

COPY --from=build --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static

USER node

EXPOSE 3000

CMD ["node", "apps/web/server.js"]
