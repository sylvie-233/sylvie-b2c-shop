# Sylvie B2C Shop · 单商户自营 B2C 商城

> 包含 Kotlin + Ktor 后端、Next.js 前台商城、React 管理后台、原生微信小程序与 Kotlin Multiplatform 客户端（Android + Windows 桌面）。
> 一套 OpenAPI 契约，多端复用；Docker Compose 一键启动全链路。

![前台商城首页](docs/screenshots/web-home.png)

## 功能特性

- **前台商城（Web / H5）**：首页楼层化配置（轮播 / 金刚区 / 公告 / 专题 / 商品瀑布）、类目树与关键词搜索、筛选排序、商品详情与 SKU 选择、游客与会员购物车合并、结算下单（地址 / 优惠券 / 积分 / 运费 / 发票 / 备注）、支付收银台、订单与物流、售后申请与申诉、评价晒单与问答、会员中心（资料 / 地址 / 积分 / 券包 / 收藏足迹 / 消息 / 安全）、领券中心、限时活动、公告、帮助中心、专题页、客服工单。
- **管理后台**：数据看板、商品 / SKU / 类目 / 品牌 / 属性 / 规格模板、库存查询调整 / 流水 / 盘点 / 预警、订单查询 / 发货 / 改价 / 导出、售后审核 / 退款 / 换货、优惠券与活动、会员管理、内容管理与首页装修、评价问答审核与敏感词、客服工单、财务对账 / 发票 / 汇总、数据报表、系统管理（RBAC / 操作日志 / 参数 / 字典 / 消息模板）。
- **原生微信小程序**：独立主包与分包（商品、订单、会员、营销、内容），覆盖核心购物闭环与会员营销内容；全自研组件与图标，无成套 UI 库，类型由契约自动同步。微信登录与真实微信支付待后端扩展，详见[小程序说明](frontend/apps/mini/README.md)。
- **KMP 客户端（Android / Windows 桌面）**：`clients/` 独立 Gradle 工程，`platform / modules(api+impl) / apps` 规范分层；Android（Jetpack Compose）与 Windows（Compose Multiplatform + jpackage exe）共享业务与全部页面；覆盖首页、分类搜索、商品与 SKU、购物车、结算、模拟支付、订单物流、售后评价、会员、营销与客服；桌面端支持顶部导航、分栏详情、快捷键、单实例、托盘、DPAPI 与便携 exe。详见[客户端说明](clients/README.md)。
- **交易底层**：统一价格引擎（活动价 / 会员价取低 → 优惠券 → 积分 → 运费）、Redis Lua 库存预占 + DB 确认扣减 + 超时释放、订单 / 售后状态机与流水、下单 / 支付 / 退款幂等、Outbox 事件驱动、定时任务与库存对账。
- **工程规范**：后端 12 个业务模块统一拆分为 `api` / `impl` 双子模块，`verifyModuleDependencies` 与 `KoinGraphTest` 强制依赖边界；前端全自研 `@sylvie/ui` 组件与设计 token；小程序无第三方组件库。
- **一键部署**：Docker Compose 编排 MySQL 8.0、Redis 7.4、RustFS、API、Web、Admin，首次启动自动执行 Flyway 迁移与演示数据引导。

## 页面预览

| 前台 · 商品详情 | 前台 · 确认订单 |
| --- | --- |
| ![商品详情](docs/screenshots/web-product.png) | ![确认订单](docs/screenshots/web-checkout.png) |

| 管理后台 · 数据看板 | 管理后台 · 商品管理 |
| --- | --- |
| ![数据看板](docs/screenshots/admin-dashboard.png) | ![商品管理](docs/screenshots/admin-products.png) |

| 小程序 · 首页 | 小程序 · 商品详情 |
| --- | --- |
| ![小程序首页](docs/screenshots/mini-home.png) | ![小程序商品详情](docs/screenshots/mini-detail.png) |

| 小程序 · 确认订单 | 小程序 · 我的 |
| --- | --- |
| ![小程序确认订单](docs/screenshots/mini-checkout.png) | ![小程序我的](docs/screenshots/mini-mine.png) |

## 技术栈

- **后端**：Kotlin 2.2、Ktor 3、Exposed 1.0、MySQL 8.0、Redis 7.4、Flyway、Outbox、Koin、Gradle 9 多模块（10 个平台模块 + 12 个业务模块 × api/impl）
- **前台商城**：Next.js 15（App Router）、React 19、Tailwind CSS 4、TanStack Query、Zustand、自研 `@sylvie/ui`
- **管理后台**：React 19、Vite、React Router 7、ECharts、Tailwind CSS 4、自研 `@sylvie/ui`
- **微信小程序**：原生 WXML / WXSS / TypeScript、`miniprogram-api-typings`、自研组件与 PNG 图标
- **KMP 客户端**：Kotlin 2.2、Compose Multiplatform 1.9（Android 侧 Jetpack Compose）、Gradle 9.8 / AGP 9.4、Ktor 3.3、Koin 4.1、Coil 3、Android SDK 37.1；`jpackage` 生成 Windows 便携 exe
- **共享包**：`@sylvie/api-client`（OpenAPI 生成类型）、`@sylvie/shared`（金额 / 时间 / 枚举）、`@sylvie/ui`、`@sylvie/config-*`
- **工程**：pnpm 10 + Turborepo、ESLint 9、TypeScript strict、Docker Compose

## 快速开始

```powershell
# 一键构建并启动全栈（需 PowerShell 7）
pwsh ./manage.ps1 up
pwsh ./manage.ps1 status
```

