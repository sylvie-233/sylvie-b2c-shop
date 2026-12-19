package com.sylvie.shop.app.aggregator

import com.sylvie.shop.content.api.AnnouncementView
import com.sylvie.shop.content.api.BannerView
import com.sylvie.shop.content.api.ContentQuery
import com.sylvie.shop.content.api.TopicView
import com.sylvie.shop.platform.cache.CacheClient
import com.sylvie.shop.platform.cache.CacheKeys
import com.sylvie.shop.platform.common.Money
import com.sylvie.shop.platform.common.ShopJson
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.common.bizError
import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.web.ApiModule
import com.sylvie.shop.platform.web.publicGet
import com.sylvie.shop.product.api.ProductCard
import com.sylvie.shop.product.api.ProductQuery
import io.ktor.server.routing.Route
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.slf4j.LoggerFactory

@Serializable
data class BannerDto(
    val id: Long,
    val title: String,
    val imageUrl: String,
    val linkType: Int,
    val linkValue: String,
    val position: Int = 0,
    val sort: Int = 0,
)

@Serializable
data class NavItemDto(
    val title: String,
    val icon: String = "",
    val linkType: Int = 0,
    val linkValue: String = "",
)

@Serializable
data class ProductCardDto(
    val id: Long,
    val name: String,
    val subtitle: String = "",
    val mainImage: String = "",
    val priceMin: String = "0.00",
    val priceMax: String = "0.00",
    val marketPrice: String = "0.00",
    val salesCount: Int = 0,
    val stockTotal: Int = 0,
    val tags: List<String> = emptyList(),
    val soldOut: Boolean = false,
    val isNew: Boolean = false,
    val isHot: Boolean = false,
)

@Serializable
data class AnnouncementDto(
    val id: Long,
    val title: String,
    val content: String = "",
    val isTop: Boolean = false,
    val startAt: String? = null,
    val endAt: String? = null,
)

@Serializable
data class TopicRefDto(
    val code: String,
    val title: String,
    val subtitle: String = "",
    val image: String = "",
)

@Serializable
data class FloorRenderDto(
    val id: Long,
    val name: String,
    val type: Int,
    val sort: Int,
    val title: String = "",
    val subtitle: String = "",
    val banners: List<BannerDto> = emptyList(),
    val navItems: List<NavItemDto> = emptyList(),
    val products: List<ProductCardDto> = emptyList(),
    val topic: TopicRefDto? = null,
    val announcements: List<AnnouncementDto> = emptyList(),
)

@Serializable
data class HomeFloorsResponse(
    val floors: List<FloorRenderDto> = emptyList(),
    val announcements: List<AnnouncementDto> = emptyList(),
)

@Serializable
data class TopicResponse(
    val id: Long,
    val code: String,
    val title: String,
    val coverUrl: String = "",
    val shareTitle: String = "",
    val shareDesc: String = "",
    val floors: List<FloorRenderDto> = emptyList(),
)

/**
 * 首页楼层 / 专题页聚合路由：content 模块提供楼层配置，product 模块补全商品卡片，
 * 避免 content 依赖 product 或前端多次串联请求。
 */
