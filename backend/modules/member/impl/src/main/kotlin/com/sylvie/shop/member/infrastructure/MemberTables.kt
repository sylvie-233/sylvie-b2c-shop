package com.sylvie.shop.member.infrastructure

import com.sylvie.shop.platform.persistence.BaseTable
import org.jetbrains.exposed.v1.javatime.datetime

// 会员
object UsrMemberTable : BaseTable("usr_member") {
    val mobile = varchar("mobile", 20)
    val passwordHash = varchar("password_hash", 100)
    val nickname = varchar("nickname", 32)
    val avatarUrl = varchar("avatar_url", 512)
    val gender = short("gender")
    val status = short("status")
    val blacklistReason = varchar("blacklist_reason", 255)
    val level = short("level")
    val pointsBalance = integer("points_balance")
    val registerSource = short("register_source")
    val lastLoginAt = datetime("last_login_at").nullable()
    val lastLoginIp = varchar("last_login_ip", 45)
    val cancelStatus = short("cancel_status")
    val cancelApplyAt = datetime("cancel_apply_at").nullable()
    val deletedAt = datetime("deleted_at").nullable()
}

// 收货地址
object UsrAddressTable : BaseTable("usr_address") {
    val userId = long("user_id")
    val receiverName = varchar("receiver_name", 32)
    val receiverPhone = varchar("receiver_phone", 20)
    val province = varchar("province", 32)
    val city = varchar("city", 32)
    val district = varchar("district", 32)
    val detailAddress = varchar("detail_address", 128)
    val postalCode = varchar("postal_code", 10)
    val tag = varchar("tag", 16)
    val isDefault = short("is_default")
}

// 积分流水
object UsrPointLogTable : BaseTable("usr_point_log") {
    val userId = long("user_id")
    val changeQty = integer("change_qty")
    val balanceAfter = integer("balance_after")
    val type = short("type")
    val bizNo = varchar("biz_no", 64)
    val remark = varchar("remark", 255)
}

// 收藏
object UsrFavoriteTable : BaseTable("usr_favorite") {
    val userId = long("user_id")
    val productId = long("product_id")
}

// 浏览足迹
object UsrFootprintTable : BaseTable("usr_footprint") {
    val userId = long("user_id")
    val productId = long("product_id")
    val viewedAt = datetime("viewed_at")
}

// 会员登录日志
object UsrLoginLogTable : BaseTable("usr_login_log") {
    val userId = long("user_id")
    val ip = varchar("ip", 45)
    val userAgent = varchar("user_agent", 255)
    val loginType = short("login_type")
    val success = short("success")
}

// 会员标签
object UsrMemberTagTable : BaseTable("usr_member_tag") {
    val name = varchar("name", 32)
    val color = varchar("color", 16)
    val ruleType = short("rule_type")
    val ruleDays = integer("rule_days")
    val sort = integer("sort")
    val status = short("status")
    val remark = varchar("remark", 255)
}

// 会员-标签关联
object UsrMemberTagRelTable : BaseTable("usr_member_tag_rel") {
    val memberId = long("member_id")
    val tagId = long("tag_id")
}
