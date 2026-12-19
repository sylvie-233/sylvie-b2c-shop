# ADR-003：前端全自研组件，禁用成套组件库

- 状态：已采纳（2026-12-19）
- 背景：成套组件库（Ant Design、TDesign、Element Plus 等）会绑定设计语言、增加包体积并使大版本升级等同于重写业务页面；小程序 1.5MB 主包限制更不容忍。
- 决策：web/admin 使用 Tailwind CSS 4 + `packages/ui` 自研组件（Button/Input/Modal/DataTable/Toast/ImageUpload/Icon 等）；仅引入无 UI 工具库（react-hook-form、zod、TanStack Query、zustand、ECharts、openapi-fetch）。ESLint 的 `no-restricted-imports` 阻断成套库导入。
- 理由：视觉一致性与交互体验可控、包体积可控、升级风险低；组件 API 参考 headless 库设计，后续可替换实现。
