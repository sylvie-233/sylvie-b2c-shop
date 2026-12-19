# ADR-009：业务模块统一拆分 `api` / `impl` 双子模块与模块依赖规范

- 状态：已采纳（2026-12-19）
- 关联规范：`backend/gradle/module-rules.txt`、`backend/gradle/module-roles.txt`、`backend/gradle/port-rules.txt`、`backend/build.gradle.kts#verifyModuleDependencies`

## 背景

后端此前 12 个业务模块均为单个 Gradle 模块，对外契约（`api` 包）与实现（`application` / `infrastructure` / `web` / Koin）同处一个编译单元，只能靠 `verifyModuleDependencies` 扫描 import 文本约束边界：

- 其他模块可以看到并误用实现类，边界约束不是编译期强制的；
- 契约包与实现同模块，API 纯度只能靠人工与脚本扫描；
- 跨模块端口（consumer-side SPI）与回调存在运行期反向注入风险（已实际出现过一次 Koin 循环依赖）；
- 模块依赖白名单、角色与端口归属缺少统一登记与校验，文档与代码容易漂移。

## 决策

**所有业务模块统一拆分为 `api`（契约）与 `impl`（实现）两个 Gradle 子项目，并配套统一依赖、端口、事件与校验规范。** 不按模块规模或紧急程度做选择性拆分。

### 1. 统一目录与 Gradle 坐标

```
backend/modules/<module>/
├── api/                               # 子项目 :modules:<module>-api
│   ├── build.gradle.kts               # plugins { id("sylvie.contract-module") }
│   └── src/main/kotlin/com/sylvie/shop/<module>/api/...
└── impl/                              # 子项目 :modules:<module>-impl
    ├── build.gradle.kts               # plugins { id("sylvie.feature-module") }
    └── src/main/kotlin/com/sylvie/shop/<module>/
        ├── application/  domain/  infrastructure/  web/
        ├── <Module>KoinModule.kt
        └── jobs/ 等
```

- `settings.gradle.kts` 使用唯一项目名 `:modules:<module>-api` / `:modules:<module>-impl`，并通过 `projectDir = file("modules/<module>/api|impl")` 映射到统一目录（避免多个子项目同名 `api`/`impl` 导致 Gradle capability 冲突）。
- 每个业务模块都必须同时存在 `api` 与 `impl` 两个子项目；暂未对外暴露能力的模块（如 `csc`、`report`）保留空的契约预留包。
- 约定插件：`build-logic` 新增 `sylvie.contract-module`（基于 `sylvie.kotlin-lib`，仅传递 `platform:common`，提供序列化/coroutines 依赖），`impl` 继续使用 `sylvie.feature-module`。

### 2. 职责边界

| 子项目 | 允许内容 | 禁止内容 |
| --- | --- | --- |
| `<module>-api` | DTO、Query/Command Facade、事件载荷、端口接口、纯规则/常量 | 任何实现类（`*Impl`）、Ktor、Exposed、数据库/缓存、平台实现模块、本模块 `application/infrastructure/web/domain` |
| `<module>-impl` | `application` / `domain` / `infrastructure` / `web`、Koin 模块、定时任务、事件处理器 | 被其他业务模块依赖；跨模块 `impl` 依赖 |

- 跨模块只能依赖对方 `:modules:<target>-api`，import 只能落在 `com.sylvie.shop.<target>.api.*`（含 `api.spi.*`）。
- 只有 `app` 作为组合根允许依赖 `:modules:<module>-impl`、`platform/*` 并执行启动引导；业务模块禁止依赖 `app`。
- `api` 子项目只允许依赖 `platform:common`（及白名单内模块的 `api`）；禁止依赖其他 `platform/*` 实现模块。
- `impl` 子项目允许依赖自身 `api`、白名单内模块的 `api` 与 `platform/*`。
- `api` 依赖其他模块契约时必须使用 `api(project(":modules:<target>-api"))`，禁止 `implementation` 泄漏到消费者。

### 3. 依赖白名单、角色与无环约束

- `gradle/module-rules.txt`：业务模块与 `platform` 的依赖白名单，同时约束该模块的 `api` 与 `impl`。
- `gradle/module-roles.txt`：
  - `leaf`（共享内核/基础叶子）：`system`、`member`、`payment`、`content`，不允许任何业务出边；
  - `sink`（终端汇聚/只读聚合）：`report`，禁止被任何业务模块写入白名单（只允许 `app` 依赖）。
- `verifyModuleDependencies` 必须校验：
  1. 目录规范、规则键与模块目录闭环；
  2. `api` / `impl` 的 Gradle project 依赖均符合白名单与方向，禁止跨模块 `impl` 依赖；
  3. 白名单图与实际依赖图分别做 DFS 环检测并输出环路径；
  4. `leaf` / `sink` 角色约束；
  5. 跨模块 import 只允许对方 `api` 包；`api` 纯度（禁止框架/实现 import 与 `*Impl`）；
  6. `platform/*` 不得 import 任何业务模块或 `app`；
  7. 端口登记表完整性；
  8. 生产装配禁止对跨模块 `*Port` 使用 `getOrNull` 静默降级。

### 4. 端口（SPI）归属规范

端口统一登记在 `gradle/port-rules.txt`，格式 `<接口全限定名>=<实现模块>|<kind>`：

