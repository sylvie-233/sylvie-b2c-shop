package com.sylvie.shop.order.application

import com.sylvie.shop.inventory.api.InventoryCommand
import com.sylvie.shop.marketing.api.MarketingQuery
import com.sylvie.shop.member.api.MemberQuery
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.slf4j.LoggerFactory

/**
 * 订单资源补偿：释放库存预占、活动库存、优惠券与积分。
 * 补偿步骤全部吞掉异常并记录告警，避免掩盖主流程错误或阻断定时任务。
 */
class OrderCompensator(
    private val inventoryCommand: InventoryCommand,
    private val marketingQuery: MarketingQuery,
    private val memberQuery: MemberQuery,
) {
    private val log = LoggerFactory.getLogger(OrderCompensator::class.java)

    suspend fun releaseInventory(orderNo: String) {
        withContext(Dispatchers.IO) {
            runCatching { inventoryCommand.release(orderNo) }
                .onFailure { log.warn("释放库存预占失败 orderNo={}: {}", orderNo, it.message) }
        }
    }

    suspend fun releaseActivityStock(orderNo: String) {
        withContext(Dispatchers.IO) {
            runCatching { marketingQuery.releaseActivityStock(orderNo) }
                .onFailure { log.warn("释放活动库存失败 orderNo={}: {}", orderNo, it.message) }
        }
    }

    suspend fun restoreCoupon(couponRecordId: Long, userId: Long, orderNo: String) {
        if (couponRecordId <= 0L) return
        withContext(Dispatchers.IO) {
            runCatching { marketingQuery.restoreCoupon(couponRecordId, userId, orderNo) }
                .onFailure { log.warn("退回优惠券失败 orderNo={} recordId={}: {}", orderNo, couponRecordId, it.message) }
        }
    }

    suspend fun restorePoints(userId: Long, points: Int, orderNo: String, remark: String = "订单取消退回") {
        if (points <= 0) return
        withContext(Dispatchers.IO) {
            runCatching { memberQuery.restorePoints(userId, points, orderNo, remark) }
                .onFailure { log.warn("退回积分失败 orderNo={} userId={} points={}: {}", orderNo, userId, points, it.message) }
        }
    }

    /** 订单取消/超时关闭/后台关闭后的统一补偿。 */
    suspend fun releaseAll(orderNo: String, userId: Long, couponRecordId: Long, pointsUsed: Int, pointsRemark: String = "订单取消退回") {
        releaseInventory(orderNo)
        releaseActivityStock(orderNo)
        restoreCoupon(couponRecordId, userId, orderNo)
        restorePoints(userId, pointsUsed, orderNo, pointsRemark)
    }
}
