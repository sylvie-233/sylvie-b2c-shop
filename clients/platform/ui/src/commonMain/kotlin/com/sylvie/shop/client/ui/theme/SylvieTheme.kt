package com.sylvie.shop.client.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** 设计 token：与 web `theme.css` / mini `tokens.wxss` 对齐的品牌暖橙与中性色体系。 */
object SylvieColors {
    val brand50 = Color(0xFFFFF4EE)
    val brand100 = Color(0xFFFFE8D9)
    val brand200 = Color(0xFFFFD0B5)
    val brand300 = Color(0xFFFFB08A)
    val brand400 = Color(0xFFFF8654)
    val brand500 = Color(0xFFFF5A1F)
    val brand600 = Color(0xFFEA4A12)
    val brand700 = Color(0xFFC23A0E)

    val ink50 = Color(0xFFFAFAFA)
    val ink100 = Color(0xFFF4F4F5)
    val ink200 = Color(0xFFE4E4E7)
    val ink300 = Color(0xFFD4D4D8)
    val ink400 = Color(0xFFA1A1AA)
    val ink500 = Color(0xFF71717A)
    val ink600 = Color(0xFF52525B)
    val ink700 = Color(0xFF3F3F46)
    val ink800 = Color(0xFF27272A)
    val ink900 = Color(0xFF18181B)
    val ink950 = Color(0xFF09090B)

    val surface = Color(0xFFFFFFFF)
    val surfaceSubtle = Color(0xFFF7F7F8)
    val surfaceMuted = Color(0xFFF4F4F5)
    val border = Color(0xFFE4E4E7)
    val borderStrong = Color(0xFFD4D4D8)
    val text = Color(0xFF18181B)
    val textSecondary = Color(0xFF52525B)
    val textMuted = Color(0xFF71717A)
    val overlay = Color(0x8009090B)

    val success50 = Color(0xFFECFDF5)
    val success100 = Color(0xFFD1FAE5)
    val success500 = Color(0xFF10B981)
    val success600 = Color(0xFF059669)

    val warning50 = Color(0xFFFFFBEB)
    val warning100 = Color(0xFFFEF3C7)
    val warning500 = Color(0xFFF59E0B)
    val warning600 = Color(0xFFD97706)

    val danger50 = Color(0xFFFEF2F2)
    val danger100 = Color(0xFFFEE2E2)
    val danger500 = Color(0xFFEF4444)
    val danger600 = Color(0xFFDC2626)

    val info50 = Color(0xFFEFF6FF)
    val info100 = Color(0xFFDBEAFE)
    val info500 = Color(0xFF3B82F6)
    val info600 = Color(0xFF2563EB)
}

enum class TagTone { Brand, Success, Warning, Danger, Info, Neutral }

enum class PriceSize(val main: Int, val symbol: Int, val decimal: Int) {
    Small(16, 11, 11),
    Medium(20, 12, 12),
    Large(26, 15, 14),
}

/** 响应式布局档位：手机（底部 Tab）、平板（底部 Tab + 多列）、桌面（顶部导航 + 多栏）。 */
enum class LayoutMode { Compact, Medium, Expanded }

@Immutable
data class SylvieDimens(
    val gutter: Dp = 16.dp,
    val cardRadius: Dp = 12.dp,
    val buttonRadius: Dp = 12.dp,
    val controlHeight: Dp = 44.dp,
    val topBarHeight: Dp = 56.dp,
    val desktopTopBarHeight: Dp = 64.dp,
    val bottomBarHeight: Dp = 60.dp,
    val maxContentWidth: Dp = 1200.dp,
    val desktopSummaryWidth: Dp = 320.dp,
    val desktopSidebarWidth: Dp = 224.dp,
)

val LocalLayoutMode = staticCompositionLocalOf { LayoutMode.Compact }
val LocalSylvieDimens = staticCompositionLocalOf { SylvieDimens() }

