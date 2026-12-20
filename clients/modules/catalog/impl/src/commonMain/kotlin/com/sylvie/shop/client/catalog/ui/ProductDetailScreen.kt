package com.sylvie.shop.client.catalog.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.ShoppingCart
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.PointerIcon
import androidx.compose.ui.input.pointer.pointerHoverIcon
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sylvie.shop.client.cart.api.CartFacade
import com.sylvie.shop.client.catalog.domain.SkuOptionState
import com.sylvie.shop.client.catalog.domain.SkuSelection
import com.sylvie.shop.client.catalog.domain.SkuSelector
import com.sylvie.shop.client.catalog.domain.formatGoodRate
import com.sylvie.shop.client.contract.model.ProductDetailDto
import com.sylvie.shop.client.contract.model.QuestionDto
import com.sylvie.shop.client.contract.model.SkuDto
import com.sylvie.shop.client.core.id.randomUuid
import com.sylvie.shop.client.core.money.Money
import com.sylvie.shop.client.navigation.AppTab
import com.sylvie.shop.client.navigation.CheckoutDestination
import com.sylvie.shop.client.navigation.LoginDestination
import com.sylvie.shop.client.navigation.ProductDestination
import com.sylvie.shop.client.navigation.ProductQuestionsDestination
import com.sylvie.shop.client.navigation.ProductReviewsDestination
import com.sylvie.shop.client.ui.LocalAppNavigator
import com.sylvie.shop.client.ui.ReportScreenFooter
import com.sylvie.shop.client.ui.LocalUiMessenger
import com.sylvie.shop.client.ui.components.CopyableText
import com.sylvie.shop.client.ui.components.CountdownText
import com.sylvie.shop.client.ui.components.EmptyState
import com.sylvie.shop.client.ui.components.ErrorState
import com.sylvie.shop.client.ui.components.HtmlContent
import com.sylvie.shop.client.ui.components.ImagePreviewDialog
import com.sylvie.shop.client.ui.components.LoadingState
import com.sylvie.shop.client.ui.components.PriceText
import com.sylvie.shop.client.ui.components.QuantityStepper
import com.sylvie.shop.client.ui.components.SectionHeader
import com.sylvie.shop.client.ui.components.StrikePrice
import com.sylvie.shop.client.ui.components.SylvieButton
import com.sylvie.shop.client.ui.components.SylvieButtonSize
import com.sylvie.shop.client.ui.components.SylvieButtonVariant
import com.sylvie.shop.client.ui.components.SylvieCard
import com.sylvie.shop.client.ui.components.SylvieDivider
import com.sylvie.shop.client.ui.components.SylvieIconButton
import com.sylvie.shop.client.ui.components.SylvieImage
import com.sylvie.shop.client.ui.components.SylvieModalSheet
import com.sylvie.shop.client.ui.components.SylviePageTopBar
import com.sylvie.shop.client.ui.components.SylvieTag
import com.sylvie.shop.client.ui.components.SylvieTopBar
import com.sylvie.shop.client.ui.icons.SylvieIcons
import com.sylvie.shop.client.ui.theme.LayoutMode
import com.sylvie.shop.client.ui.theme.LocalLayoutMode
import com.sylvie.shop.client.ui.theme.PriceSize
import com.sylvie.shop.client.ui.theme.SylvieColors
import com.sylvie.shop.client.ui.theme.TagTone
import kotlinx.coroutines.launch
import org.koin.compose.koinInject
import org.koin.compose.viewmodel.koinViewModel
import org.koin.core.parameter.parametersOf

