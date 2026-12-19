package com.sylvie.shop.member

import com.sylvie.shop.member.application.LoginResponse
import com.sylvie.shop.member.application.LogoutRequest
import com.sylvie.shop.member.application.MemberLoginRequest
import com.sylvie.shop.member.application.MemberProfileDto
import com.sylvie.shop.member.application.MemberRecord
import com.sylvie.shop.member.application.MemberRegisterRequest
import com.sylvie.shop.member.application.RefreshTokenRequest
import com.sylvie.shop.member.application.SmsCodeRequest
import com.sylvie.shop.member.application.SmsCodeResponse
import com.sylvie.shop.member.application.TokenRefreshResponse
import com.sylvie.shop.member.application.findActiveMemberById
import com.sylvie.shop.member.application.findActiveMemberByMobile
import com.sylvie.shop.member.application.insertLoginLog
import com.sylvie.shop.member.application.toProfileDto
import com.sylvie.shop.member.infrastructure.UsrAddressTable
import com.sylvie.shop.member.infrastructure.UsrMemberTable
import com.sylvie.shop.platform.cache.CacheClient
import com.sylvie.shop.platform.cache.CacheKeys
import com.sylvie.shop.platform.common.BizException
import com.sylvie.shop.platform.common.DefaultSettingProvider
import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.common.SettingProvider
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.common.Validators
import com.sylvie.shop.platform.common.bizError
import com.sylvie.shop.platform.common.paramError
import com.sylvie.shop.platform.persistence.dbQuery
import com.sylvie.shop.platform.persistence.dbTx
import com.sylvie.shop.platform.persistence.dbTxBlocking
import com.sylvie.shop.platform.persistence.insertAudited
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.platform.persistence.updateAudited
import com.sylvie.shop.platform.security.Audience
import com.sylvie.shop.platform.security.PasswordHasher
import com.sylvie.shop.platform.security.SubjectType
import com.sylvie.shop.platform.security.TokenPair
import com.sylvie.shop.platform.security.TokenService
import com.sylvie.shop.platform.support.SmsSender
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.isNull
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.slf4j.LoggerFactory
import java.security.SecureRandom

