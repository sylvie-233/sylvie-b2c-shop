# ADR-007：库存扣减方案（Redis Lua 预占 + 支付确认 + 最终对账）

- 状态：已采纳（2026-12-19）
- 背景：高并发下防超卖；支付与关单跨模块需要可靠的预占释放。
- 决策：
  1. 下单：`inv:stock:{skuId}` 存可用库存，Lua 脚本原子检查并 DECRBY；DB `locked_stock += qty` 条件更新（`locked + qty <= stock`）；写入 `inv_reservation` 与流水。
  2. 支付确认：DB `stock -= qty, locked_stock -= qty`（条件更新），Redis 不变。
  3. 取消/超时：DB `locked_stock -= qty`，Redis INCRBY 释放；操作幂等（以预占状态为准）。
  4. 回补：退款/退货入库 `stock += qty` 并同步 Redis。
  5. 对账：定时任务比对 DB 可用与 Redis 值，差异以 DB 为准校准并记日志；预占过期自动释放。
- 理由：单条 Lua 脚本保证多 SKU 整单预占原子性；DB 条件更新作为第二道防线；最终可对账修复崩溃窗口。
- 代价：Redis 与 DB 存在短暂不一致窗口，由定时对账与幂等释放收敛。