默认地址：

- 前台商城：<http://localhost:3000>
- 管理后台：<http://localhost:5173>
- 后端 API：<http://localhost:8081>（健康检查 `/health/live`、`/health/ready`）
- Nginx 入口：<http://localhost:8080>（`--profile proxy`）
- MySQL：`localhost:3306`、Redis：`localhost:6379`、RustFS 控制台：<http://localhost:9001>

本机热更新开发：

```powershell
docker compose -f deploy/docker-compose.dev.yml up -d
cd backend; .\gradlew :app:run
cd frontend; pnpm install; pnpm turbo run dev --filter=web; pnpm turbo run dev --filter=admin
```

微信小程序（项目目录 `frontend/apps/mini`，AppID `wx646d4c8fe2c11586`）：

```powershell
cd frontend
pnpm --filter @sylvie/mini generate:api
pnpm --filter @sylvie/mini typecheck
pnpm --filter @sylvie/mini lint
```

使用微信开发者工具导入 `frontend/apps/mini`，本地联调勾选「不校验合法域名、web-view、TLS 版本以及 HTTPS 证书」。详细说明见 [frontend/apps/mini/README.md](frontend/apps/mini/README.md)。

KMP 客户端（Android + Windows 桌面，目录 `clients/`，详见 [clients/README.md](clients/README.md)）：

```powershell
adb reverse tcp:8081 tcp:8081; adb reverse tcp:9000 tcp:9000
cd clients; .\gradlew :apps:android:assembleDebug        # APK → apps/android/build/outputs/apk/debug/
.\gradlew :apps:desktop:run                              # 桌面端热运行
.\gradlew :apps:desktop:createDistributable              # 便携 exe → apps/desktop/build/compose/binaries/main/app/SylvieShop/SylvieShop.exe
.\gradlew verifyClientDependencies verifyClientContract  # 模块规范与契约校验
```

其他运维命令（日志、重启、初始化、重置等）见 `manage.ps1` 脚本注释。

## 演示账号

| 端 | 账号 | 密码 | 说明 |
| --- | --- | --- | --- |
| 管理后台 | `admin` | `Admin@123456` | 超级管理员（可通过 `ADMIN_DEFAULT_PASSWORD` 覆盖） |
| 前台商城 / 小程序 | `13800138000` | `123456` | 演示会员，含 500 积分与默认收货地址；也可用验证码登录 |
| 其他后台角色 | — | — | 种子已内置运营 / 客服 / 财务 / 仓储角色，可在后台创建对应管理员 |

本地默认支付、短信、物流为 `mock` provider：收银台点击确认支付即可完成支付闭环，短信验证码写入后端日志并在 mock 响应中返回。

## 目录结构

```text
sylvie-b2c-shop/
├── backend/                 Kotlin + Ktor 多模块（platform/* + 12 业务模块 api/impl + app）
├── frontend/                pnpm 10 + Turborepo monorepo
│   ├── apps/web             Next.js 15 前台商城
│   ├── apps/admin           React 19 + Vite 管理后台
│   ├── apps/mini            原生微信小程序
│   └── packages/            ui / shared / api-client / config-*
├── clients/                 Kotlin Multiplatform 客户端（Android + Windows 桌面）
├── contracts/openapi.yaml   跨端唯一接口契约
├── deploy/                  Docker Compose、MySQL、Nginx
├── docs/                    需求、设计、技术栈、SQL 规范、ADR 与截图
├── scripts/                 契约校验、端到端冒烟、UI 巡检
├── manage.ps1               构建 / 启停 / 日志 / 初始化运维入口
└── README.md
```

## 文档

- [B2C 商城功能清单](docs/B2C商城功能清单-v1.md)：前台、后台与交易底层范围及分期
- [功能设计文档](docs/功能设计文档-v1.md)：逐功能规则、状态机、验收口径
- [技术栈规划](docs/技术栈规划-v1.md)：模块划分、依赖方向、前端策略与中间件
- [MySQL 数据库 SQL 设计规范](docs/MySQL数据库SQL设计规范-v1.md)：表 / 字段 / 索引 / 迁移硬规则
- [后端模块拆分规范 ADR-009](docs/adr/ADR-009-module-api-impl-split.md)：api/impl 双子模块与依赖约束
- [OpenAPI 契约](contracts/openapi.yaml)：跨端唯一接口事实来源
- [微信小程序说明](frontend/apps/mini/README.md)：分包结构、运行方式与后端依赖边界
- [KMP 客户端说明](clients/README.md)：Android / Windows 桌面运行、打包与模块规范入口
- [客户端架构规范](clients/docs/ARCHITECTURE.md)：platform / modules(api+impl) / apps 分层与依赖校验
- [Windows 桌面端体验设计](clients/docs/DESKTOP_UX.md)：桌面布局、快捷键、托盘、单实例与打包
- [客户端模块开发指南](clients/docs/MODULE_GUIDE.md)：新增业务模块、跨模块端口与契约变更清单

## 赞助支持

如果这个项目对你有帮助，欢迎通过爱发电支持作者。可使用支付宝或微信扫码赞助：

<p align="center">
  <a href="https://ifdian.net/a/sylvie233">
    <img src="docs/afdian-Sylvie.jpg" alt="爱发电赞助二维码（支付宝 / 微信扫码）" width="240">
  </a>
</p>

爱发电主页：<https://ifdian.net/a/sylvie233>

## License

[MIT](LICENSE)
