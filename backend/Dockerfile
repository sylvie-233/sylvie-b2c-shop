# syntax=docker/dockerfile:1
#
# Sylvie B2C 商城后端镜像（Kotlin 2.2 + Ktor 3 + JDK 21）。
# 构建上下文为 backend/：
#   docker build -f backend/Dockerfile -t sylvie-b2c-shop-api:local backend

# ---------- 构建阶段：Gradle 多模块编译并生成可分发的安装目录 ----------
FROM eclipse-temurin:21-jdk AS build

WORKDIR /workspace

# Gradle 依赖缓存挂载：源码变化触发重新构建时无需重复下载依赖
COPY . .

RUN --mount=type=cache,target=/root/.gradle \
    sed -i 's/\r$//' gradlew \
    && sh ./gradlew :app:installDist --no-daemon --console=plain

# ---------- 运行阶段 ----------
FROM eclipse-temurin:21-jre-alpine AS runner

ENV TZ=Asia/Shanghai \
    APP_HOST=0.0.0.0 \
    APP_PORT=8081 \
    JAVA_OPTS="-XX:MaxRAMPercentage=70.0 -Duser.timezone=Asia/Shanghai -Dfile.encoding=UTF-8"

WORKDIR /app

RUN addgroup -S sylvie \
    && adduser -S -G sylvie -h /app sylvie

COPY --from=build --chown=sylvie:sylvie /workspace/app/build/install/app /app

USER sylvie

EXPOSE 8081

CMD ["/app/bin/app"]
