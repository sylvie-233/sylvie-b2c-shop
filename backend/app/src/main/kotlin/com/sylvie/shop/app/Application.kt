package com.sylvie.shop.app

import com.sylvie.shop.aftersale.aftersaleKoinModule
import com.sylvie.shop.app.aggregator.MemberTagRulePortImpl
import com.sylvie.shop.app.aggregator.NotificationEventHandler
import com.sylvie.shop.app.aggregator.PortalHomeApiModule
import com.sylvie.shop.app.aggregator.PortalPaymentApiModule
import com.sylvie.shop.app.aggregator.PortalReviewApiModule
import com.sylvie.shop.cart.cartKoinModule
import com.sylvie.shop.content.contentKoinModule
import com.sylvie.shop.csc.cscKoinModule
import com.sylvie.shop.inventory.inventoryKoinModule
import com.sylvie.shop.marketing.marketingKoinModule
import com.sylvie.shop.member.MemberAuthService
import com.sylvie.shop.member.api.spi.MemberTagRulePort
import com.sylvie.shop.member.memberKoinModule
import com.sylvie.shop.order.orderKoinModule
import com.sylvie.shop.payment.paymentKoinModule
import com.sylvie.shop.platform.cache.CacheClient
import com.sylvie.shop.platform.cache.CachePlatform
import com.sylvie.shop.platform.common.BizNoGenerator
import com.sylvie.shop.platform.common.SettingProvider
import com.sylvie.shop.platform.jobs.JobMutex
import com.sylvie.shop.platform.jobs.QuartzJobScheduler
import com.sylvie.shop.platform.jobs.ScheduledJob
import com.sylvie.shop.platform.mq.EventHandler
import com.sylvie.shop.platform.mq.OutboxDispatcher
import com.sylvie.shop.platform.persistence.DatabaseFactory
import com.sylvie.shop.platform.persistence.dbTx
import com.sylvie.shop.platform.storage.S3ObjectStorage
import com.sylvie.shop.platform.support.SupportPlatform
import com.sylvie.shop.platform.web.ApiModule
import com.sylvie.shop.platform.web.configureWeb
import com.sylvie.shop.platform.web.healthRoutes
import com.sylvie.shop.product.productKoinModule
import com.sylvie.shop.report.reportKoinModule
import com.sylvie.shop.system.application.AdminAuthService
import com.sylvie.shop.system.systemKoinModule
import io.ktor.server.application.Application
import io.ktor.server.engine.embeddedServer
import io.ktor.server.http.content.staticResources
import io.ktor.server.netty.Netty
import io.ktor.server.routing.route
import io.ktor.server.routing.routing
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.withContext
import org.koin.core.Koin
import org.koin.core.context.startKoin
import org.koin.core.qualifier.named
import org.koin.core.module.Module
import org.koin.dsl.module
import org.slf4j.LoggerFactory
import javax.sql.DataSource

private val log = LoggerFactory.getLogger("Application")

/** app 层聚合路由与事件处理器装配。 */
fun appKoinModule() = module {
    single<MemberTagRulePort> { MemberTagRulePortImpl(get()) }
    single<EventHandler>(named("app-eventhandler-1")) { NotificationEventHandler(get(), get(), get()) }
    single<ApiModule>(named("app-apimodule-2")) { PortalHomeApiModule(get(), get(), getOrNull<CacheClient>()) }
    single<ApiModule>(named("app-apimodule-3")) { PortalPaymentApiModule(get(), get(), get<OutboxDispatcher>()) }
    single<ApiModule>(named("app-apimodule-4")) { PortalReviewApiModule(get(), get(), get(), get()) }
}


