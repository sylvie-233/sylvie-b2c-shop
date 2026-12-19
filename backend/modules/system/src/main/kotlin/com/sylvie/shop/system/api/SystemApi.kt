package com.sylvie.shop.system.api

data class NotificationCommand(
    val userId: Long,
    val type: Int,               // 0系统通知 1订单通知 2营销通知
    val title: String,
    val content: String,
    val bizType: String = "",
    val bizNo: String = "",
)

/** 站内信写入端口（事件处理器 / 定时任务调用）。 */
interface NotificationService {
    fun send(cmd: NotificationCommand)
    fun sendBatch(cmds: List<NotificationCommand>)
}

data class AdminBrief(
    val id: Long,
    val username: String,
    val nickname: String,
    val isSuper: Boolean = false,
)

/** 管理员目录端口（工单分配等场景查询可指派管理员）。 */
interface AdminDirectory {
    fun listActiveAdmins(): List<AdminBrief>
}
