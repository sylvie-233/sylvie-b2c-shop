package com.sylvie.shop.client.catalog.di

import com.sylvie.shop.client.catalog.data.CatalogRepository
import com.sylvie.shop.client.catalog.ui.CategoryViewModel
import com.sylvie.shop.client.catalog.ui.HomeViewModel
import com.sylvie.shop.client.catalog.ui.ProductDetailViewModel
import com.sylvie.shop.client.catalog.ui.ProductListArgs
import com.sylvie.shop.client.catalog.ui.ProductListViewModel
import com.sylvie.shop.client.catalog.ui.QuestionsViewModel
import com.sylvie.shop.client.catalog.ui.ReviewsViewModel
import com.sylvie.shop.client.catalog.ui.SearchArgs
import com.sylvie.shop.client.catalog.ui.SearchViewModel
import org.koin.core.module.dsl.viewModel
import org.koin.core.module.dsl.viewModelOf
import org.koin.dsl.module

fun catalogModule() = module {
    single {
        CatalogRepository(
            apiClient = get(),
            sessionManager = get(),
        )
    }

    viewModelOf(::HomeViewModel)
    viewModelOf(::CategoryViewModel)
    viewModel { params ->
        val args: SearchArgs = params.get()
        SearchViewModel(
            initialKeyword = args.initialKeyword,
            repository = get(),
            preferences = get(),
        )
    }
    viewModel { params ->
        val args: ProductListArgs = params.get()
        ProductListViewModel(
            keyword = args.keyword,
            categoryId = args.categoryId,
            brandId = args.brandId,
            title = args.title,
            initialSort = args.sort,
            repository = get(),
        )
    }
    viewModel { params ->
        ProductDetailViewModel(
            productId = params.get(),
            repository = get(),
            sessionManager = get(),
            cartFacade = get(),
        )
    }
    viewModel { params ->
        ReviewsViewModel(
            productId = params.get(),
            repository = get(),
            sessionManager = get(),
            uploader = get(),
        )
    }
    viewModel { params ->
        QuestionsViewModel(
            productId = params.get(),
            repository = get(),
            sessionManager = get(),
        )
    }
}
