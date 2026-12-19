package com.sylvie.shop.member.api

import java.time.LocalDateTime

data class MemberSnapshot(
    val id: Long,
    val mobile: String,
    val nickname: String,
    val avatarUrl: String = "",
    val status: Int,                 // 0正常 1禁用/黑名单
    val level: Int = 1,
    val pointsBalance: Int = 0,
    val registeredAt: LocalDateTime,
) {
    val isBlacklisted: Boolean get() = status == 1
}

data class AddressSnapshot(
    val id: Long,
    val userId: Long,
    val receiverName: String,
    val receiverPhone: String,
    val province: String,
    val city: String,
    val district: String,
    val detailAddress: String,
    val postalCode: String = "",
    val tag: String = "",
) {
    val fullAddress: String get() = "$province$city$district$detailAddress"
}

data class PointsDeductResult(
    val success: Boolean,
    val deducted: Int = 0,
    val balanceAfter: Int = 0,
    val message: String = "",
)

/**
 * 会员模块对外查询/命令端口（只读查询 + 积分/地址跨模块操作）。
 * 其他模块禁止直接访问 usr_* 表。
 */
interface MemberQuery {
    fun getMember(userId: Long): MemberSnapshot?
    fun findByMobile(mobile: String): MemberSnapshot?
    fun allMemberIds(): List<Long>
    fun getAddress(userId: Long, addressId: Long): AddressSnapshot?
    fun listAddresses(userId: Long): List<AddressSnapshot>

    /** 原子扣减积分：余额不足返回 success=false，不抛异常。 */
    fun deductPoints(userId: Long, points: Int, bizNo: String, remark: String): PointsDeductResult

    /** 取消订单/关单时退回积分。 */
    fun restorePoints(userId: Long, points: Int, bizNo: String, remark: String)

    /** 确认收货后发放积分（1 元 = 1 分，以配置为准）。 */
    fun grantPoints(userId: Long, points: Int, bizNo: String, remark: String)

    fun isNewUserWithinDays(userId: Long, days: Int): Boolean

    /** 按标签解析会员 ID 列表（手动标签取关联，规则标签按规则实时计算）。 */
    fun memberIdsByTagIds(tagIds: Collection<Long>): List<Long>
}

/** 会员规则标签计算端口（由 app 层结合订单数据实现，避免 member 反向依赖 order）。 */
interface MemberTagRulePort {
    /** 从候选会员中筛选符合规则的会员：ruleType=1 表示近 ruleDays 天未下单。 */
    fun filterMemberIdsByRule(ruleType: Int, ruleDays: Int, candidateIds: List<Long>): List<Long>
}
