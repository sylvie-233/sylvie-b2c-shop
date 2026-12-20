package com.sylvie.shop.client.network

import com.sylvie.shop.client.contract.model.LoginResponse
import com.sylvie.shop.client.contract.model.MemberProfileDto
import com.sylvie.shop.client.core.result.AppError
import com.sylvie.shop.client.core.result.AppException
import com.sylvie.shop.client.session.SessionManager
import com.sylvie.shop.client.storage.AppPreferences
import com.sylvie.shop.client.storage.KeyValueStore
import com.sylvie.shop.client.storage.SecureStorage
import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import io.ktor.serialization.kotlinx.json.json
import kotlinx.coroutines.test.runTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

private class MemorySecureStorage : SecureStorage {
    private val map = mutableMapOf<String, String>()
    override fun read(key: String): String? = map[key]
    override fun write(key: String, value: String) { map[key] = value }
    override fun remove(key: String) { map.remove(key) }
    override fun clear() = map.clear()
}

private class MemoryKeyValueStore : KeyValueStore {
    private val map = mutableMapOf<String, String>()
    override fun getString(key: String): String? = map[key]
    override fun putString(key: String, value: String) { map[key] = value }
    override fun remove(key: String) { map.remove(key) }
    override fun clear() = map.clear()
    override fun keys(): Set<String> = map.keys.toSet()
}

private fun sampleMember() = MemberProfileDto(
    id = 1L,
    mobile = "13800138000",
    maskedMobile = "138****8000",
    nickname = "演示会员",
    avatarUrl = "",
    gender = 0,
    status = 0,
    level = 1,
    pointsBalance = 500,
    registerSource = 0,
    createdAt = "2026-12-19T10:00:00+08:00",
)

private suspend fun seededSession(): SessionManager {
    val session = SessionManager(MemorySecureStorage())
    session.saveLogin(
        LoginResponse(
            accessToken = "old-access",
            refreshToken = "old-refresh",
            expiresInSeconds = 1800,
            refreshExpiresAt = "2026-12-26T10:00:00+08:00",
            member = sampleMember(),
        ),
    )
    return session
}

private fun testClient(session: SessionManager, handler: io.ktor.client.engine.mock.MockRequestHandler): HttpClient {
    val engine = MockEngine(handler)
    return HttpClient(engine) {
        install(ContentNegotiation) { json(AppJson) }
    }
}

private fun testClientApi(http: HttpClient, session: SessionManager): ApiClient {
    val preferences = AppPreferences(MemoryKeyValueStore()).apply {
        apiBaseUrlOverride = "http://test.local"
    }
    return ApiClient(sessionManager = session, baseUrlProvider = ApiBaseUrlProvider(preferences), httpClient = http)
}

private fun jsonOk(data: String): String = """{"code":0,"message":"ok","data":$data,"traceId":"trace-1"}"""

