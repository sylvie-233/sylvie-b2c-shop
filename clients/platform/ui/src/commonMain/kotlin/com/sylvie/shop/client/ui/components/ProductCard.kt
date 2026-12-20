package com.sylvie.shop.client.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sylvie.shop.client.core.money.Money
import com.sylvie.shop.client.ui.theme.PriceSize
import com.sylvie.shop.client.ui.theme.SylvieColors
import com.sylvie.shop.client.ui.theme.TagTone

/** 销量展示：≥1 万用 `x.x万+`，避免浮点误差。 */
fun formatSalesCount(count: Int): String {
    if (count < 10_000) return "已售 $count"
    val tenthsOfWan = count / 1000
    val whole = tenthsOfWan / 10
    val decimal = tenthsOfWan % 10
    return if (decimal == 0) "已售 ${whole}万+" else "已售 $whole.${decimal}万+"
}

private fun tagTone(tag: String): TagTone = when {
    tag.contains("新") -> TagTone.Brand
    tag.contains("热") || tag.contains("秒杀") || tag.contains("爆") -> TagTone.Danger
    tag.contains("限时") || tag.contains("活动") -> TagTone.Warning
    tag.contains("包邮") || tag.contains("赠") -> TagTone.Info
    else -> TagTone.Neutral
}

/**
 * 商城通用商品卡片（纯展示组件，跨首页/分类/搜索/收藏/足迹/活动/专题复用）：
 * 1:1 主图 + 标签 + 售罄遮罩 + 名称/副标题 + 价格（起）/划线价/销量 + 可选多选勾选框。
 */
@Composable
fun SylvieProductCard(
    name: String,
    imageUrl: String,
    priceMin: String,
    priceMax: String,
    marketPrice: String,
    salesCount: Int,
    modifier: Modifier = Modifier,
    subtitle: String? = null,
    tags: List<String> = emptyList(),
    soldOut: Boolean = false,
    selected: Boolean? = null,
    onSelectedChange: ((Boolean) -> Unit)? = null,
    showSales: Boolean = true,
    onClick: () -> Unit = {},
) {
    SylvieCard(modifier = modifier, onClick = onClick) {
        Column(modifier = Modifier.fillMaxWidth()) {
            Box(modifier = Modifier.fillMaxWidth().aspectRatio(1f)) {
                SylvieImage(
                    url = imageUrl,
                    contentDescription = name,
                    modifier = Modifier.fillMaxSize(),
                    contentScale = androidx.compose.ui.layout.ContentScale.Crop,
                    cornerRadius = 0.dp,
                )
                if (tags.isNotEmpty()) {
                    Row(
                        modifier = Modifier.align(Alignment.TopStart).padding(6.dp),
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        tags.take(3).forEach { tag ->
                            SylvieTag(tag, tagTone(tag), small = true)
                        }
                    }
                }
                if (selected != null) {
                    Box(
                        modifier = Modifier
                            .align(Alignment.TopEnd)
                            .padding(6.dp)
                            .background(Color.White.copy(alpha = 0.94f), RoundedCornerShape(7.dp))
                            .padding(3.dp),
                    ) {
                        SylvieCheckbox(
                            checked = selected,
                            onCheckedChange = { onSelectedChange?.invoke(!selected) },
                            size = 18.dp,
                        )
                    }
                }
                if (soldOut) {
                    Box(
                        modifier = Modifier.matchParentSize().background(Color(0x7309090B)),
                        contentAlignment = Alignment.Center,
                    ) {
                        Box(
                            modifier = Modifier
                                .background(Color.White.copy(alpha = 0.92f), RoundedCornerShape(999.dp))
                                .padding(horizontal = 14.dp, vertical = 5.dp),
                        ) {
                            Text("已售罄", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.textSecondary)
                        }
                    }
                }
            }
            Column(modifier = Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 9.dp)) {
                Text(
                    text = name,
                    fontSize = 14.sp,
                    lineHeight = 19.sp,
                    fontWeight = FontWeight.Medium,
                    color = SylvieColors.text,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                if (!subtitle.isNullOrBlank()) {
                    Text(
                        text = subtitle,
                        fontSize = 11.sp,
                        color = SylvieColors.textMuted,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(top = 3.dp),
                    )
                }
                Spacer(Modifier.height(6.dp))
                Row(verticalAlignment = Alignment.Bottom) {
                    PriceText(priceMin.ifBlank { "0.00" }, size = PriceSize.Small, color = if (soldOut) SylvieColors.textMuted else SylvieColors.brand600)
                    if (Money.parseCents(priceMax) > Money.parseCents(priceMin)) {
                        Text("起", fontSize = 10.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(start = 2.dp, bottom = 2.dp))
                    }
                    if (Money.parseCents(marketPrice) > Money.parseCents(priceMin)) {
                        Spacer(Modifier.width(6.dp))
                        StrikePrice(marketPrice, modifier = Modifier.padding(bottom = 2.dp))
                    }
                }
                if (showSales && salesCount > 0) {
                    Text(
                        text = formatSalesCount(salesCount),
                        fontSize = 10.sp,
                        color = SylvieColors.textMuted,
                        modifier = Modifier.padding(top = 3.dp),
                    )
                }
            }
        }
    }
}
