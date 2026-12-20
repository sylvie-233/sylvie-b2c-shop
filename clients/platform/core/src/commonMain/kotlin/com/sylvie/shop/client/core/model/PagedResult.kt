package com.sylvie.shop.client.core.model

/** 与契约分页结构 `{ list, total, page, size }` 对应的领域分页模型。 */
data class PagedResult<T>(
    val items: List<T>,
    val total: Long,
    val page: Int,
    val size: Int,
) {
    val hasMore: Boolean get() = page.toLong() * size < total

    fun nextPage(): Int = page + 1

    companion object {
        const val DEFAULT_PAGE_SIZE = 20
        const val MAX_PAGE_SIZE = 100

        fun <T> empty(pageSize: Int = DEFAULT_PAGE_SIZE): PagedResult<T> =
            PagedResult(emptyList(), 0L, 1, pageSize)
    }
}
