package com.sylvie.shop.client.order.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sylvie.shop.client.core.money.Money
import com.sylvie.shop.client.contract.model.AfterSaleListItemDto
import com.sylvie.shop.client.contract.model.LogisticsResponse
import com.sylvie.shop.client.contract.model.RebuyResponse
import com.sylvie.shop.client.order.domain.AfterSaleStatus
import com.sylvie.shop.client.order.domain.OrderLabels
import com.sylvie.shop.client.ui.components.CopyableText
import com.sylvie.shop.client.ui.components.ErrorState
import com.sylvie.shop.client.ui.components.LoadingState
import com.sylvie.shop.client.ui.components.SylvieButton
import com.sylvie.shop.client.ui.components.SylvieButtonSize
import com.sylvie.shop.client.ui.components.SylvieButtonVariant
import com.sylvie.shop.client.ui.components.SylvieDivider
import com.sylvie.shop.client.ui.components.SylvieModalSheet
import com.sylvie.shop.client.ui.components.SylvieTag
import com.sylvie.shop.client.ui.theme.SylvieColors
import com.sylvie.shop.client.ui.theme.TagTone

fun orderStatusTone(status: Int): TagTone = when (status) {
    0 -> TagTone.Warning
    1 -> TagTone.Info
    2 -> TagTone.Brand
    3 -> TagTone.Success
    4 -> TagTone.Neutral
    5 -> TagTone.Danger
    else -> TagTone.Neutral
}

fun afterSaleStatusTone(status: Int): TagTone = when (status) {
    0 -> TagTone.Warning
    1, 2 -> TagTone.Info
    3, 4 -> TagTone.Brand
    5 -> TagTone.Success
    6 -> TagTone.Danger
    else -> TagTone.Neutral
}

@Composable
fun OrderStatusTag(status: Int, small: Boolean = false) {
    SylvieTag(OrderLabels.orderStatus(status), orderStatusTone(status), small = small)
}

@Composable
fun AfterSaleStatusTag(status: Int, small: Boolean = false) {
    SylvieTag(OrderLabels.afterSaleStatus(status), afterSaleStatusTone(status), small = small)
}

