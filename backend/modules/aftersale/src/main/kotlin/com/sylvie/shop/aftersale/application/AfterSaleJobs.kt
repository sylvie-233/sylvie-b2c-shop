package com.sylvie.shop.aftersale.application

import com.sylvie.shop.platform.jobs.ScheduledJob

// 每 10 分钟扫描待审核超时售后单：超时后自动同意，仅退款自动发起退款，退货/换货进入待寄回。
class AutoAuditAfterSaleJob(
    private val service: AfterSaleService,
) : ScheduledJob {
    override val name: String = "AutoAuditAfterSaleJob"
    override val cron: String = "0 */10 * * * ?"
    override val description: String = "售后超时自动审核（超过 aftersale_audit_timeout_hours 未处理自动同意）"

    override suspend fun execute() {
        service.autoAuditOverdue()
    }
}

// 每小时扫描待寄回超时售后单：超过 aftersale_return_days 未填写寄回单号自动关闭。
class CloseUnshippedAfterSaleJob(
    private val service: AfterSaleService,
) : ScheduledJob {
    override val name: String = "CloseUnshippedAfterSaleJob"
    override val cron: String = "0 0 * * * ?"
    override val description: String = "关闭超时未寄回售后单（超过 aftersale_return_days 未寄回）"

    override suspend fun execute() {
        service.closeUnshippedOverdue()
    }
}