class PortalHomeApiModule(
    private val contentQuery: ContentQuery,
    private val productQuery: ProductQuery,
    private val cache: CacheClient? = null,
) : ApiModule {
    private val log = LoggerFactory.getLogger(PortalHomeApiModule::class.java)
    override val basePath: String = "/api/portal"

    override fun Route.register() {
        publicGet("/home/floors") {
            val key = CacheKeys.homeFloors()
            if (cache != null) {
                val cached = runCatching { cache.get(key) }.getOrNull()
                if (!cached.isNullOrBlank()) {
                    val decoded = runCatching { ShopJson.decodeFromString<HomeFloorsResponse>(cached) }.getOrNull()
                    if (decoded != null) return@publicGet decoded
                }
            }
            val floors = contentQuery.listActiveFloors().map { it.toRenderDto() }
            val announcements = contentQuery.listActiveAnnouncements(20).map { it.toDto() }
            val response = HomeFloorsResponse(floors = floors, announcements = announcements)
            if (cache != null && floors.isNotEmpty()) {
                runCatching { cache.set(key, ShopJson.encodeToString(response), 600) }
            }
            response
        }

        publicGet("/topics/{code}") {
            val code = param("code")
            val topic = contentQuery.getTopicByCode(code)
                ?: bizError(ErrorCodes.NOT_FOUND, "专题页不存在或已下线")
            topic.toResponse()
        }
    }

    private fun TopicView.toResponse(): TopicResponse {
        val floors = parseTopicFloors(configJson)
        return TopicResponse(
            id = id,
            code = code,
            title = title,
            coverUrl = coverUrl,
            shareTitle = shareTitle.ifBlank { title },
            shareDesc = shareDesc,
            floors = floors,
        )
    }

    private fun parseTopicFloors(configJson: String): List<FloorRenderDto> {
        if (configJson.isBlank()) return emptyList()
        val root: JsonElement = runCatching { ShopJson.parseToJsonElement(configJson) }.getOrNull() ?: return emptyList()
        val array: JsonArray = when (root) {
            is JsonArray -> root
            is JsonObject -> (root["floors"] as? JsonArray) ?: return emptyList()
            else -> return emptyList()
        }
        return array.mapIndexedNotNull { index, element ->
            if (element !is JsonObject) return@mapIndexedNotNull null
            val directConfig = element["config"] as? JsonObject
            val cfg: JsonObject = directConfig ?: element
            val type = (element["type"] as? JsonPrimitive)?.intOrNull
                ?: (cfg["type"] as? JsonPrimitive)?.intOrNull
                ?: return@mapIndexedNotNull null
            val name = element.str("name").ifBlank { cfg.str("name") }.ifBlank { "楼层 ${index + 1}" }
            renderFloorFromConfig(id = 9000L + index, name = name, type = type, sort = index + 1, cfg = cfg)
        }
    }

    private fun com.sylvie.shop.content.api.FloorView.toRenderDto(): FloorRenderDto {
        val cfg = parseObject(configJson)
        val title = cfg.str("title")
        val subtitle = cfg.str("subtitle")
        return when (type) {
            0 -> {
                val position = cfg.int("position") ?: cfg.int("bannerPosition") ?: 0
                val image = cfg.str("image")
                val banners = if (image.isNotBlank()) {
                    listOf(BannerDto(id = -id, title = title, imageUrl = image, linkType = 0, linkValue = "", position = 0, sort = 0))
                } else {
                    contentQuery.listActiveBanners(position).map { it.toDto() }
                }
                FloorRenderDto(
                    id = id, name = name, type = type, sort = sort, title = title, subtitle = subtitle,
                    banners = banners,
                )
            }
            1 -> FloorRenderDto(
                id = id, name = name, type = type, sort = sort, title = title, subtitle = subtitle,
                navItems = parseNavItems(cfg),
            )
            2 -> {
                val code = cfg.str("topicCode").ifBlank { cfg.str("code") }
                val topic = if (code.isBlank()) null else contentQuery.getTopicByCode(code)
                FloorRenderDto(
                    id = id, name = name, type = type, sort = sort, title = title.ifBlank { topic?.title ?: "" }, subtitle = subtitle,
                    topic = topic?.let {
                        TopicRefDto(
                            code = it.code,
                            title = it.title,
                            subtitle = subtitle,
                            image = cfg.str("image").ifBlank { it.coverUrl },
                        )
                    },
                )
            }
            3 -> {
                val ids = cfg.longList("productIds")
                val products = if (ids.isEmpty()) emptyList() else productQuery.getProductCards(ids).map { it.toDto() }
                FloorRenderDto(
                    id = id, name = name, type = type, sort = sort, title = title, subtitle = subtitle,
                    products = products,
                )
            }
            4 -> {
                val limit = cfg.int("limit") ?: 5
                FloorRenderDto(
                    id = id, name = name, type = type, sort = sort, title = title, subtitle = subtitle,
                    announcements = contentQuery.listActiveAnnouncements(limit).map { it.toDto() },
                )
            }
            else -> FloorRenderDto(id = id, name = name, type = type, sort = sort, title = title, subtitle = subtitle)
        }
    }

    private fun renderFloorFromConfig(id: Long, name: String, type: Int, sort: Int, cfg: JsonObject): FloorRenderDto {
        val title = cfg.str("title")
        val subtitle = cfg.str("subtitle")
        return when (type) {
            0 -> {
                val position = cfg.int("position") ?: cfg.int("bannerPosition") ?: 0
                val image = cfg.str("image")
                val banners = if (image.isNotBlank()) {
                    listOf(BannerDto(id = -id, title = title, imageUrl = image, linkType = 0, linkValue = "", position = 0, sort = 0))
                } else {
                    contentQuery.listActiveBanners(position).map { it.toDto() }
                }
                FloorRenderDto(
                    id = id, name = name, type = type, sort = sort, title = title, subtitle = subtitle,
                    banners = banners,
                )
            }
            1 -> FloorRenderDto(id = id, name = name, type = type, sort = sort, title = title, subtitle = subtitle, navItems = parseNavItems(cfg))
            2 -> {
                val code = cfg.str("topicCode").ifBlank { cfg.str("code") }
                val topic = if (code.isBlank()) null else contentQuery.getTopicByCode(code)
                FloorRenderDto(
                    id = id, name = name, type = type, sort = sort, title = title.ifBlank { topic?.title ?: "" }, subtitle = subtitle,
                    topic = topic?.let { TopicRefDto(it.code, it.title, subtitle, cfg.str("image").ifBlank { it.coverUrl }) },
                )
            }
            3 -> {
                val ids = cfg.longList("productIds")
                val products = if (ids.isEmpty()) emptyList() else productQuery.getProductCards(ids).map { it.toDto() }
                FloorRenderDto(id = id, name = name, type = type, sort = sort, title = title, subtitle = subtitle, products = products)
            }
            4 -> {
                val limit = cfg.int("limit") ?: 5
                FloorRenderDto(
                    id = id, name = name, type = type, sort = sort, title = title, subtitle = subtitle,
                    announcements = contentQuery.listActiveAnnouncements(limit).map { it.toDto() },
                )
            }
            else -> FloorRenderDto(id = id, name = name, type = type, sort = sort, title = title, subtitle = subtitle)
        }
    }

    private fun parseNavItems(cfg: JsonObject): List<NavItemDto> {
        val arr = cfg["items"] as? JsonArray ?: return emptyList()
        return arr.mapNotNull { el ->
            if (el !is JsonObject) return@mapNotNull null
            NavItemDto(
                title = el.str("title").ifBlank { el.str("name") },
                icon = el.str("icon"),
                linkType = el.int("linkType") ?: 0,
                linkValue = el.str("linkValue"),
            )
        }
    }

    private fun parseObject(json: String): JsonObject {
        if (json.isBlank()) return JsonObject(emptyMap())
        return runCatching { ShopJson.parseToJsonElement(json).jsonObject }.getOrDefault(JsonObject(emptyMap()))
    }

    private fun JsonObject.str(key: String): String = (this[key] as? JsonPrimitive)?.content ?: ""
    private fun JsonObject.int(key: String): Int? = (this[key] as? JsonPrimitive)?.intOrNull
    private fun JsonObject.longList(key: String): List<Long> {
        val arr = this[key] as? JsonArray ?: return emptyList()
        return arr.mapNotNull { (it as? JsonPrimitive)?.content?.toLongOrNull() }
    }

    private fun BannerView.toDto() = BannerDto(id, title, imageUrl, linkType, linkValue, position, sort)
    private fun AnnouncementView.toDto() = AnnouncementDto(
        id = id, title = title, content = content, isTop = isTop,
        startAt = TimeUtils.formatIso(startAt), endAt = TimeUtils.formatIso(endAt),
    )
    private fun ProductCard.toDto() = ProductCardDto(
        id = id,
        name = name,
        subtitle = subtitle,
        mainImage = mainImage,
        priceMin = Money.format(priceMin),
        priceMax = Money.format(priceMax),
        marketPrice = Money.format(marketPrice),
        salesCount = salesCount,
        stockTotal = stockTotal,
        tags = tags,
        soldOut = stockTotal <= 0,
        isNew = tags.any { it.contains("新品") },
        isHot = tags.any { it.contains("热销") },
    )
}
