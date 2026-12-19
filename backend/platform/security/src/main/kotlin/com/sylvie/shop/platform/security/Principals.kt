package com.sylvie.shop.platform.security

/** 前台会员登录态（由 access token 解析）。 */
data class PortalPrincipal(
    val userId: Long,
    val tokenId: String,
)

/** 后台管理员登录态：权限每次从 AdminAuthorizer 读取，禁用/改权限立即生效。 */
data class AdminPrincipal(
    val adminId: Long,
    val username: String,
    val nickname: String,
    val isSuper: Boolean,
    val permissions: Set<String>,
    val tokenId: String,
) {
    fun has(permission: String): Boolean = isSuper || permission in permissions
}

data class AdminAuthority(
    val adminId: Long,
    val username: String,
    val nickname: String,
    val isSuper: Boolean,
    val enabled: Boolean,
    val permissions: Set<String>,
)

/**
 * 后台权限查询端口（由 system 模块基于 RBAC 表实现）。
 * platform/security 不直接查询管理员表。
 */
interface AdminAuthorizer {
    fun authorityOf(adminId: Long): AdminAuthority?
}

/** 单元测试/未装配时的兜底：全部拒绝。 */
object DenyAllAdminAuthorizer : AdminAuthorizer {
    override fun authorityOf(adminId: Long): AdminAuthority? = null
}
