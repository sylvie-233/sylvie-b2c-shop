package com.sylvie.shop.client.desktop

import com.sylvie.shop.client.runtime.appDataDir
import java.io.File
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.nio.channels.FileChannel
import java.nio.channels.OverlappingFileLockException
import java.nio.file.StandardOpenOption

/**
 * 桌面端单实例：
 * - 通过 `%LOCALAPPDATA%/SylvieShop/instance.lock` 文件锁保证仅一个进程；
 * - 首个实例同时监听本机随机端口并把端口写入 instance.port；
 * - 再次启动时连接该端口发送 SHOW，首个实例收到后显示并置前主窗口，随后第二个进程退出。
 */
class SingleInstanceManager {
    private val dataDir = File(appDataDir()).apply { mkdirs() }
    private val lockFile = File(dataDir, "instance.lock")
    private val portFile = File(dataDir, "instance.port")
    private var channel: FileChannel? = null
    private var server: ServerSocket? = null

    fun tryAcquire(onShowRequest: () -> Unit): Boolean {
        val opened = FileChannel.open(
            lockFile.toPath(),
            StandardOpenOption.CREATE,
            StandardOpenOption.WRITE,
        )
        val lock = try {
            opened.tryLock()
        } catch (_: OverlappingFileLockException) {
            null
        } catch (_: Throwable) {
            null
        }
        if (lock == null) {
            opened.close()
            return false
        }
        channel = opened
        return try {
            val socket = ServerSocket(0, 5, InetAddress.getLoopbackAddress())
            server = socket
            portFile.writeText(socket.localPort.toString())
            Thread({
                while (!socket.isClosed) {
                    try {
                        socket.accept().use { client ->
                            client.soTimeout = 1500
                            val line = client.getInputStream().bufferedReader().readLine()
                            if (line == SHOW_COMMAND) onShowRequest()
                        }
                    } catch (_: Throwable) {
                        if (socket.isClosed) break
                    }
                }
            }, "sylvie-single-instance").apply { isDaemon = true }.start()
            true
        } catch (_: Throwable) {
            // 极少数环境无法监听端口时退化为仅文件锁单实例
            true
        }
    }

    fun notifyExistingInstance(): Boolean {
        val port = runCatching { portFile.readText().trim().toIntOrNull() }.getOrNull() ?: return false
        if (port <= 0) return false
        return runCatching {
            Socket(InetAddress.getLoopbackAddress(), port).use { socket ->
                socket.soTimeout = 1500
                socket.getOutputStream().write("$SHOW_COMMAND\n".toByteArray())
                socket.getOutputStream().flush()
            }
            true
        }.getOrDefault(false)
    }

    private companion object {
        const val SHOW_COMMAND = "SHOW"
    }
}
