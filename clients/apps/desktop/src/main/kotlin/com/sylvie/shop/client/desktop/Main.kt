package com.sylvie.shop.client.desktop

import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.graphics.painter.BitmapPainter
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.graphics.toComposeImageBitmap
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEvent
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.isAltPressed
import androidx.compose.ui.input.key.isCtrlPressed
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.type
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Tray
import androidx.compose.ui.window.Notification
import androidx.compose.ui.window.Tray
import androidx.compose.ui.window.Window
import androidx.compose.ui.window.WindowPosition
import androidx.compose.ui.window.application
import androidx.compose.ui.window.rememberTrayState
import androidx.compose.ui.window.rememberWindowState
import com.sylvie.shop.client.navigation.AppNavigator
import com.sylvie.shop.client.navigation.AppTab
import com.sylvie.shop.client.navigation.SearchDestination
import com.sylvie.shop.client.runtime.installCrashHandler
import com.sylvie.shop.client.shell.SylvieApp
import com.sylvie.shop.client.shell.di.clientKoinModules
import com.sylvie.shop.client.storage.AppPreferences
import org.jetbrains.skia.Font
import org.jetbrains.skia.Paint
import org.jetbrains.skia.RRect
import org.jetbrains.skia.Surface
import org.koin.core.context.GlobalContext
import org.koin.core.context.startKoin
import java.awt.Dimension
import java.awt.Frame
import java.awt.GraphicsEnvironment
import java.awt.Toolkit
import java.awt.event.ComponentAdapter
import java.awt.event.ComponentEvent
import javax.swing.SwingUtilities
import kotlin.system.exitProcess

private const val MIN_WINDOW_WIDTH = 1024
private const val MIN_WINDOW_HEIGHT = 700

private data class SavedBounds(val x: Int, val y: Int, val width: Int, val height: Int)

private data class WorkArea(val x: Int, val y: Int, val width: Int, val height: Int)

fun main() {
    installCrashHandler()

    val instance = SingleInstanceManager()
    var mainWindow: androidx.compose.ui.awt.ComposeWindow? = null
    val showFromOtherInstance = {
        SwingUtilities.invokeLater { mainWindow?.let(::showMainWindow) }
    }
    val acquired = instance.tryAcquire(showFromOtherInstance)
    if (!acquired) {
        instance.notifyExistingInstance()
        exitProcess(0)
    }

    startKoin { modules(clientKoinModules()) }
    val koin = GlobalContext.get()
    val navigator = koin.get<AppNavigator>()
    val preferences = koin.get<AppPreferences>()

    application {
        val saved = remember { parseBounds(preferences.desktopWindowBounds) }
        val windowState = if (saved != null) {
            rememberWindowState(
                position = WindowPosition(saved.x.dp, saved.y.dp),
                size = DpSize(saved.width.dp, saved.height.dp),
            )
        } else {
            rememberWindowState(
                position = WindowPosition(Alignment.Center),
                size = DpSize(1280.dp, 820.dp),
            )
        }
        val trayState = rememberTrayState()
        val iconPainter = remember { createBrandIconPainter() }
        // 最大化/最小化时 window.x/y/width/height 并不是用户期望的普通窗口位置，这里单独记录
        var lastNormalBounds: SavedBounds? = null

        fun saveWindowBounds() {
            mainWindow?.let { window ->
                val maximized = (window.extendedState and Frame.MAXIMIZED_BOTH) == Frame.MAXIMIZED_BOTH
                val iconified = (window.extendedState and Frame.ICONIFIED) != 0
                val bounds = when {
                    maximized -> lastNormalBounds
                    iconified -> null
                    window.isVisible && window.width > 0 && window.height > 0 ->
                        SavedBounds(window.x, window.y, window.width, window.height)
                    else -> null
                }
                if (bounds != null) {
                    preferences.desktopWindowBounds = "${bounds.x},${bounds.y},${bounds.width},${bounds.height}"
                }
            }
        }

        @OptIn(ExperimentalComposeUiApi::class)
        Window(
            onCloseRequest = {
                saveWindowBounds()
                if (preferences.minimizeToTray) {
                    mainWindow?.isVisible = false
                    if (!preferences.trayNoticeShown) {
                        preferences.trayNoticeShown = true
                        runCatching {
                            trayState.sendNotification(
                                Notification(
                                    title = "Sylvie 商城",
                                    message = "已最小化到系统托盘，点击托盘图标或双击可恢复窗口",
                                ),
                            )
                        }
                    }
                } else {
                    exitApplication()
                }
            },
            state = windowState,
            visible = true,
            title = "Sylvie 商城",
            icon = iconPainter,
            onPreviewKeyEvent = { event -> handleShortcut(event, navigator) },
        ) {
            LaunchedEffect(Unit) {
                mainWindow = window
                window.minimumSize = Dimension(MIN_WINDOW_WIDTH, MIN_WINDOW_HEIGHT)
                ensureWindowOnScreen(window)
                val tracker = object : ComponentAdapter() {
                    private fun record() {
                        val state = window.extendedState
                        val normal = (state and Frame.MAXIMIZED_BOTH) != Frame.MAXIMIZED_BOTH &&
                            (state and Frame.ICONIFIED) == 0
                        if (normal && window.isShowing && window.width >= MIN_WINDOW_WIDTH && window.height >= MIN_WINDOW_HEIGHT) {
                            lastNormalBounds = SavedBounds(window.x, window.y, window.width, window.height)
                        }
                    }
                    override fun componentMoved(e: ComponentEvent) = record()
                    override fun componentResized(e: ComponentEvent) = record()
                }
                window.addComponentListener(tracker)
            }
            SylvieApp()
        }

        @OptIn(ExperimentalComposeUiApi::class)
        Tray(
            icon = iconPainter,
            state = trayState,
            tooltip = "Sylvie 商城",
            onAction = {
                mainWindow?.let(::showMainWindow)
            },
            menu = {
                Item("显示主窗口", onClick = {
                    mainWindow?.let(::showMainWindow)
                })
                Separator()
                Item("退出 Sylvie 商城", onClick = {
                    saveWindowBounds()
                    exitApplication()
                })
            },
        )
    }
}

