package com.sylvie.shop.client.catalog.domain

import com.sylvie.shop.client.contract.model.ProductDetailDto
import com.sylvie.shop.client.contract.model.SkuDto

data class SkuOptionState(
    val value: String,
    val selectable: Boolean,
    val soldOut: Boolean,
    val selected: Boolean,
)

data class SkuSelection(
    val selected: Map<String, String> = emptyMap(),
    val selectedSku: SkuDto? = null,
    val options: Map<String, List<SkuOptionState>> = emptyMap(),
    val missingDimensions: List<String> = emptyList(),
) {
    val allSelected: Boolean get() = missingDimensions.isEmpty()

    val maxQuantity: Int get() = SkuSelector.maxQuantity(selectedSku)

    val soldOut: Boolean get() = selectedSku?.let { it.status != 1 || it.stockAvailable <= 0 } ?: false

    fun selectedText(): String =
        selected.entries.joinToString(" / ") { (_, value) -> value }
}

data class SkuToggleResult(
    val selection: SkuSelection,
    val message: String? = null,
)

/**
 * 多维 SKU 选择算法（纯函数、可单测），对齐主流电商交互：
 * - 每个维度内，只要该值存在可售 SKU 即可选（不因其它维度当前选中值而整体置灰，避免稀疏 SKU 矩阵进入死胡同）；
 * - 切换维度值时自动清理与新选择冲突的其他维度选择，再由用户补选；
 * - 该值所有 SKU 均售罄时标记缺货；整商品售罄（或仅单 SKU）时允许选中启用规格用于到货提醒；
 * - 初始：initialSkuId 优先；仅唯一可售 SKU 自动选齐；仅一个 SKU（即便售罄）也自动选齐；
 * - 重复点击已选值不清空；选齐后优先匹配可售 SKU，全售罄时回退到启用但库存为 0 的 SKU。
 */
object SkuSelector {
    private const val MAX_QUANTITY_LIMIT = 99

    fun isSellable(sku: SkuDto): Boolean = sku.status == 1 && sku.stockAvailable > 0

    fun initial(product: ProductDetailDto, initialSkuId: Long? = null): SkuSelection {
        val specs = product.specs
        val skus = product.skus
        if (skus.isEmpty()) return SkuSelection()

        val specNames = specs.map { it.name }.toSet()
        val selected: Map<String, String> = when {
            initialSkuId != null -> skus.firstOrNull { it.id == initialSkuId }?.specValues
                ?.filterKeys { it in specNames }
                ?.takeIf { specNames.all { name -> it.containsKey(name) } }
                ?: emptyMap()
            specs.isEmpty() -> emptyMap()
            else -> {
                val sellable = skus.filter(::isSellable)
                when {
                    sellable.size == 1 -> sellable.first().specValues.filterKeys { it in specNames }
                    skus.size == 1 -> skus.first().specValues.filterKeys { it in specNames }
                    else -> emptyMap()
                }
            }
        }
        return build(product, selected)
    }

    fun toggle(product: ProductDetailDto, current: SkuSelection, dimension: String, value: String): SkuToggleResult {
        val option = current.options[dimension]?.firstOrNull { it.value == value }
        if (option != null && !option.selectable) {
            return SkuToggleResult(current, "该规格暂时缺货")
        }
        if (current.selected[dimension] == value) {
            return SkuToggleResult(current)
        }
        val allowSoldOutSelect = product.skus.none(::isSellable) || product.skus.size == 1
        // 清理与新选择冲突的其他已选维度：按规格定义顺序逐个判断是否还能与“新选择 + 已保留维度”
        // 组成可用 SKU；不兼容的维度直接丢弃，避免稀疏三维规格下按 Map 顺序互相误伤兼容维度。
        val specOrder = product.specs.map { it.name }
        val otherDimensions = buildList {
            specOrder.forEach { name -> if (name != dimension && current.selected.containsKey(name)) add(name) }
            current.selected.keys.forEach { name -> if (name != dimension && name !in specOrder) add(name) }
        }
        val kept = LinkedHashMap<String, String>()
        kept[dimension] = value
        for (other in otherDimensions) {
            val otherValue = current.selected[other] ?: continue
            val candidate = kept + (other to otherValue)
            val compatible = product.skus.any { sku ->
                val usable = isSellable(sku) || (allowSoldOutSelect && sku.status == 1)
                usable && candidate.all { (dim, v) -> sku.specValues[dim] == v }
            }
            if (compatible) kept[other] = otherValue
        }
        return SkuToggleResult(build(product, kept))
    }

    fun maxQuantity(sku: SkuDto?): Int {
        if (sku == null || sku.status != 1 || sku.stockAvailable <= 0) return 1
        val limits = listOf(sku.perUserLimit, sku.activityLimitPerUser).filter { it > 0 }
        val limit = if (limits.isEmpty()) MAX_QUANTITY_LIMIT else minOf(limits.min(), MAX_QUANTITY_LIMIT)
        return minOf(sku.stockAvailable, limit).coerceAtLeast(1)
    }

    fun stockText(sku: SkuDto?): String = when {
        sku == null -> "请选择规格"
        sku.status != 1 || sku.stockAvailable <= 0 -> "已售罄"
        sku.stockAvailable <= 10 -> "仅剩 ${sku.stockAvailable} 件"
        else -> "有货"
    }

    fun limitHint(sku: SkuDto?): String? {
        if (sku == null) return null
        val hints = buildList {
            if (sku.activityLimitPerUser > 0) add("活动限购 ${sku.activityLimitPerUser} 件")
            if (sku.perUserLimit > 0) add("每人限购 ${sku.perUserLimit} 件")
        }
        return hints.takeIf { it.isNotEmpty() }?.joinToString("，")
    }

    private fun build(product: ProductDetailDto, selected: Map<String, String>): SkuSelection {
        val specs = product.specs
        val skus = product.skus
        val sellableAnywhere = skus.any(::isSellable)
        // 整商品售罄时允许选中启用的售罄规格以订阅到货提醒；单 SKU 始终可选中
        val allowSoldOutSelect = !sellableAnywhere || skus.size == 1

        val options = specs.associate { dim ->
            val optionStates = dim.values.map { value ->
                val matching = skus.filter { sku -> sku.specValues[dim.name] == value }
                val sellableMatch = matching.any(::isSellable)
                val enabledMatch = matching.any { it.status == 1 }
                val selectable = sellableMatch || (allowSoldOutSelect && enabledMatch)
                SkuOptionState(
                    value = value,
                    selectable = selectable,
                    soldOut = !sellableMatch && enabledMatch,
                    selected = selected[dim.name] == value,
                )
            }
            dim.name to optionStates
        }

        val missing = specs.map { it.name }.filter { it !in selected }
        val selectedSku: SkuDto? = when {
            skus.isEmpty() -> null
            specs.isEmpty() -> skus.firstOrNull(::isSellable) ?: skus.firstOrNull { it.status == 1 } ?: skus.firstOrNull()
            missing.isNotEmpty() -> null
            else -> {
                val matching = skus.filter { sku -> selected.all { (dim, value) -> sku.specValues[dim] == value } }
                matching.firstOrNull(::isSellable)
                    ?: matching.firstOrNull { it.status == 1 }
                    ?: matching.firstOrNull()
            }
        }
        return SkuSelection(
            selected = selected,
            selectedSku = selectedSku,
            options = options,
            missingDimensions = missing,
        )
    }
}
