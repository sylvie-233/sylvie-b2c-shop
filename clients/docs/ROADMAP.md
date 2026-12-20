# 客户端开发路线图与提交计划

> 原则：分阶段、分模块提交（Conventional Commits，直接提交 `main`）；每个阶段保持可编译、可运行、可验证。

## Phase 0 — 规范与骨架（✅ 已完成）

- [x] `clients/docs/ARCHITECTURE.md`、`MODULE_GUIDE.md`、`DESKTOP_UX.md`、`ROADMAP.md`
- [x] Gradle 9.8.2（腾讯镜像）+ AGP 9.4.1 + Kotlin 2.2.21 + Version Catalog
- [x] `build-logic` 约定插件：`kmp-library`（AGP 9 新 KMP 插件）、`kmp-compose`、`feature-api`、`feature-impl`
- [x] 契约代码生成 `ContractGenerator` 与 `verifyClientContract`
- [x] 依赖规范校验 `verifyClientDependencies`（白名单/角色/无环/API 纯度/源码边界）
- [x] Android SDK 37.1 & Gradle 9.x 升级、国内镜像配置、`.gitignore`

## Phase 1 — 平台底座（✅ 已完成）

- [x] `platform:core`：`AppResult/AppError/AppException`、`Money`（整数分）、`TimeUtils`（Asia/Shanghai）、`Validators`、`AppDispatchers`、`AppLog`、`AddressText`
- [x] `platform:contract`：由 `contracts/openapi.yaml` 生成 141 个 Portal DTO
- [x] `platform:runtime`：目录/剪贴板/外链/拨号/崩溃日志/默认 API 基址
- [x] `platform:storage`：SharedPreferences/Properties、KeyStore AES-GCM、Windows DPAPI、`AppPreferences`
- [x] `platform:session`：双 Token 安全持久化、登录态 StateFlow、过期事件
- [x] `platform:network`：Ktor 信封解包、错误映射、Bearer、401 单飞刷新重试、OPTIONAL 降级、预签名直传、媒体 URL
- [x] `platform:navigation`：类型安全目的地、分 Tab 返回栈、登录守卫、linkType 分发
- [x] `platform:ui`：设计 token/主题、30+ 自研组件、HTML 富文本、HTML 图片、Image Picker、PlatformBackHandler、自适应导航条/弹层

## Phase 2 — 购物车（✅ 已完成）

- [x] `modules:cart-api`：`CartFacade`（角标、加购、合并、同步）
- [x] 游客购物车本地持久化（上限 50 条 / 单 SKU 99）、登录合并、撤销删除
- [x] 购物车页：登录/游客双数据源、失效商品区、包邮进度、全选/批量删除/清空、桌面粘性结算卡、撤销 Snackbar

## Phase 3 — 订单与售后（✅ 已完成）

- [x] `modules:order-api`：`OrderCountsProvider`
- [x] 订单列表（全部/待付款/待发货/待收货/已完成/售后中，角标、分页、按钮矩阵、取消/确认收货/延长/物流/再次购买）
- [x] 订单详情（状态头、倒计时、物流轨迹展开、收货信息、售后记录、商品行操作、金额明细、订单信息、发票申请、状态进度、桌面汇总卡）
- [x] 售后列表/详情/申请（类型矩阵、原因字典、数量/金额校验、凭证上传、取消/寄回/申诉、时间线）
- [x] 评价晒单（评分、内容、9 图上传、匿名、待审提示）

## Phase 4 — 账号与会员（✅ 已完成）

- [x] 登录/注册（验证码/密码/注册、60s 倒计时、devCode 自动填充、演示账号一键填入、点击式新登录页）
- [x] 我的：会员卡、订单 5 宫格角标、资产（积分/券/收藏/足迹）、工具列表（未读角标、图标胶囊）
- [x] 个人资料（头像预签名上传、昵称/性别、脏检查、重置）
- [x] 收货地址列表/编辑（默认地址、标签、删除确认、直辖市去重）
- [x] 积分（余额 + 类型筛选 + 分页）、收藏（商品批量补全、管理/批量取消）、足迹（按日分组、单删/清空）
- [x] 消息中心（类型 Tab、展开即已读、全部已读、未读角标）、我的优惠券（4 状态 Tab）
- [x] 账户安全（改密、换绑双验证码、注销 7 天冷静期）

## Phase 5 — 商品域（✅ 已完成）

