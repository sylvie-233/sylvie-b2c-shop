# Sylvie 商城微信小程序（原生）

原生 WXML / WXSS / TypeScript 实现的微信小程序端，复用 `contracts/openapi.yaml` 作为唯一接口事实来源，不引入 TDesign / WeUI 等成套组件库，全部基础与业务组件自研。

- AppID：`wx646d4c8fe2c11586`
- 项目根目录：`frontend/apps/mini`（`project.config.json` 所在目录）
- 小程序根目录：`frontend/apps/mini/miniprogram`
- 本地后端：`http://127.0.0.1:8081`

## 运行与校验

```powershell
# 1. 启动后端（Docker 全栈或本机 gradle :app:run 均可）
cd D:\Project\sylvie-b2c-shop\backend
.\gradlew :app:run

# 2. 生成契约类型（由 @sylvie/api-client 的 openapi-typescript 产物同步）
cd D:\Project\sylvie-b2c-shop\frontend
pnpm install
pnpm --filter @sylvie/mini generate:api

# 3. 静态检查
pnpm --filter @sylvie/mini typecheck
pnpm --filter @sylvie/mini lint
```

在微信开发者工具中「导入项目」选择 `frontend/apps/mini`，AppID 使用 `wx646d4c8fe2c11586`。本地联调前确认：

1. 详情 → 本地设置 → 勾选「不校验合法域名、web-view（业务域名）、TLS 版本以及 HTTPS 证书」；
2. 后端监听 `127.0.0.1:8081`，`project.config.json` 中已设置 `urlCheck: false`；
3. 本地资源图片为后端 `/media/...` 相对路径，小程序通过 `resolveMediaUrl` 自动补全到 API 源（开发环境为 HTTP，DevTools 会提示升级 HTTPS，生产部署改为 HTTPS 域名即可）。

真机预览 / 发布前必须：

- 在 `miniprogram/config.ts` 的 `release` 中配置已备案的 HTTPS API 域名；
- 在小程序后台配置 request / uploadFile / downloadFile 合法域名（对象存储预签名直传域名、媒体域名）；
- 完成隐私保护指引、用户协议与对应类目资质；
- 真实微信支付与微信登录接入见下方「后端依赖与已知边界」。

## 目录结构

```
frontend/apps/mini
├── project.config.json          微信开发者工具配置（appid、TS 编译插件、miniprogramRoot）
├── scripts/generate-api-types.mjs  同步 contracts → miniprogram/types/api-schema.d.ts
├── tsconfig.json / eslint.config.mjs
└── miniprogram
    ├── app.ts / app.json / app.wxss
    ├── config.ts                按 envVersion 选择 API 基址，支持本地存储 sylvie_api_base 覆盖
    ├── types/                   契约类型别名（来自 openapi schema）与全局 IAppOption
    ├── styles/                  tokens.wxss（与 theme.css 对齐）+ base.wxss（全局基础样式）
    ├── assets/icons/            全自研 PNG 图标（静态资源，无第三方图标库）
    ├── assets/tabbar/           tabBar 图标
    ├── services/                request / session / auth / cart / upload / track
    ├── utils/                   format（金额整数分、上海时区）/ constants / sku / navigate / events / url
    ├── components/              icon / price / empty / product-card / stepper / uploader / sku-popup / logistics-popup
    ├── pages/                   主包：首页 / 分类 / 购物车 / 我的
    ├── pkg-product/             商品分包：详情 / 搜索 / 列表 / 评价 / 问答
    ├── pkg-order/               交易分包：结算 / 收银台 / 订单列表 / 订单详情 / 售后列表 / 售后详情 / 申请售后 / 评价
    ├── pkg-member/              会员分包：登录 / 资料 / 地址 / 地址编辑 / 积分 / 优惠券 / 收藏足迹 / 消息 / 账户安全
    ├── pkg-marketing/           营销分包：领券中心 / 活动列表 / 活动详情
    └── pkg-content/             内容分包：公告 / 公告详情 / 帮助中心 / 文章 / 专题 / 客服中心 / 工单详情
```

## 页面与分包策略

- **主包**：只放首页、分类、购物车、我的与公共组件/服务，按《功能设计文档》控制主包体积（当前约 310KB，远低于 1.5MB 上限）。
- **分包**：商品详情与订单流程全部进入分包，`preloadRule` 在首页/分类预加载 `pkg-product`、购物车预加载 `pkg-order`、我的预加载会员/营销/内容分包。
- **组件按需注入**：开启 `lazyCodeLoading: requiredComponents`，每个页面在自身 JSON 中按需声明使用的组件。