private val SylvieColorScheme = lightColorScheme(
    primary = SylvieColors.brand500,
    onPrimary = Color.White,
    primaryContainer = SylvieColors.brand50,
    onPrimaryContainer = SylvieColors.brand700,
    secondary = SylvieColors.ink700,
    onSecondary = Color.White,
    secondaryContainer = SylvieColors.ink100,
    onSecondaryContainer = SylvieColors.ink800,
    tertiary = SylvieColors.info500,
    onTertiary = Color.White,
    tertiaryContainer = SylvieColors.info50,
    onTertiaryContainer = SylvieColors.info600,
    background = SylvieColors.surfaceSubtle,
    onBackground = SylvieColors.text,
    surface = SylvieColors.surface,
    onSurface = SylvieColors.text,
    surfaceVariant = SylvieColors.surfaceMuted,
    onSurfaceVariant = SylvieColors.textSecondary,
    surfaceContainer = SylvieColors.surface,
    surfaceContainerHigh = SylvieColors.surface,
    surfaceContainerHighest = SylvieColors.surfaceMuted,
    surfaceTint = SylvieColors.brand500,
    outline = SylvieColors.border,
    outlineVariant = SylvieColors.border,
    error = SylvieColors.danger600,
    onError = Color.White,
    errorContainer = SylvieColors.danger50,
    onErrorContainer = SylvieColors.danger600,
    inverseSurface = SylvieColors.ink900,
    inverseOnSurface = Color.White,
    inversePrimary = SylvieColors.brand300,
    scrim = SylvieColors.overlay,
)

private val SylvieTypography = Typography(
    displayLarge = TextStyle(fontSize = 28.sp, lineHeight = 36.sp, fontWeight = FontWeight.Bold),
    displayMedium = TextStyle(fontSize = 24.sp, lineHeight = 32.sp, fontWeight = FontWeight.Bold),
    headlineLarge = TextStyle(fontSize = 22.sp, lineHeight = 30.sp, fontWeight = FontWeight.Bold),
    headlineMedium = TextStyle(fontSize = 20.sp, lineHeight = 28.sp, fontWeight = FontWeight.SemiBold),
    headlineSmall = TextStyle(fontSize = 18.sp, lineHeight = 26.sp, fontWeight = FontWeight.SemiBold),
    titleLarge = TextStyle(fontSize = 18.sp, lineHeight = 26.sp, fontWeight = FontWeight.SemiBold),
    titleMedium = TextStyle(fontSize = 16.sp, lineHeight = 24.sp, fontWeight = FontWeight.Medium),
    titleSmall = TextStyle(fontSize = 14.sp, lineHeight = 20.sp, fontWeight = FontWeight.Medium),
    bodyLarge = TextStyle(fontSize = 14.sp, lineHeight = 22.sp, fontWeight = FontWeight.Normal),
    bodyMedium = TextStyle(fontSize = 13.sp, lineHeight = 20.sp, fontWeight = FontWeight.Normal, color = SylvieColors.textSecondary),
    bodySmall = TextStyle(fontSize = 12.sp, lineHeight = 18.sp, fontWeight = FontWeight.Normal, color = SylvieColors.textSecondary),
    labelLarge = TextStyle(fontSize = 14.sp, lineHeight = 20.sp, fontWeight = FontWeight.Medium),
    labelMedium = TextStyle(fontSize = 12.sp, lineHeight = 16.sp, fontWeight = FontWeight.Medium),
    labelSmall = TextStyle(fontSize = 11.sp, lineHeight = 16.sp, fontWeight = FontWeight.Medium),
)

private val SylvieShapes = Shapes(
    extraSmall = RoundedCornerShape(6.dp),
    small = RoundedCornerShape(8.dp),
    medium = RoundedCornerShape(10.dp),
    large = RoundedCornerShape(12.dp),
    extraLarge = RoundedCornerShape(16.dp),
)

@Composable
fun SylvieTheme(
    layoutMode: LayoutMode = LocalLayoutMode.current,
    content: @Composable () -> Unit,
) {
    CompositionLocalProvider(
        LocalLayoutMode provides layoutMode,
        LocalSylvieDimens provides SylvieDimens(),
    ) {
        MaterialTheme(
            colorScheme = SylvieColorScheme,
            typography = SylvieTypography,
            shapes = SylvieShapes,
        ) {
            CompositionLocalProvider(LocalContentColor provides SylvieColors.text, content = content)
        }
    }
}