@Composable
fun ProductDetailScreen(productId: Long) {
    val viewModel: ProductDetailViewModel = koinViewModel(
        key = "product-detail-$productId",
        parameters = { parametersOf(productId) },
    )
    val state by viewModel.state.collectAsState()
    val navigator = LocalAppNavigator.current
    val messenger = LocalUiMessenger.current
    val cartFacade = koinInject<CartFacade>()
    val cartCount by cartFacade.count.collectAsState()
    val mode = LocalLayoutMode.current
    val expanded = mode == LayoutMode.Expanded
    var previewImage by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(Unit) { viewModel.load() }
    LaunchedEffect(viewModel) {
        viewModel.events.collect { event ->
            when (event) {
                is ProductDetailEvent.ShowMessage -> messenger.show(event.message)
                is ProductDetailEvent.AddedToCart -> messenger.show(event.message)
                ProductDetailEvent.RequireLogin -> navigator.navigate(LoginDestination())
                is ProductDetailEvent.BuyNow -> navigator.navigate(
                    CheckoutDestination(skuId = event.skuId, quantity = event.quantity, entryId = randomUuid()),
                )
            }
        }
    }

    val product = state.product
    val openLinkProduct: (Long) -> Unit = { navigator.navigate(ProductDestination(it)) }

    if (!expanded) {
        Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
            SylvieTopBar(title = "商品详情", onBack = { navigator.pop() })
            when {
                state.loading && product == null -> LoadingState(modifier = Modifier.weight(1f))
                state.notFound -> EmptyState(
                    title = "商品不存在或已下架",
                    description = "去看看其他相似好物吧",
                    actionText = "返回",
                    onAction = { navigator.pop() },
                    modifier = Modifier.weight(1f),
                )
                product == null -> ErrorState(
                    message = state.error ?: "商品加载失败",
                    onRetry = { viewModel.load() },
                    modifier = Modifier.weight(1f),
                )
                else -> {
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxWidth()
                            .verticalScroll(rememberScrollState())
                            .padding(bottom = 12.dp),
                    ) {
                        ProductGallery(
                            product = product,
                            modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp),
                            onPreview = { previewImage = it },
                        )
                        ProductInfoCard(
                            product = product,
                            selection = state.selection,
                            onOpenSku = { viewModel.openSkuSheet(SkuAction.ADD_CART) },
                            modifier = Modifier.padding(horizontal = 12.dp),
                        )
                        Spacer(Modifier.height(10.dp))
                        ReviewSummaryCard(
                            product = product,
                            onClick = { navigator.navigate(ProductReviewsDestination(product.id)) },
                            modifier = Modifier.padding(horizontal = 12.dp),
                        )
                        Spacer(Modifier.height(10.dp))
                        ProductAttributesCard(product, modifier = Modifier.padding(horizontal = 12.dp))
                        Spacer(Modifier.height(10.dp))
                        ProductDetailHtmlCard(product, modifier = Modifier.padding(horizontal = 12.dp))
                        Spacer(Modifier.height(10.dp))
                        ProductQuestionsCard(
                            product = product,
                            questions = state.questionsPreview,
                            onOpenAll = { navigator.navigate(ProductQuestionsDestination(product.id)) },
                            modifier = Modifier.padding(horizontal = 12.dp),
                        )
                        if (state.recommendations.isNotEmpty()) {
                            Spacer(Modifier.height(14.dp))
                            Column(modifier = Modifier.padding(horizontal = 12.dp)) {
                                SectionHeader(title = "猜你喜欢", subtitle = "看了又看的热门好物")
                                ProductGrid(
                                    products = state.recommendations,
                                    columns = 2,
                                    onClick = { openLinkProduct(it.id) },
                                )
                            }
                        }
                        Spacer(Modifier.height(12.dp))
                    }
                    ProductBottomBar(
                        product = product,
                        cartCount = cartCount,
                        favorite = state.favorite,
                        favoriteBusy = state.favoriteBusy,
                        onHome = { navigator.switchTab(AppTab.HOME) },
                        onCart = { navigator.switchTab(AppTab.CART) },
                        onFavorite = viewModel::toggleFavorite,
                        onAction = { action -> viewModel.openSkuSheet(action) },
                    )
                }
            }
        }
    } else {
        Column(modifier = Modifier.fillMaxSize().background(SylvieColors.surfaceSubtle)) {
            SylviePageTopBar(title = "商品详情", onBack = { navigator.pop() })
            when {
                state.loading && product == null -> LoadingState(modifier = Modifier.weight(1f))
                state.notFound -> EmptyState(
                    title = "商品不存在或已下架",
                    description = "去看看其他相似好物吧",
                    actionText = "返回",
                    onAction = { navigator.pop() },
                    modifier = Modifier.weight(1f),
                )
                product == null -> ErrorState(
                    message = state.error ?: "商品加载失败",
                    onRetry = { viewModel.load() },
                    modifier = Modifier.weight(1f),
                )
                else -> Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
                    Column(
                        modifier = Modifier
                            .widthIn(max = 1200.dp)
                            .fillMaxWidth()
                            .verticalScroll(rememberScrollState())
                            .padding(horizontal = 20.dp)
                            .padding(bottom = 28.dp),
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
                            horizontalArrangement = Arrangement.spacedBy(22.dp),
                        ) {
                            ProductGallery(
                                product = product,
                                modifier = Modifier.weight(1.05f),
                                onPreview = { previewImage = it },
                            )
                            ProductDesktopPanel(
                                product = product,
                                selection = state.selection,
                                quantity = state.quantity,
                                favorite = state.favorite,
                                favoriteBusy = state.favoriteBusy,
                                addingCart = state.addingCart,
                                subscribingArrival = state.subscribingArrival,
                                arrivalSubscribed = state.arrivalSubscribed,
                                hasSellableSku = state.hasSellableSku,
                                onSelectOption = viewModel::selectOption,
                                onQuantityChange = viewModel::setQuantity,
                                onFavorite = viewModel::toggleFavorite,
                                onAddCart = viewModel::addToCart,
                                onBuyNow = viewModel::buyNow,
                                onSubscribe = viewModel::subscribeArrival,
                                modifier = Modifier.weight(1f),
                            )
                        }
                        Spacer(Modifier.height(18.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(16.dp),
                        ) {
                            Column(modifier = Modifier.weight(0.42f), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                ReviewSummaryCard(
                                    product = product,
                                    onClick = { navigator.navigate(ProductReviewsDestination(product.id)) },
                                )
                                ProductAttributesCard(product)
                            }
                            Column(modifier = Modifier.weight(0.58f), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                ProductDetailHtmlCard(product)
                                ProductQuestionsCard(
                                    product = product,
                                    questions = state.questionsPreview,
                                    onOpenAll = { navigator.navigate(ProductQuestionsDestination(product.id)) },
                                )
                            }
                        }
                        if (state.recommendations.isNotEmpty()) {
                            Spacer(Modifier.height(18.dp))
                            SectionHeader(title = "猜你喜欢", subtitle = "看了又看的热门好物")
                            ProductGrid(
                                products = state.recommendations,
                                columns = 4,
                                onClick = { openLinkProduct(it.id) },
                            )
                        }
                    }
                }
            }
        }
    }

    if (state.showSkuSheet && product != null) {
        SylvieModalSheet(
            title = if (state.skuAction == SkuAction.ADD_CART) "加入购物车" else "选择规格",
            onDismiss = { viewModel.closeSkuSheet() },
            maxHeight = 680.dp,
        ) {
            SkuSheetContent(
                product = product,
                selection = state.selection,
                quantity = state.quantity,
                skuAction = state.skuAction,
                addingCart = state.addingCart,
                subscribingArrival = state.subscribingArrival,
                arrivalSubscribed = state.arrivalSubscribed,
                onSelectOption = viewModel::selectOption,
                onQuantityChange = viewModel::setQuantity,
                onConfirm = viewModel::confirmSheetAction,
                onSubscribe = viewModel::subscribeArrival,
            )
        }
    }

    previewImage?.let { url ->
        ImagePreviewDialog(url = url, onDismiss = { previewImage = null })
    }
}

