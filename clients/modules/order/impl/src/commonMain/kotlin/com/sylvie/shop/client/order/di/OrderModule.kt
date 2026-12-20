package com.sylvie.shop.client.order.di

import com.sylvie.shop.client.order.api.OrderCountsProvider
import com.sylvie.shop.client.order.data.OrderRepository
import com.sylvie.shop.client.order.ui.AfterSaleApplyArgs
import com.sylvie.shop.client.order.ui.AfterSaleApplyViewModel
import com.sylvie.shop.client.order.ui.AfterSaleDetailViewModel
import com.sylvie.shop.client.order.ui.AfterSaleListArgs
import com.sylvie.shop.client.order.ui.AfterSaleListViewModel
import com.sylvie.shop.client.order.ui.OrderDetailViewModel
import com.sylvie.shop.client.order.ui.OrderListArgs
import com.sylvie.shop.client.order.ui.OrderListViewModel
import com.sylvie.shop.client.order.ui.ReviewCreateArgs
import com.sylvie.shop.client.order.ui.ReviewCreateViewModel
import org.koin.core.module.dsl.viewModel
import org.koin.dsl.bind
import org.koin.dsl.module

fun orderModule() = module {
    single { OrderRepository(apiClient = get(), cartFacade = get()) } bind OrderCountsProvider::class

    viewModel { params ->
        val args: OrderListArgs = params.get()
        OrderListViewModel(initialStatus = args.initialStatus, repository = get())
    }
    viewModel { params ->
        OrderDetailViewModel(orderNo = params.get(), repository = get())
    }
    viewModel { params ->
        val args: AfterSaleListArgs = params.get()
        AfterSaleListViewModel(initialStatus = args.initialStatus, repository = get())
    }
    viewModel { params ->
        AfterSaleDetailViewModel(afterSaleNo = params.get(), repository = get())
    }
    viewModel { params ->
        val args: AfterSaleApplyArgs = params.get()
        AfterSaleApplyViewModel(
            orderNo = args.orderNo,
            initialItemId = args.orderItemId,
            repository = get(),
            uploader = get(),
        )
    }
    viewModel { params ->
        val args: ReviewCreateArgs = params.get()
        ReviewCreateViewModel(
            orderNo = args.orderNo,
            initialItemId = args.orderItemId,
            repository = get(),
            uploader = get(),
        )
    }
}
