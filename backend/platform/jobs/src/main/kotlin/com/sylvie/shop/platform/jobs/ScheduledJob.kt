package com.sylvie.shop.platform.jobs

import kotlinx.coroutines.runBlocking
import org.quartz.CronScheduleBuilder
import org.quartz.Job
import org.quartz.JobBuilder
import org.quartz.JobExecutionContext
import org.quartz.Scheduler
import org.quartz.TriggerBuilder
import org.quartz.impl.StdSchedulerFactory
import org.slf4j.LoggerFactory
import java.util.Properties

/**
 * 定时任务契约：业务模块只实现"做什么"，调度、互斥、异常日志由本模块统一负责。
 * cron 使用 Quartz 6/7 段表达式（秒 分 时 日 月 周 [年]）。
 */
interface ScheduledJob {
    val name: String
    val cron: String
    val description: String get() = ""

    /** 任务必须幂等：同一业务对象重复执行不能产生重复副作用。 */
    suspend fun execute()
}

/** 分布式互斥端口（app 用 Redisson LockExecutor 适配，保证多实例只跑一次）。 */
interface JobMutex {
    fun <T> runExclusive(name: String, block: () -> T): T?
}

object NoopJobMutex : JobMutex {
    override fun <T> runExclusive(name: String, block: () -> T): T = block()
}

/**
 * Quartz 调度封装（RAMJobStore + 外部分布式互斥）。
 * 说明：多实例部署时通过 Redis 分布式锁保证同一时刻仅一个实例执行同一任务；
 * 需要持久化任务状态时可将 jobStore 切换为 JobStoreTX（表结构由 Quartz 官方脚本初始化）。
 */
class QuartzJobScheduler(
    private val jobs: List<ScheduledJob>,
    private val mutex: JobMutex = NoopJobMutex,
    private val enabled: Boolean = true,
) : AutoCloseable {
    private val log = LoggerFactory.getLogger(QuartzJobScheduler::class.java)
    private var scheduler: Scheduler? = null

    fun start() {
        if (!enabled) {
            log.info("定时任务已禁用（app.jobs.enabled=false）")
            return
        }
        if (jobs.isEmpty()) {
            log.info("没有注册任何定时任务")
            return
        }
        val props = Properties().apply {
            setProperty("org.quartz.scheduler.instanceName", "sylvie-shop-scheduler")
            setProperty("org.quartz.threadPool.threadCount", "4")
            setProperty("org.quartz.jobStore.class", "org.quartz.simpl.RAMJobStore")
        }
        val sched = StdSchedulerFactory(props).scheduler
        sched.context["sylvie.jobs"] = jobs.associateBy { it.name }
        sched.context["sylvie.mutex"] = mutex
        val now = java.util.Date()
        jobs.forEach { job ->
            val detail = JobBuilder.newJob(QuartzJobBridge::class.java)
                .withIdentity(job.name, "sylvie")
                .usingJobData("jobName", job.name)
                .withDescription(job.description)
                .build()
            val trigger = try {
                TriggerBuilder.newTrigger()
                    .withIdentity("${job.name}-trigger", "sylvie")
                    .withSchedule(CronScheduleBuilder.cronSchedule(job.cron).withMisfireHandlingInstructionDoNothing())
                    .startAt(java.util.Date(now.time + 3000))
                    .build()
            } catch (e: Exception) {
                log.error("任务 [{}] 的 cron 表达式非法: {}，跳过注册", job.name, job.cron, e)
                return@forEach
            }
            sched.scheduleJob(detail, trigger)
            log.info("已注册定时任务 [{}] cron={} - {}", job.name, job.cron, job.description)
        }
        sched.start()
        scheduler = sched
        log.info("Quartz 调度器已启动，共 {} 个任务", jobs.size)
    }

    override fun close() {
        runCatching { scheduler?.shutdown(true) }
    }
}

/** Quartz Job 桥接器：从 SchedulerContext 取出业务任务并执行。 */
class QuartzJobBridge : Job {
    private val log = LoggerFactory.getLogger(QuartzJobBridge::class.java)

    override fun execute(context: JobExecutionContext) {
        val jobName = context.jobDetail.jobDataMap.getString("jobName")
        @Suppress("UNCHECKED_CAST")
        val jobs = context.scheduler.context["sylvie.jobs"] as? Map<String, ScheduledJob> ?: return
        val mutex = context.scheduler.context["sylvie.mutex"] as? JobMutex ?: NoopJobMutex
        val job = jobs[jobName] ?: run {
            log.warn("任务 [{}] 未在注册表中找到，跳过", jobName)
            return
        }
        val started = System.currentTimeMillis()
        try {
            val result = mutex.runExclusive("job:${job.name}") {
                runBlocking { job.execute() }
            }
            if (result == null) {
                log.info("任务 [{}] 未获取到分布式锁，本实例跳过本轮", job.name)
            } else {
                log.info("任务 [{}] 执行完成，耗时 {}ms", job.name, System.currentTimeMillis() - started)
            }
        } catch (e: Throwable) {
            log.error("任务 [{}] 执行失败，耗时 {}ms", job.name, System.currentTimeMillis() - started, e)
        }
    }
}
