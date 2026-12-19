package com.sylvie.shop.inventory.jobs

import com.sylvie.shop.inventory.application.InventoryCore
import com.sylvie.shop.inventory.infrastructure.InvReservationTable
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.jobs.ScheduledJob
import com.sylvie.shop.platform.persistence.dbQuery
import com.sylvie.shop.platform.persistence.notDeleted
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.less
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.slf4j.LoggerFactory

/**
 * 每分钟释放 status=0 且 expire_at 已过期的库存预占。
 * 幂等：release 内部以 status 0 -> 2 条件更新，重复执行不会重复回补。
 */
class ReleaseExpiredReservationsJob(
    private val inventory: InventoryCore,
) : ScheduledJob {
    private val log = LoggerFactory.getLogger(ReleaseExpiredReservationsJob::class.java)

    override val name: String = "inventory-release-expired-reservations"
    override val cron: String = "0 * * * * ?"
    override val description: String = "每分钟释放超时未支付的库存预占"

    override suspend fun execute() {
        var released = 0
        var skipped = 0
        var rounds = 0
        while (rounds < 20) {
            rounds++
            val expiredOrderNos = dbQuery {
                InvReservationTable.selectAll()
                    .where {
                        (InvReservationTable.status eq 0.toShort()) and
                            (InvReservationTable.expireAt less TimeUtils.now()) and
                            InvReservationTable.notDeleted()
                    }
                    .orderBy(InvReservationTable.expireAt to SortOrder.ASC)
                    .limit(200)
                    .map { it[InvReservationTable.orderNo] }
            }
            if (expiredOrderNos.isEmpty()) break
            var roundReleased = 0
            for (orderNo in expiredOrderNos) {
                val ok = try {
                    inventory.release(orderNo)
                } catch (e: Exception) {
                    log.error("释放超时预占异常 orderNo={}", orderNo, e)
                    false
                }
                if (ok) {
                    released++
                    roundReleased++
                } else {
                    skipped++
                }
            }
            if (roundReleased == 0) break
        }
        if (released > 0 || skipped > 0) {
            log.info("超时库存预占释放完成：成功 {} 条，跳过/失败 {} 条", released, skipped)
        }
    }
}

/** 每日 02:00 对账：以 DB 可用库存为准覆盖 Redis 差异并记录日志。 */
class InventoryReconcileJob(
    private val inventory: InventoryCore,
) : ScheduledJob {
    private val log = LoggerFactory.getLogger(InventoryReconcileJob::class.java)

    override val name: String = "inventory-reconcile"
    override val cron: String = "0 0 2 * * ?"
    override val description: String = "每日 02:00 对账 DB 与 Redis 可用库存并校准"

    override suspend fun execute() {
        val report = inventory.reconcileRedis()
        log.info(
            "库存对账完成：检查 {} 个 SKU，发现差异 {}（其中 Redis 缺失 {}），已校准 {}，读取/写入错误 {}",
            report.checked, report.diffCount, report.missingCount, report.fixedCount, report.errorCount,
        )
    }
}
