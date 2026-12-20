package com.sylvie.shop.client.ui.components

import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsHoveredAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Clear
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.PointerIcon
import androidx.compose.ui.input.pointer.pointerHoverIcon
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sylvie.shop.client.core.money.Money
import com.sylvie.shop.client.core.time.TimeUtils
import com.sylvie.shop.client.ui.icons.SylvieIcons
import com.sylvie.shop.client.ui.theme.LayoutMode
import com.sylvie.shop.client.ui.theme.LocalLayoutMode
import com.sylvie.shop.client.ui.theme.LocalSylvieDimens
import com.sylvie.shop.client.ui.theme.PriceSize
import com.sylvie.shop.client.ui.theme.SylvieColors
import com.sylvie.shop.client.ui.theme.TagTone
import kotlinx.coroutines.delay

// ==================== Button ====================

enum class SylvieButtonVariant { Primary, Secondary, Outline, Ghost, Danger, Soft }

enum class SylvieButtonSize { Small, Medium, Large }

@Composable
fun SylvieButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    loading: Boolean = false,
    variant: SylvieButtonVariant = SylvieButtonVariant.Primary,
    size: SylvieButtonSize = SylvieButtonSize.Medium,
    leadingIcon: ImageVector? = null,
    contentPadding: PaddingValues? = null,
) {
    val dimens = LocalSylvieDimens.current
    val active = enabled && !loading
    val (background, foreground, border) = when (variant) {
        SylvieButtonVariant.Primary -> Triple(
            if (active) SylvieColors.brand500 else SylvieColors.brand100,
            if (active) Color.White else SylvieColors.brand600,
            null,
        )
        SylvieButtonVariant.Secondary -> Triple(SylvieColors.ink100, SylvieColors.ink800, null)
        SylvieButtonVariant.Outline -> Triple(
            SylvieColors.surface,
            if (active) SylvieColors.text else SylvieColors.textMuted,
            BorderStroke(1.dp, if (active) SylvieColors.borderStrong else SylvieColors.border),
        )
        SylvieButtonVariant.Ghost -> Triple(Color.Transparent, if (active) SylvieColors.textSecondary else SylvieColors.textMuted, null)
        SylvieButtonVariant.Danger -> Triple(
            if (active) SylvieColors.danger600 else SylvieColors.danger50,
            if (active) Color.White else SylvieColors.danger500,
            null,
        )
        SylvieButtonVariant.Soft -> Triple(SylvieColors.brand50, if (active) SylvieColors.brand700 else SylvieColors.brand300, null)
    }
    val height = when (size) {
        SylvieButtonSize.Small -> 32.dp
        SylvieButtonSize.Medium -> 40.dp
        SylvieButtonSize.Large -> 48.dp
    }
    val horizontal = when (size) {
        SylvieButtonSize.Small -> 12.dp
        SylvieButtonSize.Medium -> 16.dp
        SylvieButtonSize.Large -> 20.dp
    }
    val fontSize = when (size) {
        SylvieButtonSize.Small -> 13.sp
        SylvieButtonSize.Medium -> 14.sp
        SylvieButtonSize.Large -> 15.sp
    }
    Surface(
        onClick = onClick,
        enabled = active,
        shape = RoundedCornerShape(dimens.buttonRadius),
        color = background,
        contentColor = foreground,
        border = border,
        modifier = modifier
            .defaultMinSize(minHeight = height)
            .then(if (active) Modifier.pointerHoverIcon(PointerIcon.Hand) else Modifier),
    ) {
        Row(
            modifier = Modifier.padding(contentPadding ?: PaddingValues(horizontal = horizontal, vertical = 0.dp)),
            horizontalArrangement = Arrangement.Center,
            verticalAlignment = Alignment.CenterVertically,
            content = {
                if (loading) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(16.dp),
                        strokeWidth = 2.dp,
                        color = foreground,
                    )
                    Spacer(Modifier.width(6.dp))
                } else if (leadingIcon != null) {
                    Icon(leadingIcon, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                }
                Text(
                    text = text,
                    fontSize = fontSize,
                    fontWeight = FontWeight.Medium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            },
        )
    }
}

