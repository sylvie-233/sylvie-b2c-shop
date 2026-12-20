# 客户端应用架构规范（KMP · Android + Windows 桌面）

> 本文件是 `clients/` 的架构真值，可整体抽取为其它 Kotlin Multiplatform（Android + Windows）项目的目录与分层典范。
> 设计原则：与后端 `docs/adr/ADR-009-module-api-impl-split.md` 保持一致——**platform 技术底座 / modules 业务模块（api + impl）/ apps 组合根**，规则由 Gradle 校验任务强制执行，而不是只靠人工约定。

## 1. 定位与目标

- **一端业务、双端交付**：Android（Jetpack Compose 运行时）与 Windows 桌面（Compose Multiplatform JVM）共享业务、状态、设计系统与全部页面；平台差异收敛在 `platform:runtime`、`platform:storage`、`platform:ui` 的 `expect/actual` 与 `apps/android`、`apps/desktop` 两个薄壳。
- **规范级结构**：目录、Gradle 约定插件、依赖白名单、源码边界、契约生成与运行期依赖图测试全部固化，可直接复制到下一个商城/工具类项目。
- **契约唯一事实来源**：DTO 由仓库根 `contracts/openapi.yaml` 生成到 `platform:contract`，禁止手写接口模型。
- **国内网络友好**：Gradle 发行包（腾讯云镜像）、插件与依赖（阿里云 Google/Public/Central + 腾讯 + 华为镜像）全部前置，官方源仅兜底。

### 1.1 技术基线

| 关注点 | 选型 |
| --- | --- |
| 构建 | Gradle **9.8.2**（`gradle/wrapper` 指向腾讯云 `gradle-9.8.2-all.zip`）、AGP **9.4.1**、Kotlin **2.2.21**、JDK 21 构建 / JVM 17 字节码 |
| Android | 采用 AGP 9 新 KMP 插件 `com.android.kotlin.multiplatform.library`；`compileSdk = 37.1`（`compileSdk { release(37) { minorApiLevel = 1 } }`）、`targetSdk = 37`、`minSdk = 26` |
| UI | Compose Multiplatform **1.9.3** + Material 3（Android 侧即 Jetpack Compose），基础与业务组件全部自研于 `platform:ui` |
| 网络 | Ktor Client **3.3.3**（Android OkHttp / Desktop CIO）+ kotlinx.serialization |
| DI | Koin **4.1.1**（`koin-core` / `koin-android` / `koin-compose-viewmodel`） |
| 图片 | Coil 3 **3.3.0** + `coil-network-ktor3` + `coil-svg`（后端演示资源为 SVG）；桌面端由 `apps:shell` 的 Batik 解码器光栅化（Skia SVGDOM 会丢弃 `<text>`） |
| 本地存储 | Android SharedPreferences + AndroidKeyStore（AES-256-GCM）；Windows Properties 文件 + DPAPI（JNA） |
| 日志 | Kermit；桌面崩溃栈落盘 `%LOCALAPPDATA%/SylvieShop/logs` |
| 打包 | Android APK/AAB；Windows `jpackage` app-image（`SylvieShop.exe` + 内置 JRE，便携目录 138MB） |

> 说明：AGP 9 对 application 模块仍使用 Kotlin Gradle Plugin 兼容模式（`gradle.properties` 中 `android.builtInKotlin=false`、`android.newDsl=false`），KMP 库模块已迁移至官方推荐的新插件。

## 2. 目录结构

