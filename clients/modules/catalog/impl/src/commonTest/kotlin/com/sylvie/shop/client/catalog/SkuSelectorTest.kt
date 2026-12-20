package com.sylvie.shop.client.catalog

import com.sylvie.shop.client.catalog.domain.SkuSelector
import com.sylvie.shop.client.contract.model.ProductDetailDto
import com.sylvie.shop.client.contract.model.ReviewSummaryDto
import com.sylvie.shop.client.contract.model.SkuDto
import com.sylvie.shop.client.contract.model.SpecDimensionDto
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

private fun sku(
    id: Long,
    color: String,
    size: String,
    price: String = "199.00",
    stock: Int = 20,
    status: Int = 1,
    perUserLimit: Int = 0,
    activityLimit: Int = 0,
): SkuDto = SkuDto(
    id = id,
    skuCode = "SKU-$id",
    name = "$color / $size",
    specValues = mapOf("颜色" to color, "版本" to size),
    price = price,
    marketPrice = price,
    memberPrice = "0.00",
    effectivePrice = price,
    stockAvailable = stock,
    stockStatus = if (stock > 0) 0 else 2,
    imageUrl = "",
    perUserLimit = perUserLimit,
    activityLimitPerUser = activityLimit,
    status = status,
)

private fun product(skus: List<SkuDto>, specs: List<SpecDimensionDto> = listOf(
    SpecDimensionDto("颜色", listOf("黑色", "白色")),
    SpecDimensionDto("版本", listOf("256G", "512G")),
)): ProductDetailDto = ProductDetailDto(
    id = 1L,
    name = "测试手机",
    subtitle = "副标题",
    productNo = "P001",
    categoryId = 1L,
    categoryName = "手机",
    brandId = 1L,
    brandName = "Sylvie",
    mainImage = "",
    images = emptyList(),
    videoUrl = "",
    priceMin = "199.00",
    priceMax = "299.00",
    marketPrice = "399.00",
    memberPriceMin = "0.00",
    serviceTags = emptyList(),
    specs = specs,
    skus = skus,
    attributes = emptyList(),
    detailHtml = "",
    detailImages = emptyList(),
    tags = emptyList(),
    isNew = false,
    isHot = false,
    soldOut = skus.none { it.stockAvailable > 0 },
    reviewSummary = ReviewSummaryDto(reviewCount = 0, goodRate = "0", ratingCounts = emptyMap(), withImageCount = 0),
    status = 1,
)

class SkuSelectorTest {
    @Test
    fun sparseThreeDimensionsKeepCompatibleSelectionRegardlessOfMapOrder() {
        fun makeSku(id: Long, cpu: String, color: String, storage: String) = SkuDto(
            id = id,
            skuCode = "SKU-$id",
            name = "$cpu / $color / $storage",
            specValues = mapOf("处理器" to cpu, "颜色" to color, "存储" to storage),
            price = "4999.00",
            marketPrice = "4999.00",
            memberPrice = "0.00",
            effectivePrice = "4999.00",
            stockAvailable = 10,
            stockStatus = 0,
            imageUrl = "",
            perUserLimit = 0,
            activityLimitPerUser = 0,
            status = 1,
        )
        val product = product(
            skus = listOf(
                makeSku(1, "标准版", "黑色", "256G"),
                makeSku(2, "Pro", "白色", "256G"),
            ),
            specs = listOf(
                SpecDimensionDto("处理器", listOf("标准版", "Pro")),
                SpecDimensionDto("颜色", listOf("黑色", "白色")),
                SpecDimensionDto("存储", listOf("256G")),
            ),
        )
        var selection = SkuSelector.initial(product)
        // 构造 Map 顺序为 处理器 -> 存储 -> 颜色，再切换处理器到 Pro
        selection = SkuSelector.toggle(product, selection, "处理器", "标准版").selection
        selection = SkuSelector.toggle(product, selection, "存储", "256G").selection
        selection = SkuSelector.toggle(product, selection, "颜色", "黑色").selection
        assertEquals(mapOf("处理器" to "标准版", "存储" to "256G", "颜色" to "黑色"), selection.selected)
        val switched = SkuSelector.toggle(product, selection, "处理器", "Pro").selection
        assertEquals(mapOf("处理器" to "Pro", "存储" to "256G"), switched.selected)
        assertNull(switched.selectedSku)
        val completed = SkuSelector.toggle(product, switched, "颜色", "白色").selection
        assertEquals(2L, completed.selectedSku?.id)
    }

    @Test
    fun autoSelectsOnlySellableSku() {
        val product = product(
            listOf(
                sku(1, "黑色", "256G", stock = 0),
                sku(2, "黑色", "512G", stock = 8),
                sku(3, "白色", "256G", stock = 0),
            ),
        )
        val selection = SkuSelector.initial(product)
        assertEquals(2L, selection.selectedSku?.id)
        assertEquals(mapOf("颜色" to "黑色", "版本" to "512G"), selection.selected)
        assertTrue(selection.allSelected)
    }

