# CLAUDE.md

本文件为在该仓库中工作的 AI / 开发者提供项目上下文与硬性约束。需求细节以 `docs/` 下四份文档为准：

- `docs/B2C商城功能清单-v1.md`（范围与优先级）
- `docs/功能设计文档-v1.md`（逐功能规则、状态机、验收）
- `docs/技术栈规划-v1.md`（模块划分、依赖方向、前端组件策略、中间件）
- `docs/MySQL数据库SQL设计规范-v1.md`（表/字段/索引/迁移硬规则）

## 项目定位

单商户自营 B2C 商城（PC/H5、管理后台、后端、小程序与客户端为后续阶段）。
当前阶段优先开发：**backend（Kotlin + Ktor）**、**frontend/apps/web（Next.js）**、**frontend/apps/admin（React + Vite）**。
`clients/`（KMP）与 `frontend/apps/mini`（微信小程序）暂缓。

## 目录结构

```
backend/                     Kotlin 2.2 + Ktor 3 + Gradle 9 多模块
  build-logic/               约定插件（kotlin-lib / contract-module / feature-module / ktor-app / test）
  gradle/libs.versions.toml  唯一版本来源
  gradle/module-rules.txt    业务/platform 依赖白名单；module-roles.txt 角色（leaf/sink）；port-rules.txt 跨模块端口登记
  platform/*                 技术底座（common/logger/persistence/cache/jobs/mq/storage/security/web/support）
  modules/<module>/api       业务模块对外契约子项目（DTO/Query/Command/Event/Port，仅依赖 platform:common 与白名单模块 api）
  modules/<module>/impl      业务模块实现子项目（application/domain/infrastructure/web/Koin/Jobs，仅 app 可依赖）
  modules/*                  12 个业务模块：system/member/product/inventory/cart/order/payment/aftersale/marketing/content/report/csc
  app/                       入口：装配 Koin、插件、路由、静态资源
  db/migration/              Flyway 版本化 SQL（V1.0.x__{模块}_{动作}.sql）
frontend/                    pnpm 10 + Turborepo monorepo
  apps/web                   Next.js 15 App Router 前台商城（PC + H5 响应式）
  apps/admin                 React 19 + Vite 管理后台
  apps/mini                  微信小程序（暂缓）
  packages/ui                全自研组件库（无成套组件库）
  packages/api-client        由 contracts/openapi.yaml 生成的 TS 类型与客户端
  packages/shared            与接口无关的工具/常量
  packages/config-*          eslint / tsconfig / tailwind 共享配置
contracts/openapi.yaml       唯一接口事实来源（由后端导出/维护，前端只从它生成类型）
deploy/                      Docker Compose（MySQL 8.0 / Redis 7.4 / RustFS / Nginx）
docs/                        需求、设计、规范文档（不可随意修改口径）
```

## 常用命令

```powershell
# 中间件（复用本机镜像，不要改 tag 或拉 latest）
docker compose -f deploy/docker-compose.dev.yml up -d
docker compose -f deploy/docker-compose.dev.yml ps

# 后端（需 JAVA_HOME 指向 JDK 21；本机为 D:\MyApp\java21\jdk-21.0.13.1+2）
cd backend
.\gradlew :app:run                 # 启动后端，默认 http://127.0.0.1:8081
.\gradlew build                    # 编译 + 测试 + 架构依赖校验
.\gradlew verifyModuleDependencies # 模块拆分规范校验（白名单/环/API 纯度/角色/端口）
.\gradlew :app:test                # 后端测试（含 KoinGraphTest 运行期依赖图校验）

# 前端
cd frontend
pnpm install
pnpm turbo run dev --filter=web    # web dev :3000（/api、/media 代理到 8081）
pnpm turbo run dev --filter=admin  # admin dev :5173
pnpm turbo run build typecheck lint

# 全栈 Docker 镜像（根目录，需 PowerShell 7：pwsh；详见 README）
pwsh ./manage.ps1 up               # 构建 API/Web/Admin 镜像并启动全栈，等待健康检查
pwsh ./manage.ps1 status           # 容器状态与访问地址
pwsh ./manage.ps1 logs -Target api -Follow
pwsh ./manage.ps1 down             # 停止容器（保留数据卷）
pwsh ./manage.ps1 dev              # 仅起中间件容器 + 本机热更新开发
```

## 后端硬性约定