/** 再次购买结果弹窗内容（列表页与详情页复用）。 */
@Composable
fun RebuyResultDialog(
    result: RebuyResponse,
    onDismiss: () -> Unit,
    onGoCart: () -> Unit,
) {
    SylvieModalSheet(title = "已加入购物车", onDismiss = onDismiss) {
        Column(modifier = Modifier.fillMaxWidth()) {
            Text(
                "已为您加入 ${result.addedCount} 件商品",
                fontSize = 15.sp,
                fontWeight = FontWeight.Medium,
                color = SylvieColors.text,
            )
            if (result.skipped.isNotEmpty()) {
                Spacer(Modifier.height(10.dp))
                Text("以下商品未能加入：", fontSize = 12.sp, color = SylvieColors.textMuted)
                Spacer(Modifier.height(4.dp))
                result.skipped.take(3).forEach { skipped ->
                    Text(
                        "· ${skipped.productName}（${skipped.reason}）",
                        fontSize = 13.sp,
                        color = SylvieColors.textSecondary,
                        modifier = Modifier.padding(vertical = 2.dp),
                    )
                }
                if (result.skipped.size > 3) {
                    Text("等共 ${result.skipped.size} 件商品", fontSize = 12.sp, color = SylvieColors.textMuted)
                }
            }
            Spacer(Modifier.height(18.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                SylvieButton(
                    text = "继续浏览",
                    onClick = onDismiss,
                    variant = SylvieButtonVariant.Outline,
                    modifier = Modifier.weight(1f),
                )
                SylvieButton(
                    text = "去购物车",
                    onClick = onGoCart,
                    modifier = Modifier.weight(1f),
                )
            }
        }
    }
}

/** 物流信息展示（弹层与详情页复用）。 */
@Composable
fun LogisticsContent(
    data: LogisticsResponse,
    modifier: Modifier = Modifier,
) {
    Column(modifier = modifier.fillMaxWidth()) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    data.companyName.ifBlank { "快递公司" },
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Medium,
                    color = SylvieColors.text,
                )
                if (data.trackingNo.isNotBlank()) {
                    CopyableText(text = data.trackingNo, label = "运单号", modifier = Modifier.padding(top = 4.dp))
                }
            }
            SylvieTag(
                text = data.state.ifBlank { if (data.delivered) "已签收" else "运输中" },
                tone = if (data.delivered) TagTone.Success else TagTone.Info,
            )
        }
        if (data.deliveredAt != null) {
            Text(
                "签收时间：${com.sylvie.shop.client.core.time.TimeUtils.formatDateTime(data.deliveredAt)}",
                fontSize = 12.sp,
                color = SylvieColors.textMuted,
                modifier = Modifier.padding(top = 6.dp),
            )
        }
        Spacer(Modifier.height(12.dp))
        SylvieDivider()
        Spacer(Modifier.height(12.dp))
        if (data.traces.isEmpty()) {
            Text("暂无物流轨迹", fontSize = 13.sp, color = SylvieColors.textMuted)
        } else {
            data.traces.forEachIndexed { index, trace ->
                Row(modifier = Modifier.fillMaxWidth().padding(bottom = if (index == data.traces.lastIndex) 0.dp else 14.dp)) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.width(18.dp)) {
                        Box(
                            modifier = Modifier
                                .size(if (index == 0) 10.dp else 8.dp)
                                .clip(CircleShape)
                                .background(if (index == 0) SylvieColors.brand500 else SylvieColors.ink300),
                        )
                        if (index != data.traces.lastIndex) {
                            Box(
                                modifier = Modifier
                                    .width(1.5.dp)
                                    .height(42.dp)
                                    .background(SylvieColors.border),
                            )
                        }
                    }
                    Spacer(Modifier.width(8.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            trace.description.ifBlank { "物流更新" },
                            fontSize = 13.sp,
                            lineHeight = 19.sp,
                            color = if (index == 0) SylvieColors.text else SylvieColors.textSecondary,
                            fontWeight = if (index == 0) FontWeight.Medium else FontWeight.Normal,
                        )
                        Row(modifier = Modifier.padding(top = 3.dp)) {
                            Text(
                                com.sylvie.shop.client.core.time.TimeUtils.formatDateTime(trace.time),
                                fontSize = 11.sp,
                                color = SylvieColors.textMuted,
                            )
                            if (trace.location.isNotBlank()) {
                                Spacer(Modifier.width(8.dp))
                                Text(trace.location, fontSize = 11.sp, color = SylvieColors.textMuted)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun LogisticsSheet(
    orderNo: String,
    loading: Boolean,
    data: LogisticsResponse?,
    onRetry: () -> Unit,
    onDismiss: () -> Unit,
) {
    SylvieModalSheet(title = "物流信息", onDismiss = onDismiss) {
        when {
            loading -> LoadingState(text = "正在获取物流信息...")
            data != null -> LogisticsContent(data, modifier = Modifier.verticalScroll(rememberScrollState()))
            else -> ErrorState(message = "物流信息加载失败", onRetry = onRetry)
        }
    }
}

/** 售后记录卡片（订单详情内展示）。 */
@Composable
fun AfterSaleRecordRow(
    record: AfterSaleListItemDto,
    onClick: () -> Unit,
) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    "${OrderLabels.afterSaleType(record.type)} · ${record.afterSaleNo}",
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Medium,
                    color = SylvieColors.text,
                )
                Spacer(Modifier.width(6.dp))
                AfterSaleStatusTag(record.status, small = true)
            }
            Text(
                "申请金额 ${Money.format(record.applyAmount, symbol = true)}" + if (record.status == AfterSaleStatus.COMPLETED) "，退款 ${Money.format(record.refundAmount, symbol = true)}" else "",
                fontSize = 12.sp,
                color = SylvieColors.textMuted,
                modifier = Modifier.padding(top = 3.dp),
            )
        }
        SylvieButton(
            text = "查看详情",
            onClick = onClick,
            variant = SylvieButtonVariant.Outline,
            size = SylvieButtonSize.Small,
        )
    }
}
