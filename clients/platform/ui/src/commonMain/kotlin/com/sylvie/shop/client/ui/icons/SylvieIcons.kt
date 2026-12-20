package com.sylvie.shop.client.ui.icons

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.PathBuilder
import androidx.compose.ui.graphics.vector.path
import androidx.compose.ui.unit.dp

/**
 * 自研扩展图标集（Material Icons Core 未覆盖的商城语义图标）。
 * 采用 24x24 线性风格，描边颜色由 Icon 的 tint 统一着色。
 */
object SylvieIcons {
    private fun vector(name: String, block: ImageVector.Builder.() -> Unit): ImageVector =
        ImageVector.Builder(
            name = name,
            defaultWidth = 24.dp,
            defaultHeight = 24.dp,
            viewportWidth = 24f,
            viewportHeight = 24f,
        ).apply(block).build()

    private fun ImageVector.Builder.strokePath(block: PathBuilder.() -> Unit) {
        path(
            stroke = SolidColor(Color.Black),
            strokeLineWidth = 1.8f,
            strokeLineCap = StrokeCap.Round,
            strokeLineJoin = StrokeJoin.Round,
            pathBuilder = block,
        )
    }

    private fun ImageVector.Builder.fillPath(block: PathBuilder.() -> Unit) {
        path(fill = SolidColor(Color.Black), pathBuilder = block)
    }

    val Category: ImageVector by lazy {
        vector("Category") {
            fillPath {
                moveTo(4f, 4f); lineTo(10f, 4f); lineTo(10f, 10f); lineTo(4f, 10f); close()
                moveTo(14f, 4f); lineTo(20f, 4f); lineTo(20f, 10f); lineTo(14f, 10f); close()
                moveTo(4f, 14f); lineTo(10f, 14f); lineTo(10f, 20f); lineTo(4f, 20f); close()
                moveTo(14f, 14f); lineTo(20f, 14f); lineTo(20f, 20f); lineTo(14f, 20f); close()
            }
        }
    }

    val Order: ImageVector by lazy {
        vector("Order") {
            strokePath {
                moveTo(6f, 3f); lineTo(18f, 3f); lineTo(18f, 21f); lineTo(15.5f, 19.2f); lineTo(13f, 21f)
                lineTo(10.5f, 19.2f); lineTo(8f, 21f); lineTo(6f, 19.4f); close()
                moveTo(9f, 8f); lineTo(15f, 8f)
                moveTo(9f, 12f); lineTo(15f, 12f)
                moveTo(9f, 16f); lineTo(13f, 16f)
            }
        }
    }

    val Truck: ImageVector by lazy {
        vector("Truck") {
            strokePath {
                moveTo(2.5f, 5.5f); lineTo(14.5f, 5.5f); lineTo(14.5f, 16.5f); lineTo(2.5f, 16.5f); close()
                moveTo(14.5f, 9f); lineTo(18.5f, 9f); lineTo(21.5f, 12.2f); lineTo(21.5f, 16.5f); lineTo(14.5f, 16.5f)
                moveTo(6.5f, 16.5f); arcTo(2.2f, 2.2f, 0f, false, false, 10.9f, 16.5f)
                moveTo(16.5f, 16.5f); arcTo(2.2f, 2.2f, 0f, false, false, 20.9f, 16.5f)
            }
        }
    }

    val Service: ImageVector by lazy {
        vector("Service") {
            strokePath {
                moveTo(4.5f, 13f); lineTo(4.5f, 12f)
                arcTo(7.5f, 7.5f, 0f, false, true, 19.5f, 12f); lineTo(19.5f, 13f)
                moveTo(4.5f, 13.5f); lineTo(4.5f, 16.2f); arcTo(1.8f, 1.8f, 0f, false, false, 6.3f, 18f)
                lineTo(7.5f, 18f); lineTo(7.5f, 13.5f); lineTo(5.5f, 13.5f); close()
                moveTo(19.5f, 13.5f); lineTo(19.5f, 16.2f); arcTo(1.8f, 1.8f, 0f, false, true, 17.7f, 18f)
                lineTo(16.5f, 18f); lineTo(16.5f, 13.5f); lineTo(18.5f, 13.5f); close()
                moveTo(19.5f, 18f); lineTo(19.5f, 19.2f); arcTo(1.8f, 1.8f, 0f, false, true, 17.7f, 21f); lineTo(13f, 21f)
            }
        }
    }

    val Ticket: ImageVector by lazy {
        vector("Ticket") {
            strokePath {
                moveTo(3f, 6.5f); lineTo(21f, 6.5f); lineTo(21f, 10f)
                arcTo(2.2f, 2.2f, 0f, false, false, 21f, 14f)
                lineTo(21f, 17.5f); lineTo(3f, 17.5f); lineTo(3f, 14f)
                arcTo(2.2f, 2.2f, 0f, false, false, 3f, 10f); close()
                moveTo(13.5f, 9f); lineTo(13.5f, 10.5f)
                moveTo(13.5f, 13.5f); lineTo(13.5f, 15f)
                moveTo(8f, 11f); lineTo(10f, 11f)
                moveTo(8f, 13f); lineTo(10f, 13f)
            }
        }
    }

    val Receipt: ImageVector by lazy { Order }

    val Filter: ImageVector by lazy {
        vector("Filter") {
            strokePath {
                moveTo(4f, 7f); lineTo(20f, 7f)
                moveTo(4f, 12f); lineTo(20f, 12f)
                moveTo(4f, 17f); lineTo(20f, 17f)
                moveTo(9f, 5.2f); lineTo(9f, 8.8f)
                moveTo(15f, 10.2f); lineTo(15f, 13.8f)
                moveTo(8f, 15.2f); lineTo(8f, 18.8f)
            }
        }
    }