@Composable
fun SylvieTextLink(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    color: Color = SylvieColors.brand600,
) {
    Text(
        text = text,
        color = color,
        fontSize = 13.sp,
        fontWeight = FontWeight.Medium,
        modifier = modifier
            .clickable(role = Role.Button, onClick = onClick)
            .pointerHoverIcon(PointerIcon.Hand)
            .padding(vertical = 4.dp),
    )
}

@Composable
fun SylvieIconButton(
    icon: ImageVector,
    contentDescription: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    tint: Color = SylvieColors.text,
    size: Dp = 40.dp,
    badgeCount: Int = 0,
    enabled: Boolean = true,
) {
    Box(
        modifier = modifier
            .size(size)
            .clip(CircleShape)
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick)
            .then(if (enabled) Modifier.pointerHoverIcon(PointerIcon.Hand) else Modifier),
        contentAlignment = Alignment.Center,
    ) {
        Icon(icon, contentDescription = contentDescription, tint = tint, modifier = Modifier.size(22.dp))
        if (badgeCount > 0) {
            Box(modifier = Modifier.align(Alignment.TopEnd).padding(top = 2.dp, end = 2.dp)) {
                SylvieBadge(badgeCount)
            }
        }
    }
}

// ==================== Tag / Badge ====================

@Composable
fun SylvieTag(
    text: String,
    tone: TagTone = TagTone.Neutral,
    modifier: Modifier = Modifier,
    small: Boolean = false,
    filled: Boolean = false,
) {
    val (bg, fg) = when (tone) {
        TagTone.Brand -> if (filled) SylvieColors.brand500 to Color.White else SylvieColors.brand50 to SylvieColors.brand700
        TagTone.Success -> if (filled) SylvieColors.success500 to Color.White else SylvieColors.success50 to SylvieColors.success600
        TagTone.Warning -> if (filled) SylvieColors.warning500 to Color.White else SylvieColors.warning50 to SylvieColors.warning600
        TagTone.Danger -> if (filled) SylvieColors.danger500 to Color.White else SylvieColors.danger50 to SylvieColors.danger600
        TagTone.Info -> if (filled) SylvieColors.info500 to Color.White else SylvieColors.info50 to SylvieColors.info600
        TagTone.Neutral -> if (filled) SylvieColors.ink600 to Color.White else SylvieColors.ink100 to SylvieColors.ink600
    }
    Text(
        text = text,
        color = fg,
        fontSize = if (small) 10.sp else 11.sp,
        fontWeight = FontWeight.Medium,
        maxLines = 1,
        modifier = modifier
            .clip(RoundedCornerShape(if (small) 4.dp else 6.dp))
            .background(bg)
            .padding(horizontal = if (small) 5.dp else 7.dp, vertical = if (small) 1.dp else 2.dp),
    )
}

@Composable
fun SylvieBadge(count: Int, modifier: Modifier = Modifier, dotOnly: Boolean = false) {
    if (count <= 0 && !dotOnly) return
    val label = if (dotOnly) "" else if (count > 99) "99+" else count.toString()
    Box(
        modifier = modifier
            .height(16.dp)
            .defaultMinSize(minWidth = if (dotOnly) 8.dp else 16.dp)
            .clip(RoundedCornerShape(999.dp))
            .background(SylvieColors.danger500)
            .padding(horizontal = if (dotOnly) 0.dp else 4.dp),
        contentAlignment = Alignment.Center,
    ) {
        if (!dotOnly) {
            Text(label, color = Color.White, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, lineHeight = 12.sp)
        }
    }
}

// ==================== Card / Divider ====================

@Composable
fun SylvieCard(
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null,
    shape: RoundedCornerShape = RoundedCornerShape(LocalSylvieDimens.current.cardRadius),
    backgroundColor: Color = SylvieColors.surface,
    borderColor: Color = SylvieColors.border,
    contentPadding: PaddingValues = PaddingValues(0.dp),
    content: @Composable BoxScope.() -> Unit,
) {
    val interactionSource = remember { MutableInteractionSource() }
    val hovered by interactionSource.collectIsHoveredAsState()
    if (onClick != null) {
        Surface(
            onClick = onClick,
            interactionSource = interactionSource,
            shape = shape,
            color = backgroundColor,
            border = BorderStroke(1.dp, if (hovered) SylvieColors.brand300 else borderColor),
            shadowElevation = if (hovered) 4.dp else 1.dp,
            modifier = modifier.pointerHoverIcon(PointerIcon.Hand),
        ) {
            Box(modifier = Modifier.padding(contentPadding), content = content)
        }
    } else {
        Surface(
            shape = shape,
            color = backgroundColor,
            border = BorderStroke(1.dp, borderColor),
            shadowElevation = 1.dp,
            modifier = modifier,
        ) {
            Box(modifier = Modifier.padding(contentPadding), content = content)
        }
    }
}

