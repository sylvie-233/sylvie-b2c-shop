package com.sylvie.shop.client.session

import com.sylvie.shop.client.contract.model.LoginResponse
import com.sylvie.shop.client.contract.model.MemberProfileDto
import com.sylvie.shop.client.contract.model.TokenRefreshResponse
import com.sylvie.shop.client.core.logging.AppLog
import com.sylvie.shop.client.storage.SecureStorage
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

@Serializable
data class StoredSession(
    val accessToken: String,
    val refreshToken: String,
    val expiresInSeconds: Long,
    val refreshExpiresAt: String,
    val member: MemberProfileDto,
)

sealed interface SessionState {
    data object Guest : SessionState
    data class Authenticated(val member: MemberProfileDto) : SessionState
}

/**
 * 登录态与会话令牌管理（platform 层共享服务）：
 * - access/refresh token 与会员资料持久化到 SecureStorage（AndroidKeyStore / Windows DPAPI）；
 * - 状态通过 StateFlow 暴露给导航守卫、购物车角标、页面 UI；
 * - refresh 失败时由 network 调用 [expireSession] 清态并广播 [expiredEvents]，避免普通退出误报。
 */
class SessionManager(
    private val secureStorage: SecureStorage,
    private val json: Json = Json { ignoreUnknownKeys = true; encodeDefaults = false },
) {
    private val mutex = Mutex()

    /**
     * 会话代次：saveLogin / clear 时递增。用于让在途的令牌刷新、资料更新等异步结果
     * 只作用于发起时的同一会话，避免退出、切换账号或切换服务器后被旧响应覆盖。
     */
    private var generation: Long = 0L
    private val _session = MutableStateFlow(loadStored())

    private val _state = MutableStateFlow<SessionState>(toState(_session.value))
    val state: StateFlow<SessionState> = _state.asStateFlow()

    private val _expiredEvents = MutableSharedFlow<Unit>(extraBufferCapacity = 1)
    val expiredEvents: SharedFlow<Unit> = _expiredEvents.asSharedFlow()

    init {
        if (_session.value != null) {
            AppLog.i(TAG, "已恢复本地登录态")
        }
    }

    fun isAuthenticated(): Boolean = _session.value != null

    fun currentAccessToken(): String? = _session.value?.accessToken

    fun currentRefreshToken(): String? = _session.value?.refreshToken

    fun currentMember(): MemberProfileDto? = _session.value?.member

    fun currentSession(): StoredSession? = _session.value

    fun currentGeneration(): Long = generation

    suspend fun saveLogin(response: LoginResponse) {
        val stored = StoredSession(
            accessToken = response.accessToken,
            refreshToken = response.refreshToken,
            expiresInSeconds = response.expiresInSeconds,
            refreshExpiresAt = response.refreshExpiresAt,
            member = response.member,
        )
        mutex.withLock {
            generation++
            persist(stored)
            _session.value = stored
            _state.value = SessionState.Authenticated(stored.member)
        }
    }

    /**
     * 应用令牌刷新结果。仅当会话仍属于发起刷新时的同一代次且 refreshToken 未被替换时才写入，
     * 返回是否实际应用；返回 false 表示会话已退出/切换，调用方必须丢弃结果且不得清理新会话。
     */
    suspend fun updateTokens(
        response: TokenRefreshResponse,
        expectedGeneration: Long = generation,
        expectedRefreshToken: String? = null,
    ): Boolean = mutex.withLock {
        val current = _session.value ?: return@withLock false
        if (expectedGeneration != generation) return@withLock false
        if (expectedRefreshToken != null && current.refreshToken != expectedRefreshToken) return@withLock false
        val updated = current.copy(
            accessToken = response.accessToken,
            refreshToken = response.refreshToken,
            expiresInSeconds = response.expiresInSeconds,
            refreshExpiresAt = response.refreshExpiresAt,
        )
        persist(updated)
        _session.value = updated
        true
    }

    suspend fun updateMember(
        profile: MemberProfileDto,
        expectedGeneration: Long = generation,
        expectedMemberId: Long? = null,
    ): Boolean = mutex.withLock {
        val current = _session.value ?: return@withLock false
        if (expectedGeneration != generation) return@withLock false
        if (expectedMemberId != null && current.member.id != expectedMemberId) return@withLock false
        val updated = current.copy(member = profile)
        persist(updated)
        _session.value = updated
        _state.value = SessionState.Authenticated(profile)
        true
    }

    suspend fun clear() {
        mutex.withLock {
            generation++
            secureStorage.remove(KEY_SESSION)
            _session.value = null
            _state.value = SessionState.Guest
        }
    }

    /**
     * 令牌刷新失败/重试仍 401 时调用：清态并通知 UI 引导重新登录。
     * 传入 [expectedGeneration] 时仅在会话仍是该代次时清理，避免在途刷新误伤新登录的会话。
     */
    suspend fun expireSession(expectedGeneration: Long? = null): Boolean {
        val expired = mutex.withLock {
            if (expectedGeneration != null && expectedGeneration != generation) return@withLock false
            generation++
            secureStorage.remove(KEY_SESSION)
            _session.value = null
            _state.value = SessionState.Guest
            true
        }
        if (expired) _expiredEvents.tryEmit(Unit)
        return expired
    }

    private fun loadStored(): StoredSession? {
        val raw = secureStorage.read(KEY_SESSION) ?: return null
        return runCatching { json.decodeFromString<StoredSession>(raw) }
            .onFailure {
                AppLog.w(TAG, "本地会话数据损坏，已清理", it)
                secureStorage.remove(KEY_SESSION)
            }
            .getOrNull()
    }

    private fun persist(session: StoredSession) {
        runCatching {
            secureStorage.write(KEY_SESSION, json.encodeToString(session))
        }.onFailure {
            AppLog.w(TAG, "持久化登录态失败，仅保留内存会话", it)
        }
    }

    private fun toState(session: StoredSession?): SessionState =
        if (session == null) SessionState.Guest else SessionState.Authenticated(session.member)

    companion object {
        private const val TAG = "SessionManager"
        private const val KEY_SESSION = "session_v1"
    }
}
