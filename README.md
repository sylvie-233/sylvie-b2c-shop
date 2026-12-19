# Sylvie B2C Shop

单商户自营 B2C 商城（参照小米商城功能骨架），包含 **Kotlin + Ktor 后端**、**Next.js 前台商城（PC/H5 响应式）**、**React + Vite 管理后台**。
需求、功能规则与工程规范见 [`docs/`](docs/)；架构决策见 [`docs/adr/`](docs/adr/)；协作约定见 [`CLAUDE.md`](CLAUDE.md)。

## 当前阶段范围

| 端 | 状态 |
| --- | --- |
| `backend/`（Kotlin 2.2 + Ktor 3 + Exposed 1.0，22 个 Gradle 模块） | ✅ 已实现（P0 交易闭环 + P1 运营能力） |
| `frontend/apps/web`（Next.js 15 App Router + Tailwind 4 + 自研组件） | ✅ 已实现 |
| `frontend/apps/admin`（React 19 + Vite + React Router 7 + ECharts + 自研组件） | ✅ 已实现 |
| `frontend/apps/mini`（原生微信小程序）、`clients/`（KMP Android/Windows） | ⏸ 按规划延后至后续阶段 |

外部能力默认使用 **mock provider** 以便本地完整体验下单→支付→发货→收货→售后→退款闭环：
- 支付：`PAY_PROVIDER=mock`（收银台提供"模拟支付成功"，同时提供真实渠道回调验签入口与可替换适配器接口）
- 短信：`SMS_PROVIDER=mock`（验证码在开发模式随接口返回并写入日志）
- 物流：`LOGISTICS_PROVIDER=mock`（按运单号生成可复现的时间轴）
- 图片：种子数据使用后端静态 SVG 资源 `/media/...`；后台上传走 RustFS 预签名直传

## 目录结构

```
backend/                 Kotlin + Ktor 多模块（platform/* 底座 + modules/* 业务 + app 入口）
contracts/openapi.yaml   OpenAPI 契约（跨端唯一接口事实来源）
frontend/                pnpm 10 + Turborepo monorepo
  apps/web               前台商城（Next.js 15）
  apps/admin             管理后台（React 19 + Vite）
  packages/ui            全自研组件库（无成套 UI 库）
  packages/shared        金额/时间/状态枚举等纯工具
  packages/api-client    由 contracts 生成的 TS 类型与客户端
deploy/                  Docker Compose（MySQL 8.0 / Redis 7.4 / RustFS / Nginx）
docs/                    需求、功能设计、技术栈、SQL 规范、ADR
CLAUDE.md                AI/开发者协作与提交规范
```

## 快速开始

前置：JDK 21（`JAVA_HOME` 指向 JDK 21）、Node.js 20+、pnpm 10、Docker（本机已有 `mysql:8.0`、`redis:7.4-alpine`、`rustfs/rustfs`、`nginx:1.29` 镜像，Compose 不拉取 `latest`）。

### 1. 启动中间件

```powershell
docker compose -f deploy/docker-compose.dev.yml up -d
docker compose -f deploy/docker-compose.dev.yml ps
```

默认端口：MySQL `3306`（库 `sylvie_shop_dev`，用户 `shop/shop123456`）、Redis `6379`（密码 `redis123456`）、RustFS `9000`（S3 API）/`9001`（控制台）。

### 2. 启动后端（自动执行 Flyway 迁移与演示数据引导）

```powershell
cd backend
.\gradlew :app:run
# 默认监听 http://127.0.0.1:8081
# 健康检查：GET /health/live、GET /health/ready
```

环境变量均有开发默认值，参见 `deploy/.env.example`（生产环境务必覆盖 JWT/AES/数据库/对象存储密钥）。

启动时自动完成：
1. Flyway 执行 `backend/db/migration/V1.0.1 ~ V1.0.12`（70 张表 + 基础数据 + 演示商品/内容/营销数据）；
2. 幂等创建默认管理员与演示会员；
3. 启动 Outbox 事件投递器（500ms 轮询）与定时任务（关单、自动确认、售后超时、券过期、库存对账等）；
4. 初始化 RustFS bucket、开启开发环境公共读并写入 bucket CORS（允许浏览器预签名直传；来源可用 `STORAGE_CORS_ALLOWED_ORIGINS` 配置，默认 `*`；失败不阻塞主链路，仅上传不可用）。

### 3. 启动前台商城 / 管理后台

```powershell
cd frontend
pnpm install
pnpm turbo run dev --filter=web      # http://localhost:3000（/api、/media 代理到 8081）
pnpm turbo run dev --filter=admin    # http://localhost:5173（/api、/media 代理到 8081）
```

生产构建：`pnpm turbo run build`；类型检查：`pnpm turbo run typecheck`；Lint：`pnpm turbo run lint`。

## 演示账号

| 端 | 账号 | 密码 | 说明 |
| --- | --- | --- | --- |
| 管理后台 | `admin` | `Admin@123456` | 超级管理员（可用 `ADMIN_DEFAULT_PASSWORD` 覆盖） |
| 前台商城 | `13800138000` | `123456`（也可用手机验证码登录） | 演示会员，含 500 积分与默认收货地址 |
| 其他后台角色 | — | — | 种子已内置角色：运营 `operator`、客服 `service`、财务 `finance`、仓储 `warehouse`（可在后台创建对应管理员账号） |

