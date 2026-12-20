package com.sylvie.shop.order.application

import com.sylvie.shop.cart.api.CartApi
import com.sylvie.shop.inventory.api.InventoryCommand
import com.sylvie.shop.marketing.api.CheckoutLine
import com.sylvie.shop.marketing.api.CouponAllocation
import com.sylvie.shop.marketing.api.CouponRecordSnapshot
import com.sylvie.shop.marketing.api.MarketingQuery
import com.sylvie.shop.member.api.AddressSnapshot
import com.sylvie.shop.member.api.MemberQuery
import com.sylvie.shop.order.domain.calculateFreight
import com.sylvie.shop.order.domain.formatRate
import com.sylvie.shop.order.domain.maxDeductPoints
import com.sylvie.shop.order.domain.pointsToAmount
import com.sylvie.shop.order.infrastructure.OrderRepository
import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.common.Money
import com.sylvie.shop.platform.common.SettingProvider
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.common.bizError
import com.sylvie.shop.platform.common.paramError
import com.sylvie.shop.platform.persistence.dbQuery
import com.sylvie.shop.product.api.ProductQuery
import com.sylvie.shop.product.api.SkuActivityOffer
import com.sylvie.shop.product.api.SkuSnapshot
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.math.BigDecimal

data class PricingSettings(
    val freeShippingThreshold: BigDecimal,
    val baseFee: BigDecimal,
    val baseWeightKg: BigDecimal,
    val extraPerKg: BigDecimal,
    val remoteProvinces: List<String>,
    val remoteSurcharge: BigDecimal,
    val pointsPerYuanDeduct: Int,
    val pointsDeductRate: BigDecimal,
    val memberPriceEnabled: Boolean,
)

data class RawLine(
    val lineKey: String,
    val skuId: Long,
    val quantity: Int,
)

data class LineSource(
    val lines: List<RawLine>,
    val fromCart: Boolean,
    val cartItemIds: List<Long>,
)

data class EvaluatedLine(
    val lineKey: String,
    val skuId: Long,
    val quantity: Int,
    val sku: SkuSnapshot?,
    val offer: SkuActivityOffer?,
    val checkoutLine: CheckoutLine?,
    val valid: Boolean,
    val invalidReason: String,
)

data class OrderItemDraft(
    val lineKey: String,
    val sku: SkuSnapshot,
    val quantity: Int,
    val unitPrice: BigDecimal,
    val originalPrice: BigDecimal,
    val activityId: Long,
    val activityPrice: BigDecimal,
    val goodsAmount: BigDecimal,
    val couponAmount: BigDecimal,
    val pointAmount: BigDecimal,
    val discountAmount: BigDecimal,
    val payAmount: BigDecimal,
    val costPrice: BigDecimal,
)

data class CouponSelection(
    val couponRecordId: Long?,
    val discountAmount: BigDecimal,
    val allocatedByLine: Map<String, BigDecimal>,
)

data class CreateDraft(
    val source: LineSource,
    val items: List<OrderItemDraft>,
    val goodsAmount: BigDecimal,
    val freightAmount: BigDecimal,
    val couponAmount: BigDecimal,
    val pointAmount: BigDecimal,
    val pointsUsed: Int,
    val discountAmount: BigDecimal,
    val payAmount: BigDecimal,
    val costAmount: BigDecimal,
    val couponRecordId: Long,
)

/**
 * 结算与价格计算引擎：预览与下单共用同一套服务端口径。
 * 行来源 → 商品快照 → 活动/会员价 → 优惠券 → 积分 → 运费 → 应付金额 → 分摊。
 */
