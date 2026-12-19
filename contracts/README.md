# contracts — 跨端接口契约

`sylvie-b2c-shop/contracts/openapi.yaml` 是前后端（以及后续小程序 / KMP 客户端）的**唯一接口事实来源**。
前端只从契约生成类型，禁止手抄接口 DTO。

## 生成与使用

```powershell
# 重新生成 TS 类型（契约变更后执行）
cd frontend
pnpm --filter @sylvie/api-client generate
pnpm --filter @sylvie/api-client typecheck
```

- `frontend/packages/api-client/src/schema.d.ts` 由 `openapi-typescript` 生成，禁止手改。
- `@sylvie/api-client` 基于 `openapi-fetch`，提供：
  - `createApiClient({ baseUrl?, getAccessToken, refreshAccessToken, onAuthExpired })`：附加 Bearer Token、401 自动刷新并重试一次、**透明解包统一响应**、将业务错误统一为 `ApiError`；
  - `rawFetch(options, path, init)`：用于 CSV 导出等非 JSON 响应；
  - `apiCall(resultPromise)` / `unwrapResult(result)`：把 openapi-fetch 的 `{data,error}` 转为 `data` 或抛出 `ApiError`。

## 契约约定

1. **成功响应 schema 描述逻辑载荷（`data` 字段内容）**；后端实际线格式统一为 `{ "code": 0, "message": "ok", "data": <schema>, "traceId": "..." }`，由 `@sylvie/api-client` 在传输层解包。无返回数据的接口 `data` 为 `null`。
2. **错误响应**：HTTP 状态码表达协议层（400 参数、401 未登录/Token 过期、403 越权、404 不存在、409 状态冲突、429 限流、5xx 系统异常），响应体为 `ApiError`：`{ code, message, traceId, details?: [{field, message}] }`。业务码 5 位分区：1xxxx 通用、2xxxx 用户、3xxxx 商品、4xxxx 订单/购物车、5xxxx 支付、6xxxx 售后、7xxxx 营销、8xxxx 系统。
3. **鉴权**：`Authorization: Bearer <accessToken>`。前台接口 audience=`portal`，后台接口 `/api/admin/**` audience=`admin`；Token 不可混用。openapi 中 `securitySchemes.bearerAuth` 标注需登录接口（公开接口留空 security）。
4. **金额**：字符串（如 `"199.00"`），前端用整数分或 decimal.js 计算。
5. **时间**：ISO-8601 带 `+08:00` 偏移（如 `2026-12-19T10:30:00+08:00`）。
6. **分页**：请求 `page`（从 1 开始）与 `size`（默认 20，上限 100）；响应 `{ list, total, page, size }`。
7. **幂等**：下单接口要求 `Idempotency-Key` 请求头（UUID）；重复键返回同一订单。
8. **路由前缀**：前台 `/api/portal/**`，后台 `/api/admin/**`，健康检查 `/health/live`、`/health/ready`。

## 维护流程

- 后端新增/修改接口时同步更新 `openapi.yaml`（建议在对应模块的路由/DTO 变更同一提交中完成）。
- CI 校验契约可解析、可生成 TS 类型；破坏性变更需在 PR 描述中显式标注并在 `info.version` 递增次版本号。
- 本仓库当前由后端实现代码整理生成契约，Dart/Kotlin/TS 各端均从该文件产出客户端。
