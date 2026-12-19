package com.sylvie.shop.csc.application

import kotlinx.serialization.Serializable

@Serializable
data class CscConfigDto(
    val onlineServiceUrl: String = "",
    val serviceHours: String = "",
    val servicePhone: String = "",
)

@Serializable
data class TicketCreateRequest(
    val type: Int = 0,
    val orderNo: String = "",
    val description: String = "",
    val contact: String = "",
    val images: List<String> = emptyList(),
)

@Serializable
data class TicketReplyRequest(
    val content: String = "",
    val internal: Boolean = false,
    val closeAfter: Boolean = false,
)

@Serializable
data class TicketAssignRequest(
    val assigneeId: Long = 0,
)

@Serializable
data class TicketStatusRequest(
    val status: Int = 0,
    val reason: String = "",
)

@Serializable
data class PortalTicketDto(
    val ticketNo: String = "",
    val type: Int = 0,
    val typeText: String = "",
    val orderNo: String = "",
    val description: String = "",
    val contact: String = "",
    val images: List<String> = emptyList(),
    val status: Int = 0,
    val statusText: String = "",
    val createdAt: String = "",
    val lastReplyAt: String? = null,
    val closedAt: String? = null,
)

@Serializable
data class TicketLogDto(
    val id: Long = 0,
    val operatorType: Int = 0,
    val operatorName: String = "",
    val action: Int = 0,
    val actionText: String = "",
    val content: String = "",
    val isInternal: Boolean = false,
    val createdAt: String = "",
)

@Serializable
data class PortalTicketDetailDto(
    val ticket: PortalTicketDto = PortalTicketDto(),
    val logs: List<TicketLogDto> = emptyList(),
)

@Serializable
data class AdminTicketDto(
    val id: Long = 0,
    val ticketNo: String = "",
    val userId: Long = 0,
    val userNickname: String = "",
    val userMobile: String = "",
    val type: Int = 0,
    val typeText: String = "",
    val priority: Int = 0,
    val priorityText: String = "",
    val orderNo: String = "",
    val description: String = "",
    val contact: String = "",
    val images: List<String> = emptyList(),
    val status: Int = 0,
    val statusText: String = "",
    val assigneeId: Long = 0,
    val assigneeName: String = "",
    val firstReplyAt: String? = null,
    val lastReplyAt: String? = null,
    val closedAt: String? = null,
    val createdAt: String = "",
    val firstOverdue: Boolean = false,
    val resolveOverdue: Boolean = false,
)

@Serializable
data class AdminTicketDetailDto(
    val ticket: AdminTicketDto = AdminTicketDto(),
    val logs: List<TicketLogDto> = emptyList(),
)

@Serializable
data class TicketStatsDto(
    val waiting: Int = 0,
    val processing: Int = 0,
    val replied: Int = 0,
    val closed: Int = 0,
    val overdue: Int = 0,
)

@Serializable
data class AssigneeDto(
    val id: Long = 0,
    val username: String = "",
    val nickname: String = "",
    val isSuper: Boolean = false,
)

@Serializable
data class CannedReplyDto(
    val id: Long = 0,
    val category: String = "",
    val title: String = "",
    val content: String = "",
    val variables: String = "",
    val sort: Int = 0,
    val status: Int = 0,
    val createdAt: String = "",
)

@Serializable
data class CannedReplySaveRequest(
    val category: String = "",
    val title: String = "",
    val content: String = "",
    val sort: Int = 0,
    val status: Int = 1,
)