@Composable
fun SylvieDivider(modifier: Modifier = Modifier, color: Color = SylvieColors.border) {
    HorizontalDivider(modifier = modifier, thickness = 1.dp, color = color)
}

// ==================== Checkbox / Stepper ====================

@Composable
fun SylvieCheckbox(
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    size: Dp = 20.dp,
) {
    val borderColor = when {
        checked -> SylvieColors.brand500
        enabled -> SylvieColors.borderStrong
        else -> SylvieColors.border
    }
    // 视觉尺寸保持紧凑，但可点击热区至少 40dp，避免手机上勾选困难
    val touchSize = if (size > 40.dp) size else 40.dp
    Box(
        modifier = modifier
            .size(touchSize)
            .clickable(enabled = enabled, role = Role.Checkbox) { onCheckedChange(!checked) }
            .then(if (enabled) Modifier.pointerHoverIcon(PointerIcon.Hand) else Modifier),
        contentAlignment = Alignment.Center,
    ) {
        Box(
            modifier = Modifier
                .size(size)
                .clip(RoundedCornerShape(6.dp))
                .background(if (checked) SylvieColors.brand500 else SylvieColors.surface)
                .border(1.5.dp, borderColor, RoundedCornerShape(6.dp)),
            contentAlignment = Alignment.Center,
        ) {
            if (checked) {
                Icon(Icons.Default.Check, contentDescription = null, tint = Color.White, modifier = Modifier.size(size * 0.72f))
            }
        }
    }
}

@Composable
fun QuantityStepper(
    value: Int,
    onValueChange: (Int) -> Unit,
    modifier: Modifier = Modifier,
    min: Int = 1,
    max: Int = 99,
    enabled: Boolean = true,
    compact: Boolean = false,
) {
    val buttonSize = if (compact) 28.dp else 32.dp
    val canDecrease = enabled && value > min
    val canIncrease = enabled && value < max
    Row(
        modifier = modifier
            .clip(RoundedCornerShape(8.dp))
            .border(1.dp, SylvieColors.border, RoundedCornerShape(8.dp))
            .background(SylvieColors.surface),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            modifier = Modifier
                .size(buttonSize)
                .clickable(enabled = canDecrease, role = Role.Button) { onValueChange((value - 1).coerceAtLeast(min)) },
            contentAlignment = Alignment.Center,
        ) {
            Text("−", fontSize = 16.sp, color = if (canDecrease) SylvieColors.text else SylvieColors.ink300)
        }
        Box(
            modifier = Modifier
                .defaultMinSize(minWidth = if (compact) 32.dp else 40.dp)
                .height(buttonSize),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                value.toString(),
                fontSize = 13.sp,
                fontWeight = FontWeight.Medium,
                color = if (enabled) SylvieColors.text else SylvieColors.textMuted,
            )
        }
        Box(
            modifier = Modifier
                .size(buttonSize)
                .clickable(enabled = canIncrease, role = Role.Button) { onValueChange((value + 1).coerceAtMost(max)) },
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                Icons.Default.Add,
                contentDescription = "增加数量",
                tint = if (canIncrease) SylvieColors.text else SylvieColors.ink300,
                modifier = Modifier.size(16.dp),
            )
        }
    }
}

// ==================== Price ====================

