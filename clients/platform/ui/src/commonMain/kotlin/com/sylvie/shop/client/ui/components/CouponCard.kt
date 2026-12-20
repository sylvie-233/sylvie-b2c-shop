package com.sylvie.shop.client.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sylvie.shop.client.ui.theme.SylvieColors
import com.sylvie.shop.client.ui.theme.TagTone

/**
 * 通用优惠券卡片（我的券包 / 领券中心共用）：
 * 左侧面额区 + 右侧名称/范围/有效期/说明 + 可选进度条 + 操作按钮。
 */
@Composable
fun SylvieCouponCard(
    name: String,
    typeLabel: String,
    valueText: String,
    thresholdText: String,
    scopeText: String,
    validText: String,
    modifier: Modifier = Modifier,
    description: String? = null,
    statusLabel: String? = null,
    disabled: Boolean = false,
    actionText: String? = null,
    actionLoading: Boolean = false,
    actionEnabled: Boolean = true,
    onAction: (() -> Unit)? = null,
    progress: Float? = null,
    progressText: String? = null,
) {
    val accent = if (disabled) SylvieColors.ink400 else SylvieColors.brand600
    val accentLight = if (disabled) SylvieColors.ink100 else SylvieColors.brand50
    Row(
        modifier = modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(SylvieColors.surface)
            .border(1.dp, SylvieColors.border, RoundedCornerShape(12.dp)),
    ) {
        Column(
            modifier = Modifier
                .width(104.dp)
                .background(accentLight)
                .padding(horizontal = 8.dp, vertical = 16.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            Text(
                text = valueText,
                color = accent,
                fontSize = if (valueText.length > 6) 15.sp else 20.sp,
                fontWeight = FontWeight.Bold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Spacer(Modifier.height(4.dp))
            Text(
                text = thresholdText,
                color = if (disabled) SylvieColors.textMuted else SylvieColors.brand700,
                fontSize = 11.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
        Column(modifier = Modifier.weight(1f).padding(horizontal = 12.dp, vertical = 12.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    text = name,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = if (disabled) SylvieColors.textMuted else SylvieColors.text,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                )
                Spacer(Modifier.width(6.dp))
                SylvieTag(typeLabel, if (disabled) TagTone.Neutral else TagTone.Brand, small = true)
                if (!statusLabel.isNullOrBlank()) {
                    Spacer(Modifier.width(4.dp))
                    SylvieTag(statusLabel, TagTone.Neutral, small = true)
                }
            }
            Text(
                text = scopeText,
                fontSize = 11.sp,
                color = SylvieColors.textMuted,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.padding(top = 4.dp),
            )
            Text(
                text = validText,
                fontSize = 11.sp,
                color = SylvieColors.textMuted,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.padding(top = 2.dp),
            )
            if (!description.isNullOrBlank()) {
                Text(
                    text = description,
                    fontSize = 11.sp,
                    color = SylvieColors.textSecondary,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(top = 4.dp),
                )
            }
            if (progress != null) {
                Spacer(Modifier.height(8.dp))
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(5.dp)
                        .clip(RoundedCornerShape(999.dp))
                        .background(SylvieColors.ink100),
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth(progress.coerceIn(0f, 1f))
                            .height(5.dp)
                            .clip(RoundedCornerShape(999.dp))
                            .background(SylvieColors.brand500),
                    )
                }
                if (!progressText.isNullOrBlank()) {
                    Text(progressText, fontSize = 10.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 4.dp))
                }
            }
            if (actionText != null && onAction != null) {
                Spacer(Modifier.height(10.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Spacer(Modifier.weight(1f))
                    SylvieButton(
                        text = actionText,
                        onClick = onAction,
                        enabled = actionEnabled && !actionLoading && !disabled,
                        loading = actionLoading,
                        variant = if (disabled) SylvieButtonVariant.Outline else SylvieButtonVariant.Primary,
                        size = SylvieButtonSize.Small,
                    )
                }
            }
        }
    }
}

/** 通用卡片外框（用于营销活动等场景）。 */
@Composable
fun SylvieBannerCard(
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null,
    content: @Composable () -> Unit,
) {
    if (onClick != null) {
        SylvieCard(modifier = modifier, onClick = onClick) { content() }
    } else {
        SylvieCard(modifier = modifier) { content() }
    }
}

@Suppress("unused")
private val keepColor = Color.Unspecified