## 核心约定

- **请求层**：`services/request.ts` 封装 `wx.request`，自动解包 `{ code, message, data, traceId }`，附带 `Authorization: Bearer`，401 时单飞刷新 refreshToken 并重试一次，失败清理登录态并跳转登录页；网络错误统一为「网络连接异常，请检查网络后重试」。
- **登录态**：`services/session.ts` 使用 `wx.setStorageSync('sylvie_mini_auth_v1')` 持久化 accessToken / refreshToken / member；`wx.login` 不可用时的降级方案见下。
- **游客购物车**：本地 `sylvie_mini_guest_cart_v1` 持久化，登录/注册成功后调用 `POST /api/portal/cart/merge` 合并；游客点击结算会先登录，登录返回后自动继续结算。
- **金额与时间**：金额只在整数分上运算（`utils/format.ts`），展示千分位 + 两位小数；时间统一按 Asia/Shanghai 展示，倒计时按秒刷新。
- **下单**：`POST /api/portal/orders` 必带 `Idempotency-Key`，`source=2`（小程序）；优惠券「不使用」时显式传 `couponRecordId=0`，避免服务端自动选券。
- **支付**：创建支付单固定 `channel=1`（微信支付）、`tradeType=1`（JSAPI）。若返回 `mock=true`，点击「确认支付」调用 `/mock-pay` 并轮询订单状态直至支付成功；若未来契约补充 `timeStamp/nonceStr/package/signType/paySign`，`payWithWechat` 会直接调用 `wx.requestPayment`。
- **图片上传**：`POST /api/portal/files/presign` 获取预签名后，`wx.request` PUT ArrayBuffer 直传对象存储，要求上传域名合法且 `Content-Type` 与申请一致。
- **埋点**：`services/track.ts` 上报页面曝光（eventType 0/1）与下单/支付事件（eventType 2/3），失败静默不影响主流程。
- **样式**：设计 token 与 `frontend/packages/config-tailwind/theme.css` 对齐（品牌橙 `#ff5a1f`、ink 中性色），统一 rpx 间距、圆角、阴影与卡片/按钮/标签/弹层规范。

## 后端依赖与已知边界

1. **微信登录未接入**：当前后端与契约只提供手机号 + 短信验证码 / 密码登录与注册，没有 `wx.login` 换 openid、手机号快速验证接口。小程序现阶段使用手机号 + 验证码 / 密码登录（演示会员：`13800138000` / `123456`）；接入微信一键登录需后端新增契约与接口后替换登录页入口。
2. **真实微信支付未接入**：`PaymentDto` 暂无 JSAPI 调起支付所需参数，`PAY_PROVIDER=wechat` 会明确拒绝。本地使用 mock 渠道完成「确认支付 → 轮询订单 → 支付成功」闭环；真实支付需后端实现微信支付适配器并在契约中返回 `wx.requestPayment` 参数。
3. **图片 HTTP 提示**：本地媒体地址为 `http://127.0.0.1:8081/media/...`，DevTools 会提示图片链接应升级 HTTPS；生产环境改为 HTTPS 域名即可。
4. **小程序订阅消息**：当前后端仅站内信通知，未接入微信订阅消息模板下发；下单/支付成功后站内信可在消息中心查看。
5. **外部链接运营位**：Banner/金刚区 `linkType=4` 的外链在微信小程序内无法直接打开，当前复制链接并提示在浏览器中打开；如需内嵌需配置业务域名并使用 `web-view`。
6. **退款审核等管理端能力**：售后申诉、退款审核仍在 Web 管理后台完成；小程序端提供会员侧申请、进度、寄回物流、撤回与申诉。

## 验证记录

- `pnpm --filter @sylvie/mini typecheck` 通过
- `pnpm --filter @sylvie/mini lint` 通过
- 微信开发者工具编译预览通过：主包约 310KB，总包约 790KB
- 开发者工具模拟器跑通：首页 → 商品详情/SKU 选择 → 加购 → 购物车 → 结算 → 提交订单 → 收银台 → 确认支付 → 支付成功 → 订单详情 → 售后申请；以及登录、会员中心、地址、积分、优惠券、收藏/足迹、消息、账户安全、领券中心、活动、公告、帮助、专题、客服工单等页面巡检。