@Composable
fun PriceText(
    amount: String?,
    modifier: Modifier = Modifier,
    size: PriceSize = PriceSize.Medium,
    symbol: Boolean = true,
    color: Color = SylvieColors.brand600,
) {
    val cents = Money.parseCentsOrNull(amount)
    if (cents == null) {
        Text("--", modifier = modifier, color = color, fontSize = size.main.sp, fontWeight = FontWeight.SemiBold)
        return
    }
    val negative = cents < 0
    val abs = if (negative) -cents else cents
    val yuan = Money.formatCents(abs, symbol = false, grouping = true).substringBefore('.')
    val fen = (abs % 100).toString().padStart(2, '0')
    Row(modifier = modifier, verticalAlignment = Alignment.Bottom) {
        Text(
            text = buildString {
                if (negative) append('-')
                if (symbol) append('¥')
            },
            color = color,
            fontSize = size.symbol.sp,
            fontWeight = FontWeight.SemiBold,
            lineHeight = size.main.sp,
            modifier = Modifier.padding(bottom = 1.dp),
        )
        Text(
            text = yuan,
            color = color,
            fontSize = size.main.sp,
            fontWeight = FontWeight.SemiBold,
            lineHeight = (size.main + 2).sp,
            style = TextStyle(fontFeatureSettings = "tnum"),
        )
        Text(
            text = ".$fen",
            color = color,
            fontSize = size.decimal.sp,
            fontWeight = FontWeight.SemiBold,
            lineHeight = size.main.sp,
            modifier = Modifier.padding(bottom = 1.dp),
        )
    }
}

@Composable
fun StrikePrice(amount: String?, modifier: Modifier = Modifier) {
    val formatted = Money.format(amount, symbol = true)
    if (formatted == "--") return
    Text(
        text = formatted,
        modifier = modifier,
        color = SylvieColors.ink400,
        fontSize = 11.sp,
        textDecoration = androidx.compose.ui.text.style.TextDecoration.LineThrough,
    )
}

/** 价格符号（如 ¥1,299.00 一行展示，用于金额明细行）。 */
fun formatMoney(amount: String?, symbol: Boolean = true): String = Money.format(amount, symbol = symbol)

// ==================== Section / States ====================