| kind | 含义 | 位置与实现要求 |
| --- | --- | --- |
| `consumer` | 消费方声明的倒置端口（consumer-side SPI），用于解除编译期环 | 接口位于消费方 `<module>-api` 的 `com.sylvie.shop.<module>.api.spi` 包；实现方为**叶子适配器**（只依赖自身仓储/缓存/platform，不得反向注入消费方服务）；声明方白名单不得包含实现方；实现模块提供 `single<Interface>` 生产 Koin 绑定 |
| `platform` | `platform/*` 声明的 SPI，由业务模块实现、app/平台运行时注入 | 例如 `AdminAuthorizer`、`TokenRepository`、`OperationLogRecorder` 由 `system` 实现 |

当前登记端口：
- consumer：`product.api.spi.SkuStockPort → inventory`、`product.api.spi.ActivityOfferPort → marketing`、`product.api.spi.ProductOrderUsagePort → order`、`member.api.spi.MemberTagRulePort → app`；
- platform：`SettingProvider → system`、`AdminAuthorizer → system`、`TokenRepository → system`、`OperationLogRecorder → system`。

provider-owned 的对外能力（如 `ProductQuery`、`ArrivalNotifyPort`、`InventoryCommand`、`NotificationService`、`AdminDirectory`）直接声明并实现于提供方模块，消费方依赖其 `api`，不进入倒置端口登记。

### 5. 事件与同步调用规范

- 跨模块写副作用/回调优先走 Outbox 事件：事件载荷（`*Event`）声明在提供方 `<module>-api`，消费方以 `EventHandler` 订阅；支付/退款结果只发事件，不反向调用 `order` / `aftersale`。
- `EventHandler` 禁止注入 `OutboxDispatcher` 或 `app` 聚合器，禁止发布自己消费的 topic；事件载荷使用强类型 DTO，不再由 app 手工解析 `JsonObject`。
- 同步强一致链路（下单预占、库存确认、价格/查询）使用 `api` 查询/命令端口；必须遵守上述端口登记与叶子实现约束。

### 6. 运行期装配与 Koin 依赖图测试

- 生产装配采用 fail-fast：跨模块端口必须为必需绑定（`get<...>()`），不提供 `Fallback`；测试使用显式 fake 模块。
- `app` 暴露 `productionKoinModules(platformModule)` 供启动与测试共用；`app/src/test/.../KoinGraphTest.kt` 使用 fake 平台实现加载完整生产模块清单，解析全部 `ApiModule`、`EventHandler`、`ScheduledJob` 及所有登记端口；任何构造循环或缺失绑定导致测试失败。
- 该测试接入 `./gradlew build`（`check`）。

### 7. 新增业务模块清单

1. 在 `modules/<module>/` 下创建 `api` 与 `impl` 两个子项目（契约包 `com.sylvie.shop.<module>.api`，实现包按分层组织）。
2. 在 `settings.gradle.kts` 增加 `:modules:<module>-api` / `-impl` 并设置 `projectDir`。
3. `api/build.gradle.kts` 使用 `sylvie.contract-module`；`impl/build.gradle.kts` 使用 `sylvie.feature-module`，声明 `api(project(":modules:<module>-api"))` 与白名单内 `-api` 依赖。
4. 更新 `gradle/module-rules.txt`、`gradle/module-roles.txt`（如需）、`gradle/port-rules.txt`（新增端口时）。
5. 实现 `<Module>KoinModule`、路由 `ApiModule`、迁移 SQL，并在 `app` 的 `productionKoinModules` 与依赖中注册 `-impl`。
6. 在 `app` 的 `KoinGraphTest` 覆盖（通常自动解析）并运行 `./gradlew build`。
7. 同步更新 `docs/技术栈规划-v1.md` 与 `CLAUDE.md`（文档口径变更需确认并记录版本）。

## 理由与取舍

- **编译期强制契约边界**：其他模块只能看到 `-api` 子项目，实现泄漏直接编译失败，优于纯 import 文本扫描。
- **统一规范可预测**：12 个业务模块一致拆分，不再出现“某些模块拆、某些模块不拆”的例外；新增模块按清单即可对齐。
- **代价**：Gradle 项目数从 23 增至 35（10 platform + 12×2 业务子项目 + app），构建配置与 IDE 项目列表变长；通过约定插件复用配置、Gradle 构建缓存与配置缓存控制开销。业务模块总数仍保持 12 个，不新增领域模块。
- **不替代运行期治理**：拆分解决编译期边界，Koin 运行期循环仍需端口归属登记、叶子实现约束与 `KoinGraphTest` 共同保证。

## 当前模块依赖清单（实施后）

| 模块 | 允许依赖（对方 api） | 角色 |
| --- | --- | --- |
| `system` | — | leaf |
| `member` | — | leaf |
| `product` | `system` | — |
| `inventory` | `product` | — |
| `cart` | `product` | — |
| `order` | `product`、`inventory`、`marketing`、`member`、`payment`、`cart` | — |
| `payment` | — | leaf |
| `aftersale` | `order`、`payment`、`inventory`、`product` | — |
| `marketing` | `product`、`member` | — |
| `content` | — | leaf |
| `report` | `order`、`payment`、`product`、`inventory`、`marketing` | sink |
| `csc` | `system`、`member` | — |