- [x] 首页：公告轮播条、Banner 自动轮播、金刚区自适应网格、专题卡、商品楼层、为你推荐、桌面/移动自适应
- [x] 分类：左一级 + 右二/三级磁贴，链接定位一级类目，磁贴数量自适应列数
- [x] 搜索：历史（10 条）、热搜、280ms 防抖联想、清空确认
- [x] 商品列表：综合/销量/价格升降/新品排序、品牌+属性+价格筛选、无限滚动、空态引导
- [x] 商品详情：图库/缩略图/预览、价格区间/会员价/活动倒计时、SKU 选择算法（纯函数 + 6 项单测）、限购/库存、收藏、足迹、到货提醒、图文详情、参数/包装清单、问答预览、猜你喜欢
- [x] 商品评价（好评率/星级分布、筛选/排序、点赞、追评 9 图、商家回复）
- [x] 商品问答（提问/回答、匿名、商家标识、审核提示）

## Phase 6 — 结算与支付（✅ 已完成）

- [x] 结算：购物车/立即购买两种入口、地址选择弹层、优惠券弹层（可用/不可用与原因）、积分开关、发票填写（个人/企业/不开发票）、备注、实时重算、金额更新提示
- [x] 下单：`Idempotency-Key`（字段变化重置、失败保留）、`source=3/4`、40003 自动重算
- [x] 收银台：订单校验/取消态、倒计时超时、恢复待支付单、创建支付、mock 支付 + 1.5s×20 轮询、主动查询、取消订单、桌面/移动提交栏
- [x] 实机验证：登录 → 购物车 → 结算 → 提交订单 → 模拟支付 → 订单待发货

## Phase 7 — 营销与内容（✅ 已完成）

- [x] 领券中心（类型筛选、领取状态、进度、登录拦截、领后刷新）
- [x] 活动列表/详情（类型 Tab、状态与倒计时、曝光/点击埋点、商品进度/限购、售罄/未开始/已结束）
- [x] 公告列表/详情（置顶、HTML 渲染）、帮助中心（分类/搜索防抖/分页）、文章详情
- [x] 专题页（封面、轮播、金刚区、商品、公告）
- [x] 客服中心（在线客服/电话/帮助入口、工单列表分页、新建工单 5-1000 字 + 5 图）
- [x] 工单详情（聊天气泡、回复、关闭确认、图片预览）

## Phase 8 — 双端应用壳、桌面能力与打包（✅ 已完成）

- [x] `apps:shell`：Koin 装配、`SylvieApp`、全部 36 个目的地映射、自适应顶栏/底栏、登录失效、Snackbar 深底白字、Coil SVG、设置页
- [x] Android：Application/MainActivity、edge-to-edge、自适应图标、`adb reverse` 默认地址、debug APK 17MB
- [x] Desktop：main、窗口状态记忆、最小尺寸、单实例唤起、托盘、快捷键、Skia 品牌图标、崩溃日志、DPAPI
- [x] 打包：`createDistributable` → `SylvieShop.exe`（app-image 138MB，独立启动验证通过）
- [x] 视觉修正：全局按钮文字继承、Snackbar 对比度、禁用按钮对比度、登录页重设计、地址直辖市去重、SKU 弹层文案、活动封面 Fit、导航网格居中

## Phase 9 — 测试与文档（✅ 已完成）

- [x] 单测：`MoneyTest`、`TimeUtilsTest`、`NavigatorTest`、`ApiClientTest`（信封/刷新/失败清态/可选鉴权/错误映射）、`SkuSelectorTest`（6 项）、`KoinGraphTest`
- [x] 校验：`verifyClientDependencies`、`verifyClientContract` 通过
- [x] 文档：架构规范、模块指南、桌面 UX、路线图、README；双端截图

## 后续规划（P3+）

- [ ] **Windows 安装包**：接入 WiX v3 生成 MSI/EXE 安装器（当前便携目录 exe）
- [ ] **自动更新检查**：版本清单 + 提示下载，非静默更新
- [ ] **真实支付/登录/短信/物流渠道**：后端扩展契约后接入微信/支付宝；客户端无需改页面结构
- [ ] **统一埋点**：封装 `/api/portal/track/events`，页面曝光/下单/支付事件与 Web/小程序共口径
- [ ] **离线缓存**：SQLDelight（KMP）缓存首页/分类/订单摘要；图片磁盘缓存及大小上限
- [ ] **通知与托盘增强**：支付成功/到货提醒托盘通知、Android 通知渠道
- [ ] **Gradle 10 迁移**：替换 `by getting` 等弃用 DSL；评估移除 AGP 兼容开关、迁移 Android app 到内置 Kotlin
- [ ] **iOS 目标**：commonMain 已可复用，新增 iosMain 与 Xcode 壳即可扩展
