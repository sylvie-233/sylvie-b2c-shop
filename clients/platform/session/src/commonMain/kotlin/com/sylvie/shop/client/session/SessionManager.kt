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

    suspend fun saveLogin(response: LoginResponse) {
        val stored = StoredSession(
            accessToken = response.accessToken,
            refreshToken = response.refreshToken,
            expiresInSeconds = response.expiresInSeconds,
            refreshExpiresAt = response.refreshExpiresAt,
            member = response.member,
        )
        mutex.withLock {
            persist(stored)
            _session.value = stored
            _state.value = SessionState.Authenticated(stored.member)
        }
    }

    suspend fun updateTokens(response: TokenRefreshResponse) {
        mutex.withLock {
            val current = _session.value ?: return@withLock
            val updated = current.copy(
                accessToken = response.accessToken,
                refreshToken = response.refreshToken,
                expiresInSeconds = response.expiresInSeconds,
                refreshExpiresAt = response.refreshExpiresAt,
            )
            persist(updated)
            _session.value = updated
        }
    }

    suspend fun updateMember(profile: MemberProfileDto) {
        mutex.withLock {
            val current = _session.value ?: return@withLock
            val updated = current.copy(member = profile)
            persist(updated)
            _session.value = updated
            _state.value = SessionState.Authenticated(profile)
        }
    }

    suspend fun clear() {
        mutex.withLock {
            secureStorage.remove(KEY_SESSION)
            _session.value = null
            _state.value = SessionState.Guest
        }
    }

    /** 令牌刷新失败/重试仍 401 时调用：清态并通知 UI 引导重新登录。 */
    suspend fun expireSession() {
        clear()
        _expiredEvents.tryEmit(Unit)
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
