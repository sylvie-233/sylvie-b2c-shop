# ADR-002：持久层以 Exposed DSL 为主、原生 SQL 兜底

- 状态：已采纳（2026-12-19）
- 背景：需要编译期列名安全、可控的事务与 SQL，同时复杂报表需要原生 SQL 能力。
- 决策：日常 CRUD 与状态流转使用 Exposed 1.x DSL；表定义统一继承 `BaseTable`（7 个基础字段由 `insertAudited`/`updateAudited` 自动填充）；报表聚合按模块 api 读取后在内存/原生 SQL 汇总。
- 理由：避免 MyBatis XML 与 jOOQ 代码生成带来的额外维护成本；DSL 足够覆盖交易链路，遇到复杂统计可随时退回原生 SQL。
- 约束：业务表必须与《SQL 设计规范》字段/索引一致；禁止在业务代码中显式赋值审计字段。