class ApiClientTest {
    @Test
    fun getUnwrapsEnvelopeAndAttachesBearerToken() = runTest {
        val session = seededSession()
        var seenAuth: String? = null
        var seenPath: String? = null
        var seenQuery: String? = null
        val http = testClient(session) { request ->
            seenAuth = request.headers[HttpHeaders.Authorization]
            seenPath = request.url.encodedPath
            seenQuery = request.url.encodedQuery
            respond(
                content = jsonOk("""{"count":3}"""),
                status = HttpStatusCode.OK,
                headers = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString()),
            )
        }
        try {
            val api = testClientApi(http, session)
            val result: com.sylvie.shop.client.contract.model.UnreadCountDto = api.get(
                path = "/api/portal/member/messages/unread-count",
                query = mapOf("page" to 2, "ignored" to null),
            )
            assertEquals(3L, result.count)
            assertEquals("Bearer old-access", seenAuth)
            assertEquals("/api/portal/member/messages/unread-count", seenPath)
            assertEquals("page=2", seenQuery)
        } finally {
            http.close()
        }
    }

    @Test
    fun unauthorizedTriggersSingleRefreshAndRetriesOnce() = runTest {
        val session = seededSession()
        var cartCalls = 0
        var refreshCalls = 0
        var lastCartAuth: String? = null
        val http = testClient(session) { request ->
            when (request.url.encodedPath) {
                "/api/portal/cart/count" -> {
                    cartCalls++
                    lastCartAuth = request.headers[HttpHeaders.Authorization]
                    if (cartCalls == 1) {
                        respond(
                            content = """{"code":20001,"message":"token expired","traceId":"t1"}""",
                            status = HttpStatusCode.Unauthorized,
                            headers = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString()),
                        )
                    } else {
                        respond(
                            content = jsonOk("""{"count":5,"itemCount":2}"""),
                            status = HttpStatusCode.OK,
                            headers = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString()),
                        )
                    }
                }
                "/api/portal/auth/refresh" -> {
                    refreshCalls++
                    respond(
                        content = jsonOk(
                            """{"accessToken":"new-access","refreshToken":"new-refresh","expiresInSeconds":1800,"refreshExpiresAt":"2026-12-26T10:00:00+08:00"}""",
                        ),
                        status = HttpStatusCode.OK,
                        headers = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString()),
                    )
                }
                else -> error("unexpected path: ${request.url.encodedPath}")
            }
        }
        try {
            val api = testClientApi(http, session)
            val result: com.sylvie.shop.client.contract.model.CartCountDto = api.get("/api/portal/cart/count")
            assertEquals(5, result.count)
            assertEquals(2, cartCalls)
            assertEquals(1, refreshCalls)
            assertEquals("Bearer new-access", lastCartAuth)
            assertEquals("new-access", session.currentAccessToken())
            assertEquals("new-refresh", session.currentRefreshToken())
        } finally {
            http.close()
        }
    }

    @Test
    fun refreshFailureClearsSessionAndThrowsUnauthorized() = runTest {
        val session = seededSession()
        val http = testClient(session) { request ->
            when (request.url.encodedPath) {
                "/api/portal/cart/count" -> respond(
                    content = """{"code":20001,"message":"token expired"}""",
                    status = HttpStatusCode.Unauthorized,
                    headers = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString()),
                )
                "/api/portal/auth/refresh" -> respond(
                    content = """{"code":20002,"message":"refresh expired"}""",
                    status = HttpStatusCode.Unauthorized,
                    headers = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString()),
                )
                else -> error("unexpected path")
            }
        }
        try {
            val api = testClientApi(http, session)
            val error = assertFailsWith<AppException> { api.get<com.sylvie.shop.client.contract.model.CartCountDto>("/api/portal/cart/count") }
            assertTrue(error.error is AppError.Unauthorized)
            assertFalse(session.isAuthenticated())
            assertEquals(null, session.currentAccessToken())
        } finally {
            http.close()
        }
    }

    @Test
    fun transientNetworkFailureDuringRefreshKeepsSession() = runTest {
        val session = seededSession()
        val http = testClient(session) { request ->
            when (request.url.encodedPath) {
                "/api/portal/cart/count" -> respond(
                    content = """{"code":20001,"message":"token expired"}""",
                    status = HttpStatusCode.Unauthorized,
                    headers = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString()),
                )
                "/api/portal/auth/refresh" -> throw java.io.IOException("offline")
                else -> error("unexpected path")
            }
        }
        try {
            val api = testClientApi(http, session)
            val error = assertFailsWith<AppException> { api.get<com.sylvie.shop.client.contract.model.CartCountDto>("/api/portal/cart/count") }
            assertTrue(error.error is AppError.Network)
            assertTrue(session.isAuthenticated())
            assertEquals("old-access", session.currentAccessToken())
            assertEquals("old-refresh", session.currentRefreshToken())
        } finally {
            http.close()
        }
    }

    @Test
    fun refreshResultAfterLogoutDoesNotResurrectSession() = runTest {
        val session = seededSession()
        val http = testClient(session) { request ->
            when (request.url.encodedPath) {
                "/api/portal/cart/count" -> respond(
                    content = """{"code":20001,"message":"token expired"}""",
                    status = HttpStatusCode.Unauthorized,
                    headers = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString()),
                )
                "/api/portal/auth/refresh" -> {
                    session.clear()
                    respond(
                        content = jsonOk(
                            """{"accessToken":"new-access","refreshToken":"new-refresh","expiresInSeconds":1800,"refreshExpiresAt":"2026-12-26T10:00:00+08:00"}""",
                        ),
                        status = HttpStatusCode.OK,
                        headers = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString()),
                    )
                }
                else -> error("unexpected path")
            }
        }
        try {
            val api = testClientApi(http, session)
            val error = assertFailsWith<AppException> { api.get<com.sylvie.shop.client.contract.model.CartCountDto>("/api/portal/cart/count") }
            assertTrue(error.error is AppError.Unauthorized)
            assertFalse(session.isAuthenticated())
            assertEquals(null, session.currentAccessToken())
        } finally {
            http.close()
        }
    }

    @Test
    fun refreshResultDoesNotOverwriteNewLoginSession() = runTest {
        val session = seededSession()
        val http = testClient(session) { request ->
            when (request.url.encodedPath) {
                "/api/portal/cart/count" -> {
                    val auth = request.headers[HttpHeaders.Authorization]
                    if (auth == "Bearer old-access") {
                        respond(
                            content = """{"code":20001,"message":"token expired"}""",
                            status = HttpStatusCode.Unauthorized,
                            headers = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString()),
                        )
                    } else {
                        respond(
                            content = jsonOk("""{"count":5,"itemCount":2}"""),
                            status = HttpStatusCode.OK,
                            headers = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString()),
                        )
                    }
                }
                "/api/portal/auth/refresh" -> {
                    session.saveLogin(
                        LoginResponse(
                            accessToken = "other-access",
                            refreshToken = "other-refresh",
                            expiresInSeconds = 1800,
                            refreshExpiresAt = "2026-12-26T10:00:00+08:00",
                            member = sampleMember().copy(id = 2L, mobile = "13900139000", maskedMobile = "139****9000"),
                        ),
                    )
                    respond(
                        content = jsonOk(
                            """{"accessToken":"stale-access","refreshToken":"stale-refresh","expiresInSeconds":1800,"refreshExpiresAt":"2026-12-26T10:00:00+08:00"}""",
                        ),
                        status = HttpStatusCode.OK,
                        headers = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString()),
                    )
                }
                else -> error("unexpected path")
            }
        }
        try {
            val api = testClientApi(http, session)
            val result: com.sylvie.shop.client.contract.model.CartCountDto = api.get("/api/portal/cart/count")
            assertEquals(5, result.count)
            assertEquals("other-access", session.currentAccessToken())
            assertEquals("other-refresh", session.currentRefreshToken())
            assertEquals(2L, session.currentMember()?.id)
        } finally {
            http.close()
        }
    }

    @Test
    fun optionalAuthFallsBackToGuestOn401() = runTest {
        val session = seededSession()
        val authHeaders = mutableListOf<String?>()
        val http = testClient(session) { request ->
            authHeaders += request.headers[HttpHeaders.Authorization]
            if (authHeaders.size == 1) {
                respond(
                    content = """{"code":20001,"message":"token expired"}""",
                    status = HttpStatusCode.Unauthorized,
                    headers = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString()),
                )
            } else {
                respond(
                    content = jsonOk("[]"),
                    status = HttpStatusCode.OK,
                    headers = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString()),
                )
            }
        }
        try {
            val api = testClientApi(http, session)
            val list: List<com.sylvie.shop.client.contract.model.CouponAvailableDto> = api.get(
                path = "/api/portal/coupons/available",
                auth = ApiAuthMode.OPTIONAL,
            )
            assertEquals(emptyList(), list)
            assertEquals(listOf("Bearer old-access", null), authHeaders)
            assertTrue(session.isAuthenticated())
        } finally {
            http.close()
        }
    }

    @Test
    fun httpErrorBodyIsMappedToApiErrorWithDetails() = runTest {
        val session = SessionManager(MemorySecureStorage())
        val http = testClient(session) { _ ->
            respond(
                content = """{"code":30001,"message":"商品不存在或已下架","traceId":"trace-9","details":[{"field":"id","message":"invalid"}]}""",
                status = HttpStatusCode.NotFound,
                headers = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString()),
            )
        }
        try {
            val api = testClientApi(http, session)
            val error = assertFailsWith<AppException> {
                api.get<com.sylvie.shop.client.contract.model.ProductDetailDto>("/api/portal/products/999", auth = ApiAuthMode.NONE)
            }
            val apiError = error.error as AppError.Api
            assertEquals(30001, apiError.code)
            assertEquals(404, apiError.httpStatus)
            assertEquals("商品不存在或已下架", apiError.message)
            assertEquals("invalid", apiError.details.first().message)
            assertNotNull(apiError.traceId)
        } finally {
            http.close()
        }
    }

    @Test
    fun postSerializesBodyAndHonorsIdempotencyHeader() = runTest {
        val session = seededSession()
        var seenMethod: HttpMethod? = null
        var seenIdempotency: String? = null
        var seenBody: String? = null
        val http = testClient(session) { request ->
            seenMethod = request.method
            seenIdempotency = request.headers["Idempotency-Key"]
            seenBody = (request.body as? io.ktor.http.content.TextContent)?.text
            respond(
                content = jsonOk("""{"id":1,"message":"ok"}"""),
                status = HttpStatusCode.OK,
                headers = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString()),
            )
        }
        try {
            val api = testClientApi(http, session)
            val result: com.sylvie.shop.client.contract.model.CreateReviewResponse = api.post(
                path = "/api/portal/reviews",
                body = com.sylvie.shop.client.contract.model.CreateReviewRequest(orderItemId = 9L, rating = 5),
                headers = mapOf("Idempotency-Key" to "key-123"),
            )
            assertEquals(1L, result.id)
            assertEquals(HttpMethod.Post, seenMethod)
            assertEquals("key-123", seenIdempotency)
            assertTrue(seenBody.orEmpty().contains("\"orderItemId\":9"))
            assertTrue(seenBody.orEmpty().contains("\"rating\":5"))
        } finally {
            http.close()
        }
    }
}
