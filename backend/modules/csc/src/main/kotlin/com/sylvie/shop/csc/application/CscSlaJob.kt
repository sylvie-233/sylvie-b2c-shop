package com.sylvie.shop.csc.application

import com.sylvie.shop.csc.infrastructure.CscTicketTable
import com.sylvie.shop.platform.common.SettingProvider
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.jobs.ScheduledJob
import com.sylvie.shop.platform.persistence.dbQuery
import com.sylvie.shop.platform.persistence.notDeleted
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.slf4j.LoggerFactory

/** 工单 SLA 巡检：每 10 分钟扫描未关闭工单，记录首响 / 解决超时告警。 */
class CscSlaJob(
    private val settingProvider: SettingProvider,
) : ScheduledJob {
    private val log = LoggerFactory.getLogger(CscSlaJob::class.java)

    override val name: String = "csc-sla-check"
    override val cron: String = "0 */10 * * * ?"
    override val description: String = "工单 SLA 巡检：首响 4 小时 / 解决 24 小时超时告警"

    override suspend fun execute() {
        val now = TimeUtils.now()
        val firstHours = settingProvider.getInt("csc_first_response_hours", 4)
        val resolveHours = settingProvider.getInt("csc_resolve_hours", 24)
        val overdue = dbQuery {
            CscTicketTable.selectAll()
                .where { CscTicketTable.notDeleted() }
                .toList()
                .mapNotNull { row ->
                    val no = row[CscTicketTable.ticketNo]
                    val first = isFirstOverdue(row, now, firstHours)
                    val resolve = isResolveOverdue(row, now, resolveHours)
                    if (first || resolve) {
                        "$no(${if (first) "未首响" else ""}${if (resolve) "超解决时限" else ""})"
                    } else {
                        null
                    }
                }
        }
        if (overdue.isNotEmpty()) {
            log.warn("工单 SLA 超时 {} 条: {}", overdue.size, overdue.take(20).joinToString(","))
        } else {
            log.info("工单 SLA 巡检完成，无超时工单")
        }
    }
}