// ==================== 图库 ====================

@Composable
private fun ProductGallery(
    product: ProductDetailDto,
    onPreview: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val images = remember(product.images, product.mainImage) {
        product.images.filter { it.isNotBlank() }.distinct().ifEmpty {
            listOfNotNull(product.mainImage.takeIf { it.isNotBlank() })
        }
    }
    val scope = rememberCoroutineScope()
    if (images.isEmpty()) {
        Box(
            modifier = modifier.fillMaxWidth().aspectRatio(1f).clip(RoundedCornerShape(14.dp)).background(SylvieColors.surfaceMuted),
            contentAlignment = Alignment.Center,
        ) {
            Icon(SylvieIcons.Package, contentDescription = null, tint = SylvieColors.ink400, modifier = Modifier.size(56.dp))
        }
        return
    }
    val pagerState = rememberPagerState(pageCount = { images.size })

    Column(modifier = modifier) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .aspectRatio(1f)
                .clip(RoundedCornerShape(14.dp))
                .background(SylvieColors.surface),
        ) {
            HorizontalPager(state = pagerState, modifier = Modifier.fillMaxSize()) { page ->
                val url = images[page]
                SylvieImage(
                    url = url,
                    contentDescription = product.name,
                    modifier = Modifier
                        .fillMaxSize()
                        .clickable { onPreview(url) }
                        .pointerHoverIcon(PointerIcon.Hand),
                    contentScale = ContentScale.Fit,
                    backgroundColor = Color.White,
                )
            }
            if (images.size > 1) {
                Box(
                    modifier = Modifier
                        .align(Alignment.BottomEnd)
                        .padding(12.dp)
                        .clip(RoundedCornerShape(999.dp))
                        .background(Color(0x8009090B))
                        .padding(horizontal = 9.dp, vertical = 3.dp),
                ) {
                    Text("${pagerState.currentPage + 1}/${images.size}", color = Color.White, fontSize = 11.sp)
                }
            }
        }
        if (images.size > 1) {
            Spacer(Modifier.height(8.dp))
            Row(
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                images.forEachIndexed { index, url ->
                    val selected = index == pagerState.currentPage
                    Box(
                        modifier = Modifier
                            .size(56.dp)
                            .clip(RoundedCornerShape(8.dp))
                            .background(SylvieColors.surface)
                            .then(
                                if (selected) Modifier.background(SylvieColors.brand50)
                                else Modifier,
                            )
                            .clickable { scope.launch { pagerState.animateScrollToPage(index) } },
                    ) {
                        SylvieImage(
                            url = url,
                            contentDescription = "缩略图 ${index + 1}",
                            modifier = Modifier.fillMaxSize().padding(2.dp),
                            contentScale = ContentScale.Fit,
                            cornerRadius = 7.dp,
                            backgroundColor = Color.White,
                        )
                        if (selected) {
                            Box(
                                modifier = Modifier
                                    .matchParentSize()
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(SylvieColors.brand500.copy(alpha = 0.10f))
                                    .then(Modifier),
                            )
                        }
                    }
                }
            }
        }
    }
}

// ==================== 价格 / 信息 ====================

@Composable
private fun displayPrice(product: ProductDetailDto, selection: SkuSelection): String =
    selection.selectedSku?.effectivePrice ?: product.priceMin

@Composable
private fun displayMarketPrice(product: ProductDetailDto, selection: SkuSelection): String =
    selection.selectedSku?.marketPrice ?: product.marketPrice

