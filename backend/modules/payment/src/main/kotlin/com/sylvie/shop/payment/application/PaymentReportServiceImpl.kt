package com.sylvie.shop.payment.application

import com.sylvie.shop.payment.api.PaymentReportApi
import com.sylvie.shop.payment.api.PaymentSnapshot
import com.sylvie.shop.payment.api.RefundSnapshot
import com.sylvie.shop.payment.infrastructure.PayPaymentTable
import com.sylvie.shop.payment.infrastructure.PayRefundTable
import com.sylvie.shop.platform.persistence.dbTxBlocking
import com.sylvie.shop.platform.persistence.notDeleted
import org.jetbrains.exposed.v1.core.Op
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.greaterEq
import org.jetbrains.exposed.v1.core.lessEq
import org.jetbrains.exposed.v1.jdbc.selectAll
import java.time.LocalDateTime

/**
 * 报表只读端口实现：按 createdAt 范围（null 表示不限）返回全部支付单/退款单。
 */
class PaymentReportServiceImpl : PaymentReportApi {

    override fun findPayments(start: LocalDateTime?, end: LocalDateTime?): List<PaymentSnapshot> =
        dbTxBlocking {
            var cond: Op<Boolean> = PayPaymentTable.notDeleted()
            if (start != null) cond = cond and (PayPaymentTable.createdAt greaterEq start)
            if (end != null) cond = cond and (PayPaymentTable.createdAt lessEq end)
            PayPaymentTable.selectAll()
                .where { cond }
                .orderBy(PayPaymentTable.createdAt to SortOrder.ASC, PayPaymentTable.id to SortOrder.ASC)
                .map { it.toPaymentSnapshot() }
        }

    override fun findRefunds(start: LocalDateTime?, end: LocalDateTime?): List<RefundSnapshot> =
        dbTxBlocking {
            var cond: Op<Boolean> = PayRefundTable.notDeleted()
            if (start != null) cond = cond and (PayRefundTable.createdAt greaterEq start)
            if (end != null) cond = cond and (PayRefundTable.createdAt lessEq end)
            PayRefundTable.selectAll()
                .where { cond }
                .orderBy(PayRefundTable.createdAt to SortOrder.ASC, PayRefundTable.id to SortOrder.ASC)
                .map { it.toRefundSnapshot() }
        }
}
