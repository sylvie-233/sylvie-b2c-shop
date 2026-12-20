package com.sylvie.shop.client.catalog.data

import com.sylvie.shop.client.contract.model.AnswerCreateRequest
import com.sylvie.shop.client.contract.model.ArrivalSubscribeRequest
import com.sylvie.shop.client.contract.model.ArrivalSubscribeResultDto
import com.sylvie.shop.client.contract.model.BrandDto
import com.sylvie.shop.client.contract.model.CategoryAttributeDto
import com.sylvie.shop.client.contract.model.CategoryNodeDto
import com.sylvie.shop.client.contract.model.FootprintRequest
import com.sylvie.shop.client.contract.model.HomeFloorsResponse
import com.sylvie.shop.client.contract.model.IdResponseDto
import com.sylvie.shop.client.contract.model.LikeResponseDto
import com.sylvie.shop.client.contract.model.PageFavoriteDto
import com.sylvie.shop.client.contract.model.PageProductCardDto
import com.sylvie.shop.client.contract.model.PageQuestionDto
import com.sylvie.shop.client.contract.model.ProductCardDto
import com.sylvie.shop.client.contract.model.ProductDetailDto
import com.sylvie.shop.client.contract.model.QuestionCreateRequest
import com.sylvie.shop.client.contract.model.ReviewAppendRequest
import com.sylvie.shop.client.contract.model.ReviewDto
import com.sylvie.shop.client.contract.model.ReviewListResponseDto
import com.sylvie.shop.client.contract.model.SkuDto
import com.sylvie.shop.client.core.result.AppResult
import com.sylvie.shop.client.core.result.appCatching
import com.sylvie.shop.client.network.ApiAuthMode
import com.sylvie.shop.client.network.ApiClient
import com.sylvie.shop.client.session.SessionManager