private fun productTags(product: ProductDetailDto): List<String> =
    product.tags.ifEmpty {
        buildList {
            if (product.isNew) add("新品")
            if (product.isHot) add("热销")
        }
    }

private fun tagTone(tag: String): TagTone = when {
    tag.contains("新") -> TagTone.Brand
    tag.contains("热") || tag.contains("秒杀") || tag.contains("爆") -> TagTone.Danger
    tag.contains("限时") || tag.contains("活动") -> TagTone.Warning
    tag.contains("包邮") || tag.contains("赠") -> TagTone.Info
    else -> TagTone.Neutral
}

private fun serviceTags(product: ProductDetailDto): List<String> =
    product.serviceTags.filter { it.isNotBlank() }.ifEmpty { listOf("正品保障", "7天无理由退货", "满99包邮") }

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun PriceBlock(product: ProductDetailDto, selection: SkuSelection, modifier: Modifier = Modifier) {
    val price = displayPrice(product, selection)
    val market = displayMarketPrice(product, selection)
    val sku = selection.selectedSku
    Column(modifier = modifier) {
        Row(verticalAlignment = Alignment.Bottom) {
            PriceText(price, size = PriceSize.Large)
            if (sku == null && Money.parseCents(product.priceMax) > Money.parseCents(product.priceMin)) {
                Text("起", fontSize = 12.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(start = 2.dp, bottom = 3.dp))
            }
            if (Money.parseCents(market) > Money.parseCents(price)) {
                Spacer(Modifier.width(8.dp))
                StrikePrice(market, modifier = Modifier.padding(bottom = 3.dp))
            }
        }
        if (Money.parseCents(product.memberPriceMin) > 0L && Money.parseCents(product.memberPriceMin) < Money.parseCents(price)) {
            Text(
                "会员价 ${Money.format(product.memberPriceMin, symbol = true)}",
                fontSize = 11.sp,
                color = SylvieColors.brand600,
                fontWeight = FontWeight.Medium,
                modifier = Modifier.padding(top = 3.dp),
            )
        }
        if (sku?.activityPrice != null && !sku.activityName.isNullOrBlank()) {
            Row(
                modifier = Modifier.padding(top = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                SylvieTag(sku.activityName.orEmpty(), TagTone.Danger, small = true)
                Spacer(Modifier.width(8.dp))
                CountdownText(
                    deadlineIso = sku.activityEndAt,
                    prefix = "距结束 ",
                    expiredText = "活动已结束",
                    color = SylvieColors.danger600,
                )
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ProductInfoCard(
    product: ProductDetailDto,
    selection: SkuSelection,
    onOpenSku: () -> Unit,
    modifier: Modifier = Modifier,
) {
    SylvieCard(modifier = modifier.fillMaxWidth()) {
        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            PriceBlock(product, selection)
            Spacer(Modifier.height(10.dp))
            Text(product.name, fontSize = 18.sp, lineHeight = 25.sp, fontWeight = FontWeight.Bold, color = SylvieColors.text)
            if (product.subtitle.isNotBlank()) {
                Text(product.subtitle, fontSize = 13.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 5.dp))
            }
            val tags = productTags(product)
            if (tags.isNotEmpty()) {
                Spacer(Modifier.height(8.dp))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    tags.take(4).forEach { tag -> SylvieTag(tag, tagTone(tag)) }
                }
            }
            Spacer(Modifier.height(10.dp))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                serviceTags(product).take(4).forEach { tag ->
                    Text("✓ $tag", fontSize = 11.sp, color = SylvieColors.textSecondary)
                }
            }
            Spacer(Modifier.height(10.dp))
            SylvieDivider()
            Spacer(Modifier.height(8.dp))
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(8.dp))
                    .clickable(onClick = onOpenSku)
                    .pointerHoverIcon(PointerIcon.Hand)
                    .padding(vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("已选", fontSize = 13.sp, color = SylvieColors.textMuted)
                Spacer(Modifier.width(10.dp))
                val selectedText = selection.selectedText()
                val summary = if (selectedText.isNotBlank()) {
                    "$selectedText × ${selection.selectedSku?.let { "1" } ?: "1"}"
                } else if (product.specs.isEmpty()) "默认规格" else "请选择：${selection.missingDimensions.joinToString("、")}"
                Text(
                    if (selectedText.isNotBlank()) selectedText else summary,
                    fontSize = 13.sp,
                    color = if (selectedText.isNotBlank()) SylvieColors.text else SylvieColors.textMuted,
                    modifier = Modifier.weight(1f),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text("选择规格", fontSize = 12.sp, color = SylvieColors.brand600, fontWeight = FontWeight.Medium)
                Icon(SylvieIcons.ChevronRight, contentDescription = null, tint = SylvieColors.brand600, modifier = Modifier.size(16.dp))
            }
            if (product.soldOut) {
                Text("该商品暂时售罄，可选择规格订阅到货提醒", fontSize = 11.sp, color = SylvieColors.warning600, modifier = Modifier.padding(top = 2.dp))
            }
        }
    }
}

// ==================== 桌面购买面板 ====================

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ProductDesktopPanel(
    product: ProductDetailDto,
    selection: SkuSelection,
    quantity: Int,
    favorite: Boolean,
    favoriteBusy: Boolean,
    addingCart: Boolean,
    subscribingArrival: Boolean,
    arrivalSubscribed: Boolean,
    hasSellableSku: Boolean,
    onSelectOption: (String, String) -> Unit,
    onQuantityChange: (Int) -> Unit,
    onFavorite: () -> Unit,
    onAddCart: () -> Unit,
    onBuyNow: () -> Unit,
    onSubscribe: () -> Unit,
    modifier: Modifier = Modifier,
) {
    SylvieCard(modifier = modifier) {
        Column(modifier = Modifier.fillMaxWidth().padding(20.dp)) {
            PriceBlock(product, selection)
            Spacer(Modifier.height(10.dp))
            Text(product.name, fontSize = 22.sp, lineHeight = 30.sp, fontWeight = FontWeight.Bold, color = SylvieColors.text)
            if (product.subtitle.isNotBlank()) {
                Text(product.subtitle, fontSize = 14.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 6.dp))
            }
            val tags = productTags(product)
            if (tags.isNotEmpty()) {
                Spacer(Modifier.height(10.dp))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    tags.take(5).forEach { tag -> SylvieTag(tag, tagTone(tag)) }
                }
            }
            Spacer(Modifier.height(10.dp))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                serviceTags(product).take(5).forEach { tag -> Text("✓ $tag", fontSize = 12.sp, color = SylvieColors.textSecondary) }
            }
            Spacer(Modifier.height(14.dp))
            SylvieDivider()
            Spacer(Modifier.height(14.dp))

            if (product.specs.isNotEmpty()) {
                SkuOptionChips(product = product, selection = selection, onSelect = onSelectOption)
                Spacer(Modifier.height(14.dp))
            }

            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("购买数量", fontSize = 13.sp, fontWeight = FontWeight.Medium, color = SylvieColors.textSecondary)
                Spacer(Modifier.width(12.dp))
                QuantityStepper(
                    value = quantity,
                    onValueChange = onQuantityChange,
                    min = 1,
                    max = selection.maxQuantity,
                    enabled = selection.selectedSku == null || !selection.soldOut,
                )
                Spacer(Modifier.width(12.dp))
                Column {
                    Text(
                        SkuSelector.stockText(selection.selectedSku),
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Medium,
                        color = when {
                            selection.selectedSku == null -> SylvieColors.textMuted
                            selection.soldOut -> SylvieColors.danger600
                            (selection.selectedSku?.stockAvailable ?: 99) <= 10 -> SylvieColors.warning600
                            else -> SylvieColors.success600
                        },
                    )
                    SkuSelector.limitHint(selection.selectedSku)?.let { hint ->
                        Text(hint, fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 2.dp))
                    }
                }
                Spacer(Modifier.weight(1f))
                if (selection.selectedText().isNotBlank()) {
                    Text(
                        "已选：${selection.selectedText()}",
                        fontSize = 12.sp,
                        color = SylvieColors.textSecondary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.widthIn(max = 220.dp),
                    )
                }
            }

            Spacer(Modifier.height(16.dp))
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                SylvieButton(
                    text = if (favorite) "已收藏" else "收藏",
                    onClick = onFavorite,
                    enabled = !favoriteBusy,
                    variant = SylvieButtonVariant.Outline,
                    size = SylvieButtonSize.Large,
                    leadingIcon = if (favorite) Icons.Default.Favorite else Icons.Default.FavoriteBorder,
                )
                when {
                    product.status != 1 -> SylvieButton(
                        text = "商品已下架",
                        onClick = {},
                        enabled = false,
                        size = SylvieButtonSize.Large,
                        modifier = Modifier.weight(1f),
                    )
                    !hasSellableSku -> SylvieButton(
                        text = if (arrivalSubscribed) "已订阅到货提醒" else "到货提醒",
                        onClick = onSubscribe,
                        enabled = !subscribingArrival && !arrivalSubscribed,
                        loading = subscribingArrival,
                        size = SylvieButtonSize.Large,
                        modifier = Modifier.weight(1f),
                    )
                    else -> {
                        SylvieButton(
                            text = "加入购物车",
                            onClick = onAddCart,
                            enabled = !addingCart,
                            loading = addingCart,
                            variant = SylvieButtonVariant.Soft,
                            size = SylvieButtonSize.Large,
                            modifier = Modifier.weight(1f),
                        )
                        SylvieButton(
                            text = "立即购买",
                            onClick = onBuyNow,
                            size = SylvieButtonSize.Large,
                            modifier = Modifier.weight(1f),
                        )
                    }
                }
            }
            if (!hasSellableSku && product.status == 1) {
                Text(
                    if (arrivalSubscribed) "已订阅到货提醒，到货后将通过站内信通知你" else "选择规格后点击到货提醒，到货后将通过站内信通知你",
                    fontSize = 11.sp,
                    color = if (arrivalSubscribed) SylvieColors.success600 else SylvieColors.textMuted,
                    modifier = Modifier.padding(top = 8.dp),
                )
            }
            Spacer(Modifier.height(12.dp))
            Text("支持微信 / 支付宝 · 满 99 包邮 · 7 天无理由退货", fontSize = 11.sp, color = SylvieColors.textMuted)
        }
    }
}

