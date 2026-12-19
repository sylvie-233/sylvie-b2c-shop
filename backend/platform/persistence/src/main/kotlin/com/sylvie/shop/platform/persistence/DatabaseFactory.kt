package com.sylvie.shop.platform.persistence

import com.zaxxer.hikari.HikariConfig
import com.zaxxer.hikari.HikariDataSource
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.flywaydb.core.Flyway
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.slf4j.LoggerFactory
import javax.sql.DataSource

data class DbConfig(
    val url: String,
    val user: String,
    val password: String,
    val driverClassName: String = "com.mysql.cj.jdbc.Driver",
    val maxPoolSize: Int = 20,
    val minIdle: Int = 2,
    val connectionTimeoutMs: Long = 10_000,
)

object DatabaseFactory {
    private val log = LoggerFactory.getLogger(DatabaseFactory::class.java)

    fun createDataSource(config: DbConfig): HikariDataSource {
        val hikari = HikariConfig().apply {
            jdbcUrl = config.url
            username = config.user
            password = config.password
            driverClassName = config.driverClassName
            maximumPoolSize = config.maxPoolSize
            minimumIdle = config.minIdle
            connectionTimeout = config.connectionTimeoutMs
            poolName = "sylvie-shop-hikari"
            isAutoCommit = true
            connectionTestQuery = "SELECT 1"
        }
        return HikariDataSource(hikari)
    }

    fun connect(dataSource: DataSource): Database = Database.connect(dataSource)

    fun migrate(
        dataSource: DataSource,
        locations: List<String> = listOf("classpath:db/migration"),
        baselineOnMigrate: Boolean = true,
    ): Int {
        log.info("开始执行 Flyway 迁移，locations={}", locations)
        val result = Flyway.configure()
            .dataSource(dataSource)
            .locations(*locations.toTypedArray())
            .baselineOnMigrate(baselineOnMigrate)
            .validateOnMigrate(true)
            .load()
            .migrate()
        log.info("Flyway 迁移完成：执行 {} 个脚本，当前版本 {}", result.migrationsExecuted, result.targetSchemaVersion ?: "-")
        return result.migrationsExecuted
    }
}

/** 在 IO 线程池中开启一个数据库事务（嵌套调用复用当前事务）。 */
suspend fun <T> dbTx(block: () -> T): T = withContext(Dispatchers.IO) {
    transaction { block() }
}

/** 只读查询（与事务同样的连接管理，便于后续切换只读副本）。 */
suspend fun <T> dbQuery(block: () -> T): T = withContext(Dispatchers.IO) {
    transaction { block() }
}

/** 阻塞式事务：用于定时任务或非协程上下文。 */
fun <T> dbTxBlocking(block: () -> T): T = transaction { block() }