```text
clients/
├── settings.gradle.kts             # 仓库镜像、项目注册
├── build.gradle.kts                # 应用根插件 sylvie.client-root
├── gradle.properties               # Gradle / AGP 开关与内存配置
├── gradle/
│   ├── libs.versions.toml          # 唯一版本来源
│   ├── module-rules.txt            # 业务模块跨模块依赖白名单
│   └── module-roles.txt            # 业务模块角色（leaf / mid / sink）
├── build-logic/                    # 约定插件 + 契约生成 + 依赖规范校验
│   └── src/main/kotlin/
│       ├── sylvie.kmp-library.gradle.kts
│       ├── sylvie.kmp-compose.gradle.kts
│       ├── sylvie.feature-api.gradle.kts
│       ├── sylvie.feature-impl.gradle.kts
│       └── com/sylvie/client/buildlogic/
│           ├── ClientRootPlugin.kt     # verifyClientDependencies / verifyClientContract
│           └── ContractGenerator.kt    # openapi.yaml → Kotlin DTO
├── platform/                       # 技术底座：零业务语义，禁止依赖 modules/apps
│   ├── core/                       # AppResult/AppError、Money、TimeUtils、Validators、Paging、日志、调度器
│   ├── contract/                   # 由 contracts/openapi.yaml 生成的 @Serializable DTO（禁止手改）
│   ├── runtime/                    # 平台能力 expect/actual（路径/剪贴板/外链/拨号/崩溃日志/默认 API 基址）
│   ├── storage/                    # KeyValueStore、SecureStorage、AppPreferences
│   ├── session/                    # 登录态、双 Token 持久化、会话失效事件
│   ├── network/                    # Ktor 封装、信封解包、401 单飞刷新、上传直传
│   ├── navigation/                 # 类型安全 AppDestination、AppNavigator、链接分发
│   └── ui/                         # 设计 token/主题、自研组件、HTML 渲染、自适应导航条、图片与文件选择
├── modules/                        # 业务功能模块：统一 api + impl
│   ├── account/{api,impl}/         # 登录注册、我的、资料、地址、积分、收藏足迹、消息、券包、安全
│   ├── catalog/{api,impl}/         # 首页楼层、分类、搜索、列表筛选、详情、SKU、评价、问答
│   ├── cart/{api,impl}/            # 游客/会员购物车、合并、角标（对外暴露 CartFacade）
│   ├── checkout/{api,impl}/        # 结算预览、地址/券/积分/发票/备注、下单、收银台 mock 支付
│   ├── order/{api,impl}/           # 订单列表/详情/物流/动作、售后、评价晒单（对外暴露 OrderCountsProvider）
│   ├── marketing/{api,impl}/       # 领券中心、活动列表/详情与埋点
│   └── content/{api,impl}/         # 公告、帮助、专题、客服中心与工单
├── apps/                           # 组合根与平台薄壳
│   ├── shell/                      # 双端共享根 UI（SylvieApp/NavHost/自适应壳/设置页）与 Koin 装配
│   ├── android/                    # Android Application + MainActivity + 清单/图标（Jetpack Compose）
│   └── desktop/                    # Windows main + 窗口/托盘/单实例/快捷键/jpackage（Compose Desktop）
└── docs/                           # 本架构规范、模块指南、桌面 UX、路线图
```

## 3. 模块职责与依赖规则

### 3.1 platform 模块

| 模块 | 职责 | 允许的 platform 内部依赖 |
| --- | --- | --- |
| `platform:core` | 结果/错误模型、金额整数分、时间、校验、分页、调度器、ID | 无 |
| `platform:contract` | OpenAPI 生成的 DTO（仅序列化依赖） | 无 |
| `platform:runtime` | 平台能力 `expect/actual`、应用目录、外链/剪贴板、崩溃日志 | core |
| `platform:storage` | 键值存储、安全存储（KeyStore / DPAPI）、偏好设置 | core, runtime |
| `platform:session` | `SessionManager`、Token 与会话状态、过期事件 | core, contract, storage |
| `platform:network` | `ApiClient`、信封与错误映射、鉴权刷新、`FileUploader`、媒体 URL 解析 | core, contract, runtime, storage, session |
| `platform:navigation` | `AppDestination`、`AppNavigator`、返回栈与 Tab 状态、`openLink` | core, runtime, session |
| `platform:ui` | 主题/Token、组件库、图片、HTML 富文本、自适应导航与返回处理 | core, runtime, navigation |

**硬规则**：`platform:*` 不得依赖 `modules:*`、`apps:*`；除 `platform:network` 外不许直接 import Ktor，除 `platform:ui` 外不许直接 import Coil；`commonMain` 禁止 `android.*` / `java.*` / `javax.*`。

### 3.2 modules 业务模块

每个业务模块固定为两个子项目：