// ==================== SKU 选择 ====================

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SkuOptionChips(
    product: ProductDetailDto,
    selection: SkuSelection,
    onSelect: (String, String) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        product.specs.forEach { dim ->
            val options = selection.options[dim.name].orEmpty()
            Column(verticalArrangement = Arrangement.spacedBy(7.dp)) {
                Text(dim.name, fontSize = 12.sp, fontWeight = FontWeight.Medium, color = SylvieColors.textSecondary)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    options.forEach { option ->
                        SkuOptionChip(option = option, onClick = { onSelect(dim.name, option.value) })
                    }
                }
            }
        }
    }
}

@Composable
private fun SkuOptionChip(option: SkuOptionState, onClick: () -> Unit) {
    val background = when {
        option.selected -> SylvieColors.brand50
        option.selectable -> SylvieColors.surface
        else -> SylvieColors.ink50
    }
    val foreground = when {
        option.selected -> SylvieColors.brand700
        option.selectable -> SylvieColors.text
        else -> SylvieColors.ink400
    }
    val border = when {
        option.selected -> SylvieColors.brand500
        option.selectable -> SylvieColors.borderStrong
        else -> SylvieColors.border
    }
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(8.dp),
        color = background,
        contentColor = foreground,
        border = BorderStroke(1.dp, border),
        modifier = Modifier.pointerHoverIcon(PointerIcon.Hand),
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = option.value,
                fontSize = 13.sp,
                fontWeight = if (option.selected) FontWeight.SemiBold else FontWeight.Normal,
                color = foreground,
            )
            if (option.soldOut && !option.selectable) {
                Spacer(Modifier.width(4.dp))
                Text("缺货", fontSize = 10.sp, color = SylvieColors.ink400)
            }
        }
    }
}

