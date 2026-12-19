# ADR-008：逻辑删除与唯一索引的处理

- 状态：已采纳（2026-12-19）
- 背景：MySQL 不支持部分唯一索引；软删除后重新占用手机号/用户名/SKU 编码会与唯一键冲突。
- 决策：
  - 一次性业务编号（订单号、支付单号、退款单号、券码等）：唯一索引只建在编号列上，删除不释放编号。
  - 可重新占用的业务标识（`usr_member.mobile`、`sys_admin.username`、`pms_product_sku.sku_code`）：额外增加 `deleted_at DATETIME(3) NULL`，唯一索引为 `(字段, deleted_at)`；未删除行 `deleted_at IS NULL` 由 MySQL 唯一索引允许多个 NULL 保证唯一，删除时写入 `deleted_at=now`。
  - 不使用 `status` 表达删除，删除统一 `is_deleted=1`。
- 理由：无需修改查询语义、无额外表，兼容 MySQL 8.0 唯一索引对 NULL 的处理。