class MemberAuthService(
    private val passwordHasher: PasswordHasher,
    private val tokenService: TokenService,
    private val cache: CacheClient,
    private val smsSender: SmsSender,
    private val settingProvider: SettingProvider = DefaultSettingProvider,
) {
    private val log = LoggerFactory.getLogger(MemberAuthService::class.java)
    private val random = SecureRandom()

    // ===================== 短信验证码 =====================

    fun sendSmsCode(req: SmsCodeRequest): SmsCodeResponse {
        val mobileNo = req.mobile.trim()
        Validators.requireMobile(mobileNo, "mobile")
        val scene = req.scene.trim()
        if (scene !in SMS_SCENES) paramError("scene 取值不合法", "scene")

        if (!cache.setIfAbsent(CacheKeys.smsInterval(mobileNo), "1", 60)) {
            throw BizException(ErrorCodes.SMS_TOO_FREQUENT, "验证码发送过于频繁，请 60 秒后再试")
        }
        val dailyLimit = settingProvider.getInt("sms_daily_limit", 10).let { if (it > 0) it else 10 }
        val dailyCount = cache.incr(CacheKeys.smsDailyLimit(mobileNo), 86400)
        if (dailyCount > dailyLimit) {
            cache.delete(CacheKeys.smsInterval(mobileNo))
            throw BizException(ErrorCodes.SMS_LIMIT_EXCEEDED, "今日验证码发送次数已达上限")
        }

        val ttlMinutes = settingProvider.getInt("sms_code_ttl_minutes", 5).let { if (it > 0) it else 5 }
        val ttlSeconds = ttlMinutes * 60L
        val code = random.nextInt(1_000_000).toString().padStart(6, '0')
        val codeKey = CacheKeys.smsCode(scene, mobileNo)
        cache.set(codeKey, code, ttlSeconds)

        val sent = try {
            smsSender.send(mobileNo, "sms_verify_code", mapOf("code" to code))
        } catch (e: BizException) {
            cache.delete(codeKey)
            throw e
        } catch (e: Exception) {
            cache.delete(codeKey)
            throw BizException(ErrorCodes.SERVICE_UNAVAILABLE, "短信发送失败，请稍后重试")
        }
        if (!sent) {
            cache.delete(codeKey)
            throw BizException(ErrorCodes.SERVICE_UNAVAILABLE, "短信发送失败，请稍后重试")
        }
        val devCode = if (smsSender.provider == "mock") code else null
        return SmsCodeResponse(expiresInSeconds = ttlSeconds, devCode = devCode)
    }

    // ===================== 登录 / 注册 / 刷新 / 退出 =====================

    suspend fun login(req: MemberLoginRequest, ip: String, userAgent: String): LoginResponse {
        val mobileNo = req.mobile.trim()
        Validators.requireMobile(mobileNo, "mobile")
        val password = req.password?.takeIf { it.isNotEmpty() }
        return if (password != null) {
            passwordLogin(mobileNo, password, ip, userAgent)
        } else {
            codeLogin(mobileNo, req.code?.trim().orEmpty(), req.scene, ip, userAgent)
        }
    }

    suspend fun register(req: MemberRegisterRequest, ip: String, userAgent: String): LoginResponse {
        val mobileNo = req.mobile.trim()
        Validators.requireMobile(mobileNo, "mobile")
        val code = req.code.trim()

        val existing = dbQuery { findActiveMemberByMobile(mobileNo) }
        if (existing != null) bizError(ErrorCodes.MOBILE_EXISTS, "手机号已注册")

        val codeKey = CacheKeys.smsCode("register", mobileNo)
        val cached = cache.get(codeKey)
        if (code.isEmpty() || cached == null || cached != code) {
            throw BizException(ErrorCodes.SMS_CODE_INVALID, "验证码不正确或已过期")
        }

        val rawPassword = req.password?.takeIf { it.isNotEmpty() }
        if (rawPassword != null) {
            Validators.requireLength(rawPassword, 6, 32, "password")
        }
        val displayName = req.nickname?.trim()?.takeIf { it.isNotEmpty() }
            ?: ("用户" + mobileNo.takeLast(4))
        Validators.requireLength(displayName, 2, 20, "nickname")
        val hash = if (rawPassword != null) passwordHasher.hash(rawPassword) else ""

        val created = dbTx {
            val again = findActiveMemberByMobile(mobileNo)
            if (again != null) bizError(ErrorCodes.MOBILE_EXISTS, "手机号已注册")
            val memberId = UsrMemberTable.insertAudited {
                it[UsrMemberTable.mobile] = mobileNo
                it[UsrMemberTable.passwordHash] = hash
                it[UsrMemberTable.nickname] = displayName
                it[UsrMemberTable.avatarUrl] = ""
                it[UsrMemberTable.gender] = 0.toShort()
                it[UsrMemberTable.status] = 0.toShort()
                it[UsrMemberTable.blacklistReason] = ""
                it[UsrMemberTable.level] = 1.toShort()
                it[UsrMemberTable.pointsBalance] = 0
                it[UsrMemberTable.registerSource] = 0.toShort()
                it[UsrMemberTable.lastLoginAt] = null
                it[UsrMemberTable.lastLoginIp] = ""
                it[UsrMemberTable.cancelStatus] = 0.toShort()
                it[UsrMemberTable.cancelApplyAt] = null
                it[UsrMemberTable.deletedAt] = null
            } get UsrMemberTable.id
            findActiveMemberById(memberId) ?: error("注册会员后查询失败: $memberId")
        }
        cache.delete(codeKey)
        return issueLoginResponse(created, ip, userAgent)
    }

    fun refresh(req: RefreshTokenRequest, ip: String, userAgent: String): TokenRefreshResponse {
        if (req.refreshToken.isBlank()) paramError("refreshToken 不能为空", "refreshToken")
        val pair = tokenService.refresh(
            rawRefreshToken = req.refreshToken,
            subjectType = SubjectType.MEMBER,
            audience = Audience.PORTAL,
            ip = ip,
            userAgent = userAgent,
        )
        return pair.toRefreshResponse()
    }

    fun logout(req: LogoutRequest) {
        if (req.refreshToken.isNotBlank()) tokenService.revoke(req.refreshToken)
    }

    suspend fun me(userId: Long): MemberProfileDto {
        val member = dbQuery { findActiveMemberById(userId) }
            ?: bizError(ErrorCodes.MEMBER_NOT_FOUND, "会员不存在")
        return member.toProfileDto()
    }

    // ===================== 内部登录实现 =====================

    private suspend fun passwordLogin(
        mobileNo: String,
        password: String,
        ip: String,
        userAgent: String,
    ): LoginResponse {
        val lockKey = CacheKeys.loginFail("member:$mobileNo")
        val failCount = cache.get(lockKey)?.toIntOrNull() ?: 0
        if (failCount >= 5) {
            throw BizException(ErrorCodes.LOGIN_LOCKED, "登录失败次数过多，请 30 分钟后再试")
        }

        val member = dbQuery { findActiveMemberByMobile(mobileNo) }
        if (member == null || member.passwordHash.isEmpty() || !passwordHasher.verify(password, member.passwordHash)) {
            if (member != null) {
                dbTx { insertLoginLog(member.id, ip, userAgent, 1, false) }
            }
            val count = cache.incr(lockKey, 1800)
            if (count >= 5) cache.set(lockKey, "5", 1800)
            throw BizException(ErrorCodes.PASSWORD_INVALID, "手机号或密码错误")
        }
        cache.delete(lockKey)

        if (member.status == 1 || member.cancelStatus != 0) {
            dbTx { insertLoginLog(member.id, ip, userAgent, 1, false) }
            throw BizException(ErrorCodes.BLACKLISTED, "账号已被禁用或注销，无法登录")
        }

        val logged = dbTx {
            val now = TimeUtils.now()
            UsrMemberTable.updateAudited({ UsrMemberTable.id eq member.id }) {
                it[UsrMemberTable.lastLoginAt] = now
                it[UsrMemberTable.lastLoginIp] = ip.take(45)
            }
            insertLoginLog(member.id, ip, userAgent, 1, true)
            findActiveMemberById(member.id) ?: member.copy(lastLoginAt = now, lastLoginIp = ip.take(45))
        }
        return issueLoginResponse(logged, ip, userAgent)
    }

    private suspend fun codeLogin(
        mobileNo: String,
        code: String,
        sceneReq: String?,
        ip: String,
        userAgent: String,
    ): LoginResponse {
        val scene = sceneReq?.trim()?.takeIf { it.isNotEmpty() } ?: "login"
        val codeKey = CacheKeys.smsCode(scene, mobileNo)
        val cached = cache.get(codeKey)
        if (code.isEmpty() || cached == null || cached != code) {
            val existing = dbQuery { findActiveMemberByMobile(mobileNo) }
            if (existing != null) {
                dbTx { insertLoginLog(existing.id, ip, userAgent, 0, false) }
            }
            throw BizException(ErrorCodes.SMS_CODE_INVALID, "验证码不正确或已过期")
        }
        cache.delete(codeKey)

        val member = dbTx {
            val existing = findActiveMemberByMobile(mobileNo)
            val target = existing ?: autoRegisterMember(mobileNo)
            if (target.status == 1 || target.cancelStatus != 0) {
                insertLoginLog(target.id, ip, userAgent, 0, false)
                return@dbTx target
            }
            val now = TimeUtils.now()
            UsrMemberTable.updateAudited({ UsrMemberTable.id eq target.id }) {
                it[UsrMemberTable.lastLoginAt] = now
                it[UsrMemberTable.lastLoginIp] = ip.take(45)
            }
            insertLoginLog(target.id, ip, userAgent, 0, true)
            findActiveMemberById(target.id) ?: target.copy(lastLoginAt = now, lastLoginIp = ip.take(45))
        }
        if (member.status == 1 || member.cancelStatus != 0) {
            throw BizException(ErrorCodes.BLACKLISTED, "账号已被禁用或注销，无法登录")
        }
        return issueLoginResponse(member, ip, userAgent)
    }

    private fun autoRegisterMember(mobileNo: String): MemberRecord {
        val displayName = "用户" + mobileNo.takeLast(4)
        val memberId = UsrMemberTable.insertAudited {
            it[UsrMemberTable.mobile] = mobileNo
            it[UsrMemberTable.passwordHash] = ""
            it[UsrMemberTable.nickname] = displayName
            it[UsrMemberTable.avatarUrl] = ""
            it[UsrMemberTable.gender] = 0.toShort()
            it[UsrMemberTable.status] = 0.toShort()
            it[UsrMemberTable.blacklistReason] = ""
            it[UsrMemberTable.level] = 1.toShort()
            it[UsrMemberTable.pointsBalance] = 0
            it[UsrMemberTable.registerSource] = 0.toShort()
            it[UsrMemberTable.lastLoginAt] = null
            it[UsrMemberTable.lastLoginIp] = ""
            it[UsrMemberTable.cancelStatus] = 0.toShort()
            it[UsrMemberTable.cancelApplyAt] = null
            it[UsrMemberTable.deletedAt] = null
        } get UsrMemberTable.id
        return findActiveMemberById(memberId) ?: error("自动注册会员后查询失败: $memberId")
    }

    private fun issueLoginResponse(member: MemberRecord, ip: String, userAgent: String): LoginResponse {
        val pair = tokenService.issuePair(
            subjectType = SubjectType.MEMBER,
            subjectId = member.id,
            audience = Audience.PORTAL,
            device = "web-portal",
            ip = ip,
            userAgent = userAgent,
        )
        return LoginResponse(
            accessToken = pair.accessToken,
            refreshToken = pair.refreshToken,
            expiresInSeconds = pair.expiresInSeconds,
            refreshExpiresAt = TimeUtils.formatIsoRequired(pair.refreshExpiresAt),
            member = member.toProfileDto(),
        )
    }

    private fun TokenPair.toRefreshResponse(): TokenRefreshResponse = TokenRefreshResponse(
        accessToken = accessToken,
        refreshToken = refreshToken,
        expiresInSeconds = expiresInSeconds,
        refreshExpiresAt = TimeUtils.formatIsoRequired(refreshExpiresAt),
    )

    // ===================== 演示数据引导 =====================

    fun bootstrapDemoMember(): Boolean {
        val exists = dbTxBlocking {
            UsrMemberTable.selectAll()
                .where { UsrMemberTable.notDeleted() and UsrMemberTable.deletedAt.isNull() }
                .limit(1)
                .firstOrNull() != null
        }
        if (exists) return false

        val hash = passwordHasher.hash("123456")
        val created = dbTxBlocking {
            val again = UsrMemberTable.selectAll()
                .where { UsrMemberTable.notDeleted() and UsrMemberTable.deletedAt.isNull() }
                .limit(1)
                .firstOrNull()
            if (again != null) return@dbTxBlocking false

            val memberId = UsrMemberTable.insertAudited {
                it[UsrMemberTable.mobile] = "13800138000"
                it[UsrMemberTable.passwordHash] = hash
                it[UsrMemberTable.nickname] = "演示会员"
                it[UsrMemberTable.avatarUrl] = ""
                it[UsrMemberTable.gender] = 0.toShort()
                it[UsrMemberTable.status] = 0.toShort()
                it[UsrMemberTable.blacklistReason] = ""
                it[UsrMemberTable.level] = 1.toShort()
                it[UsrMemberTable.pointsBalance] = 500
                it[UsrMemberTable.registerSource] = 0.toShort()
                it[UsrMemberTable.lastLoginAt] = null
                it[UsrMemberTable.lastLoginIp] = ""
                it[UsrMemberTable.cancelStatus] = 0.toShort()
                it[UsrMemberTable.cancelApplyAt] = null
                it[UsrMemberTable.deletedAt] = null
            } get UsrMemberTable.id

            UsrAddressTable.insertAudited {
                it[UsrAddressTable.userId] = memberId
                it[UsrAddressTable.receiverName] = "张三"
                it[UsrAddressTable.receiverPhone] = "13800138000"
                it[UsrAddressTable.province] = "上海市"
                it[UsrAddressTable.city] = "上海市"
                it[UsrAddressTable.district] = "浦东新区"
                it[UsrAddressTable.detailAddress] = "世纪大道 100 号"
                it[UsrAddressTable.postalCode] = "200120"
                it[UsrAddressTable.tag] = "家"
                it[UsrAddressTable.isDefault] = 1.toShort()
            }
            true
        }
        if (created) {
            log.info("已初始化演示会员账号：mobile={} password={}（昵称：演示会员，初始积分 500）", "13800138000", "123456")
        }
        return created
    }

    companion object {
        private val SMS_SCENES = setOf("login", "register", "bind", "reset")
    }
}