class CatalogRepository(
    private val apiClient: ApiClient,
    private val sessionManager: SessionManager,
) {
    // ---------- 首页 / 专题 ----------

    suspend fun loadHomeFloors(): AppResult<HomeFloorsResponse> = appCatching {
        apiClient.get("/api/portal/home/floors", auth = ApiAuthMode.NONE)
    }

    suspend fun recommend(type: String = "forYou", limit: Int = 12): AppResult<List<ProductCardDto>> = appCatching {
        apiClient.get(
            path = "/api/portal/products/recommend",
            query = mapOf("type" to type, "limit" to limit),
            auth = ApiAuthMode.NONE,
        )
    }

    // ---------- 分类 / 品牌 / 属性 ----------

    suspend fun loadCategoryTree(): AppResult<List<CategoryNodeDto>> = appCatching {
        apiClient.get("/api/portal/categories/tree", auth = ApiAuthMode.NONE)
    }

    suspend fun loadBrands(): AppResult<List<BrandDto>> = appCatching {
        apiClient.get("/api/portal/brands", auth = ApiAuthMode.NONE)
    }

    suspend fun loadCategoryAttributes(categoryId: Long): AppResult<List<CategoryAttributeDto>> = appCatching {
        apiClient.get("/api/portal/categories/$categoryId/attributes", auth = ApiAuthMode.NONE)
    }

    /**
     * 加载类目筛选属性：属性接口只返回精确挂在该类目上的属性，而商品列表会展开子孙类目。
     * 直接从类目（如一级/二级“查看全部”）拿不到属性时，沿分类树合并后代类目的筛选属性。
     */
    suspend fun loadCategoryAttributesIncludingDescendants(categoryId: Long): AppResult<List<CategoryAttributeDto>> {
        val direct = loadCategoryAttributes(categoryId)
        val directAttrs = (direct as? AppResult.Success)?.data.orEmpty()
        if (directAttrs.isNotEmpty()) return AppResult.Success(directAttrs)
        val tree = (loadCategoryTree() as? AppResult.Success)?.data ?: return direct
        val node = findCategoryNode(tree, categoryId) ?: return direct
        val descendantIds = collectDescendantIds(node).take(MAX_FACET_DESCENDANTS)
        if (descendantIds.isEmpty()) return direct
        val merged = LinkedHashMap<Long, CategoryAttributeDto>()
        for (id in descendantIds) {
            val attrs = (loadCategoryAttributes(id) as? AppResult.Success)?.data.orEmpty()
            attrs.forEach { attr -> merged.putIfAbsent(attr.id, attr) }
        }
        return AppResult.Success(merged.values.toList())
    }

    private fun findCategoryNode(nodes: List<CategoryNodeDto>, id: Long): CategoryNodeDto? {
        for (node in nodes) {
            if (node.id == id) return node
            findCategoryNode(node.children, id)?.let { return it }
        }
        return null
    }

    private fun collectDescendantIds(node: CategoryNodeDto): List<Long> {
        val result = mutableListOf<Long>()
        fun walk(current: CategoryNodeDto) {
            current.children.forEach { child ->
                result += child.id
                walk(child)
            }
        }
        walk(node)
        return result
    }

    // ---------- 商品列表 / 详情 ----------

    suspend fun searchProducts(
        keyword: String? = null,
        categoryId: Long? = null,
        brandId: Long? = null,
        minPrice: String? = null,
        maxPrice: String? = null,
        sort: String = "default",
        attrs: String? = null,
        page: Int = 1,
        size: Int = 20,
    ): AppResult<PageProductCardDto> = appCatching {
        apiClient.get(
            path = "/api/portal/products",
            query = mapOf(
                "keyword" to keyword,
                "categoryId" to categoryId,
                "brandId" to brandId,
                "minPrice" to minPrice,
                "maxPrice" to maxPrice,
                "sort" to sort,
                "attrs" to attrs,
                "page" to page,
                "size" to size,
            ),
            auth = ApiAuthMode.NONE,
        )
    }

    suspend fun getProduct(id: Long): AppResult<ProductDetailDto> = appCatching {
        apiClient.get("/api/portal/products/$id", auth = ApiAuthMode.NONE)
    }

    suspend fun getProductSkus(id: Long): AppResult<List<SkuDto>> = appCatching {
        apiClient.get("/api/portal/products/$id/skus", auth = ApiAuthMode.NONE)
    }

    suspend fun batchProducts(ids: List<Long>): AppResult<List<ProductCardDto>> = appCatching {
        if (ids.isEmpty()) return@appCatching emptyList()
        apiClient.get(
            path = "/api/portal/products/batch",
            query = mapOf("ids" to ids.joinToString(",")),
            auth = ApiAuthMode.NONE,
        )
    }

    // ---------- 搜索 ----------

    suspend fun hotKeywords(): AppResult<List<String>> = appCatching {
        apiClient.get("/api/portal/search/hot", auth = ApiAuthMode.NONE)
    }

    suspend fun suggestKeywords(keyword: String): AppResult<List<String>> = appCatching {
        apiClient.get(
            path = "/api/portal/search/suggest",
            query = mapOf("keyword" to keyword),
            auth = ApiAuthMode.NONE,
        )
    }

    // ---------- 评价 ----------

    suspend fun getReviews(
        productId: Long,
        rating: Int? = null,
        hasImage: Boolean? = null,
        sort: String = "newest",
        page: Int = 1,
        size: Int = 10,
    ): AppResult<ReviewListResponseDto> = appCatching {
        apiClient.get(
            path = "/api/portal/products/$productId/reviews",
            query = mapOf(
                "rating" to rating,
                "hasImage" to hasImage,
                "sort" to sort,
                "page" to page,
                "size" to size,
            ),
            auth = ApiAuthMode.OPTIONAL,
        )
    }

    suspend fun likeReview(reviewId: Long): AppResult<LikeResponseDto> = appCatching {
        apiClient.postAction("/api/portal/reviews/$reviewId/like")
    }

    suspend fun appendReview(reviewId: Long, content: String, images: List<String>): AppResult<ReviewDto> = appCatching {
        apiClient.post(
            path = "/api/portal/reviews/$reviewId/append",
            body = ReviewAppendRequest(content = content, images = images.ifEmpty { null }),
        )
    }

    // ---------- 问答 ----------

    suspend fun getQuestions(productId: Long, page: Int = 1, size: Int = 10): AppResult<PageQuestionDto> = appCatching {
        apiClient.get(
            path = "/api/portal/products/$productId/questions",
            query = mapOf("page" to page, "size" to size),
            auth = ApiAuthMode.NONE,
        )
    }

    suspend fun askQuestion(productId: Long, content: String, anonymous: Boolean): AppResult<IdResponseDto> = appCatching {
        apiClient.post(
            path = "/api/portal/questions",
            body = QuestionCreateRequest(productId = productId, content = content, isAnonymous = anonymous),
        )
    }

    suspend fun answerQuestion(questionId: Long, content: String): AppResult<IdResponseDto> = appCatching {
        apiClient.post(
            path = "/api/portal/questions/$questionId/answers",
            body = AnswerCreateRequest(content = content),
        )
    }

    // ---------- 收藏 / 足迹 / 到货提醒 ----------

    suspend fun isFavorited(productId: Long): Boolean {
        if (!sessionManager.isAuthenticated()) return false
        val page = when (val result = appCatching {
            apiClient.get<PageFavoriteDto>(
                path = "/api/portal/member/favorites",
                query = mapOf("page" to 1, "size" to 100),
            )
        }) {
            is AppResult.Success -> result.data
            is AppResult.Failure -> return false
        }
        return page.list.any { it.productId == productId }
    }

    suspend fun addFavorite(productId: Long): AppResult<Boolean> = appCatching {
        val result: com.sylvie.shop.client.contract.model.FavoriteResult = apiClient.postAction("/api/portal/member/favorites/$productId")
        result.favorited
    }

    suspend fun removeFavorite(productId: Long): AppResult<Unit> = appCatching {
        apiClient.deleteUnit("/api/portal/member/favorites/$productId")
    }

    suspend fun recordFootprint(productId: Long) {
        if (!sessionManager.isAuthenticated()) return
        appCatching { apiClient.postUnit("/api/portal/member/footprints", FootprintRequest(productId = productId)) }
    }

    suspend fun subscribeArrival(productId: Long, skuId: Long): AppResult<ArrivalSubscribeResultDto> = appCatching {
        apiClient.post(
            path = "/api/portal/products/$productId/arrival-subscribe",
            body = ArrivalSubscribeRequest(skuId = skuId),
        )
    }

    private companion object {
        const val MAX_FACET_DESCENDANTS = 12
    }
}