    @Test
    fun initialSkuTakesPriority() {
        val product = product(
            listOf(
                sku(1, "黑色", "256G"),
                sku(2, "黑色", "512G"),
            ),
        )
        val selection = SkuSelector.initial(product, initialSkuId = 2L)
        assertEquals(2L, selection.selectedSku?.id)
    }

    @Test
    fun optionsRespectStockAndSwitchingClearsConflicts() {
        val product = product(
            listOf(
                sku(1, "黑色", "256G", stock = 5),
                sku(2, "黑色", "512G", stock = 0),
                sku(3, "白色", "256G", stock = 0),
                sku(4, "白色", "512G", stock = 5),
                sku(5, "蓝色", "256G", stock = 0),
                sku(6, "蓝色", "512G", stock = 0),
            ),
            specs = listOf(
                SpecDimensionDto("颜色", listOf("黑色", "白色", "蓝色")),
                SpecDimensionDto("版本", listOf("256G", "512G")),
            ),
        )
        var selection = SkuSelector.initial(product)
        assertTrue(selection.missingDimensions.isNotEmpty())
        assertNull(selection.selectedSku)

        val black = selection.options["颜色"]!!.first { it.value == "黑色" }
        val white = selection.options["颜色"]!!.first { it.value == "白色" }
        val blue = selection.options["颜色"]!!.first { it.value == "蓝色" }
        assertTrue(black.selectable)
        assertTrue(white.selectable)
        assertFalse(blue.selectable)
        assertTrue(blue.soldOut)

        selection = SkuSelector.toggle(product, selection, "颜色", "黑色").selection
        assertNull(selection.selectedSku)
        assertEquals(listOf("版本"), selection.missingDimensions)

        val size256 = selection.options["版本"]!!.first { it.value == "256G" }
        val size512 = selection.options["版本"]!!.first { it.value == "512G" }
        // 256G 有黑色可售；512G 有白色可售，因此都保持可选，切换时自动清理冲突维度
        assertTrue(size256.selectable)
        assertTrue(size512.selectable)
        assertFalse(size512.soldOut)

        selection = SkuSelector.toggle(product, selection, "版本", "512G").selection
        assertEquals(mapOf("版本" to "512G"), selection.selected)
        assertEquals(listOf("颜色"), selection.missingDimensions)
        assertTrue(selection.options["颜色"]!!.first { it.value == "黑色" }.selectable)
        assertFalse(selection.options["颜色"]!!.first { it.value == "蓝色" }.selectable)

        val blocked = SkuSelector.toggle(product, selection, "颜色", "蓝色")
        assertNotNull(blocked.message)
        assertEquals("该规格暂时缺货", blocked.message)

        selection = SkuSelector.toggle(product, selection, "颜色", "白色").selection
        assertEquals(4L, selection.selectedSku?.id)
    }

    @Test
    fun switchingSelectionClearsIncompatibleDimension() {
        val product = product(
            listOf(
                sku(1, "黑色", "256G", stock = 5),
                sku(2, "白色", "512G", stock = 5),
            ),
        )
        var selection = SkuSelector.initial(product)
        selection = SkuSelector.toggle(product, selection, "颜色", "黑色").selection
        selection = SkuSelector.toggle(product, selection, "版本", "256G").selection
        assertEquals(1L, selection.selectedSku?.id)

        // 切到白色时，黑色不再可选；由于白色仅与 512G 可售，原已选的 256G 应被清理
        val toWhite = selection.options["颜色"]!!.first { it.value == "白色" }
        assertTrue(toWhite.selectable)
        selection = SkuSelector.toggle(product, selection, "颜色", "白色").selection
        assertEquals(mapOf("颜色" to "白色"), selection.selected)
        assertEquals(listOf("版本"), selection.missingDimensions)
    }

    @Test
    fun allSoldOutProductAllowsSelectingForArrival() {
        val product = product(
            listOf(
                sku(1, "黑色", "256G", stock = 0),
                sku(2, "白色", "512G", stock = 0),
            ),
        )
        var selection = SkuSelector.initial(product)
        val black = selection.options["颜色"]!!.first { it.value == "黑色" }
        assertTrue(black.selectable)
        selection = SkuSelector.toggle(product, selection, "颜色", "黑色").selection
        selection = SkuSelector.toggle(product, selection, "版本", "256G").selection
        assertEquals(1L, selection.selectedSku?.id)
        assertTrue(selection.soldOut)
    }

    @Test
    fun quantityRespectsStockAndLimits() {
        val base = sku(1, "黑色", "256G", stock = 50)
        assertEquals(50, SkuSelector.maxQuantity(base.copy(perUserLimit = 0, activityLimitPerUser = 0)))
        assertEquals(3, SkuSelector.maxQuantity(base.copy(perUserLimit = 10, activityLimitPerUser = 3)))
        assertEquals(2, SkuSelector.maxQuantity(base.copy(stockAvailable = 2, perUserLimit = 5)))
        assertEquals(1, SkuSelector.maxQuantity(base.copy(stockAvailable = 0)))
        assertEquals("已售罄", SkuSelector.stockText(base.copy(stockAvailable = 0)))
        assertEquals("仅剩 4 件", SkuSelector.stockText(base.copy(stockAvailable = 4)))
        assertEquals("有货", SkuSelector.stockText(base))
    }
}