private fun showMainWindow(window: androidx.compose.ui.awt.ComposeWindow) {
    if ((window.extendedState and Frame.ICONIFIED) != 0) {
        window.extendedState = window.extendedState and Frame.ICONIFIED.inv()
    }
    window.isVisible = true
    window.toFront()
    window.requestFocus()
}

private fun handleShortcut(event: KeyEvent, navigator: AppNavigator): Boolean {
    if (event.type != KeyEventType.KeyDown) return false
    val ctrl = event.isCtrlPressed
    val alt = event.isAltPressed
    return when {
        alt && event.key == Key.DirectionLeft -> {
            if (navigator.canGoBack.value) navigator.pop() else false
        }
        ctrl && event.key == Key.K -> {
            navigator.navigate(SearchDestination())
            true
        }
        ctrl && event.key == Key.One -> {
            navigator.switchTab(AppTab.HOME)
            true
        }
        ctrl && event.key == Key.Two -> {
            navigator.switchTab(AppTab.CATEGORY)
            true
        }
        ctrl && event.key == Key.Three -> {
            navigator.switchTab(AppTab.CART)
            true
        }
        ctrl && event.key == Key.Four -> {
            navigator.switchTab(AppTab.MINE)
            true
        }
        else -> false
    }
}

private fun parseBounds(raw: String?): SavedBounds? {
    val parts = raw?.split(',')?.mapNotNull { it.trim().toIntOrNull() } ?: return null
    if (parts.size != 4) return null
    val (x, y, width, height) = parts
    if (width < MIN_WINDOW_WIDTH || height < MIN_WINDOW_HEIGHT) return null
    return SavedBounds(x, y, width, height)
}

/** 所有显示器的可用工作区（去掉任务栏与屏幕边距），支持多显示器与负坐标副屏。 */
private fun workAreas(): List<WorkArea> {
    val env = GraphicsEnvironment.getLocalGraphicsEnvironment()
    val toolkit = Toolkit.getDefaultToolkit()
    val areas = env.screenDevices.mapNotNull { device ->
        runCatching {
            val config = device.defaultConfiguration
            val bounds = config.bounds
            val insets = toolkit.getScreenInsets(config)
            WorkArea(
                x = bounds.x + insets.left,
                y = bounds.y + insets.top,
                width = bounds.width - insets.left - insets.right,
                height = bounds.height - insets.top - insets.bottom,
            )
        }.getOrNull()
    }.filter { it.width > 0 && it.height > 0 }
    if (areas.isNotEmpty()) return areas
    val fallback = env.maximumWindowBounds
    return listOf(WorkArea(fallback.x, fallback.y, fallback.width, fallback.height))
}

/** 恢复窗口位置时保证窗口落在某个真实显示器的工作区内，并把尺寸收敛到最小/最大范围。 */
private fun ensureWindowOnScreen(window: androidx.compose.ui.awt.ComposeWindow) {
    runCatching {
        val areas = workAreas()
        var x = window.x
        var y = window.y
        var width = window.width.coerceAtLeast(MIN_WINDOW_WIDTH)
        var height = window.height.coerceAtLeast(MIN_WINDOW_HEIGHT)
        // 优先选择标题栏仍可见的显示器；否则按水平区间归属，最后回退到主屏
        val target = areas.firstOrNull { area ->
            x + 120 > area.x && x < area.x + area.width && y + 40 > area.y && y < area.y + area.height
        } ?: areas.firstOrNull { area ->
            x >= area.x && x < area.x + area.width
        } ?: areas.first()

        width = width.coerceAtMost(target.width)
        height = height.coerceAtMost(target.height)
        val maxX = maxOf(target.x, target.x + target.width - width)
        val maxY = maxOf(target.y, target.y + target.height - 80)
        x = x.coerceIn(target.x, maxX)
        y = y.coerceIn(target.y, maxY)

        if (x != window.x || y != window.y) window.setLocation(x, y)
        if (width != window.width || height != window.height) window.setSize(width, height)
    }
}

/** 用 Skia 绘制品牌图标，同时用于窗口图标与系统托盘（避免依赖外部图片资源）。 */
private fun createBrandIconPainter(size: Int = 64): Painter {
    val surface = Surface.makeRasterN32Premul(size, size)
    val canvas = surface.canvas
    val background = Paint().apply {
        color = 0xFFFF5A1F.toInt()
        isAntiAlias = true
    }
    val radius = size * 0.22f
    canvas.drawRRect(RRect.makeLTRB(0f, 0f, size.toFloat(), size.toFloat(), radius, radius), background)
    val textPaint = Paint().apply {
        color = 0xFFFFFFFF.toInt()
        isAntiAlias = true
    }
    val font = Font().apply {
        this.size = size * 0.64f
        isEmboldened = true
    }
    val text = "S"
    val width = font.measureTextWidth(text)
    canvas.drawString(text, (size - width) / 2f, size * 0.73f, font, textPaint)
    val image = surface.makeImageSnapshot()
    return BitmapPainter(image.toComposeImageBitmap())
}
