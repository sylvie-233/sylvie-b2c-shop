package com.sylvie.shop.report.application

import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.common.paramError
import com.sylvie.shop.platform.persistence.dbQuery
import com.sylvie.shop.platform.persistence.dbTx
import com.sylvie.shop.platform.persistence.insertAudited
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.report.infrastructure.RptTrafficLogTable
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.greaterEq
import org.jetbrains.exposed.v1.core.lessEq
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import java.math.BigDecimal

@Serializable
data class TrackEventDto(
    val source: Int = 0,
    val path: String = "",
    val productId: Long = 0,
    val eventType: Int = 0,
    val orderNo: String = "",
)

@Serializable
data class TrackEventsRequest(
    val visitorId: String = "",
    val events: List<TrackEventDto> = emptyList(),
)

@Serializable
data class TrackEventsResultDto(
    val accepted: Int = 0,
)

@Serializable
data class TrafficSummaryDto(
    val uv: Int = 0,
    val pv: Int = 0,
    val orderCount: Int = 0,
    val paidCount: Int = 0,
    val orderConversionRate: String = "0.00",
    val payConversionRate: String = "0.00",
)

@Serializable
data class TrafficSourceDto(
    val source: Int = 0,
    val sourceText: String = "",
    val uv: Int = 0,
    val pv: Int = 0,
    val orderCount: Int = 0,
    val paidCount: Int = 0,
    val orderConversionRate: String = "0.00",
    val payConversionRate: String = "0.00",
)

@Serializable
data class TrafficReportDto(
    val range: DashboardRangeDto = DashboardRangeDto(),
    val summary: TrafficSummaryDto = TrafficSummaryDto(),
    val bySource: List<TrafficSourceDto> = emptyList(),
)

fun trafficSourceText(source: Int): String = when (source) {
    0 -> "直接访问"
    1 -> "搜索"
    2 -> "分享"
    3 -> "广告"
    else -> "其他"
}

class TrafficTrackingService {

    suspend fun record(userId: Long?, req: TrackEventsRequest): TrackEventsResultDto {
        val visitorId = req.visitorId.trim().take(64).ifBlank { "anonymous" }
        val events = req.events.take(20)
        if (events.isEmpty()) return TrackEventsResultDto(0)
        events.forEach { event ->
            if (event.source !in 0..3) paramError("source 取值不合法", "source")
            if (event.eventType !in 0..3) paramError("eventType 取值不合法", "eventType")
            if (event.productId < 0) paramError("productId 不合法", "productId")
        }
        dbTx {
            events.forEach { event ->
                RptTrafficLogTable.insertAudited {
                    it[RptTrafficLogTable.visitorId] = visitorId
                    it[RptTrafficLogTable.userId] = userId ?: 0L
                    it[RptTrafficLogTable.trafficSource] = event.source.toShort()
                    it[RptTrafficLogTable.path] = event.path.trim().take(255)
                    it[RptTrafficLogTable.productId] = event.productId
                    it[RptTrafficLogTable.eventType] = event.eventType.toShort()
                    it[RptTrafficLogTable.orderNo] = event.orderNo.trim().take(32)
                }
            }
        }
        return TrackEventsResultDto(accepted = events.size)
    }
}

class TrafficReportService {

    suspend fun report(
        daysRaw: String?,
        startDateRaw: String?,
        endDateRaw: String?,
    ): TrafficReportDto = withContext(Dispatchers.IO) {
        val range = resolveDashboardRange(daysRaw, startDateRaw, endDateRaw)
        val rows = dbQuery {
            RptTrafficLogTable.selectAll()
                .where {
                    (RptTrafficLogTable.createdAt greaterEq range.start) and
                        (RptTrafficLogTable.createdAt lessEq range.end) and
                        RptTrafficLogTable.notDeleted()
                }
                .toList()
        }
        val bySource = (0..3).map { source ->
            val scoped = rows.filter { it[RptTrafficLogTable.trafficSource].toInt() == source }
            buildTrafficSource(source, scoped)
        }
        val summary = buildSummary(rows)
        TrafficReportDto(
            range = DashboardRangeDto(
                startDate = range.startDate.toString(),
                endDate = range.endDate.toString(),
                days = range.days,
            ),
            summary = summary,
            bySource = bySource,
        )
    }

    private fun buildSummary(rows: List<ResultRow>): TrafficSummaryDto {
        val pageEvents = rows.filter { it[RptTrafficLogTable.eventType].toInt() in 0..1 }
        val uv = pageEvents.map { it[RptTrafficLogTable.visitorId] }.distinct().size
        val pv = pageEvents.size
        val orderNos = rows.filter { it[RptTrafficLogTable.eventType].toInt() == 2 }
            .map { it[RptTrafficLogTable.orderNo] }.filter { it.isNotBlank() }.distinct()
        val paidNos = rows.filter { it[RptTrafficLogTable.eventType].toInt() == 3 }
            .map { it[RptTrafficLogTable.orderNo] }.filter { it.isNotBlank() }.distinct()
        return TrafficSummaryDto(
            uv = uv,
            pv = pv,
            orderCount = orderNos.size,
            paidCount = paidNos.size,
            orderConversionRate = percentCapped(BigDecimal(orderNos.size), BigDecimal(uv)),
            payConversionRate = percentCapped(BigDecimal(paidNos.size), BigDecimal(uv)),
        )
    }

    private fun buildTrafficSource(source: Int, rows: List<ResultRow>): TrafficSourceDto {
        val pageEvents = rows.filter { it[RptTrafficLogTable.eventType].toInt() in 0..1 }
        val uv = pageEvents.map { it[RptTrafficLogTable.visitorId] }.distinct().size
        val pv = pageEvents.size
        val orderNos = rows.filter { it[RptTrafficLogTable.eventType].toInt() == 2 }
            .map { it[RptTrafficLogTable.orderNo] }.filter { it.isNotBlank() }.distinct()
        val paidNos = rows.filter { it[RptTrafficLogTable.eventType].toInt() == 3 }
            .map { it[RptTrafficLogTable.orderNo] }.filter { it.isNotBlank() }.distinct()
        return TrafficSourceDto(
            source = source,
            sourceText = trafficSourceText(source),
            uv = uv,
            pv = pv,
            orderCount = orderNos.size,
            paidCount = paidNos.size,
            orderConversionRate = percentCapped(BigDecimal(orderNos.size), BigDecimal(uv)),
            payConversionRate = percentCapped(BigDecimal(paidNos.size), BigDecimal(uv)),
        )
    }
}
