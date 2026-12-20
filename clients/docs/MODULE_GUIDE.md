# 客户端模块开发指南（新增功能 / 新增模块 / 新增平台能力）

> 配套 [ARCHITECTURE.md](ARCHITECTURE.md) 使用。以下清单保证新增代码天然满足 `verifyClientDependencies`、Koin 运行期依赖图与契约校验。


> **Koin 参数坑**：`parametersOf(...)` 会过滤掉 `null`，可空参数（如 `initialStatus: Int?`、`initialKeyword: String?`）必须包成 `data class XxxArgs` 再传入 `koinViewModel(parameters = { parametersOf(XxxArgs(...)) })`，否则运行期会抛 `DefinitionParameterException: No value found for type`（编译期无法发现，`KoinGraphTest` 也覆盖不到参数取值）。

## 1. 新增一个业务模块（示例：`wishlist`）

### 1.1 建目录与 Gradle 子项目

```text
modules/wishlist/
├── api/
│   ├── build.gradle.kts          # plugins { id("sylvie.feature-api") }
│   └── src/commonMain/kotlin/com/sylvie/shop/client/wishlist/api/
│       └── WishlistContracts.kt  # 跨模块端口 / 常量（纯 Kotlin）
└── impl/
    ├── build.gradle.kts          # plugins { id("sylvie.feature-impl") }
    └── src/commonMain/kotlin/com/sylvie/shop/client/wishlist/
        ├── di/WishlistModule.kt
        ├── data/WishlistRepository.kt
        ├── domain/WishlistRules.kt
        └── ui/WishlistScreen.kt / WishlistViewModel.kt
```

`settings.gradle.kts`：

```kotlin
val businessModules = listOf("account", "catalog", ..., "wishlist")
```

模式会自动映射 `:modules:wishlist-api` → `modules/wishlist/api`、`:modules:wishlist-impl` → `modules/wishlist/impl`。

### 1.2 登记规则

- `gradle/module-rules.txt`：写 `wishlist=`（或白名单依赖，如 `wishlist=cart`）。
- `gradle/module-roles.txt`：无出边且可被依赖写 `leaf`；无入边写 `sink`；双向写 `mid`。
- 若依赖其它模块，在 `modules/wishlist/impl/build.gradle.kts` 追加 `add("commonMainImplementation", project(":modules:<target>-api"))`。

### 1.3 数据层

- 只通过 `ApiClient` 调接口；DTO 一律使用 `com.sylvie.shop.client.contract.model.*`（由契约生成，禁止手写）。
- 方法返回 `AppResult<T>`，用 `appCatching { apiClient.get(...) }`；不直接 import Ktor/Coil。
- 业务纯规则放 `domain/`（与 Compose/Android 解耦），并写 `commonTest` 单测。

### 1.4 ViewModel 与 Koin

```kotlin
data class WishlistUiState(val loading: Boolean = true, val items: List<...> = emptyList())
sealed interface WishlistEvent { data class ShowMessage(val message: String) : WishlistEvent }

class WishlistViewModel(private val repository: WishlistRepository) : ViewModel() {
    private val _state = MutableStateFlow(WishlistUiState())
    val state: StateFlow<WishlistUiState> = _state.asStateFlow()
    // 事件用 MutableSharedFlow(extraBufferCapacity = 8)
}
```

```kotlin
fun wishlistModule() = module {
    single { WishlistRepository(apiClient = get()) }
    viewModelOf(::WishlistViewModel)
    // 带参：viewModel { p -> DetailViewModel(p.get(), get()) }
}
```

- 在 `apps/shell/di/ClientKoin.kt` 的 `clientKoinModules()` 加入 `featureWishlistModule()`。
- 带参 ViewModel 参数使用单一 `data class XxxArgs`，页面调用：
  `koinViewModel<DetailViewModel>(key = "detail-$id", parameters = { parametersOf(DetailArgs(id)) })`。key 必须包含区分参数，避免不同详情复用旧 ViewModel。
- 导入 `org.koin.core.module.dsl.viewModel/viewModelOf`（`org.koin.compose.viewmodel.dsl.*` 已弃用）。

### 1.5 导航与页面

1. 在 `platform/navigation/AppDestination.kt` 增加类型安全目的地（声明 `requiresAuth` / `tab` / `routeKey`）。
2. 在 `apps/shell/SylvieApp.kt#AppDestinationHost` 增加 `when` 分支指向页面。
3. 页面内通过 `LocalAppNavigator.current`、`LocalUiMessenger.current` 交互；公共组件从 `platform:ui/components` 选用。
4. 页面风格遵循设计规范：白底卡片 12dp 圆角 + 1px 边框；品牌橙只用于主操作/价格/选中态；标题 15–18sp、正文 13–14sp、辅助 11–12sp；金额用 `PriceText`，时间用 `TimeUtils`，空/错/加载态用 `EmptyState/ErrorState/LoadingState`。
5. 文本颜色不要写死在 `Typography` 或自定义组件中：放在 `Surface(contentColor=...)` 内或显式指定 color，确保禁用按钮、Snackbar、弹层保持可读对比度。

