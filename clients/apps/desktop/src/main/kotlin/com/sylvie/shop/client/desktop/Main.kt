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
import java.io.File
import javax.swing.SwingUtilities
import kotlin.system.exitProcess

private data class SavedBounds(val x: Int, val y: Int, val width: Int, val height: Int)

fun main() {
    installCrashHandler()

    val instance = SingleInstanceManager()
    var mainWindow: androidx.compose.ui.awt.ComposeWindow? = null
    val acquired = instance.tryAcquire {
        SwingUtilities.invokeLater {
            mainWindow?.let { window ->
                if (window.extendedState == Frame.ICONIFIED) window.extendedState = Frame.NORMAL
                window.isVisible = true
                window.toFront()
                window.requestFocus()
            }
        }
    }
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

        fun saveWindowBounds() {
            mainWindow?.let { window ->
                if (window.isVisible && window.width > 0 && window.height > 0) {
                    preferences.desktopWindowBounds = "${window.x},${window.y},${window.width},${window.height}"
                }
            }
        }

        @OptIn(ExperimentalComposeUiApi::class)
        Window(
            onCloseRequest = {
                saveWindowBounds()
                if (preferences.minimizeToTray) {
                    mainWindow?.isVisible = false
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
                window.minimumSize = Dimension(1024, 700)
                ensureWindowOnScreen(window)
            }
            SylvieApp()
        }

        @OptIn(ExperimentalComposeUiApi::class)
        Tray(
            icon = iconPainter,
            state = trayState,
            tooltip = "Sylvie 商城",
            menu = {
                Item("显示主窗口", onClick = {
                    mainWindow?.let { window ->
                        if (window.extendedState == Frame.ICONIFIED) window.extendedState = Frame.NORMAL
                        window.isVisible = true
                        window.toFront()
                        window.requestFocus()
                    }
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
    if (width < 1024 || height < 700) return null
    return SavedBounds(x, y, width, height)
}

private fun ensureWindowOnScreen(window: androidx.compose.ui.awt.ComposeWindow) {
    runCatching {
        val bounds = GraphicsEnvironment.getLocalGraphicsEnvironment().maximumWindowBounds
        var x = window.x
        var y = window.y
        var changed = false
        if (x < bounds.x || x + 120 > bounds.x + bounds.width) {
            x = bounds.x + 40
            changed = true
        }
        if (y < bounds.y || y + 80 > bounds.y + bounds.height) {
            y = bounds.y + 40
            changed = true
        }
        if (changed) {
            window.setLocation(x, y)
        }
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
