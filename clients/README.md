# Sylvie 商城客户端（Kotlin Multiplatform · Android + Windows 桌面）

> 与 `backend`、`frontend`（Web / Admin / 小程序）共用 `contracts/openapi.yaml` 与演示后端的买家侧客户端。
> 一套 `commonMain` 业务与 Compose 页面同时产出 **Android APK** 与 **Windows 桌面 exe**；目录结构按 `platform / modules(api+impl) / apps` 规范组织，可直接作为其它 Kotlin（Android + Windows）项目的模板。

![桌面端首页](docs/screenshots/desktop-home.png)

| Android · 首页 | Android · 登录 |
| --- | --- |
| ![Android 首页](docs/screenshots/android-home.png) | ![Android 登录](docs/screenshots/android-login.png) |

| Android · 商品详情 | Android · 确认订单 |
| --- | --- |
| ![Android 商品详情](docs/screenshots/android-product.png) | ![Android 确认订单](docs/screenshots/android-checkout.png) |

## 功能范围

- **首页**：公告轮播条、Banner 自动轮播、金刚区、专题卡、楼层商品、为你推荐；桌面/移动响应式。
- **分类与搜索**：一/二/三级类目浏览、历史/热搜/联想、关键词搜索、销量/价格/新品排序、品牌+属性+价格筛选、无限滚动。
- **商品详情**：图库与缩略图、会员价/活动价与倒计时、SKU 多维选择（限购、库存、售罄到货提醒）、收藏、足迹、图文详情、参数/包装清单、评价摘要、问答预览、推荐。
- **购物车**：游客本地车（上限 50 条 / 单 SKU 99）、登录合并、失效区、包邮进度、批量删除与撤销、桌面粘性结算卡。
- **交易**：结算预览（地址/优惠券/积分/发票/备注）、幂等下单、收银台（mock 支付 + 订单轮询、主动查询、取消、超时）、订单列表/详情、物流轨迹、确认收货/延长、再次购买、发票申请。
- **售后与评价**：售后申请/详情/取消/寄回物流/申诉，评价晒单（评分 + 9 图 + 匿名）。
- **会员**：登录/注册（验证码/密码、演示账号一键填入）、我的、资料与头像上传、地址簿、积分、收藏、足迹、消息中心、券包、账户安全（改密/换绑/注销）。
- **营销与内容**：领券中心、限时活动（列表/详情/埋点）、公告、帮助中心、文章、专题、客服中心与工单。
- **桌面端能力**：顶部导航、分栏详情、内联 SKU、粘性汇总、键盘快捷键、窗口位置记忆、单实例唤起、系统托盘、关闭到托盘、DPAPI 安全存储、崩溃日志、便携 exe 打包。

## 技术基线

| 项 | 版本 / 说明 |
| --- | --- |
| 构建 | Gradle **9.8.2**（腾讯云镜像，`gradle/wrapper`）、AGP **9.4.1**、Kotlin **2.2.21**、JDK 21 |
| Android | 新 AGP KMP 插件 `com.android.kotlin.multiplatform.library`；`compileSdk = 37.1`、`targetSdk = 37`、`minSdk = 26`，Jetpack Compose |
| Desktop | Compose Multiplatform **1.9.3**（JVM 17 字节码），`jpackage` app-image |
| 网络 / DI / 图片 | Ktor Client 3.3.3、Koin 4.1.1、Coil 3.3.0（含 SVG） |
| 存储 | AndroidKeyStore AES-GCM / Windows DPAPI（JNA）、SharedPreferences / Properties |
| 契约 | `contracts/openapi.yaml` → `platform:contract` 生成 141 个 DTO（禁止手改） |

## 目录结构

```text
clients/
├── build-logic/            # 约定插件、契约生成、依赖规范校验
├── gradle/                 # Version Catalog、module-rules / module-roles、wrapper
├── platform/               # 技术底座：core / contract / runtime / storage / session / network / navigation / ui
├── modules/                # 7 个业务模块，各拆 api（契约）+ impl（data/domain/ui/di）
│   ├── account  catalog  cart  checkout  order  marketing  content
├── apps/
│   ├── shell/              # 双端共享组合根：Koin 装配、SylvieApp、全部页面路由、自适应壳
│   ├── android/            # Android 壳：Application / MainActivity / 清单资源
│   └── desktop/            # Windows 壳：窗口 / 托盘 / 单实例 / 快捷键 / 打包
└── docs/                   # 架构规范、模块开发指南、桌面 UX、路线图
```

- [架构规范](docs/ARCHITECTURE.md)：模块职责、依赖白名单、api/impl 边界、数据流、设计系统、模板复用步骤。
- [模块开发指南](docs/MODULE_GUIDE.md)：新增业务模块 / 跨模块端口 / 平台能力 / 契约变更的逐步清单。
- [Windows 桌面端体验设计](docs/DESKTOP_UX.md)：布局取舍、快捷键、托盘/单实例/打包与后续规划。
- [路线图](docs/ROADMAP.md)：阶段完成情况与后续计划。

## 环境要求

1. JDK 21：`JAVA_HOME` 指向 JDK 21（本机 `D:\MyApp\java21\jdk-21.0.13.1+2`）。
2. Android SDK：`ANDROID_HOME`（本机 `D:\MyApp\android\sdk`），需包含 **Platform 37.1**（`platforms/android-37.1`）与 Build-Tools 37。
3. 后端全栈运行在 `http://127.0.0.1:8081`（RustFS 对象存储 `9000` 用于头像/凭证上传）：

