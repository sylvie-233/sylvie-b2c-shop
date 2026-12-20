package com.sylvie.shop.client.core.concurrent

import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.Dispatchers

/**
 * 调度器注入点：生产使用平台默认 Dispatchers，测试替换为 TestDispatcher。
 * 业务 Repo 的阻塞 I/O（存储/序列化）统一切到 io。
 */
data class AppDispatchers(
    val io: CoroutineDispatcher = Dispatchers.IO,
    val default: CoroutineDispatcher = Dispatchers.Default,
    val main: CoroutineDispatcher = Dispatchers.Main,
)
