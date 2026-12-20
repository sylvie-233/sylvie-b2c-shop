package com.sylvie.shop.client.content.data

import com.sylvie.shop.client.contract.model.AnnouncementDto
import com.sylvie.shop.client.contract.model.ArticleCategoryDto
import com.sylvie.shop.client.contract.model.ArticleDetailDto
import com.sylvie.shop.client.contract.model.CscConfigDto
import com.sylvie.shop.client.contract.model.PageArticleListDto
import com.sylvie.shop.client.contract.model.PagePortalTicketDto
import com.sylvie.shop.client.contract.model.PortalTicketDetailDto
import com.sylvie.shop.client.contract.model.PortalTicketDto
import com.sylvie.shop.client.contract.model.TicketCreateRequest
import com.sylvie.shop.client.contract.model.TicketReplyRequest
import com.sylvie.shop.client.contract.model.TopicResponse
import com.sylvie.shop.client.core.result.AppResult
import com.sylvie.shop.client.core.result.appCatching
import com.sylvie.shop.client.network.ApiAuthMode
import com.sylvie.shop.client.network.ApiClient

class ContentRepository(
    private val apiClient: ApiClient,
) {
    suspend fun announcements(limit: Int = 50): AppResult<List<AnnouncementDto>> = appCatching {
        apiClient.get(
            path = "/api/portal/announcements",
            query = mapOf("limit" to limit),
            auth = ApiAuthMode.NONE,
        )
    }

    suspend fun announcementDetail(id: Long): AppResult<AnnouncementDto> = appCatching {
        apiClient.get("/api/portal/announcements/$id", auth = ApiAuthMode.NONE)
    }

    suspend fun helpCategories(): AppResult<List<ArticleCategoryDto>> = appCatching {
        apiClient.get("/api/portal/help/categories", auth = ApiAuthMode.NONE)
    }

    suspend fun helpArticles(
        categoryId: Long? = null,
        keyword: String? = null,
        page: Int = 1,
        size: Int = 20,
    ): AppResult<PageArticleListDto> = appCatching {
        apiClient.get(
            path = "/api/portal/help/articles",
            query = mapOf(
                "categoryId" to categoryId,
                "keyword" to keyword?.takeIf { it.isNotBlank() },
                "page" to page,
                "size" to size,
            ),
            auth = ApiAuthMode.NONE,
        )
    }

    suspend fun articleDetail(id: Long): AppResult<ArticleDetailDto> = appCatching {
        apiClient.get("/api/portal/help/articles/$id", auth = ApiAuthMode.NONE)
    }

    suspend fun topic(code: String): AppResult<TopicResponse> = appCatching {
        apiClient.get("/api/portal/topics/$code", auth = ApiAuthMode.NONE)
    }

    suspend fun cscConfig(): AppResult<CscConfigDto> = appCatching {
        apiClient.get("/api/portal/csc/config", auth = ApiAuthMode.NONE)
    }

    suspend fun pageTickets(page: Int = 1, size: Int = 20): AppResult<PagePortalTicketDto> = appCatching {
        apiClient.get(
            path = "/api/portal/tickets",
            query = mapOf("page" to page, "size" to size),
        )
    }

    suspend fun createTicket(request: TicketCreateRequest): AppResult<PortalTicketDto> = appCatching {
        apiClient.post("/api/portal/tickets", request)
    }

    suspend fun ticketDetail(ticketNo: String): AppResult<PortalTicketDetailDto> = appCatching {
        apiClient.get("/api/portal/tickets/$ticketNo")
    }

    suspend fun replyTicket(ticketNo: String, content: String): AppResult<PortalTicketDetailDto> = appCatching {
        apiClient.post(
            path = "/api/portal/tickets/$ticketNo/replies",
            body = TicketReplyRequest(content = content, internal = false, closeAfter = false),
        )
    }

    suspend fun closeTicket(ticketNo: String): AppResult<PortalTicketDetailDto> = appCatching {
        apiClient.postAction("/api/portal/tickets/$ticketNo/close")
    }
}