### 1.6 校验与验收

```powershell
cd clients
.\gradlew verifyClientDependencies verifyClientContract
.\gradlew :modules:wishlist-impl:desktopTest :apps:shell:desktopTest
.\gradlew :apps:android:assembleDebug
```

---

## 2. 新增跨模块能力（api 端口）

1. 在**消费方** `api`（`com.sylvie.shop.client.<consumer>.api` 或 `.api.spi`）声明接口/模型（只用 `platform:core` / `platform:contract` 类型）。
2. 在**提供方** `impl` 实现接口并在其 Koin 模块 `single { ... } bind Port::class` 绑定。
3. 在 `gradle/module-rules.txt` 给消费方登记提供方模块；确认无环与角色约束。
4. `KoinGraphTest` 中补充对端口的解析断言（fail-fast，禁止 `getOrNull`）。
5. 现有实例：`CartFacade`（cart 提供，catalog/checkout/order/account/shell 消费）、`OrderCountsProvider`（order 提供，account 消费）。

> 导航不要通过模块依赖传递：统一走 `platform:navigation` 的 `AppNavigator`，跨模块页面只依赖目的地类型。

## 3. 新增平台能力（expect/actual）

1. 在 `platform:runtime`（或 `network`/`storage`/`ui`）`commonMain` 声明 `expect fun/class`；`androidMain` 与 `desktopMain` 提供 actual。
2. Android 全局上下文通过 `AndroidPlatform.init(application)` 提供；仅可在 Application 启动早期调用一次。
3. 若新增 `platform:*` 模块：同步更新
   - `settings.gradle.kts`、`platform/<name>/build.gradle.kts`；
   - `ClientRootPlugin` 中 `platformAllowedDeps`；
   - `apps/shell` 的 platform 依赖；
   - `docs/ARCHITECTURE.md` 平台清单。
4. `commonMain` 禁止 `android.*`/`java.*`/`javax.*`；网络实现只能放 `platform:network`；图片实现只能放 `platform:ui`。

## 4. 契约变更流程

```powershell
# 1. 更新 contracts/openapi.yaml（由后端维护/导出）
# 2. 重新生成客户端 DTO
.\gradlew generateClientContract
# 3. 调整仓储/页面（编译期会提示字段缺失）
# 4. 校验漂移并提交生成物
.\gradlew verifyClientContract
```

- 禁止手工编辑 `platform/contract/.../GeneratedModels.kt`。
- 只生成 `/api/portal/**` 可达 schema；新增 portal 接口会自动纳入生成范围。

## 5. 新增桌面端平台特性

- 窗口/托盘/单实例/快捷键/崩溃日志 → `apps/desktop/Main.kt`、`SingleInstance.kt`。
- 偏好设置（关闭到托盘、窗口位置、API 地址）→ `platform:storage/AppPreferences` + `apps/shell/SettingsScreen.kt`。
- 需要文件/通知/更新检查等通用能力 → 放 `platform:runtime` 的 `expect/actual`，并提供桌面/Android 两套实现与降级策略。
- 桌面分发：`./gradlew :apps:desktop:createDistributable` → `apps/desktop/build/compose/binaries/main/app/SylvieShop/SylvieShop.exe`；如需安装包，安装 WiX v3 并配置 `WIX_PATH` 与 `targetFormats(TargetFormat.Msi/Exe)`。

## 6. 代码风格与常见坑

- **AppResult 扩展**：`onSuccess/onFailure` 是 `com.sylvie.shop.client.core.result` 中的顶层函数，需显式 import（避免误用 `kotlin.Result`）；它们为 `inline`，可在 lambda 中安全调用 suspend 函数。
- **ViewModel 生命周期**：离开页面再进入会重新触发 `LaunchedEffect(Unit) { load() }`；需要保留草稿的场景（结算页）使用 `onEnter()` 区分首次加载与刷新。
- **游客购物车**：商品详情加购统一走 `CartFacade.addItem`，不要自己判断登录；登录成功后 `AuthViewModel` 调用 `mergeGuestCart()`。
- **幂等键**：结算页任何影响订单金额/内容的修改都要 `newIdempotencyKey()`；失败保留键重试，成功跳收银台。
- **图片**：统一 `SylvieImage`（自动补全 `/media`、支持 SVG、占位底色）；不要直接用 Coil 于业务模块。上传用 `FileUploader`（5MB、jpg/png/webp/gif、预签名 PUT 不带 Token）。
- **弹层**：用 `SylvieModalSheet`/`ConfirmDialog`，自动适配移动 BottomSheet 与桌面 Dialog；不要自己写 `Dialog` 分叉。
- **Snackbar**：统一 `LocalUiMessenger.current.show(...)`，已内置深底白字与 action 支持。
- **Android 联调**：雷电/夜神等模拟器默认网络别名不一定是 `10.0.2.2`，因此 Android 默认基址为 `http://127.0.0.1:8081`，需执行 `adb reverse tcp:8081 tcp:8081` 与 `adb reverse tcp:9000 tcp:9000`；局域网真机可在「设置 → 服务器地址」改电脑局域网 IP。
