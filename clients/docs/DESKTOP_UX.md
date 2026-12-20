# Windows 桌面端体验设计说明

> 背景：市面 B2C 客户端以移动端为主，桌面端多为电商 PC 网页或商家工具。本桌面端定位为**买家侧完整商城桌面客户端**，与 Android 共享业务与页面实现，但在信息架构、交互密度与平台能力上按桌面习惯单独收口。

## 1. 设计目标

1. **不是把手机界面拉宽**：桌面窗口 ≥ 1024×700，默认 1280×820，采用持久顶部导航、多列网格、分栏详情与右侧粘性结算/汇总卡，充分利用横向空间。
2. **保持双端一致**：色彩、组件、文案、状态机与 Android 完全一致（同一套 `platform:ui` 组件与 feature 页面），只通过 `LayoutMode.Expanded` 切换布局形态。
3. **原生桌面习惯**：鼠标悬停反馈、手型指针、标准对话框而非底部弹层、键盘快捷键、窗口位置记忆、系统托盘、单实例唤起、崩溃日志落盘。

## 2. 信息架构与布局

| 区域 | 移动端（Compact / Medium） | 桌面端（Expanded，≥900dp） |
| --- | --- | --- |
| 主导航 | 底部 Tab（首页/分类/购物车/我的）+ 二级页顶部返回栏 | 顶部 64dp 持久导航：品牌 · 首页/分类/购物车/我的 · 搜索框 · 订单 · 购物车角标 · 账号菜单 · 设置 |
| 页面二级标题 | `SylvieTopBar` 返回箭头 + 标题 | 内容区 `DesktopBreadcrumbBar`（返回 + 标题，居中最大宽 1200dp） |
| 首页 | 2 列商品瀑布、4 列金刚区 | 4 列商品瀑布、4–6 列金刚区（按数量自适应居中）、最大宽 1200dp |
| 分类 | 左 96dp 一级列表 + 右 3 列磁贴 | 左 200dp 一级列表 + 右 5 列磁贴，居中最大宽 1200dp |
| 搜索/列表 | 顶部搜索页、2 列商品 | 顶栏搜索直达结果页、4 列商品 + 筛选弹窗 |
| 商品详情 | 单列纵向滚动 + 底部购买栏 + SKU 底部弹层 | 左右分栏：左图库（含缩略图），右购买面板；SKU 规格/数量/加购/立即购买/收藏**内联**展示，无需弹层 |
| 购物车 | 纵向列表 + 底部结算条 | 左列表 + 右 320dp 粘性「结算明细」卡（包邮进度、合计、去结算、管理/清空） |
| 结算 / 收银台 | 单列滚动 + 底部提交/支付栏 | 左表单 + 右 320dp 汇总/支付卡 |
| 订单详情 | 单列 + 底部操作栏 | 左详情分栏卡 + 右 320dp 状态与操作汇总卡 |
| 弹层 | Material3 BottomSheet | 居中 Dialog（`SylvieModalSheet` 自适应） |

所有页面内容宽度统一通过 `SylvieScreenContainer` / `widthIn(max = 1200.dp)` 居中，避免超宽屏元素拉伸。

## 3. 桌面端专属交互

- **键盘快捷键**：
  - `Ctrl+1/2/3/4`：切换首页 / 分类 / 购物车 / 我的
  - `Ctrl+K`：打开搜索页
  - `Alt+←`：返回上一页（与 `AppNavigator.pop()` 共享返回栈）
  - `Esc`：关闭弹层/对话框（Material3 默认行为）
- **悬停反馈**：`SylvieCard` 悬停时边框变品牌浅橙、阴影抬升；可点击元素统一 `PointerIcon.Hand`；导航 pill 悬停高亮。
- **账号菜单**：顶栏账号下拉包含 个人中心 / 我的订单 / 账户与设置 / 退出登录；退出前二次确认。
- **桌面设置**：「关闭窗口时最小化到系统托盘」开关；窗口位置/尺寸自动持久化到 `%LOCALAPPDATA%/SylvieShop/sylvie_prefs.properties`；服务器地址可切换（本地/局域网）。
- **窗口行为**：最小尺寸 1024×700；记忆位置并校验不落出屏幕；默认 1280×820 居中。

## 4. Windows 平台能力

| 能力 | 实现位置 | 说明 |
| --- | --- | --- |
| 单实例 | `apps/desktop/SingleInstance.kt` | `instance.lock` 文件锁 + 本机随机端口监听；再次启动发送 `SHOW` 唤起并置前旧窗口后退出 |
| 系统托盘 | `apps/desktop/Main.kt`（Compose `Tray`） | 托盘菜单：显示主窗口 / 退出；工具提示「Sylvie 商城」；与窗口共用 Skia 动态绘制的品牌图标 |
| 关闭到托盘 | `AppPreferences.minimizeToTray` | 默认关闭（关闭即退出）；可在设置开启，开启后关闭按钮隐藏窗口，托盘菜单可退出 |
| 崩溃日志 | `platform:runtime` `installCrashHandler()` | 未捕获异常写入 `%LOCALAPPDATA%/SylvieShop/logs/crash-yyyyMMdd.log`（含线程与栈） |
| 数据安全 | `platform:storage` | 会话 Token 使用 Windows DPAPI（JNA `Crypt32Util`）按当前用户加密存储 |
| 外链 / 剪贴板 | `platform:runtime` | 外链打开系统浏览器；复制订单号/链接给出 Snackbar 反馈 |
| 图片渲染 | `platform:ui` + Coil 3 + Batik（`apps:shell` desktopMain） | 后端 SVG（含 `<text>` 文案与 CSS 样式）由 Batik 光栅化后交给 Coil；普通位图走 Coil 默认解码，统一圆角裁剪与占位底色 |
| 打包 | `apps/desktop` Compose `createDistributable` | app-image 内含 `SylvieShop.exe` + 裁剪 JRE（138MB）；图标 `icon.ico` |

### 尚未纳入（路线图）

- **MSI / EXE 安装包**：需 WiX Toolset v3（`WIX_PATH` 或默认自动下载），加入 `targetFormats(TargetFormat.Msi/Exe)` 即可由 `jpackage` 生成；当前默认便携目录。
- **自动更新检查**：规划为启动时请求版本清单 → 有新版提示版本说明与下载链接（不做静默替换）；当前设置页显示版本信息。
- **系统通知**：支付成功/到货提醒可接入托盘通知（`TrayState.sendNotification`）与 Android NotificationChannel。

## 5. 为何不在桌面使用底部 Tab / 底部弹层

- 桌面鼠标轨迹以顶部/右侧为主，底部 Tab 离光标远且浪费横向空间；顶部导航 + 右侧汇总卡更贴近 PC 电商与桌面生产力软件。
- 桌面窗口高度有限，底部 BottomSheet 会遮挡内容并触发滚动锁定；居中 Dialog 更符合 Windows 惯例，也便于表单校验与键盘操作。
- 商品详情将 SKU 选择内联到右侧购买面板，减少一次模态切换，符合 JD/淘宝 PC 端的高效决策路径。

## 6. 验证记录

- 打包 exe 独立启动截图：首页、导航、SVG 图片与远程 API 正常（`/apps/desktop/build/compose/binaries/main/app/SylvieShop/SylvieShop.exe`）。
- 单实例验证：二次启动立即退出（exit=0），首实例窗口保持唯一。
- 窗口关闭保存位置，再次启动恢复尺寸与坐标。
