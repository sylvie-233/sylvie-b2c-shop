package com.sylvie.shop.platform.persistence

import com.sylvie.shop.platform.common.AuditContext
import com.sylvie.shop.platform.common.TimeUtils
import org.jetbrains.exposed.v1.core.Op
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.plus
import org.jetbrains.exposed.v1.core.statements.InsertStatement
import org.jetbrains.exposed.v1.core.statements.UpdateStatement
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.update

/**
 * 审计字段自动填充的新增：created_at/updated_at/created_by/updated_by/is_deleted/version。
 * 用法：`OrderTable.insertAudited { it[orderNo] = no; ... } get OrderTable.id`
 */
fun <T : BaseTable> T.insertAudited(body: T.(InsertStatement<Number>) -> Unit): InsertStatement<Number> {
    val now = TimeUtils.now()
    val op = AuditContext.currentOperatorId()
    return insert { stmt ->
        stmt[createdAt] = now
        stmt[updatedAt] = now
        stmt[isDeleted] = 0
        stmt[createdBy] = op
        stmt[updatedBy] = op
        stmt[version] = 0
        body(stmt)
    }
}

/**
 * 审计字段自动填充的更新：updated_at/updated_by/version = version + 1。
 * 注意：需要乐观锁时使用 [updateOptimistic] 或在 where 中显式带 version 条件。
 */
fun <T : BaseTable> T.updateAudited(where: () -> Op<Boolean>, body: T.(UpdateStatement) -> Unit): Int {
    val now = TimeUtils.now()
    val op = AuditContext.currentOperatorId()
    return update(where) { stmt ->
        stmt[updatedAt] = now
        stmt[updatedBy] = op
        stmt[version] = version + 1
        body(stmt)
    }
}

/** 带乐观锁的条件更新：仅当 id 与 version 同时匹配才更新，返回受影响行数（0 表示并发冲突）。 */
fun <T : BaseTable> T.updateOptimistic(
    id: Long,
    expectedVersion: Int,
    body: T.(UpdateStatement) -> Unit,
): Int {
    val now = TimeUtils.now()
    val op = AuditContext.currentOperatorId()
    return update({ (this.id eq id) and (this.version eq expectedVersion) }) { stmt ->
        stmt[updatedAt] = now
        stmt[updatedBy] = op
        stmt[version] = version + 1
        body(stmt)
    }
}

/** 逻辑删除（is_deleted = 1），不使用 status 表达删除。 */
fun <T : BaseTable> T.softDeleteWhere(where: () -> Op<Boolean>): Int {
    val now = TimeUtils.now()
    val op = AuditContext.currentOperatorId()
    return update(where) { stmt ->
        stmt[isDeleted] = 1
        stmt[updatedAt] = now
        stmt[updatedBy] = op
        stmt[version] = version + 1
    }
}

fun <T : BaseTable> T.softDeleteById(id: Long): Int = softDeleteWhere { this.id eq id }

/** 未删除条件：列表/详情查询默认带 is_deleted = 0。 */
fun <T : BaseTable> T.notDeleted(): Op<Boolean> = isDeleted eq 0