- `modules/<m>/api`（`:modules:<m>-api`）：仅放跨模块契约（Port 接口、共享领域模型、常量），只允许依赖 `platform:core`、`platform:contract` 与白名单模块的 `-api`；禁止 Compose/Ktor/Koin/Coil、`*Impl` 与任何平台实现。
- `modules/<m>/impl`（`:modules:<m>-impl`）：固定分层
  - `di/`：Koin 模块（Repository、ViewModel、facade 绑定）
  - `data/`：Repository（只经 `ApiClient` + `platform:contract` DTO，不直接依赖 Ktor）
  - `domain/`：纯 Kotlin 规则/文案/映射（禁止 UI/Android/Ktor 依赖，必须可单测）
  - `ui/`：ViewModel（`StateFlow<UiState>` + `SharedFlow<Event>`）与 Compose 页面

**模块依赖白名单（`gradle/module-rules.txt`）**：

| 模块 | 允许依赖（对方 `-api`） | 角色 | 实际跨模块能力 |
| --- | --- | --- | --- |
| `account` | `order`, `cart` | mid | 「我的」页取订单角标（`OrderCountsProvider`）；登录后合并游客车（`CartFacade`） |
| `catalog` | `cart` | mid | 商品详情加购 / 游客车（`CartFacade`） |
| `cart` | — | leaf | 对外提供 `CartFacade` |
| `checkout` | `cart` | sink | 下单成功后刷新购物车角标（`CartFacade`） |
| `order` | `cart` | mid | 再次购买后刷新角标（`CartFacade`）；对外提供 `OrderCountsProvider` |
| `marketing` | — | leaf | 暂无对外端口（预留 api 包） |
| `content` | — | leaf | 暂无对外端口（预留 api 包） |

规则：`leaf` 无出边；`sink` 无入边；白名单图与实际 Gradle 依赖图都必须无环；实际跨模块依赖必须与白名单完全一致。

### 3.3 apps

- `apps:shell`：**唯一允许依赖全部 `modules/*-impl` 与 `platform/*` 的组合根**。负责 Koin 装配（`clientKoinModules()`）、根 Composable `SylvieApp()`、`AppDestination → Screen` 映射、登录失效/退出确认/全局 Snackbar、桌面顶栏与移动底栏切换、Coil 初始化与设计系统 Provider。
- `apps:android`：仅 `Application`（初始化平台上下文、崩溃处理、启动 Koin）、`MainActivity`（edge-to-edge + `setContent { SylvieApp() }`）、清单与资源。
- `apps:desktop`：仅 `main()`（崩溃处理、单实例、启动 Koin、Window/Tray/快捷键/窗口状态持久化）与打包配置。

### 3.4 自动校验（`verifyClientDependencies`）

`./gradlew verifyClientDependencies` 会检查：

1. `modules/` 模块目录 ↔ Gradle 子项目 ↔ `module-rules.txt` ↔ `module-roles.txt` 闭环；
2. `api` / `impl` 的 Gradle 依赖白名单、禁止跨模块 `impl` 与 `apps` 反向依赖；
3. 白名单图与实际依赖图无环；`leaf` / `sink` 角色约束；
4. `api` 源码纯度（import 白名单 + 禁止 `*Impl`）；
5. `impl` 源码跨模块 import 只能落在白名单模块的 `api` 包；禁止 `io.ktor` / `io.coil` 等传输实现依赖；`commonMain` 禁止 `android.*`；
6. `platform` 依赖方向白名单与源码边界（不依赖业务/应用）；
7. `apps` 依赖边界。

该任务挂在根 `check` 上；`./gradlew build` 自动执行。

## 4. 契约驱动与数据流

```text
contracts/openapi.yaml
   │ ./gradlew generateClientContract / verifyClientContract
   ▼
platform:contract (GeneratedModels.kt)
   ▲
   │ 仅使用生成 DTO
modules:<m>:impl data/Repository ──► platform:network ApiClient ──► Ktor ──► /api/portal/**
   ▲                                      │
   │ AppResult<T> / AppError              ├─ 统一信封 {code,message,data,traceId}
   │                                      ├─ 401 单飞 refresh + 重试一次
ui/ViewModel (StateFlow) ◄── domain 规则 ┘  └─ OPTIONAL 鉴权 401 降级游客
   │
   ▼
Compose Screen（platform:ui 组件 + LocalAppNavigator / LocalUiMessenger）
```