> 首次启动日志会打印上述默认账号；生产部署请立即修改密码并更换 JWT/AES 密钥。

## 功能清单（已实现）

**前台（web）**：首页楼层（轮播/金刚区/公告/专题/商品瀑布）、类目树、搜索与筛选排序、商品详情与 SKU 选择（活动价/会员价/库存/限购）、购物车（本地游客合并）、结算预览（地址/优惠券/积分/运费）、下单与幂等、收银台（微信/支付宝入口 + mock 模拟支付）、订单列表/详情/取消/确认收货/延长收货/物流轨迹/再次购买/申请发票、售后申请/进度/寄回/申诉、领券中心/我的券包/活动页/秒杀、会员中心（资料/地址/积分/收藏/足迹/消息）、评价与追评/点赞/问答、帮助中心/公告、登录注册（验证码/密码/刷新令牌）。

**管理后台（admin）**：数据看板（GMV/净销售/订单/客单价/退款率/环比/趋势/Top 商品）、商品管理（SKU 矩阵/规格模板/复制/上下架/批量/CSV 导入）、类目/品牌/属性、库存（查询/调整/流水/盘点/预警）、订单（查询/详情/改价/备注/发货/批量发货/改单号/关闭/改地址/导出/异常单）、售后（审核/收货/退款/换货/统计）、营销（优惠券 CRUD/作废/定向发放/记录、活动 CRUD/冲突校验/启停、活动效果）、会员（列表/详情/状态/积分调整）、内容（楼层/Banner/专题/公告/帮助中心）、评价与问答（隐藏/审核/回复/敏感词）、财务（收款/退款流水、对账单导入与差异、发票开具/红冲、日/月汇总）、报表（商品排行/库存周转/滞销）、系统（管理员、角色权限 RBAC、操作日志、参数配置、字典、消息模板、文件直传预签名）。

**交易底层**：价格计算引擎（售价→活动价/会员价取低→券→积分→运费，券/积分按行分摊精确到分）、库存 Redis Lua 原子预占 + DB 确认扣减 + 超时释放 + 定时对账、订单/售后状态机条件更新 + 状态流水、下单幂等键 + 支付回调幂等 + 退款幂等、Outbox 事件（支付成功→订单流转/通知、售后→退款）、RBAC 权限码 + 操作日志、定时任务（超时关单、自动确认、售后超时、券过期、活动结束、预占释放、库存对账）。

## 关键约定速查

- **统一响应**：`{ code, message, data, traceId }`；业务码见 `platform/common/ErrorCodes`，HTTP 状态码由错误码映射（越权 403、状态冲突 409、参数 400 等）。
- **金额**：后端 `BigDecimal` / `DECIMAL(12,2)`，接口传字符串（`"199.00"`），分摊余数给金额最大项。
- **时间**：存储 `DATETIME(3)`（Asia/Shanghai），接口 ISO-8601 带 `+08:00`。
- **分页**：`page`/`size`（默认 1/20，上限 100），响应 `{ list, total, page, size }`。
- **鉴权**：双 Token（access 30 分钟 JWT + refresh 7 天轮换），前台/后台按 audience 与密钥隔离；后台权限码见 `backend/dev-guides/PERMISSIONS.md`。
- **模块边界**：`./gradlew verifyModuleDependencies` 校验依赖白名单与跨模块 import；详见 `CLAUDE.md`。
- **契约**：`contracts/openapi.yaml`；`frontend/packages/api-client` 仅从契约生成类型。

## 测试与校验

```powershell
# 后端：编译、单测、模块依赖边界校验
cd backend
.\gradlew build
.\gradlew verifyModuleDependencies

# 后端端到端冒烟（需先启动中间件与 :app:run；mock 支付/短信/物流）
python scripts/e2e_smoke.py          # 106 项断言：下单→支付→发货→收货→评价→售后→退款全链路

# 前端页面巡检（需后端 :8081、Web 构建后 :3000、Admin :5173 均在运行，本机有 Chrome/Edge）
node scripts/ui_smoke.mjs            # 70 项检查：前台/后台全部路由白屏、报错、5xx 巡检并截图

# 契约校验与前端生成
python scripts/verify_contract.py
cd frontend
pnpm --filter @sylvie/api-client generate
pnpm turbo run typecheck lint build
```

## 已知边界与后续规划

- 真实微信支付 / 支付宝 / 快递 100 / 阿里云短信需要商户凭证：`platform/support` 已定义适配端口与 mock 实现，未配置真实凭证时切换 provider 会明确拒绝而非静默成功；按规划在 P2 接入真实 SDK。
- 库存对账、订单超时关单等依赖定时任务，开发可用 `JOBS_ENABLED=true`（默认）观察；后台 `系统管理 → 参数配置` 可调整超时时长。
- 小程序（`frontend/apps/mini`）与 KMP 客户端（`clients/`）按《技术栈规划》排在 P3，本阶段未实现；`contracts/openapi.yaml` 已为后续生成客户端保留统一接口。
- 秒杀采用简化活动独立库存（无排队/预约）；多仓、多商户、门店自提、以旧换新等按文档明确不做。
