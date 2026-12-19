# frontend — Web / Admin Monorepo

pnpm 10 + Turborepo 工作区，包含：

| 包 | 说明 |
| --- | --- |
| `apps/web` | 前台商城（Next.js 15 App Router + React 19 + Tailwind CSS 4，PC/H5 响应式） |
| `apps/admin` | 管理后台（React 19 + Vite 7 + React Router 7 + ECharts 5） |
| `packages/ui` | 全自研组件库（**禁止引入成套 UI 组件库**），30 个组件 + 78 个内联 SVG 图标 |
| `packages/shared` | 金额（整数分 / decimal.js）、时间、脱敏、状态枚举与文案映射 |
| `packages/api-client` | 由 `contracts/openapi.yaml` 生成的类型 + openapi-fetch 封装 |
| `packages/config-*` | ESLint 9 flat config / tsconfig 预设 / Tailwind 4 主题 token |

## 命令

```powershell
pnpm install
pnpm turbo run dev --filter=web      # 前台 :3000
pnpm turbo run dev --filter=admin    # 后台 :5173
pnpm turbo run typecheck lint build
pnpm --filter @sylvie/api-client generate   # 契约变更后重新生成类型
```

开发代理：web（Next rewrites）与 admin（Vite proxy）均把 `/api`、`/media` 转发到 `http://127.0.0.1:8081`。

## 设计系统

- 主题 token 在 `packages/config-tailwind/theme.css`：品牌橙 `brand-500 #ff5a1f`，暖中性色 `ink-*`，语义色 `success/warning/danger/info`，圆角/阴影/字体 token。
- 全自研基础组件：`Button`、`Input`、`Textarea`、`Select`、`Checkbox`、`Radio`、`Switch`、`Modal`、`Drawer`、`Toast`、`Tooltip`、`Tabs`、`Pagination`、`Tag`、`Badge`、`Card`、`Empty`、`Skeleton`、`Spinner`、`Icon`、`ConfirmDialog`。
- 业务组件：`PriceText`、`Countdown`、`QuantityStepper`、`StatusBadge`、`FormField`、`SearchInput`、`DataTable`（分页/列显隐/导出/骨架）、`ImageUpload`。
- `ToastProvider` 挂在应用根部；通过 `useToast()` 调用 `toast.success/error/info`。

## 接口调用约定

- `packages/api-client`：`createApiClient({ baseUrl, getAccessToken, refreshAccessToken, onAuthExpired })`。
  - 自动附加 `Authorization: Bearer <token>`；
  - 401 时调用 `refreshAccessToken()` 并重试一次，失败触发 `onAuthExpired`；
  - 透明解包后端 `{ code, message, data, traceId }` 信封；业务失败统一为 `ApiError`（`code/message/traceId/details`）。
- 使用 `apiCall(client.GET("/api/portal/products", { params: { query: { page, size } } }))` 直接拿到 `data`，失败抛 `ApiError` 由页面统一 Toast。
- CSV 导出等非 JSON 响应使用 `rawFetch(options, path)`。
- 前台 Token 存于 `localStorage`（zustand persist），刷新令牌轮换；后台独立存储/admin audience。
- 金额展示/计算只用 `@sylvie/shared` 的整数分或 `decimal.js`；接口金额均为字符串。

## 权限（后台）

- 登录返回 `admin.menus`（菜单树）与 `admin.permissions`（权限码列表）；超级管理员返回全部权限码。
- 侧边栏按 `menus` 渲染；路由守卫校验权限码，按钮级操作按 `permissions.includes('xxx')` 控制显隐（权限码见 `backend/dev-guides/PERMISSIONS.md`）。前端隐藏仅为体验层，后端仍强制校验并返回 403。

## 演示账号

- 前台：`13800138000` / `123456`（或任意手机号 + mock 验证码，开发模式接口返回 `devCode`）。
- 后台：`admin` / `Admin@123456`；其他角色（运营/客服/财务/仓储）可在「系统管理 → 管理员」创建。
