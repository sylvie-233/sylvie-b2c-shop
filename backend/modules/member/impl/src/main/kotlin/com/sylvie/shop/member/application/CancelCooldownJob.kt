package com.sylvie.shop.member.application

import com.sylvie.shop.member.infrastructure.UsrMemberTable
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.jobs.ScheduledJob
import com.sylvie.shop.platform.persistence.dbQuery
import com.sylvie.shop.platform.persistence.dbTx
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.platform.persistence.updateAudited
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.isNull
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.slf4j.LoggerFactory

// 会员注销冷静期到期任务：每日 03:00 执行，匿名化手机号并标记已注销
class CancelCooldownJob : ScheduledJob {
    private val log = LoggerFactory.getLogger(CancelCooldownJob::class.java)

    override val name: String = "CancelCooldownJob"
    override val cron: String = "0 0 3 * * ?"
    override val description: String = "会员注销冷静期到期处理（7 天后匿名化手机号）"

    override suspend fun execute() {
        val now = TimeUtils.now()
        val threshold = now.minusDays(COOLDOWN_DAYS)
        val due = dbQuery {
            UsrMemberTable.selectAll()
                .where {
                    (UsrMemberTable.cancelStatus eq 1.toShort()) and
                        UsrMemberTable.notDeleted() and
                        UsrMemberTable.deletedAt.isNull()
                }
                .orderBy(UsrMemberTable.id to SortOrder.ASC)
                .mapNotNull { row ->
                    val applyAt = row[UsrMemberTable.cancelApplyAt] ?: return@mapNotNull null
                    if (applyAt.isAfter(threshold)) return@mapNotNull null
                    DueMember(
                        id = row[UsrMemberTable.id],
                        mobile = row[UsrMemberTable.mobile],
                    )
                }
        }
        if (due.isEmpty()) {
            log.info("CancelCooldownJob 执行完成：无可处理会员")
            return
        }

        var processed = 0
        var failed = 0
        due.forEachIndexed { index, item ->
            val anonymized = "${item.mobile}__del_${item.id}".take(20)
            try {
                val stamp = now.plusNanos(index.toLong() * 1_000_000L)
                val updated = dbTx {
                    UsrMemberTable.updateAudited({
                        (UsrMemberTable.id eq item.id) and
                            (UsrMemberTable.cancelStatus eq 1.toShort()) and
                            UsrMemberTable.notDeleted()
                    }) {
                        it[UsrMemberTable.cancelStatus] = 2.toShort()
                        it[UsrMemberTable.mobile] = anonymized
                        it[UsrMemberTable.deletedAt] = stamp
                    }
                }
                if (updated > 0) processed++
            } catch (e: Exception) {
                failed++
                log.error("CancelCooldownJob 处理会员 {} 失败: {}", item.id, e.message)
            }
        }
        log.info("CancelCooldownJob 执行完成：到期 {} 人，处理 {} 人，失败 {} 人", due.size, processed, failed)
    }

    private data class DueMember(
        val id: Long,
        val mobile: String,
    )

    companion object {
        private const val COOLDOWN_DAYS = 7L
    }
}
