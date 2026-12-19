package com.sylvie.shop.csc.infrastructure

import com.sylvie.shop.platform.persistence.BaseTable
import org.jetbrains.exposed.v1.javatime.datetime

object CscTicketTable : BaseTable("csc_ticket") {
    val ticketNo = varchar("ticket_no", 32)
    val userId = long("user_id")
    val type = short("type")
    val priority = short("priority")
    val orderNo = varchar("order_no", 32)
    val description = varchar("description", 1024)
    val contact = varchar("contact", 64)
    val imagesJson = varchar("images_json", 1024)
    val status = short("status")
    val assigneeId = long("assignee_id")
    val assigneeName = varchar("assignee_name", 32)
    val firstReplyAt = datetime("first_reply_at").nullable()
    val lastReplyAt = datetime("last_reply_at").nullable()
    val closedAt = datetime("closed_at").nullable()
}

object CscTicketLogTable : BaseTable("csc_ticket_log") {
    val ticketId = long("ticket_id")
    val operatorType = short("operator_type")
    val operatorId = long("operator_id")
    val operatorName = varchar("operator_name", 32)
    val action = short("action")
    val content = varchar("content", 1024)
    val isInternal = short("is_internal")
}

object CscCannedReplyTable : BaseTable("csc_canned_reply") {
    val category = varchar("category", 32)
    val title = varchar("title", 64)
    val content = varchar("content", 1024)
    val variables = varchar("variables", 255)
    val sort = integer("sort")
    val status = short("status")
}