/** 生产环境完整 Koin 模块清单：启动入口与 Koin 依赖图测试共用，避免测试漏装模块。 */
fun productionKoinModules(platformModule: Module): List<Module> = listOf(
    platformModule,
    systemKoinModule,
    memberKoinModule,
    productKoinModule,
    inventoryKoinModule,
    cartKoinModule,
    orderKoinModule,
    paymentKoinModule,
    aftersaleKoinModule,
    marketingKoinModule,
    contentKoinModule,
    reportKoinModule,
    cscKoinModule,
    appKoinModule(),
)

fun Application.appModule(
    koin: Koin,
    dataSource: DataSource,
    cachePlatform: CachePlatform,
    corsAllowedOrigins: List<String>,
) {
    configureWeb(koin, corsAllowedOrigins)
    routing {
        healthRoutes {
            val dbReady = withContext(Dispatchers.IO) {
                runCatching { dataSource.connection.use { it.isValid(2) } }.getOrDefault(false)
            }
            dbReady && cachePlatform.ping()
        }
        staticResources("/media", "static/media")
        koin.getAll<ApiModule>().forEach { mod ->
            log.info("挂载路由模块: {} ({})", mod::class.simpleName, mod.basePath)
            route(mod.basePath) {
                with(mod) { register() }
            }
        }
    }
}

fun main() {
    val config = loadAppConfig()
    log.info("启动 Sylvie B2C 商城后端：port={} db={}", config.port, config.db.url.substringBefore('?'))

    // 1. 数据库连接 + Flyway 迁移
    val dataSource = DatabaseFactory.createDataSource(config.db)
    DatabaseFactory.migrate(dataSource)
    DatabaseFactory.connect(dataSource)

    // 2. 中间件客户端
    val cachePlatform = CachePlatform(config.redis)
    val supportPlatform = SupportPlatform(config.support)
    val storage = S3ObjectStorage(config.storage)
    runCatching { storage.ensureBucket() }
        .onFailure { log.warn("对象存储初始化失败（不影响商品/订单主链路，上传功能将不可用）: {}", it.message) }

    // 3. Koin 装配（生产模块清单集中声明，供启动与 Koin 依赖图测试共用）
    val koinApp = startKoin {
        modules(*productionKoinModules(platformKoinModule(config, cachePlatform, supportPlatform, storage)).toTypedArray())
    }
    val koin = koinApp.koin

    // 4. 启动引导
    runCatching { koin.get<AdminAuthService>().bootstrapDefaultAdmin() }
        .onFailure { log.error("初始化默认管理员失败", it) }
    runCatching { koin.get<MemberAuthService>().bootstrapDemoMember() }
        .onFailure { log.error("初始化演示会员失败", it) }

    // 5. Outbox 投递器 + 定时任务
    val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    val dispatcher = koin.get<OutboxDispatcher>()
    dispatcher.start(scope, intervalMs = 500)

    val jobMutex = object : JobMutex {
        override fun <T> runExclusive(name: String, block: () -> T): T? =
            cachePlatform.lockExecutor.withLock(name, waitSeconds = 0, leaseSeconds = 600) { block() }
    }
    val scheduledJobs = koin.getAll<ScheduledJob>()
    val scheduler = QuartzJobScheduler(scheduledJobs, jobMutex, enabled = config.jobsEnabled)
    runCatching { scheduler.start() }.onFailure { log.error("定时任务启动失败", it) }

    // 6. HTTP 服务
    val server = embeddedServer(Netty, port = config.port, host = config.host) {
        appModule(koin, dataSource, cachePlatform, config.corsAllowedOrigins)
    }
    server.start(wait = false)
    log.info("后端启动完成：http://127.0.0.1:{} （健康检查 /health/live、/health/ready）", config.port)

    Runtime.getRuntime().addShutdownHook(Thread {
        log.info("正在关闭服务...")
        runCatching { server.stop(500, 1500) }
        runCatching { dispatcher.stop() }
        runCatching { scheduler.close() }
        runCatching { cachePlatform.close() }
        runCatching { dataSource.close() }
    })

    Thread.currentThread().join()
}