- **生成规则**：仅生成 `/api/portal/**` 可达 schema（当前 141 个 DTO / 约 1435 行）；可空或非必填字段生成 `T? = null`（匹配服务端 `explicitNulls=false`）；枚举保留原始类型；按 schema 名排序保证确定性。契约变更后执行 `./gradlew generateClientContract` 并提交生成物，`verifyClientContract` 在 CI/构建中防止漂移。
- **错误模型**：`AppError`：`Network` / `Unauthorized` / `Api(code,httpStatus,traceId,details)` / `Validation` / `NotFound` / `Unknown`；仓储统一用 `appCatching { ... }` 返回 `AppResult`，UI 使用 `userMessage()`。
- **鉴权**：`SessionManager` 用 `SecureStorage` 持久化 access/refresh token 与会员资料；`ApiClient` 对 `REQUIRED` 接口在 401 时以 `Mutex` 单飞刷新并重试一次，失败调用 `expireSession()` 清态并广播 `expiredEvents`；`OPTIONAL` 接口（领券、评价列表）401 时降级游客重试。
- **金额/时间**：金额全程整数分（`Money.parseCents/format/formatDiscount`），接口传字符串；时间按 `Asia/Shanghai` 展示（`TimeUtils`），倒计时向上取整到秒。
- **购物车**：游客车持久化在独立 `KeyValueStore`（上限 50 条 / 单 SKU 99 件）；登录后经 `CartFacade.mergeGuestCart()` 合并并清空；`CartFacade.count` 驱动底部/桌面角标。
- **下单幂等**：`CheckoutViewModel` 生成 `Idempotency-Key`；修改地址/券/积分/备注/发票时重置，失败保留重试，成功后进入收银台；订单 `source` 取平台枚举（Android=3，Windows=4）。
- **SKU 选择**：`domain/SkuSelection.kt` 纯函数实现，单测覆盖；同维度选项基于该值是否存在可售 SKU 判断，切换时自动清理冲突维度，避免稀疏 SKU 矩阵死胡同；售罄商品允许选择启用规格订阅到货提醒。

## 5. 导航与自适应

- `platform:navigation` 定义全部类型安全目的地与 `AppNavigator`：每个 Tab 独立返回栈；切换 Tab 保留栈；再次点击当前 Tab 回根；登录守卫自动压入 `LoginDestination(redirect=目标)`；`completeLogin()` 回到 redirect 或原页；`openLink(linkType,linkValue)` 统一解析轮播/金刚区链接（1 商品 / 2 类目 / 3 专题 / 4 外链，外链失败降级复制）。
- 断点（`LayoutMode`）：`< 600dp` Compact（底栏 + 顶栏）；`600–899dp` Medium（底栏 + 多列）；`≥ 900dp` Expanded（桌面顶栏 + 多列 + 分栏）。
- 弹层自适应：`SylvieModalSheet` 在 Compact/Medium 为 Material3 BottomSheet，在 Expanded 为居中 Dialog；`SylviePageTopBar` 在桌面渲染为内容区返回条。
- 详见 [DESKTOP_UX.md](DESKTOP_UX.md)。

## 6. 设计系统与 UI 约定

