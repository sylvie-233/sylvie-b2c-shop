package com.sylvie.shop.platform.common

import kotlinx.serialization.Serializable

/**
 * 分页口径：page 从 1 开始，size 默认 20；超过上限直接按 100 处理，不报错。
 */
@Serializable
data class PageQuery(
    val page: Int = 1,
    val size: Int = 20,
) {
    val safePage: Int get() = if (page < 1) 1 else page
    val safeSize: Int get() = when {
        size < 1 -> 20
        size > 100 -> 100
        else -> size
    }
    val offset: Long get() = (safePage.toLong() - 1) * safeSize
}

@Serializable
data class PageResult<T>(
    val list: List<T> = emptyList(),
    val total: Long = 0,
    val page: Int = 1,
    val size: Int = 20,
) {
    companion object {
        fun <T> empty(query: PageQuery = PageQuery()): PageResult<T> =
            PageResult(emptyList(), 0, query.safePage, query.safeSize)

        fun <T> of(list: List<T>, total: Long, query: PageQuery): PageResult<T> =
            PageResult(list, total, query.safePage, query.safeSize)
    }
}

/** 解析 `page`/`size` 查询参数，非法值回退默认值。 */
fun pageQueryOf(page: String?, size: String?): PageQuery = PageQuery(
    page = page?.toIntOrNull() ?: 1,
    size = size?.toIntOrNull() ?: 20,
)