class CheckoutService(
    private val productQuery: ProductQuery,
    private val marketingQuery: MarketingQuery,
    private val memberQuery: MemberQuery,
    private val cartApi: CartApi,
    private val inventoryCommand: InventoryCommand,
    private val settingProvider: SettingProvider,
    private val orderRepository: OrderRepository,
) {
    private suspend fun <T> io(block: () -> T): T = withContext(Dispatchers.IO) { block() }

    fun loadSettings(): PricingSettings {
        val remoteRaw = settingProvider.getString("freight_remote_provinces", "新疆,西藏,内蒙古,青海,宁夏,海南,甘肃")
        return PricingSettings(
            freeShippingThreshold = settingProvider.getBigDecimal("freight_free_threshold", BigDecimal("99")),
            baseFee = settingProvider.getBigDecimal("freight_base_fee", BigDecimal("10")),
            baseWeightKg = settingProvider.getBigDecimal("freight_base_weight_kg", BigDecimal("1")),
            extraPerKg = settingProvider.getBigDecimal("freight_extra_per_kg", BigDecimal("5")),
            remoteProvinces = remoteRaw.split(",").map { it.trim() }.filter { it.isNotEmpty() },
            remoteSurcharge = settingProvider.getBigDecimal("freight_remote_surcharge", BigDecimal("15")),
            pointsPerYuanDeduct = settingProvider.getInt("points_per_yuan_deduct", 100).let { if (it <= 0) 100 else it },
            pointsDeductRate = settingProvider.getBigDecimal("points_deduct_rate", BigDecimal("0.2")),
            memberPriceEnabled = settingProvider.getBoolean("member_price_enabled", true),
        )
    }

    // ==================== 结算预览 ====================

    suspend fun preview(userId: Long, req: PreviewRequest): PreviewResponse {
        val settings = loadSettings()
        val source = resolveLineSource(userId, req.items, req.cartItemIds)
        val addressSnapshots = io { memberQuery.listAddresses(userId) }
        val addresses = addressSnapshots.mapIndexed { index, addr -> toAddressDto(addr, index == 0) }
        val selectedIndex = when {
            req.addressId != null -> addressSnapshots.indexOfFirst { it.id == req.addressId }.takeIf { it >= 0 } ?: 0
            else -> 0
        }.let { if (addressSnapshots.isEmpty()) -1 else it }
        val selectedAddress: AddressSnapshot? = if (selectedIndex >= 0) addressSnapshots[selectedIndex] else null
        val needAddress = selectedAddress == null

        val member = io { memberQuery.getMember(userId) }
        val balance = (member?.pointsBalance ?: 0).coerceAtLeast(0)

        val evaluation = evaluateLines(userId, source, settings, strict = false)
        val validLines = evaluation.second
        val checkoutLines = validLines.map { it.checkoutLine!! }
        val goodsAmount = Money.sum(checkoutLines.map { it.lineAmount })

        // 优惠券：可用券逐个计算折扣，按折扣金额降序
        val couponCalcs = if (checkoutLines.isEmpty()) {
            emptyList()
        } else {
            val usable = io { marketingQuery.getUsableCoupons(userId, goodsAmount, checkoutLines) }
            usable.map { snap -> calcCouponOption(userId, snap, goodsAmount, checkoutLines) }
                .sortedWith(compareByDescending<CouponCalc> { it.allocation?.discountAmount ?: Money.ZERO }.thenBy { it.snapshot.id })
        }
        val requestedCouponId = req.couponRecordId
        if (requestedCouponId != null && requestedCouponId < 0) paramError("couponRecordId 不合法", "couponRecordId")
        var selectedCouponId: Long? = null
        var selectedAllocation: CouponAllocation? = null
        var requestedCouponFailReason: String? = null
        if (requestedCouponId == null) {
            val best = couponCalcs.firstOrNull { it.allocation != null }
            selectedCouponId = best?.snapshot?.id
            selectedAllocation = best?.allocation
        } else if (requestedCouponId == 0L) {
            // 显式传 0 表示不使用优惠券
            selectedCouponId = null
            selectedAllocation = null
        } else {
            selectedCouponId = requestedCouponId
            val inList = couponCalcs.firstOrNull { it.snapshot.id == requestedCouponId }
            if (inList != null) {
                selectedAllocation = inList.allocation
            } else if (checkoutLines.isNotEmpty()) {
                try {
                    selectedAllocation = io { marketingQuery.calculateCoupon(userId, requestedCouponId, goodsAmount, checkoutLines) }
                } catch (e: Exception) {
                    requestedCouponFailReason = e.message ?: "优惠券不可用"
                }
            } else {
                requestedCouponFailReason = "请先选择有效商品"
            }
        }
        val couponAmount = Money.positiveOrZero(selectedAllocation?.discountAmount)

        // 积分抵扣
        val maxPoints = maxDeductPoints(goodsAmount, couponAmount, settings.pointsDeductRate, settings.pointsPerYuanDeduct)
        val requestedPoints = when {
            req.pointsToUse != null -> req.pointsToUse.coerceAtLeast(0)
            req.usePoints == true -> maxPoints
            else -> 0
        }
        val pointsUsed = minOf(requestedPoints, maxPoints, balance).coerceAtLeast(0)
        val pointAmount = pointsToAmount(pointsUsed, settings.pointsPerYuanDeduct)

        // 运费
        val totalWeight = validLines.fold(BigDecimal.ZERO) { acc, line ->
            val weight = line.sku?.weight ?: BigDecimal.ZERO
            acc.add(weight.multiply(BigDecimal(line.quantity)))
        }
        val freightAmount = if (selectedAddress == null) {
            Money.ZERO
        } else {
            calculateFreight(
                goodsAmount = goodsAmount,
                totalWeight = totalWeight,
                receiverProvince = selectedAddress.province,
                freeThreshold = settings.freeShippingThreshold,
                baseFee = settings.baseFee,
                baseWeightKg = settings.baseWeightKg,
                extraPerKg = settings.extraPerKg,
                remoteProvinces = settings.remoteProvinces,
                remoteSurcharge = settings.remoteSurcharge,
            )
        }
        val payAmount = Money.positiveOrZero(goodsAmount.subtract(couponAmount).subtract(pointAmount).add(freightAmount))
        val baseDiscount = Money.sum(checkoutLines.map { it.activityDiscount.add(it.memberDiscount) })
        val discountAmount = Money.of(baseDiscount.add(couponAmount).add(pointAmount))
        val gapToFreeShipping = Money.positiveOrZero(settings.freeShippingThreshold.subtract(goodsAmount))

        val previewItems = evaluation.first.map { line -> toPreviewItem(line) }
        val couponOptions = couponCalcs.map { calc -> toCouponOption(calc) }.toMutableList()
        if (requestedCouponId != null && requestedCouponId > 0L &&
            couponCalcs.none { it.snapshot.id == requestedCouponId } && selectedAllocation == null
        ) {
            couponOptions.add(
                CouponOption(
                    recordId = requestedCouponId,
                    applicable = false,
                    reason = requestedCouponFailReason ?: "优惠券不可用",
                )
            )
        }
        val pointsInfo = PointsInfo(
            balance = balance,
            maxDeductPoints = maxPoints,
            maxDeductAmount = Money.format(pointsToAmount(maxPoints, settings.pointsPerYuanDeduct)),
            pointsPerYuanDeduct = settings.pointsPerYuanDeduct,
            deductRate = formatRate(settings.pointsDeductRate),
        )
        return PreviewResponse(
            items = previewItems,
            addressId = selectedAddress?.id,
            addresses = addresses,
            needAddress = needAddress,
            goodsAmount = Money.format(goodsAmount),
            freightAmount = Money.format(freightAmount),
            couponAmount = Money.format(couponAmount),
            pointAmount = Money.format(pointAmount),
            pointsUsed = pointsUsed,
            discountAmount = Money.format(discountAmount),
            payAmount = Money.format(payAmount),
            freeShippingThreshold = Money.format(settings.freeShippingThreshold),
            gapToFreeShipping = Money.format(gapToFreeShipping),
            coupons = couponOptions,
            selectedCouponRecordId = selectedCouponId,
            points = pointsInfo,
            priceChanged = false,
        )
    }

    // ==================== 下单前严格校验与定价 ====================

    suspend fun prepareCreate(userId: Long, req: CreateOrderRequest, address: AddressSnapshot): CreateDraft {
        val settings = loadSettings()
        val source = resolveLineSource(userId, req.items, req.cartItemIds)

        val member = io { memberQuery.getMember(userId) }
        if (member?.status == 1) bizError(ErrorCodes.BLACKLISTED, "账号已被限制下单")
        val balance = (member?.pointsBalance ?: 0).coerceAtLeast(0)

        val evaluation = evaluateLines(userId, source, settings, strict = true)
        val validLines = evaluation.second
        val checkoutLines = validLines.map { it.checkoutLine!! }
        val goodsAmount = Money.sum(checkoutLines.map { it.lineAmount })

        // 库存校验以 inventory 模块实时库存为准
        val stocks = io { inventoryCommand.getStocks(validLines.map { it.skuId }) }
        validLines.forEach { line ->
            val sku = line.sku!!
            val available = stocks[line.skuId]?.available ?: 0
            if (available < line.quantity) {
                bizError(ErrorCodes.STOCK_NOT_ENOUGH, "商品「${skuDisplayName(sku)}」库存不足，仅剩 $available 件")
            }
        }

        // 风控限购：每日下单次数 + 单 SKU 每日限购
        val dailyOrderLimit = settingProvider.getInt("per_user_daily_order_limit", 20)
        val skuDailyLimit = settingProvider.getInt("per_user_sku_daily_limit", 5)
        val todayStart = TimeUtils.today().atStartOfDay()
        val todayEnd = TimeUtils.today().atTime(23, 59, 59, 999_000_000)
        val skuIds = validLines.map { it.skuId }
        val (todayOrderCount, todaySkuSums) = dbQuery {
            val count = orderRepository.countUserOrdersBetween(userId, todayStart, todayEnd)
            val sums = orderRepository.sumUserSkuQuantitiesBetween(userId, skuIds, todayStart, todayEnd)
            count to sums
        }
        if (dailyOrderLimit > 0 && todayOrderCount >= dailyOrderLimit) {
            bizError(ErrorCodes.RATE_LIMITED, "今日下单次数已达上限")
        }
        if (skuDailyLimit > 0) {
            validLines.forEach { line ->
                val used = todaySkuSums[line.skuId] ?: 0
                if (used + line.quantity > skuDailyLimit) {
                    bizError(
                        ErrorCodes.PURCHASE_LIMIT_EXCEEDED,
                        "商品「${skuDisplayName(line.sku!!)}」今日购买数量已达上限（每日限购 $skuDailyLimit 件）",
                    )
                }
            }
        }

        // 优惠券（严格模式：不可用直接抛出营销模块的业务错误）
        val selection = calculateCouponForCreate(userId, req.couponRecordId, goodsAmount, checkoutLines)
        val couponAmount = Money.positiveOrZero(selection.discountAmount)

        // 积分抵扣
        val maxPoints = maxDeductPoints(goodsAmount, couponAmount, settings.pointsDeductRate, settings.pointsPerYuanDeduct)
        val requestedPoints = when {
            req.pointsToUse != null -> req.pointsToUse.coerceAtLeast(0)
            req.usePoints == true -> maxPoints
            else -> 0
        }
        val pointsUsed = minOf(requestedPoints, maxPoints, balance).coerceAtLeast(0)
        val pointAmount = pointsToAmount(pointsUsed, settings.pointsPerYuanDeduct)

        // 运费
        val totalWeight = validLines.fold(BigDecimal.ZERO) { acc, line ->
            val weight = line.sku?.weight ?: BigDecimal.ZERO
            acc.add(weight.multiply(BigDecimal(line.quantity)))
        }
        val freightAmount = calculateFreight(
            goodsAmount = goodsAmount,
            totalWeight = totalWeight,
            receiverProvince = address.province,
            freeThreshold = settings.freeShippingThreshold,
            baseFee = settings.baseFee,
            baseWeightKg = settings.baseWeightKg,
            extraPerKg = settings.extraPerKg,
            remoteProvinces = settings.remoteProvinces,
            remoteSurcharge = settings.remoteSurcharge,
        )
        val payAmount = Money.positiveOrZero(goodsAmount.subtract(couponAmount).subtract(pointAmount).add(freightAmount))

        // 分摊：券按营销返回的分摊结果；积分按全部行商品金额比例分摊
        val couponAlloc = selection.allocatedByLine
        val pointAlloc = Money.allocate(pointAmount, checkoutLines.associate { it.lineKey to it.lineAmount })
        val items = validLines.map { line ->
            val sku = line.sku!!
            val chk = line.checkoutLine!!
            val couponItem = Money.of(couponAlloc[line.lineKey] ?: Money.ZERO)
            val pointItem = Money.of(pointAlloc[line.lineKey] ?: Money.ZERO)
            val baseDiscount = com.sylvie.shop.order.domain.itemBaseDiscount(sku.price, chk.unitPrice, line.quantity)
            val itemDiscount = Money.of(baseDiscount.add(couponItem).add(pointItem))
            val itemPay = Money.positiveOrZero(chk.lineAmount.subtract(couponItem).subtract(pointItem))
            val activityId = line.offer?.activityId ?: 0L
            val activityPrice = line.offer?.activityPrice ?: Money.ZERO
            OrderItemDraft(
                lineKey = line.lineKey,
                sku = sku,
                quantity = line.quantity,
                unitPrice = Money.of(chk.unitPrice),
                originalPrice = Money.of(sku.price),
                activityId = activityId,
                activityPrice = Money.of(activityPrice),
                goodsAmount = Money.of(chk.lineAmount),
                couponAmount = couponItem,
                pointAmount = pointItem,
                discountAmount = itemDiscount,
                payAmount = itemPay,
                costPrice = Money.of(sku.costPrice),
            )
        }
        val discountAmount = Money.sum(items.map { it.discountAmount })
        val costAmount = Money.sum(items.map { Money.multiply(it.costPrice, it.quantity) })

        return CreateDraft(
            source = source,
            items = items,
            goodsAmount = goodsAmount,
            freightAmount = freightAmount,
            couponAmount = couponAmount,
            pointAmount = pointAmount,
            pointsUsed = pointsUsed,
            discountAmount = discountAmount,
            payAmount = payAmount,
            costAmount = costAmount,
            couponRecordId = selection.couponRecordId ?: 0L,
        )
    }

    // ==================== 内部：行来源与逐行评估 ====================

    private suspend fun resolveLineSource(userId: Long, items: List<OrderItemInput>?, cartItemIds: List<Long>?): LineSource {
        if (!items.isNullOrEmpty()) {
            val merged = LinkedHashMap<Long, Int>()
            items.forEach { input ->
                if (input.skuId <= 0L) paramError("SKU 不合法", "items")
                if (input.quantity <= 0) paramError("购买数量必须大于 0", "items")
                merged[input.skuId] = (merged[input.skuId] ?: 0) + input.quantity
            }
            val lines = merged.map { (skuId, qty) ->
                if (qty > 99) paramError("单个商品购买数量不能超过 99 件", "items")
                RawLine("sku-$skuId", skuId, qty)
            }
            if (lines.isEmpty()) bizError(ErrorCodes.CART_EMPTY, "请选择要购买的商品")
            return LineSource(lines, fromCart = false, cartItemIds = emptyList())
        }
        val cartLines = io { cartApi.getLines(userId, cartItemIds) }
        if (cartLines.isEmpty()) bizError(ErrorCodes.CART_EMPTY, "购物车中没有可结算的商品")
        val merged = LinkedHashMap<Long, Int>()
        cartLines.forEach { line ->
            if (line.quantity <= 0) paramError("购买数量必须大于 0", "quantity")
            merged[line.skuId] = (merged[line.skuId] ?: 0) + line.quantity
        }
        val lines = merged.map { (skuId, qty) ->
            if (qty > 99) paramError("单个商品购买数量不能超过 99 件", "quantity")
            RawLine("sku-$skuId", skuId, qty)
        }
        return LineSource(lines, fromCart = true, cartItemIds = cartLines.map { it.itemId })
    }

    /**
     * 评估每一行：strict=true 时任何无效都抛出对应业务错误；strict=false（预览）时标记 invalidReason 并排除出金额计算。
     * 返回 (全部行, 有效行)。
     */
    private suspend fun evaluateLines(
        userId: Long,
        source: LineSource,
        settings: PricingSettings,
        strict: Boolean,
    ): Pair<List<EvaluatedLine>, List<EvaluatedLine>> {
        val snapshots = io { productQuery.getSkuSnapshots(source.lines.map { it.skuId }) }
        val needNewUserCheck = snapshots.values.any { snap ->
            val offer = snap.activityOffer
            offer != null && offer.activityType == 4 && offer.activityPrice.signum() > 0
        }
        val isNewUser = if (needNewUserCheck) {
            try {
                io { memberQuery.isNewUserWithinDays(userId, 7) }
            } catch (e: Exception) {
                false
            }
        } else {
            false
        }

        val evaluated = source.lines.map { raw ->
            val sku = snapshots[raw.skuId]
            if (sku == null) {
                if (strict) bizError(ErrorCodes.SKU_NOT_FOUND, "商品已失效（SKU ${raw.skuId}）")
                return@map EvaluatedLine(raw.lineKey, raw.skuId, raw.quantity, null, null, null, false, "商品已失效")
            }
            val displayName = skuDisplayName(sku)
            if (!sku.onSale) {
                if (strict) bizError(ErrorCodes.PRODUCT_OFF_SHELF, "商品「$displayName」已下架")
                return@map EvaluatedLine(raw.lineKey, raw.skuId, raw.quantity, sku, null, null, false, "商品已下架")
            }
            val offer = resolveOffer(sku, isNewUser)
            if (sku.perUserLimit > 0 && raw.quantity > sku.perUserLimit) {
                if (strict) bizError(ErrorCodes.PURCHASE_LIMIT_EXCEEDED, "商品「$displayName」每人限购 ${sku.perUserLimit} 件")
                return@map EvaluatedLine(raw.lineKey, raw.skuId, raw.quantity, sku, offer, null, false, "超出限购数量，最多购买 ${sku.perUserLimit} 件")
            }
            if (offer != null && offer.limitPerUser > 0 && raw.quantity > offer.limitPerUser) {
                if (strict) bizError(ErrorCodes.ACTIVITY_LIMIT_EXCEEDED, "活动商品「$displayName」每人限购 ${offer.limitPerUser} 件")
                return@map EvaluatedLine(raw.lineKey, raw.skuId, raw.quantity, sku, offer, null, false, "超出活动限购数量，最多购买 ${offer.limitPerUser} 件")
            }
            if (!strict && raw.quantity > sku.stockAvailable) {
                return@map EvaluatedLine(raw.lineKey, raw.skuId, raw.quantity, sku, offer, null, false, "库存不足，仅剩 ${sku.stockAvailable} 件")
            }
            val memberPrice = if (settings.memberPriceEnabled) sku.memberPrice else BigDecimal.ZERO
            val checkoutLine = CheckoutLine(
                lineKey = raw.lineKey,
                skuId = raw.skuId,
                productId = sku.productId,
                categoryId = sku.categoryId,
                originalUnitPrice = sku.price,
                memberPrice = memberPrice,
                activityPrice = offer?.activityPrice,
                activityId = offer?.activityId,
                quantity = raw.quantity,
            )
            EvaluatedLine(raw.lineKey, raw.skuId, raw.quantity, sku, offer, checkoutLine, true, "")
        }
        return evaluated to evaluated.filter { it.valid }
    }

    private fun resolveOffer(sku: SkuSnapshot, isNewUser: Boolean): SkuActivityOffer? {
        val offer = sku.activityOffer ?: return null
        if (offer.activityPrice.signum() <= 0) return null
        if (offer.activityType == 4 && !isNewUser) return null
        return offer
    }

    private suspend fun calculateCouponForCreate(
        userId: Long,
        requestedCouponId: Long?,
        goodsAmount: BigDecimal,
        lines: List<CheckoutLine>,
    ): CouponSelection {
        if (requestedCouponId != null && requestedCouponId < 0) paramError("couponRecordId 不合法", "couponRecordId")
        if (requestedCouponId == 0L || lines.isEmpty()) {
            return CouponSelection(null, Money.ZERO, emptyMap())
        }
        if (requestedCouponId != null) {
            val allocation = io { marketingQuery.calculateCoupon(userId, requestedCouponId, goodsAmount, lines) }
            return CouponSelection(requestedCouponId, Money.positiveOrZero(allocation.discountAmount), allocation.allocatedByLine)
        }
        val usable = io { marketingQuery.getUsableCoupons(userId, goodsAmount, lines) }
        var best: Pair<CouponRecordSnapshot, CouponAllocation>? = null
        usable.forEach { snap ->
            val allocation = runCatching {
                io { marketingQuery.calculateCoupon(userId, snap.id, goodsAmount, lines) }
            }.getOrNull() ?: return@forEach
            val currentBest = best
            if (currentBest == null || allocation.discountAmount > currentBest.second.discountAmount) {
                best = snap to allocation
            }
        }
        val chosen = best ?: return CouponSelection(null, Money.ZERO, emptyMap())
        return CouponSelection(chosen.first.id, Money.positiveOrZero(chosen.second.discountAmount), chosen.second.allocatedByLine)
    }

    private data class CouponCalc(
        val snapshot: CouponRecordSnapshot,
        val allocation: CouponAllocation?,
        val reason: String,
    )

    private suspend fun calcCouponOption(
        userId: Long,
        snapshot: CouponRecordSnapshot,
        goodsAmount: BigDecimal,
        lines: List<CheckoutLine>,
    ): CouponCalc {
        return try {
            val allocation = io { marketingQuery.calculateCoupon(userId, snapshot.id, goodsAmount, lines) }
            CouponCalc(snapshot, allocation, "")
        } catch (e: Exception) {
            CouponCalc(snapshot, null, e.message ?: "不可用")
        }
    }

    private fun toPreviewItem(line: EvaluatedLine): PreviewItem {
        val sku = line.sku
        val chk = line.checkoutLine
        val offer = line.offer
        return PreviewItem(
            lineKey = line.lineKey,
            skuId = line.skuId,
            productId = sku?.productId ?: 0,
            productName = sku?.productName ?: "",
            skuName = sku?.skuName ?: "",
            specValues = sku?.specValues ?: emptyMap(),
            imageUrl = sku?.imageUrl ?: "",
            unitPrice = Money.format(chk?.unitPrice ?: Money.ZERO),
            originalPrice = Money.format(sku?.price ?: Money.ZERO),
            quantity = line.quantity,
            lineAmount = Money.format(chk?.lineAmount ?: Money.ZERO),
            activityId = offer?.activityId,
            activityName = offer?.activityName ?: "",
            activityType = offer?.activityType,
            stockAvailable = sku?.stockAvailable ?: 0,
            valid = line.valid,
            invalidReason = line.invalidReason,
        )
    }

    private fun toCouponOption(calc: CouponCalc): CouponOption {
        val snap = calc.snapshot
        val allocation = calc.allocation
        return CouponOption(
            recordId = snap.id,
            couponName = snap.couponName,
            couponType = snap.couponType,
            scopeType = snap.scopeType,
            amount = Money.format(snap.amount),
            discountRate = formatRate(snap.discountRate),
            minAmount = Money.format(snap.minAmount),
            validEndAt = TimeUtils.formatIso(snap.validEndAt),
            discountAmount = Money.format(allocation?.discountAmount ?: Money.ZERO),
            applicable = allocation != null,
            reason = if (allocation != null) "" else calc.reason,
        )
    }

    private fun toAddressDto(addr: AddressSnapshot, isDefault: Boolean): AddressDto = AddressDto(
        id = addr.id,
        receiverName = addr.receiverName,
        receiverPhone = addr.receiverPhone,
        province = addr.province,
        city = addr.city,
        district = addr.district,
        detailAddress = addr.detailAddress,
        postalCode = addr.postalCode,
        tag = addr.tag,
        isDefault = isDefault,
    )

    private fun skuDisplayName(sku: SkuSnapshot): String =
        if (sku.skuName.isBlank()) sku.productName else "${sku.productName}（${sku.skuName}）"
}