- Token 与 Web `theme.css` / 小程序 `tokens.wxss` 对齐：品牌橙 `#FF5A1F`（hover/深 `#EA4A12`、`#C23A0E`）、ink 中性色、success/warning/danger/info 色阶、圆角 8/10/12/16、1px 细边框 + 轻阴影。
- **文字颜色继承规则**：`Typography` 样式不写死 `color`；根主题提供 `LocalContentColor = ink900`；`Surface` 的 `contentColor` 决定按钮/标签内文字（Primary 白字、Soft 深橙字、禁用态使用浅底 + 深前景保证可读）。新增组件不要绕过 `Surface`/显式颜色。
- 自研组件清单（`platform:ui/components`）：`SylvieButton`（Primary/Secondary/Outline/Ghost/Danger/Soft）、`SylvieIconButton`、`SylvieTag`、`SylvieBadge`、`SylvieCard`、`SylvieCheckbox`、`QuantityStepper`、`PriceText/StrikePrice`、`SylvieTabs`、`SylvieTextField/SylviePasswordField/SylvieSearchBar`、`SylvieTopBar/SylviePageTopBar/SylvieBottomBar/SylvieDesktopTopBar`、`SylvieModalSheet/ConfirmDialog`、`CountdownText`、`EmptyState/ErrorState/LoadingState/SkeletonBox`、`SylvieImage`、`ImageUploadGrid/ImageThumbGrid/ImagePreviewDialog`、`SylvieProductCard`、`SylvieCouponCard`、`HtmlContent`。
- `HtmlContent`：无 WebView 的轻量富文本（h1-h3/p/li/br/strong/img），先清除 script/style/事件属性；后端演示资源 `/media/**` 为 SVG：Android 由 Coil `SvgDecoder`（AndroidSVG）渲染，Windows 桌面因 Skia SVGDOM 不支持 `<text>`，由 `apps:shell` 的 Batik 解码器先移除 SVG 2 滤镜（`feDropShadow`）并光栅化后交给 Coil；相对路径经 `LocalMediaUrlResolver` 补全 API 基址。
- 全局提示：`LocalUiMessenger` → 自定义深底白字 Snackbar（支持「撤销」等 action），所有页面统一使用。

## 7. 复用为新项目模板的步骤

1. 复制 `clients/` 目录，改 `settings.gradle.kts#rootProject.name`、包名（全局替换 `com.sylvie.shop.client`）、`apps/*` 的 applicationId/packageName、桌面 `upgradeUuid` 与图标。
2. 替换 `contracts/openapi.yaml`（或调整 `sylvie.openapi` 属性指向新契约）；把 `ContractGenerator` 中的 portal 前缀与输出包名按需调整。
3. 按 [MODULE_GUIDE.md](MODULE_GUIDE.md) 增删业务模块；同步 `gradle/module-rules.txt`、`module-roles.txt` 与 `platform:navigation` 目的地。
4. 仅保留需要的 `platform` 模块时，同步修改 `ClientRootPlugin` 中 `platformAllowedDeps` 与 `apps:shell` 的依赖清单。
5. 运行 `./gradlew verifyClientDependencies verifyClientContract build` 与双端冒烟。

## 8. 验证基线

- `./gradlew verifyClientDependencies verifyClientContract`
- `./gradlew :platform:core:desktopTest :platform:navigation:desktopTest :platform:network:desktopTest :modules:catalog-impl:desktopTest :apps:shell:desktopTest`
- `./gradlew :apps:android:assembleDebug`（APK 安装于雷电模拟器，adb reverse 8081/9000）
- `./gradlew :apps:desktop:run` / `:apps:desktop:createDistributable` → `SylvieShop.exe`
- 端到端主链路：登录 → 首页/分类 → 商品详情选 SKU → 加购 → 购物车 → 结算（地址/优惠券/积分/发票/备注）→ 幂等下单 → 模拟收银台支付 → 订单详情 → 申请售后/评价。

## 9. 已知边界与演进

- Windows **便携 exe 已可用**；MSI/EXE 安装包需安装 WiX Toolset v3（或设置 `WIX_PATH`）并在 `nativeDistributions.targetFormats` 增加 `Msi` / `Exe`。
- 真实微信/支付宝支付、微信登录、短信/物流真实渠道尚未接入，默认 mock provider；接入时只需在对应 `data/` 层与契约扩展，不影响页面结构。
- 自动更新检查、系统推送、离线 SQLDelight 缓存、埋点统一上报（`/api/portal/track/events`）为后续阶段项，见 [ROADMAP.md](ROADMAP.md)。
- Gradle 10 迁移：模块构建脚本中 `val x by getting` 在 Gradle 9.6+ 有弃用告警，可逐步替换为 `getByName(...)`；当前不影响 Gradle 9.8.2 构建。