@Composable
private fun SkuSheetContent(
    product: ProductDetailDto,
    selection: SkuSelection,
    quantity: Int,
    skuAction: SkuAction,
    addingCart: Boolean,
    subscribingArrival: Boolean,
    arrivalSubscribed: Boolean,
    onSelectOption: (String, String) -> Unit,
    onQuantityChange: (Int) -> Unit,
    onConfirm: () -> Unit,
    onSubscribe: () -> Unit,
) {
    val sku: SkuDto? = selection.selectedSku
    Column(
        modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Row(verticalAlignment = Alignment.Top) {
            SylvieImage(
                url = sku?.imageUrl?.takeIf { it.isNotBlank() } ?: product.mainImage,
                contentDescription = product.name,
                modifier = Modifier.size(88.dp).clip(RoundedCornerShape(10.dp)),
                cornerRadius = 10.dp,
                contentScale = ContentScale.Crop,
            )
            Spacer(Modifier.width(12.dp))
            Column(modifier = Modifier.weight(1f)) {
                PriceBlock(product, selection)
                Spacer(Modifier.height(4.dp))
                if (sku == null) {
                    Text(
                        "请选择：${selection.missingDimensions.joinToString("、")}",
                        fontSize = 12.sp,
                        color = SylvieColors.textSecondary,
                    )
                } else {
                    Text(
                        SkuSelector.stockText(sku),
                        fontSize = 12.sp,
                        color = when {
                            selection.soldOut -> SylvieColors.danger600
                            sku.stockAvailable <= 10 -> SylvieColors.warning600
                            else -> SylvieColors.success600
                        },
                    )
                    SkuSelector.limitHint(sku)?.let { hint ->
                        Text(hint, fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 2.dp))
                    }
                    Text(
                        "已选：${selection.selectedText()} × $quantity",
                        fontSize = 12.sp,
                        color = SylvieColors.textSecondary,
                        modifier = Modifier.padding(top = 3.dp),
                    )
                }
            }
        }

        if (product.specs.isNotEmpty()) {
            SkuOptionChips(product = product, selection = selection, onSelect = onSelectOption)
        }

        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("购买数量", fontSize = 13.sp, fontWeight = FontWeight.Medium, color = SylvieColors.textSecondary)
            Spacer(Modifier.weight(1f))
            QuantityStepper(
                value = quantity,
                onValueChange = onQuantityChange,
                min = 1,
                max = selection.maxQuantity,
                enabled = sku == null || !selection.soldOut,
            )
        }

        val soldOut = sku != null && selection.soldOut
        when {
            sku == null -> SylvieButton(
                text = if (selection.missingDimensions.isNotEmpty()) "请选择${selection.missingDimensions.joinToString("、")}" else "请选择规格",
                onClick = {},
                enabled = false,
                size = SylvieButtonSize.Large,
                modifier = Modifier.fillMaxWidth(),
            )
            soldOut -> SylvieButton(
                text = if (arrivalSubscribed) "已订阅到货提醒" else "到货提醒",
                onClick = onSubscribe,
                enabled = !subscribingArrival && !arrivalSubscribed,
                loading = subscribingArrival,
                size = SylvieButtonSize.Large,
                modifier = Modifier.fillMaxWidth(),
            )
            skuAction == SkuAction.ADD_CART -> SylvieButton(
                text = "加入购物车",
                onClick = onConfirm,
                enabled = !addingCart,
                loading = addingCart,
                size = SylvieButtonSize.Large,
                modifier = Modifier.fillMaxWidth(),
            )
            else -> SylvieButton(
                text = "立即购买",
                onClick = onConfirm,
                size = SylvieButtonSize.Large,
                modifier = Modifier.fillMaxWidth(),
            )
        }
        if (soldOut && arrivalSubscribed) {
            Text("已订阅到货提醒，到货后将通过站内信通知你", fontSize = 11.sp, color = SylvieColors.success600)
        }
    }
}

