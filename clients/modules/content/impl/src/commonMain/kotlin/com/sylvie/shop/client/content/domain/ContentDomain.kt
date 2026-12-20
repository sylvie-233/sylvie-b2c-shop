package com.sylvie.shop.client.content.domain

import com.sylvie.shop.client.contract.model.AnnouncementDto
import com.sylvie.shop.client.core.result.AppError
import com.sylvie.shop.client.core.time.TimeUtils

object ContentLabels {
    fun ticketType(type: Int, serverText: String = ""): String = serverText.ifBlank {
        when (type) {
            0 -> "投诉"
            1 -> "咨询"
            2 -> "建议"
            3 -> "售后协助"
            else -> "工单"
        }
    }

    fun ticketStatus(status: Int, serverText: String = ""): String = serverText.ifBlank {
        when (status) {
            0 -> "待分配"
            1 -> "处理中"
            2 -> "已回复"
            3 -> "已关闭"
            else -> "未知状态"
        }
    }

    fun announcementDate(announcement: AnnouncementDto): String =
        TimeUtils.formatDate(announcement.startAt ?: announcement.createdAt, "--")

    fun isNotFound(error: AppError, code: Int): Boolean =
        error is AppError.Api && (error.httpStatus == 404 || error.code == code)
}