```powershell
# 仓库根目录
docker compose -f deploy/docker-compose.dev.yml up -d
cd backend; .\gradlew :app:run
# 或：pwsh ./manage.ps1 up（全栈 Docker）
```

## 国内镜像

- Gradle 发行包：`gradle/wrapper/gradle-wrapper.properties` → `https://mirrors.cloud.tencent.com/gradle/gradle-9.8.2-all.zip`。
- 插件与依赖：`settings.gradle.kts` 与 `build-logic/settings.gradle.kts` 统一前置
  `maven.aliyun.com`（google / gradle-plugin / public / central）+ 腾讯云 + 华为云镜像，官方源仅兜底；`RepositoriesMode.FAIL_ON_PROJECT_REPOS` 禁止模块私自添加仓库。
- 本机无全局 `init.d` 依赖，仓库自身即可在新机器上直接拉取。

## 运行 Android 端

Android 默认后端地址为 `http://127.0.0.1:8081`，通过 `adb reverse` 访问本机后端，并让后端返回的预签名上传/媒体地址（`127.0.0.1:9000`）在模拟器/真机上可达（兼容雷电、夜神等模拟器与 USB 真机）：

```powershell
adb devices
adb reverse tcp:8081 tcp:8081
adb reverse tcp:9000 tcp:9000

cd clients
.\gradlew :apps:android:assembleDebug
adb install -r apps/android/build/outputs/apk/debug/android-debug.apk
adb shell am start -n com.sylvie.shop.client.debug/com.sylvie.shop.client.android.MainActivity
```

- APK 输出：`clients/apps/android/build/outputs/apk/debug/android-debug.apk`（debug 包名 `com.sylvie.shop.client.debug`）。
- 连接局域网后端：应用内「我的 → 设置 → 服务器地址」填写 `http://<电脑局域网IP>:8081`（修改后需重新登录）。
- 发布证书：在 `apps/android/build.gradle.kts` 的 `release` 配置中注入环境变量/本地 keystore；仓库不内置任何密钥。
- 已在雷电模拟器（Android 14 / x86_64 / 900×1600）验证完整交易链路。

## 运行 Windows 桌面端

```powershell
cd clients
# 开发热运行
.\gradlew :apps:desktop:run

# 构建便携可执行程序（app-image，内置裁剪 JRE）
.\gradlew :apps:desktop:createDistributable
# 产物：apps/desktop/build/compose/binaries/main/app/SylvieShop/SylvieShop.exe
```

- 产物目录整体可拷贝分发（约 138MB，含 `SylvieShop.exe`、`app/`、`runtime/`）；**无需本机安装 JDK**。
- 默认直接生成便携 exe，不依赖 WiX；如需 MSI/EXE 安装包，安装 [WiX Toolset v3](https://github.com/wixtoolset/wix3/releases) 并设置 `WIX_PATH`，在 `apps/desktop/build.gradle.kts` 中追加 `TargetFormat.Msi` / `TargetFormat.Exe`。
- 桌面特性：单实例唤起、系统托盘、关闭到托盘（设置开启）、窗口位置记忆、`Ctrl+1/2/3/4` 切 Tab、`Ctrl+K` 搜索、`Alt+←` 返回、DPAPI 会话加密、崩溃日志 `%LOCALAPPDATA%/SylvieShop/logs`。
- 数据目录：`%LOCALAPPDATA%/SylvieShop`（可用环境变量 `SYLVIE_CLIENT_HOME` 覆盖）。

## 演示账号

| 端 | 账号 | 密码 | 说明 |
| --- | --- | --- | --- |
| Android / Windows | `13800138000` | `123456` | 演示会员（500 积分、默认地址、示例订单/收藏/足迹/消息）；登录页「演示账号」可一键填入 |
| 管理后台 | `admin` | `Admin@123456` | 如同时验证发货/售后审核，使用 Web 管理后台 |

本地默认支付为 mock 渠道：收银台点击「确认支付」将创建支付单、调用 `mock-pay` 并轮询订单直至支付成功。

## 校验与测试

```powershell
cd clients
.\gradlew verifyClientDependencies verifyClientContract   # 模块规范 + 契约一致性
.\gradlew :platform:core:desktopTest :platform:navigation:desktopTest `
          :platform:network:desktopTest :modules:catalog-impl:desktopTest :apps:shell:desktopTest
.\gradlew build                                           # 全量编译 + 测试 + 校验
```

已覆盖测试：金额整数分、上海时区/倒计时、导航返回栈与登录守卫、API 信封/鉴权刷新/失效清态/可选鉴权/错误映射、SKU 选择算法（6 项）、Koin 生产依赖图可解析性。

## 已知边界

- 真实微信/支付宝支付、微信登录、真实短信/物流渠道未接入，默认 mock；接入时仅需扩展后端契约与对应 `data/` 实现。
- 桌面端默认产出便携 app-image；MSI/EXE 安装器需 WiX。自动更新检查、系统通知、SQLDelight 离线缓存、统一埋点上报已列入 [ROADMAP](docs/ROADMAP.md)。
- 后端演示图片为 SVG，Android 软解较慢的模拟器首次加载可能稍慢（Coil SVG 解码）；真机/桌面流畅。
- Gradle 10 迁移项：构建脚本中少量 `by getting` 弃用 DSL（当前 Gradle 9.8.2 正常工作）。
