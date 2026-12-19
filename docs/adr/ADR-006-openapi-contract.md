# ADR-006：以 OpenAPI 契约作为跨端唯一事实来源

- 状态：已采纳（2026-12-19）
- 背景：四端（web/admin/mini/clients）类型不一致会导致大量联调成本。
- 决策：`contracts/openapi.yaml` 为唯一接口定义；后端实现并维护契约，前端通过 `openapi-typescript` 生成 `packages/api-client` 类型并用 `openapi-fetch` 调用；禁止手抄 DTO。契约变更在 CI 中 diff 校验，破坏性变更需显式标注并升级版本。
- 理由：从流程上消灭类型漂移；接口字段、错误结构、分页口径集中可查。
