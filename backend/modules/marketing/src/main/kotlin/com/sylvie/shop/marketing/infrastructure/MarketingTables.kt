package com.sylvie.shop.marketing.infrastructure

import com.sylvie.shop.platform.persistence.BaseTable
import org.jetbrains.exposed.v1.javatime.datetime

// 优惠券模板
object MktCouponTable : BaseTable("mkt_coupon") {
    val couponNo = varchar("coupon_no", 32)
    val name = varchar("name", 64)
    val type = short("type")
    val amount = decimal("amount", 12, 2)
    val discountRate = decimal("discount_rate", 8, 6)
    val maxDiscountAmount = decimal("max_discount_amount", 12, 2)
    val minAmount = decimal("min_amount", 12, 2)
    val scopeType = short("scope_type")
    val validType = short("valid_type")
    val startAt = datetime("start_at").nullable()
    val endAt = datetime("end_at").nullable()
    val validDays = integer("valid_days")
    val receiveStartAt = datetime("receive_start_at").nullable()
    val receiveEndAt = datetime("receive_end_at").nullable()
    val totalCount = integer("total_count")
    val receivedCount = integer("received_count")
    val usedCount = integer("used_count")
    val perUserLimit = integer("per_user_limit")
    val isPublic = short("is_public")
    val status = short("status")
    val description = varchar("description", 255)
}

// 券适用范围
object MktCouponScopeTable : BaseTable("mkt_coupon_scope") {
    val couponId = long("coupon_id")
    val refType = short("ref_type")
    val refId = long("ref_id")
}

// 用户领取的优惠券
object MktCouponRecordTable : BaseTable("mkt_coupon_record") {
    val recordNo = varchar("record_no", 32)
    val couponId = long("coupon_id")
    val userId = long("user_id")
    val status = short("status")
    val receiveSource = short("receive_source")
    val validStartAt = datetime("valid_start_at")
    val validEndAt = datetime("valid_end_at")
    val usedAt = datetime("used_at").nullable()
    val orderNo = varchar("order_no", 32)
    val issuedBy = long("issued_by")
}

// 营销活动
object MktActivityTable : BaseTable("mkt_activity") {
    val activityNo = varchar("activity_no", 32)
    val name = varchar("name", 64)
    val type = short("type")
    val startAt = datetime("start_at")
    val endAt = datetime("end_at")
    val status = short("status")
    val description = varchar("description", 255)
    val ruleJson = text("rule_json").nullable()
    val limitPerUser = integer("limit_per_user")
    val scopeType = short("scope_type")
    val coverUrl = varchar("cover_url", 512)
    val sort = integer("sort")
}

// 活动商品/SKU
object MktActivityItemTable : BaseTable("mkt_activity_item") {
    val activityId = long("activity_id")
    val productId = long("product_id")
    val skuId = long("sku_id")
    val activityPrice = decimal("activity_price", 12, 2)
    val activityStock = integer("activity_stock")
    val lockedCount = integer("locked_count")
    val soldCount = integer("sold_count")
    val limitPerUser = integer("limit_per_user")
    val sort = integer("sort")
}

// 活动库存预占
object MktActivityOrderTable : BaseTable("mkt_activity_order") {
    val orderNo = varchar("order_no", 32)
    val activityId = long("activity_id")
    val userId = long("user_id")
    val status = short("status")
    val itemsJson = varchar("items_json", 1024)
    val expireAt = datetime("expire_at").nullable()
}