@Composable
fun SectionHeader(
    title: String,
    modifier: Modifier = Modifier,
    subtitle: String? = null,
    actionText: String? = null,
    onAction: (() -> Unit)? = null,
) {
    Row(
        modifier = modifier.fillMaxWidth().padding(vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(title, style = androidx.compose.material3.MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
            if (!subtitle.isNullOrBlank()) {
                Text(subtitle, fontSize = 12.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 2.dp))
            }
        }
        if (!actionText.isNullOrBlank() && onAction != null) {
            Row(
                modifier = Modifier
                    .clip(RoundedCornerShape(8.dp))
                    .clickable(role = Role.Button, onClick = onAction)
                    .pointerHoverIcon(PointerIcon.Hand)
                    .padding(horizontal = 6.dp, vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(actionText, fontSize = 12.sp, color = SylvieColors.textMuted)
                Icon(SylvieIcons.ChevronRight, contentDescription = null, tint = SylvieColors.textMuted, modifier = Modifier.size(16.dp))
            }
        }
    }
}

@Composable
fun EmptyState(
    title: String,
    modifier: Modifier = Modifier,
    description: String? = null,
    actionText: String? = null,
    onAction: (() -> Unit)? = null,
    icon: ImageVector? = null,
) {
    Column(
        modifier = modifier.fillMaxWidth().padding(horizontal = 24.dp, vertical = 48.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box(
            modifier = Modifier
                .size(64.dp)
                .clip(CircleShape)
                .background(SylvieColors.brand50),
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                imageVector = icon ?: SylvieIcons.Package,
                contentDescription = null,
                tint = SylvieColors.brand400,
                modifier = Modifier.size(30.dp),
            )
        }
        Spacer(Modifier.height(14.dp))
        Text(title, fontSize = 15.sp, fontWeight = FontWeight.Medium, color = SylvieColors.text)
        if (!description.isNullOrBlank()) {
            Text(
                description,
                fontSize = 12.sp,
                color = SylvieColors.textMuted,
                modifier = Modifier.padding(top = 6.dp),
                textAlign = androidx.compose.ui.text.style.TextAlign.Center,
            )
        }
        if (!actionText.isNullOrBlank() && onAction != null) {
            Spacer(Modifier.height(16.dp))
            SylvieButton(text = actionText, onClick = onAction, variant = SylvieButtonVariant.Soft, size = SylvieButtonSize.Small)
        }
    }
}

@Composable
fun ErrorState(
    message: String,
    onRetry: (() -> Unit)? = null,
    modifier: Modifier = Modifier,
    retryText: String = "重新加载",
) {
    Column(
        modifier = modifier.fillMaxWidth().padding(horizontal = 24.dp, vertical = 48.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(message, fontSize = 14.sp, color = SylvieColors.textSecondary, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
        if (onRetry != null) {
            Spacer(Modifier.height(14.dp))
            SylvieButton(
                text = retryText,
                onClick = onRetry,
                variant = SylvieButtonVariant.Outline,
                size = SylvieButtonSize.Small,
                leadingIcon = Icons.Default.Refresh,
            )
        }
    }
}

@Composable
fun LoadingState(modifier: Modifier = Modifier, text: String = "加载中...") {
    Column(
        modifier = modifier.fillMaxWidth().padding(vertical = 48.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        CircularProgressIndicator(modifier = Modifier.size(28.dp), strokeWidth = 2.5.dp, color = SylvieColors.brand500)
        Spacer(Modifier.height(10.dp))
        Text(text, fontSize = 12.sp, color = SylvieColors.textMuted)
    }
}

@Composable
fun SkeletonBox(
    modifier: Modifier = Modifier,
    shape: RoundedCornerShape = RoundedCornerShape(8.dp),
) {
    val transition = rememberInfiniteTransition(label = "skeleton")
    val alpha by transition.animateFloat(
        initialValue = 0.45f,
        targetValue = 0.95f,
        animationSpec = infiniteRepeatable(tween(850), RepeatMode.Reverse),
        label = "skeletonAlpha",
    )
    Box(modifier = modifier.alpha(alpha).clip(shape).background(SylvieColors.ink100))
}

@Composable
fun ProductCardSkeleton(modifier: Modifier = Modifier) {
    Column(modifier = modifier) {
        SkeletonBox(Modifier.fillMaxWidth().height(160.dp), RoundedCornerShape(12.dp))
        Spacer(Modifier.height(8.dp))
        SkeletonBox(Modifier.fillMaxWidth(0.9f).height(14.dp))
        Spacer(Modifier.height(6.dp))
        SkeletonBox(Modifier.fillMaxWidth(0.45f).height(14.dp))
    }
}

@Composable
fun LoadMoreFooter(
    loading: Boolean,
    hasMore: Boolean,
    modifier: Modifier = Modifier,
    error: String? = null,
    onRetry: (() -> Unit)? = null,
    emptyText: String = "没有更多了",
) {
    Box(
        modifier = modifier.fillMaxWidth().padding(vertical = 16.dp),
        contentAlignment = Alignment.Center,
    ) {
        when {
            loading -> Row(verticalAlignment = Alignment.CenterVertically) {
                CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp, color = SylvieColors.brand500)
                Spacer(Modifier.width(8.dp))
                Text("加载中...", fontSize = 12.sp, color = SylvieColors.textMuted)
            }
            error != null && onRetry != null -> SylvieTextLink(text = "加载失败，点击重试", onClick = onRetry, color = SylvieColors.danger600)
            !hasMore -> Text(emptyText, fontSize = 12.sp, color = SylvieColors.textMuted)
            else -> Text(
                if (LocalLayoutMode.current == LayoutMode.Expanded) "继续滚动加载更多" else "上拉加载更多",
                fontSize = 12.sp,
                color = SylvieColors.textMuted,
            )
        }
    }
}

// ==================== Tabs ====================

data class SylvieTabItem(
    val label: String,
    val badge: Int? = null,
)

@Composable
fun SylvieTabs(
    items: List<SylvieTabItem>,
    selectedIndex: Int,
    onSelect: (Int) -> Unit,
    modifier: Modifier = Modifier,
    scrollable: Boolean = true,
) {
    val rowModifier = if (scrollable) Modifier.horizontalScroll(rememberScrollState()) else Modifier
    Row(
        modifier = modifier.then(rowModifier),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        items.forEachIndexed { index, item ->
            val selected = index == selectedIndex
            Row(
                modifier = Modifier
                    .clip(RoundedCornerShape(999.dp))
                    .background(if (selected) SylvieColors.brand50 else SylvieColors.surface)
                    .border(1.dp, if (selected) SylvieColors.brand200 else SylvieColors.border, RoundedCornerShape(999.dp))
                    .clickable(role = Role.Tab) { onSelect(index) }
                    .pointerHoverIcon(PointerIcon.Hand)
                    .padding(horizontal = 14.dp, vertical = 7.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = item.label,
                    fontSize = 13.sp,
                    fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                    color = if (selected) SylvieColors.brand700 else SylvieColors.textSecondary,
                )
                if (item.badge != null && item.badge > 0) {
                    Spacer(Modifier.width(4.dp))
                    Text(
                        text = if (item.badge > 99) "99+" else item.badge.toString(),
                        fontSize = 10.sp,
                        color = if (selected) SylvieColors.brand600 else SylvieColors.textMuted,
                    )
                }
            }
        }
    }
}

// ==================== TextField / Search ====================

@Composable
fun SylvieTextField(
    value: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    label: String? = null,
    placeholder: String? = null,
    error: String? = null,
    enabled: Boolean = true,
    readOnly: Boolean = false,
    singleLine: Boolean = true,
    minLines: Int = 1,
    maxLines: Int = if (singleLine) 1 else 4,
    keyboardOptions: KeyboardOptions = KeyboardOptions.Default,
    keyboardActions: KeyboardActions = KeyboardActions.Default,
    visualTransformation: VisualTransformation = VisualTransformation.None,
    leadingIcon: @Composable (() -> Unit)? = null,
    trailingIcon: @Composable (() -> Unit)? = null,
    supportingText: String? = null,
) {
    Column(modifier = modifier) {
        if (!label.isNullOrBlank()) {
            Text(
                label,
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium,
                color = SylvieColors.textSecondary,
                modifier = Modifier.padding(bottom = 6.dp),
            )
        }
        OutlinedTextField(
            value = value,
            onValueChange = onValueChange,
            modifier = Modifier.fillMaxWidth(),
            enabled = enabled,
            readOnly = readOnly,
            singleLine = singleLine,
            minLines = minLines,
            maxLines = maxLines,
            placeholder = placeholder?.let { { Text(it, color = SylvieColors.ink400, fontSize = 14.sp) } },
            leadingIcon = leadingIcon,
            trailingIcon = trailingIcon,
            isError = error != null,
            keyboardOptions = keyboardOptions,
            keyboardActions = keyboardActions,
            visualTransformation = visualTransformation,
            shape = RoundedCornerShape(12.dp),
            textStyle = TextStyle(fontSize = 14.sp, color = SylvieColors.text, lineHeight = 20.sp),
            colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = SylvieColors.brand500,
                unfocusedBorderColor = SylvieColors.border,
                disabledBorderColor = SylvieColors.ink200,
                errorBorderColor = SylvieColors.danger500,
                cursorColor = SylvieColors.brand500,
                focusedContainerColor = SylvieColors.surface,
                unfocusedContainerColor = SylvieColors.surface,
                disabledContainerColor = SylvieColors.ink50,
                errorContainerColor = SylvieColors.surface,
                focusedTextColor = SylvieColors.text,
                unfocusedTextColor = SylvieColors.text,
                disabledTextColor = SylvieColors.textMuted,
            ),
        )
        val hint = error ?: supportingText
        if (!hint.isNullOrBlank()) {
            Text(
                hint,
                fontSize = 11.sp,
                color = if (error != null) SylvieColors.danger600 else SylvieColors.textMuted,
                modifier = Modifier.padding(top = 4.dp, start = 2.dp),
            )
        }
    }
}

@Composable
fun SylviePasswordField(
    value: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    label: String? = "密码",
    placeholder: String = "请输入密码",
    error: String? = null,
    imeAction: ImeAction = ImeAction.Done,
    onImeAction: () -> Unit = {},
) {
    var visible by remember { mutableStateOf(false) }
    SylvieTextField(
        value = value,
        onValueChange = onValueChange,
        modifier = modifier,
        label = label,
        placeholder = placeholder,
        error = error,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = imeAction),
        keyboardActions = KeyboardActions(onDone = { onImeAction() }, onNext = { onImeAction() }),
        visualTransformation = if (visible) VisualTransformation.None else PasswordVisualTransformation(),
        trailingIcon = {
            Text(
                text = if (visible) "隐藏" else "显示",
                fontSize = 12.sp,
                color = SylvieColors.brand600,
                modifier = Modifier
                    .clickable(role = Role.Button) { visible = !visible }
                    .padding(horizontal = 8.dp, vertical = 6.dp),
            )
        },
    )
}

@Composable
fun SylvieSearchBar(
    value: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    placeholder: String = "搜索商品 / 品牌 / 类目",
    onSearch: (String) -> Unit = {},
    onClear: (() -> Unit)? = null,
    autoFocus: Boolean = false,
) {
    val focusRequester = remember { androidx.compose.ui.focus.FocusRequester() }
    LaunchedEffect(autoFocus) {
        if (autoFocus) runCatching { focusRequester.requestFocus() }
    }
    Row(
        modifier = modifier
            .fillMaxWidth()
            .height(42.dp)
            .clip(RoundedCornerShape(999.dp))
            .background(SylvieColors.surfaceMuted)
            .border(1.dp, SylvieColors.border, RoundedCornerShape(999.dp))
            .padding(start = 12.dp, end = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(Icons.Default.Search, contentDescription = null, tint = SylvieColors.textMuted, modifier = Modifier.size(18.dp))
        Spacer(Modifier.width(8.dp))
        androidx.compose.foundation.text.BasicTextField(
            value = value,
            onValueChange = onValueChange,
            modifier = Modifier.weight(1f).focusRequester(focusRequester),
            singleLine = true,
            textStyle = TextStyle(fontSize = 14.sp, color = SylvieColors.text),
            cursorBrush = androidx.compose.ui.graphics.SolidColor(SylvieColors.brand500),
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
            keyboardActions = KeyboardActions(onSearch = { onSearch(value) }),
            decorationBox = { inner ->
                Box(contentAlignment = Alignment.CenterStart) {
                    if (value.isEmpty()) {
                        Text(placeholder, fontSize = 14.sp, color = SylvieColors.ink400)
                    }
                    inner()
                }
            },
        )
        if (value.isNotEmpty()) {
            SylvieIconButton(
                icon = Icons.Default.Clear,
                contentDescription = "清空",
                onClick = { if (onClear != null) onClear() else onValueChange("") },
                size = 28.dp,
                tint = SylvieColors.textMuted,
            )
        }
        Box(
            modifier = Modifier
                .clip(RoundedCornerShape(999.dp))
                .background(SylvieColors.brand500)
                .clickable(role = Role.Button) { onSearch(value) }
                .pointerHoverIcon(PointerIcon.Hand)
                .padding(horizontal = 10.dp, vertical = 6.dp),
        ) {
            Text("搜索", color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.Medium)
        }
    }
}

@Composable
fun SylvieSearchEntry(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    placeholder: String = "搜索商品 / 品牌 / 类目",
) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .height(40.dp)
            .clip(RoundedCornerShape(999.dp))
            .background(SylvieColors.surfaceMuted)
            .border(1.dp, SylvieColors.border, RoundedCornerShape(999.dp))
            .clickable(role = Role.Button, onClick = onClick)
            .pointerHoverIcon(PointerIcon.Hand)
            .padding(horizontal = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(Icons.Default.Search, contentDescription = null, tint = SylvieColors.textMuted, modifier = Modifier.size(18.dp))
        Spacer(Modifier.width(8.dp))
        Text(placeholder, fontSize = 13.sp, color = SylvieColors.ink400)
    }
}

// ==================== TopBar ====================

@Composable
fun SylvieTopBar(
    title: String,
    modifier: Modifier = Modifier,
    onBack: (() -> Unit)? = null,
    subtitle: String? = null,
    actions: @Composable RowScope.() -> Unit = {},
) {
    val dimens = LocalSylvieDimens.current
    Surface(color = SylvieColors.surface, modifier = modifier.fillMaxWidth()) {
        Column(modifier = Modifier.statusBarsPadding()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(dimens.topBarHeight)
                    .padding(horizontal = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                if (onBack != null) {
                    SylvieIconButton(
                        icon = Icons.Default.ArrowBack,
                        contentDescription = "返回",
                        onClick = onBack,
                        size = 40.dp,
                    )
                } else {
                    Spacer(Modifier.width(8.dp))
                }
                Column(modifier = Modifier.weight(1f).padding(horizontal = 4.dp)) {
                    Text(
                        text = title,
                        fontSize = 16.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = SylvieColors.text,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    if (!subtitle.isNullOrBlank()) {
                        Text(subtitle, fontSize = 11.sp, color = SylvieColors.textMuted, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
                actions()
            }
            SylvieDivider(color = SylvieColors.border)
        }
    }
}

// ==================== Countdown ====================

@Composable
fun CountdownText(
    deadlineIso: String?,
    modifier: Modifier = Modifier,
    prefix: String = "",
    expiredText: String = "已结束",
    color: Color = SylvieColors.brand600,
    fontSize: Int = 12,
    onExpired: (() -> Unit)? = null,
) {
    var remaining by remember(deadlineIso) { mutableStateOf(TimeUtils.remainingMillis(deadlineIso)) }
    var expiredNotified by remember(deadlineIso) { mutableStateOf(false) }
    LaunchedEffect(deadlineIso) {
        while (true) {
            val fresh = TimeUtils.remainingMillis(deadlineIso)
            remaining = fresh
            if (fresh <= 0L) {
                if (!expiredNotified) {
                    expiredNotified = true
                    onExpired?.invoke()
                }
                break
            }
            delay(500)
        }
    }
    if (remaining <= 0L) {
        Text(expiredText, modifier = modifier, color = SylvieColors.textMuted, fontSize = fontSize.sp)
    } else {
        Text(
            text = prefix + TimeUtils.formatCountdown(remaining),
            modifier = modifier,
            color = color,
            fontSize = fontSize.sp,
            fontWeight = FontWeight.Medium,
            style = TextStyle(fontFeatureSettings = "tnum"),
        )
    }
}

// ==================== Misc ====================

@Composable
fun SylvieScreenContainer(
    modifier: Modifier = Modifier,
    maxWidth: Dp = LocalSylvieDimens.current.maxContentWidth,
    content: @Composable ColumnScope.() -> Unit,
) {
    val expanded = LocalLayoutMode.current == LayoutMode.Expanded
    Box(
        modifier = modifier.fillMaxWidth(),
        contentAlignment = Alignment.TopCenter,
    ) {
        Column(
            modifier = Modifier
                .widthIn(max = maxWidth)
                .fillMaxWidth()
                .then(if (expanded) Modifier.padding(horizontal = 24.dp) else Modifier),
            content = content,
        )
    }
}

@Composable
fun InfoRow(
    label: String,
    value: String,
    modifier: Modifier = Modifier,
    valueColor: Color = SylvieColors.text,
    trailing: (@Composable () -> Unit)? = null,
) {
    Row(
        modifier = modifier.fillMaxWidth().padding(vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(label, fontSize = 13.sp, color = SylvieColors.textMuted, modifier = Modifier.width(84.dp))
        Text(
            value,
            fontSize = 13.sp,
            color = valueColor,
            modifier = Modifier.weight(1f),
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
        )
        if (trailing != null) trailing()
    }
}

/** 多行自由文本信息（问题描述、买家备注、发票备注等）：标题在上，正文完整换行展示不截断。 */
@Composable
fun InfoParagraph(
    label: String,
    value: String,
    modifier: Modifier = Modifier,
    valueColor: Color = SylvieColors.text,
) {
    Column(modifier = modifier.fillMaxWidth().padding(vertical = 6.dp)) {
        Text(label, fontSize = 13.sp, color = SylvieColors.textMuted)
        Text(
            value,
            fontSize = 13.sp,
            lineHeight = 20.sp,
            color = valueColor,
            modifier = Modifier.padding(top = 4.dp),
        )
    }
}

@Composable
fun ArrowBadgeIcon() {
    Icon(SylvieIcons.ChevronRight, contentDescription = null, tint = SylvieColors.ink400, modifier = Modifier.size(18.dp))
}

// 避免未使用告警：保留给需要自定义输入框的页面
@Suppress("unused")
private val unusedIcons = listOf(Icons.Default.KeyboardArrowDown, Icons.Default.KeyboardArrowUp, Icons.Default.Search)