    val Clock: ImageVector by lazy {
        vector("Clock") {
            strokePath {
                moveTo(12f, 3f); arcTo(9f, 9f, 0f, false, true, 12f, 21f)
                arcTo(9f, 9f, 0f, false, true, 12f, 3f); close()
                moveTo(12f, 7.5f); lineTo(12f, 12f); lineTo(15.5f, 14f)
            }
        }
    }

    val Flash: ImageVector by lazy {
        vector("Flash") {
            fillPath {
                moveTo(13.5f, 2.5f); lineTo(4.5f, 13.8f); lineTo(11f, 13.8f); lineTo(10.2f, 21.5f)
                lineTo(19.5f, 9.8f); lineTo(13f, 9.8f); close()
            }
        }
    }

    val Gift: ImageVector by lazy {
        vector("Gift") {
            strokePath {
                moveTo(4f, 9f); lineTo(20f, 9f); lineTo(20f, 12f); lineTo(4f, 12f); close()
                moveTo(5.5f, 12f); lineTo(5.5f, 20f); lineTo(18.5f, 20f); lineTo(18.5f, 12f)
                moveTo(12f, 9f); lineTo(12f, 20f)
                moveTo(12f, 9f); curveTo(10.5f, 5f, 7f, 4.5f, 6.8f, 6.8f)
                curveTo(6.7f, 8.6f, 9.5f, 9f, 12f, 9f)
                moveTo(12f, 9f); curveTo(13.5f, 5f, 17f, 4.5f, 17.2f, 6.8f)
                curveTo(17.3f, 8.6f, 14.5f, 9f, 12f, 9f)
            }
        }
    }

    val Package: ImageVector by lazy {
        vector("Package") {
            strokePath {
                moveTo(12f, 3f); lineTo(20.5f, 7.5f); lineTo(20.5f, 16.5f); lineTo(12f, 21f)
                lineTo(3.5f, 16.5f); lineTo(3.5f, 7.5f); close()
                moveTo(3.5f, 7.5f); lineTo(12f, 12f); lineTo(20.5f, 7.5f)
                moveTo(12f, 12f); lineTo(12f, 21f)
            }
        }
    }

    val Wallet: ImageVector by lazy {
        vector("Wallet") {
            strokePath {
                moveTo(4f, 6.5f); lineTo(17f, 6.5f); curveTo(18.4f, 6.5f, 19.5f, 7.6f, 19.5f, 9f)
                lineTo(19.5f, 17.5f); curveTo(19.5f, 18.9f, 18.4f, 20f, 17f, 20f); lineTo(5.5f, 20f)
                curveTo(4.1f, 20f, 3f, 18.9f, 3f, 17.5f); lineTo(3f, 8f); curveTo(3f, 7.2f, 3.5f, 6.5f, 4f, 6.5f); close()
                moveTo(4f, 6.5f); lineTo(15f, 4f); lineTo(15.5f, 6.5f)
                moveTo(14.5f, 13f); lineTo(20.5f, 13f); lineTo(20.5f, 16f); lineTo(14.5f, 16f); close()
            }
        }
    }

    val Shield: ImageVector by lazy {
        vector("Shield") {
            strokePath {
                moveTo(12f, 3f); lineTo(19.5f, 6f); lineTo(19.5f, 11.5f)
                curveTo(19.5f, 16f, 16.2f, 19.6f, 12f, 21f)
                curveTo(7.8f, 19.6f, 4.5f, 16f, 4.5f, 11.5f); lineTo(4.5f, 6f); close()
                moveTo(8.5f, 12f); lineTo(11.2f, 14.6f); lineTo(15.8f, 9.8f)
            }
        }
    }


    val Megaphone: ImageVector by lazy {
        vector("Megaphone") {
            strokePath {
                moveTo(4f, 10f); lineTo(9f, 10f); lineTo(18f, 5.5f); lineTo(18f, 18.5f); lineTo(9f, 14f); lineTo(4f, 14f); close()
                moveTo(6.5f, 14f); lineTo(7.8f, 18.5f); lineTo(10.5f, 18.5f); lineTo(9.5f, 14f)
                moveTo(20.5f, 9f); lineTo(22f, 8f)
                moveTo(20.5f, 15f); lineTo(22f, 16f)
                moveTo(19.5f, 12f); lineTo(22f, 12f)
            }
        }
    }

    val Help: ImageVector by lazy {
        vector("Help") {
            strokePath {
                moveTo(12f, 3f); arcTo(9f, 9f, 0f, false, true, 12f, 21f)
                arcTo(9f, 9f, 0f, false, true, 12f, 3f); close()
                moveTo(9.5f, 9.4f); curveTo(9.6f, 7.9f, 10.7f, 7f, 12.1f, 7f)
                curveTo(13.6f, 7f, 14.6f, 7.9f, 14.6f, 9.2f)
                curveTo(14.6f, 10.8f, 12.1f, 11f, 12.1f, 13.2f)
                moveTo(12.1f, 16.3f); lineTo(12.1f, 16.6f)
            }
        }
    }


    val Logout: ImageVector by lazy {
        vector("Logout") {
            strokePath {
                moveTo(10f, 4f); lineTo(5f, 4f); lineTo(5f, 20f); lineTo(10f, 20f)
                moveTo(9.5f, 12f); lineTo(20f, 12f)
                moveTo(16.5f, 8.5f); lineTo(20f, 12f); lineTo(16.5f, 15.5f)
            }
        }
    }

    val ChevronRight: ImageVector by lazy {
        vector("ChevronRight") {
            strokePath {
                moveTo(9f, 5.5f); lineTo(15.5f, 12f); lineTo(9f, 18.5f)
            }
        }
    }
}