// ==================== 底部购买栏（移动端） ====================

@Composable
private fun ProductBottomBar(
    product: ProductDetailDto,
    cartCount: Int,
    favorite: Boolean,
    favoriteBusy: Boolean,
    onHome: () -> Unit,
    onCart: () -> Unit,
    onFavorite: () -> Unit,
    onAction: (SkuAction) -> Unit,
) {
    val hasSellableSku = product.skus.any { SkuSelector.isSellable(it) }
    ReportScreenFooter(72.dp)
    Surface(color = SylvieColors.surface, shadowElevation = 10.dp, modifier = Modifier.fillMaxWidth()) {
        Column {
            SylvieDivider()
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 6.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    SylvieIconButton(icon = Icons.Default.Home, contentDescription = "首页", onClick = onHome, size = 36.dp, tint = SylvieColors.ink700)
                    Text("首页", fontSize = 10.sp, color = SylvieColors.textMuted)
                }
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    SylvieIconButton(
                        icon = Icons.Default.ShoppingCart,
                        contentDescription = "购物车",
                        onClick = onCart,
                        size = 36.dp,
                        tint = SylvieColors.ink700,
                        badgeCount = cartCount,
                    )
                    Text("购物车", fontSize = 10.sp, color = SylvieColors.textMuted)
                }
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    SylvieIconButton(
                        icon = if (favorite) Icons.Default.Favorite else Icons.Default.FavoriteBorder,
                        contentDescription = if (favorite) "取消收藏" else "收藏",
                        onClick = onFavorite,
                        size = 36.dp,
                        tint = if (favorite) SylvieColors.brand500 else SylvieColors.ink700,
                        enabled = !favoriteBusy,
                    )
                    Text(if (favorite) "已收藏" else "收藏", fontSize = 10.sp, color = if (favorite) SylvieColors.brand600 else SylvieColors.textMuted)
                }
                Spacer(Modifier.width(4.dp))
                when {
                    product.status != 1 -> SylvieButton(
                        text = "商品已下架",
                        onClick = {},
                        enabled = false,
                        size = SylvieButtonSize.Medium,
                        modifier = Modifier.weight(1f),
                    )
                    !hasSellableSku -> SylvieButton(
                        text = "到货提醒",
                        onClick = { onAction(SkuAction.BUY_NOW) },
                        size = SylvieButtonSize.Medium,
                        modifier = Modifier.weight(1f),
                    )
                    else -> {
                        SylvieButton(
                            text = "加入购物车",
                            onClick = { onAction(SkuAction.ADD_CART) },
                            variant = SylvieButtonVariant.Soft,
                            size = SylvieButtonSize.Medium,
                            contentPadding = PaddingValues(horizontal = 8.dp),
                            modifier = Modifier.weight(1f),
                        )
                        SylvieButton(
                            text = "立即购买",
                            onClick = { onAction(SkuAction.BUY_NOW) },
                            size = SylvieButtonSize.Medium,
                            contentPadding = PaddingValues(horizontal = 8.dp),
                            modifier = Modifier.weight(1f),
                        )
                    }
                }
            }
        }
    }
}

// ==================== 评价摘要 / 参数 / 详情 / 问答 ====================

@Composable
private fun ReviewSummaryCard(
    product: ProductDetailDto,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val summary = product.reviewSummary
    SylvieCard(modifier = modifier.fillMaxWidth(), onClick = onClick) {
        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("商品评价", fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
                Spacer(Modifier.weight(1f))
                Text("查看全部", fontSize = 12.sp, color = SylvieColors.textMuted)
                Icon(SylvieIcons.ChevronRight, contentDescription = null, tint = SylvieColors.ink400, modifier = Modifier.size(16.dp))
            }
            Spacer(Modifier.height(6.dp))
            if (summary.reviewCount == 0) {
                Text("暂无评价，快来抢首评", fontSize = 12.sp, color = SylvieColors.textMuted)
            } else {
                // 第二行单独展示好评率、评价数与有图标签，窄屏（360dp）也不会把“有图”角标挤掉
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("好评率 ", fontSize = 12.sp, color = SylvieColors.textMuted)
                    Text(formatGoodRate(summary.goodRate), fontSize = 14.sp, fontWeight = FontWeight.Bold, color = SylvieColors.brand600)
                    Spacer(Modifier.width(10.dp))
                    Text(
                        "共 ${summary.reviewCount} 条",
                        fontSize = 12.sp,
                        color = SylvieColors.textMuted,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f, fill = false),
                    )
                    if (summary.withImageCount > 0) {
                        Spacer(Modifier.width(8.dp))
                        SylvieTag("有图 ${summary.withImageCount}", TagTone.Info, small = true)
                    }
                }
            }
        }
    }
}

