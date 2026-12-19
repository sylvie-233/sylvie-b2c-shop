package com.sylvie.shop.report.application

import com.sylvie.shop.order.api.OrderReportApi
import com.sylvie.shop.payment.api.PaymentReportApi
import com.sylvie.shop.platform.common.Money
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.math.BigDecimal
import java.time.LocalDateTime
import java.time.YearMonth

/**
 * 财务日/月汇总（区间最大 366 天）：
 * - 订单量：createdAt 归属；支付订单/收款：paid_at 归属（pay_status in 1,2,3）；
 * - 退款：退款成功时间归属（finishedAt，缺失回退 createdAt）；
 * - 取消数：cancelledAt 归属；手续费固定 0；净额 = 收款 - 退款；客单价 = 收款 / 支付订单数。
 */
class FinanceReportService(
    private val orderReportApi: OrderReportApi,
    private val paymentReportApi: PaymentReportApi,
) {

    suspend fun summary(
        startDateRaw: String?,
        endDateRaw: String?,
        granularityRaw: String?,
    ): FinanceSummaryDto = withContext(Dispatchers.IO) {
        val range = resolveRange(
            startDateRaw,
            endDateRaw,
            defaultDays = DEFAULT_RANGE_DAYS,
            maxDays = MAX_RANGE_DAYS,
        )
        val granularity = parseGranularity(granularityRaw)

        // 取消时间可能落在查询区间而订单创建时间在区间外，因此取消数基于全量订单按 cancelledAt 过滤
        val allOrders = orderReportApi.findOrders(null, null)
        val paidOrders = orderReportApi.findPaidOrders(range.start, range.end)
        val refunds = paymentReportApi.findRefunds(null, null)
            .filter { it.status == REFUND_STATUS_SUCCESS && range.contains(refundTime(it)) }

        val buckets = LinkedHashMap<String, FinanceBucket>()
        if (granularity == "month") {
            var month = YearMonth.from(range.startDate)
            val endMonth = YearMonth.from(range.endDate)
            while (!month.isAfter(endMonth)) {
                buckets[month.toString()] = FinanceBucket()
                month = month.plusMonths(1)
            }
        } else {
            var day = range.startDate
            while (!day.isAfter(range.endDate)) {
                buckets[day.toString()] = FinanceBucket()
                day = day.plusDays(1)
            }
        }

        fun bucketKey(dateTime: LocalDateTime): String =
            if (granularity == "month") {
                YearMonth.from(dateTime).toString()
            } else {
                dateTime.toLocalDate().toString()
            }

        allOrders.forEach { order ->
            if (range.contains(order.createdAt)) {
                buckets[bucketKey(order.createdAt)]?.let { it.orderCount += 1 }
            }
            val cancelledAt = order.cancelledAt
            if (cancelledAt != null && range.contains(cancelledAt)) {
                buckets[bucketKey(cancelledAt)]?.let { it.cancelCount += 1 }
            }
        }

        paidOrders.forEach { order ->
            val paidAt = order.paidAt ?: return@forEach
            buckets[bucketKey(paidAt)]?.let {
                it.paidOrderCount += 1
                it.payAmount = it.payAmount.add(order.payAmount)
            }
        }

        refunds.forEach { refund ->
            buckets[bucketKey(refundTime(refund))]?.let {
                it.refundAmount = it.refundAmount.add(refund.amount)
            }
        }

        var totalOrderCount = 0
        var totalPaidOrderCount = 0
        var totalPayAmount = Money.ZERO
        var totalRefundAmount = Money.ZERO
        var totalCancelCount = 0

        val rows = buckets.map { (date, bucket) ->
            totalOrderCount += bucket.orderCount
            totalPaidOrderCount += bucket.paidOrderCount
            totalPayAmount = totalPayAmount.add(bucket.payAmount)
            totalRefundAmount = totalRefundAmount.add(bucket.refundAmount)
            totalCancelCount += bucket.cancelCount
            FinanceSummaryRowDto(
                date = date,
                orderCount = bucket.orderCount,
                paidOrderCount = bucket.paidOrderCount,
                payAmount = Money.format(bucket.payAmount),
                refundAmount = Money.format(bucket.refundAmount),
                netAmount = Money.format(bucket.payAmount.subtract(bucket.refundAmount)),
                feeAmount = Money.format(Money.ZERO),
                cancelCount = bucket.cancelCount,
                avgOrderAmount = Money.format(averageAmount(bucket.payAmount, bucket.paidOrderCount)),
            )
        }

        val totals = FinanceSummaryTotalsDto(
            orderCount = totalOrderCount,
            paidOrderCount = totalPaidOrderCount,
            payAmount = Money.format(totalPayAmount),
            refundAmount = Money.format(totalRefundAmount),
            netAmount = Money.format(totalPayAmount.subtract(totalRefundAmount)),
            feeAmount = Money.format(Money.ZERO),
            cancelCount = totalCancelCount,
            avgOrderAmount = Money.format(averageAmount(totalPayAmount, totalPaidOrderCount)),
        )

        FinanceSummaryDto(
            startDate = range.startDate.toString(),
            endDate = range.endDate.toString(),
            totals = totals,
            rows = rows,
        )
    }

    private class FinanceBucket {
        var orderCount: Int = 0
        var paidOrderCount: Int = 0
        var payAmount: BigDecimal = Money.ZERO
        var refundAmount: BigDecimal = Money.ZERO
        var cancelCount: Int = 0
    }

    private companion object {
        const val MAX_RANGE_DAYS = 366
    }
}
