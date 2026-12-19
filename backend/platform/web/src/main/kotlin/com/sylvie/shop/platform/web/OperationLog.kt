package com.sylvie.shop.platform.web

/** 后台写操作日志条目（由 system 模块落库到 sys_operation_log）。 */
data class OperationLogEntry(
    val adminId: Long = 0,
    val adminName: String = "",
    val module: String = "",
    val action: String = "",
    val method: String = "",
    val path: String = "",
    val objectId: String = "",
    val summary: String = "",
    val requestJson: String = "",
    val ip: String = "",
    val userAgent: String = "",
    val result: Int = 0,          // 0成功 1失败
    val errorMsg: String = "",
    val traceId: String = "",
    val durationMs: Long = 0,
)

interface OperationLogRecorder {
    suspend fun record(entry: OperationLogEntry)
}

object NoopOperationLogRecorder : OperationLogRecorder {
    override suspend fun record(entry: OperationLogEntry) = Unit
}