@Composable
private fun ProductAttributesCard(product: ProductDetailDto, modifier: Modifier = Modifier) {
    SylvieCard(modifier = modifier.fillMaxWidth()) {
        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            Text("规格参数", fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
            Spacer(Modifier.height(8.dp))
            AttributeRow("商品编号", product.productNo.ifBlank { "--" })
            if (product.brandName.isNotBlank()) AttributeRow("品牌", product.brandName)
            if (product.categoryName.isNotBlank()) AttributeRow("类目", product.categoryName)
            product.attributes.forEach { attr ->
                AttributeRow(attr.name, attr.value)
            }
            val packaging = product.attributes.filter { it.name.contains("包装") }
            if (packaging.isNotEmpty()) {
                Spacer(Modifier.height(4.dp))
                Text("包装清单", fontSize = 12.sp, color = SylvieColors.textMuted)
                Spacer(Modifier.height(4.dp))
                Text(
                    packaging.joinToString("；") { it.value.replace(Regex("""[、,，\n]+"""), "、") },
                    fontSize = 13.sp,
                    lineHeight = 20.sp,
                    color = SylvieColors.textSecondary,
                )
            }
        }
    }
}

@Composable
private fun AttributeRow(name: String, value: String) {
    Row(modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
        Text(name, fontSize = 12.sp, color = SylvieColors.textMuted, modifier = Modifier.width(84.dp))
        Text(value, fontSize = 12.sp, color = SylvieColors.textSecondary, modifier = Modifier.weight(1f), lineHeight = 18.sp)
    }
}

@Composable
private fun ProductDetailHtmlCard(product: ProductDetailDto, modifier: Modifier = Modifier) {
    SylvieCard(modifier = modifier.fillMaxWidth()) {
        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            Text("图文详情", fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text)
            Spacer(Modifier.height(10.dp))
            val hasHtml = product.detailHtml.isNotBlank()
            val detailImages = product.detailImages.filter { it.isNotBlank() }.distinct()
            if (!hasHtml && detailImages.isEmpty()) {
                Text("暂无图文详情", fontSize = 13.sp, color = SylvieColors.textMuted)
            } else {
                if (hasHtml) {
                    HtmlContent(html = product.detailHtml)
                }
                detailImages.forEachIndexed { index, image ->
                    if (index > 0 || hasHtml) Spacer(Modifier.height(10.dp))
                    SylvieImage(
                        url = image,
                        contentDescription = "商品详情图",
                        modifier = Modifier.fillMaxWidth().aspectRatio(16f / 10f),
                        contentScale = ContentScale.Fit,
                        cornerRadius = 10.dp,
                    )
                }
            }
        }
    }
}

@Composable
private fun ProductQuestionsCard(
    product: ProductDetailDto,
    questions: List<QuestionDto>,
    onOpenAll: () -> Unit,
    modifier: Modifier = Modifier,
) {
    SylvieCard(modifier = modifier.fillMaxWidth()) {
        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            SectionHeader(
                title = "商品问答",
                actionText = "查看全部",
                onAction = onOpenAll,
                modifier = Modifier.padding(top = 0.dp),
            )
            if (questions.isEmpty()) {
                Text("暂无问答，快来提出第一个问题吧", fontSize = 13.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(vertical = 6.dp))
            } else {
                questions.take(2).forEachIndexed { index, question ->
                    Row(modifier = Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.Top) {
                        SylvieTag("问", TagTone.Brand, small = true)
                        Spacer(Modifier.width(8.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(question.content, fontSize = 13.sp, lineHeight = 19.sp, color = SylvieColors.text, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            val answer = question.answers.firstOrNull()
                            if (answer != null) {
                                Spacer(Modifier.height(5.dp))
                                Row(verticalAlignment = Alignment.Top) {
                                    SylvieTag("答", if (answer.isMerchant) TagTone.Danger else TagTone.Neutral, small = true)
                                    Spacer(Modifier.width(6.dp))
                                    Text(
                                        answer.content,
                                        fontSize = 12.sp,
                                        lineHeight = 18.sp,
                                        color = SylvieColors.textSecondary,
                                        maxLines = 2,
                                        overflow = TextOverflow.Ellipsis,
                                        modifier = Modifier.weight(1f),
                                    )
                                    if (answer.isMerchant) {
                                        Spacer(Modifier.width(4.dp))
                                        SylvieTag("商家", TagTone.Danger, small = true)
                                    }
                                }
                            } else {
                                Text("暂无回答", fontSize = 11.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 4.dp))
                            }
                        }
                    }
                    if (index != questions.take(2).lastIndex) SylvieDivider()
                }
            }
        }
    }
}
