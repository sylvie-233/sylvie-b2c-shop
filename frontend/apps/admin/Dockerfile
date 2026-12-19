# syntax=docker/dockerfile:1
#
# Sylvie B2C 商城管理后台（React 19 + Vite 构建，Nginx 托管 SPA 并代理 /api、/media）。
# 构建上下文为 frontend/：
#   docker build -f apps/admin/Dockerfile -t sylvie-b2c-shop-admin:local frontend

# ---------- 构建阶段 ----------
FROM node:24-alpine AS build

WORKDIR /app

ARG NPM_REGISTRY=https://registry.npmmirror.com
# 后台「预览」按钮跳转的前台地址（构建期注入 VITE_WEB_URL）
ARG WEB_URL=http://localhost:3000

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

ENV VITE_WEB_URL=$WEB_URL

RUN pnpm --filter @sylvie/admin... build

# ---------- 运行阶段：Nginx 托管 SPA 并反向代理后端 ----------
FROM nginx:1.29 AS runner

ENV TZ=Asia/Shanghai

COPY apps/admin/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/admin/dist /usr/share/nginx/html

EXPOSE 80