- 模块统一拆分规范见 `docs/adr/ADR-009-module-api-impl-split.md`：每个业务模块固定拆为 `:modules:<module>-api`（契约，子项目目录 `modules/<module>/api`）与 `:modules:<module>-impl`（实现，目录 `modules/<module>/impl`）。
- 跨模块只能依赖对方 `<module>-api` 子项目及其 `api` 包（含 `api.spi`），禁止依赖任何 `impl` 子项目或 `application/domain/infrastructure/web` 包；只有 `app` 组合根可依赖 `impl`。`api` 子项目只放 DTO/Query/Command/Event/Port，禁止 Ktor/Exposed/平台实现模块/自身实现包与 `*Impl`。
- 规则真值：`backend/gradle/module-rules.txt`（依赖白名单）、`module-roles.txt`（leaf/sink 角色）、`port-rules.txt`（跨模块端口登记：consumer-side SPI 放消费方 `api.spi` 包并由实现方提供叶子适配器与 Koin 绑定；platform SPI 由业务模块实现）。
- 跨模块副作用优先 Outbox 事件（载荷 `*Event` 放提供方 `api`）；生产装配对跨模块端口 fail-fast（禁止 `getOrNull` 静默降级/Fallback），新增/修改依赖后必须运行 `./gradlew build`（含 `verifyModuleDependencies` 与 `KoinGraphTest`）。
- 新增业务功能 = 新增/修改对应 `modules/<module>`，禁止把业务代码塞进 `platform/*` 或 `app`（`app` 只做装配与聚合路由）。
- 业务模块内分层：`web → application → domain`，`infrastructure → domain`（实现端口）；`domain` 不依赖 Ktor/Exposed。
- 统一响应 `{ code, message, data, traceId }`；业务码见 `platform/common/ErrorCodes`，HTTP 状态码由 `httpStatusOf` 映射。抛 `BizException`，由 StatusPages 统一处理。
- 金额全程 `BigDecimal` + `DECIMAL(12,2)`，接口传字符串（`Money.format`），舍入 `HALF_UP`；分摊用 `Money.allocate`（余数给最大项）。
- 时间存 `DATETIME(3)`（Asia/Shanghai），接口 ISO-8601 带 `+08:00`（`TimeUtils.formatIso`）。
- 分页 `page` 从 1 开始、`size` 默认 20、上限 100（`PageQuery`）。
- 基础字段 7 项（id/created_at/updated_at/is_deleted/created_by/updated_by/version）由 Exposed 表基类与持久化层统一填充，业务代码不手写审计字段；逻辑删除用 `is_deleted`，不要挪用为状态。
- 表结构与索引必须符合《MySQL数据库SQL设计规范》：单表索引（含主键）≤ 5、无外键/ENUM/触发器、状态用 `TINYINT UNSIGNED` 并写全枚举注释、金额 `DECIMAL(12,2)`、订单类表存快照。
- SQL 迁移放 `backend/db/migration/`，命名 `V1.0.x__{模块}_{动作}.sql`，首行 `SET NAMES utf8mb4;`；只前进不回滚，禁止 `USE`/库名。
- 幂等：下单、支付回调、退款必须有幂等保护；支付结果只能通过 `PaymentSucceeded` 等 Outbox 事件由 `order` 消费推进，`payment` 不反向依赖 `order`。
- 库存：Redis Lua 原子预占 → 支付确认扣减 → 取消/超时释放；不超卖。
- 外部能力（支付渠道、短信、物流、对象存储）一律走接口 + `mock` 默认实现，方便本地全链路验证；不要在业务代码里直连第三方 SDK。
- 启动时输出/维护 `contracts/openapi.yaml`；前端类型只从契约生成，不手抄接口类型。

## 前端硬性约定

- **禁止引入成套组件库**：Ant Design、shadcn/ui、Radix 主题组件、TDesign、Element Plus、Arco、MUI、Vant、WeUI 等一律不允许；只允许无 UI 工具库（react-hook-form、zod、@tanstack/react-query、zustand、react-router、echarts、openapi-fetch 等）。
- 基础与业务组件全部自研，放在 `packages/ui`（web/admin 共用）或各端组件目录；视觉 token 统一在 `packages/config-tailwind`。
- 类型来自 `packages/api-client`（openapi-typescript 由 `contracts/openapi.yaml` 生成）；禁止手写重复 DTO。
- 金额展示/计算用整数分或 decimal.js，禁止浮点直接相加。
- `apps/web`：PC ≥1200 三栏、992–1200 两栏、H5 底部 tab；图片懒加载；购物车/订单走客户端渲染。
- `apps/admin`：菜单与按钮权限由后端 RBAC 返回（`menus` + `permissions`），路由守卫只做兜底；危险操作二次确认；表格分页/列配置/导出统一封装。
- 前端统一经同源代理访问后端（web 使用 Next rewrites，admin 使用 Vite proxy）：`/api`、`/media` → `http://127.0.0.1:8081`。

## 开发与提交规范

- **分功能模块提交，禁止全部做完再一次性提交**：每完成一个可独立验收的模块/功能就立即提交。
- **直接在 `main` 分支提交，禁止新建其它分支**（用户明确要求）。
- 提交信息使用 Conventional Commits，scope 用模块名：如 `feat(backend-system): ...`、`feat(backend-order): ...`、`feat(web-cart): ...`、`feat(admin-product): ...`、`fix(backend-payment): ...`、`docs: ...`。每次提交尽量小而聚焦，提交前至少保证相关模块编译/检查通过。
- 每次提交结尾带：
  `Co-Authored-By: Claude Code <noreply@anthropic.com>`
- 不要提交 `.env`、密钥、构建产物、`node_modules`。密钥只走环境变量。
- 不修改 `docs/` 中的既有口径；需要变更先与用户确认并更新版本记录。

## 本地演示账号与 Mock 说明

- 默认后端端口 `8081`，Web `3000`，Admin `5173`，MySQL `3306`，Redis `6379`，RustFS `9000/9001`，Nginx `8080`。
- 默认支付/短信/物流为 `mock` provider：收银台提供"模拟支付成功"；短信验证码在开发模式返回/日志输出。真实渠道适配器按配置切换（未提供真实商户凭证时不启用）。
- 种子管理员与演示会员账号由后端启动引导写入（见 README / 启动日志）。
