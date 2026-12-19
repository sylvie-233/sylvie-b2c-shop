package com.sylvie.shop.product.infrastructure

import com.sylvie.shop.platform.persistence.BaseTable
import org.jetbrains.exposed.v1.javatime.datetime

/** pms_category：类目，3 级。 */
object PmsCategoryTable : BaseTable("pms_category") {
    val parentId = long("parent_id")
    val name = varchar("name", 64)
    val level = short("level")
    val sort = integer("sort")
    val iconUrl = varchar("icon_url", 512)
    val isShow = short("is_show")
}

/** pms_brand：品牌。 */
object PmsBrandTable : BaseTable("pms_brand") {
    val name = varchar("name", 64)
    val logoUrl = varchar("logo_url", 512)
    val description = varchar("description", 512)
    val sort = integer("sort")
    val status = short("status")
}

/** pms_attribute：类目属性。 */
object PmsAttributeTable : BaseTable("pms_attribute") {
    val categoryId = long("category_id")
    val name = varchar("name", 64)
    val inputType = short("input_type")
    val isFilter = short("is_filter")
    val isParam = short("is_param")
    val sort = integer("sort")
    val status = short("status")
}

/** pms_attribute_value：属性可选值。 */
object PmsAttributeValueTable : BaseTable("pms_attribute_value") {
    val attributeId = long("attribute_id")
    val value = varchar("value", 128)
    val sort = integer("sort")
}

/** pms_spec_template：规格模板。 */
object PmsSpecTemplateTable : BaseTable("pms_spec_template") {
    val name = varchar("name", 64)
    val dimensionsJson = text("dimensions_json").nullable()
    val sort = integer("sort")
    val status = short("status")
}

/** pms_product：商品 SPU。 */
object PmsProductTable : BaseTable("pms_product") {
    val productNo = varchar("product_no", 32)
    val name = varchar("name", 128)
    val subtitle = varchar("subtitle", 255)
    val categoryId = long("category_id")
    val brandId = long("brand_id")
    val unit = varchar("unit", 16)
    val weight = decimal("weight", 10, 3)
    val mainImage = varchar("main_image", 512)
    val videoUrl = varchar("video_url", 512)
    val serviceTagsJson = varchar("service_tags_json", 1024)
    val priceMin = decimal("price_min", 12, 2)
    val priceMax = decimal("price_max", 12, 2)
    val marketPrice = decimal("market_price", 12, 2)
    val stockTotal = integer("stock_total")
    val salesCount = integer("sales_count")
    val status = short("status")
    val auditStatus = short("audit_status")
    val isNew = short("is_new")
    val isHot = short("is_hot")
    val isRecommend = short("is_recommend")
    val sort = integer("sort")
    val specTemplateId = long("spec_template_id")
    val specsJson = text("specs_json").nullable()
}

/** pms_product_detail：商品详情大字段。 */
object PmsProductDetailTable : BaseTable("pms_product_detail") {
    val productId = long("product_id")
    val detailHtml = text("detail_html").nullable()
    val imagesJson = text("images_json").nullable()
    val paramsJson = text("params_json").nullable()
}

/** pms_product_sku：SKU。 */
object PmsProductSkuTable : BaseTable("pms_product_sku") {
    val productId = long("product_id")
    val skuCode = varchar("sku_code", 64)
    val name = varchar("name", 128)
    val specValuesJson = varchar("spec_values_json", 512)
    val price = decimal("price", 12, 2)
    val marketPrice = decimal("market_price", 12, 2)
    val memberPrice = decimal("member_price", 12, 2)
    val costPrice = decimal("cost_price", 12, 2)
    val weight = decimal("weight", 10, 3)
    val barcode = varchar("barcode", 64)
    val imageUrl = varchar("image_url", 512)
    val perUserLimit = integer("per_user_limit")
    val status = short("status")
    val sort = integer("sort")
    val salesCount = integer("sales_count")
    val deletedAt = datetime("deleted_at").nullable()
}

/** pms_product_attribute：商品属性值。 */
object PmsProductAttributeTable : BaseTable("pms_product_attribute") {
    val productId = long("product_id")
    val attributeId = long("attribute_id")
    val attributeName = varchar("attribute_name", 64)
    val attributeValue = varchar("attribute_value", 255)
}

/** pms_review：商品评价。 */
object PmsReviewTable : BaseTable("pms_review") {
    val orderId = long("order_id")
    val orderNo = varchar("order_no", 32)
    val orderItemId = long("order_item_id")
    val productId = long("product_id")
    val skuId = long("sku_id")
    val userId = long("user_id")
    val userNickname = varchar("user_nickname", 32)
    val userAvatar = varchar("user_avatar", 512)
    val rating = short("rating")
    val content = varchar("content", 1000)
    val imagesJson = varchar("images_json", 2048)
    val isAnonymous = short("is_anonymous")
    val isShow = short("is_show")
    val auditStatus = short("audit_status")
    val hideReason = varchar("hide_reason", 255)
    val merchantReply = varchar("merchant_reply", 500)
    val repliedAt = datetime("replied_at").nullable()
    val likeCount = integer("like_count")
    val appendContent = varchar("append_content", 500)
    val appendImagesJson = varchar("append_images_json", 2048)
    val appendAt = datetime("append_at").nullable()
}

/** pms_review_like：评价点赞。 */
object PmsReviewLikeTable : BaseTable("pms_review_like") {
    val reviewId = long("review_id")
    val userId = long("user_id")
}

/** pms_question：商品问答问题。 */
object PmsQuestionTable : BaseTable("pms_question") {
    val productId = long("product_id")
    val userId = long("user_id")
    val userNickname = varchar("user_nickname", 32)
    val content = varchar("content", 500)
    val isAnonymous = short("is_anonymous")
    val auditStatus = short("audit_status")
    val status = short("status")
    val answerCount = integer("answer_count")
}

/** pms_answer：商品问答回答。 */
object PmsAnswerTable : BaseTable("pms_answer") {
    val questionId = long("question_id")
    val userId = long("user_id")
    val userNickname = varchar("user_nickname", 32)
    val content = varchar("content", 500)
    val isMerchant = short("is_merchant")
    val auditStatus = short("audit_status")
    val status = short("status")
}

/** pms_sensitive_word：敏感词。 */
object PmsSensitiveWordTable : BaseTable("pms_sensitive_word") {
    val word = varchar("word", 64)
    val status = short("status")
}

/** pms_hot_keyword：后台配置热搜词。 */
object PmsHotKeywordTable : BaseTable("pms_hot_keyword") {
    val keyword = varchar("keyword", 32)
    val sort = integer("sort")
    val status = short("status")
    val remark = varchar("remark", 255)
}

/** pms_search_log：搜索关键词日志。 */
object PmsSearchLogTable : BaseTable("pms_search_log") {
    val keyword = varchar("keyword", 64)
    val userId = long("user_id")
}

/** pms_arrival_subscribe：到货提醒订阅。 */
object PmsArrivalSubscribeTable : BaseTable("pms_arrival_subscribe") {
    val userId = long("user_id")
    val productId = long("product_id")
    val skuId = long("sku_id")
    val status = short("status")
    val notifiedAt = datetime("notified_at").nullable()
}
