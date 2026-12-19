package com.sylvie.shop.marketing.application

import com.sylvie.shop.marketing.infrastructure.MktActivityOrderTable
import com.sylvie.shop.marketing.infrastructure.MktActivityTable
import com.sylvie.shop.marketing.infrastructure.MktCouponRecordTable
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.jobs.ScheduledJob
import com.sylvie.shop.platform.persistence.dbQuery
import com.sylvie.shop.platform.persistence.dbTx
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.platform.persistence.updateAudited
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.less
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.slf4j.LoggerFactory

private val jobLog = LoggerFactory.getLogger("MarketingJobs")

class CouponExpireJob : ScheduledJob {
    override val name: String = "coupon-expire"
    override val cron: String = "0 0 * * * ?"
    override val description: String = "优惠券过期：每小时将未使用且已过期的券记录置为已过期"

    override suspend fun execute() {
        val now = TimeUtils.now()
        val count = dbTx {
            MktCouponRecordTable.updateAudited({
                (MktCouponRecordTable.status eq 0.toShort()) and
                    (MktCouponRecordTable.validEndAt less now) and
                    MktCouponRecordTable.notDeleted()
            }) {
                it[MktCouponRecordTable.status] = 2.toShort()
            }
        }
        jobLog.info("优惠券过期任务完成，更新 {} 条记录", count)
    }
}

class ActivityAutoEndJob : ScheduledJob {
    override val name: String = "activity-auto-end"
    override val cron: String = "0 5 * * * ?"
    override val description: String = "活动自动结束：每小时将已过结束时间的启用活动置为已结束"

    override suspend fun execute() {
        val now = TimeUtils.now()
        val count = dbTx {
            MktActivityTable.updateAudited({
                (MktActivityTable.status eq 1.toShort()) and
                    (MktActivityTable.endAt less now) and
                    MktActivityTable.notDeleted()
            }) {
                it[MktActivityTable.status] = 3.toShort()
            }
        }
        jobLog.info("活动自动结束任务完成，更新 {} 条记录", count)
    }
}

class ActivityReservationExpireJob(
    private val query: MarketingQueryImpl,
) : ScheduledJob {
    override val name: String = "activity-reservation-expire"
    override val cron: String = "0 */10 * * * ?"
    override val description: String = "活动库存预占过期释放：每 10 分钟释放已过期的锁定预占"

    override suspend fun execute() {
        val now = TimeUtils.now()
        val rows = dbQuery {
            MktActivityOrderTable.selectAll()
                .where {
                    (MktActivityOrderTable.status eq 0.toShort()) and
                        MktActivityOrderTable.notDeleted()
                }
                .map { it[MktActivityOrderTable.orderNo] to it[MktActivityOrderTable.expireAt] }
        }
        val expiredOrderNos = rows.mapNotNull { pair ->
            val expireAt = pair.second
            if (expireAt != null && expireAt < now) pair.first else null
        }
        var released = 0
        for (orderNo in expiredOrderNos) {
            val ok = runCatching { query.releaseActivityStock(orderNo) }.getOrElse { e ->
                jobLog.warn("释放活动预占失败 orderNo={}: {}", orderNo, e.message)
                false
            }
            if (ok) released++
        }
        jobLog.info("活动预占过期任务完成，扫描 {} 条，释放 {} 条", expiredOrderNos.size, released)
    }
}
