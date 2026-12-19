package com.sylvie.shop.payment.application

import com.sylvie.shop.payment.infrastructure.PayPaymentTable
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.jobs.ScheduledJob
import com.sylvie.shop.platform.persistence.dbTx
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.platform.persistence.updateAudited
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.isNotNull
import org.jetbrains.exposed.v1.core.less
import org.slf4j.LoggerFactory

/**
 * 每 5 分钟关闭已过期的待支付支付单：status=0 且 expire_at < now → status=2。
 */
class CloseExpiredPaymentsJob : ScheduledJob {
    private val log = LoggerFactory.getLogger(CloseExpiredPaymentsJob::class.java)

    override val name: String = "CloseExpiredPaymentsJob"
    override val cron: String = "0 */5 * * * ?"
    override val description: String = "关闭已过期的待支付支付单"

    override suspend fun execute() {
        val now = TimeUtils.now()
        val closed = dbTx {
            PayPaymentTable.updateAudited({
                (PayPaymentTable.status eq 0.toShort()) and
                    PayPaymentTable.expireAt.isNotNull() and
                    (PayPaymentTable.expireAt less now) and
                    PayPaymentTable.notDeleted()
            }) {
                it[PayPaymentTable.status] = 2.toShort()
                it[PayPaymentTable.errorMsg] = "支付超时自动关闭"
            }
        }
        if (closed > 0) {
            log.info("CloseExpiredPaymentsJob 关闭过期支付单 {} 笔", closed)
        }
    }
}
