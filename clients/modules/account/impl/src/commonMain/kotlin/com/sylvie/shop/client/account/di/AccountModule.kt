package com.sylvie.shop.client.account.di

import com.sylvie.shop.client.account.data.AccountRepository
import com.sylvie.shop.client.account.ui.AddressEditArgs
import com.sylvie.shop.client.account.ui.AddressEditViewModel
import com.sylvie.shop.client.account.ui.AddressListViewModel
import com.sylvie.shop.client.account.ui.AuthViewModel
import com.sylvie.shop.client.account.ui.FavoritesViewModel
import com.sylvie.shop.client.account.ui.FootprintsViewModel
import com.sylvie.shop.client.account.ui.MessagesViewModel
import com.sylvie.shop.client.account.ui.MineViewModel
import com.sylvie.shop.client.account.ui.MyCouponsViewModel
import com.sylvie.shop.client.account.ui.PointsViewModel
import com.sylvie.shop.client.account.ui.ProfileViewModel
import com.sylvie.shop.client.account.ui.SecurityViewModel
import org.koin.core.module.dsl.viewModel
import org.koin.core.module.dsl.viewModelOf
import org.koin.dsl.module

fun accountModule() = module {
    single {
        AccountRepository(
            apiClient = get(),
            sessionManager = get(),
            orderCountsProvider = get(),
        )
    }

    viewModelOf(::AuthViewModel)
    viewModelOf(::MineViewModel)
    viewModelOf(::ProfileViewModel)
    viewModelOf(::AddressListViewModel)
    viewModel { params ->
        val args: AddressEditArgs = params.get()
        AddressEditViewModel(addressId = args.addressId, repository = get())
    }
    viewModelOf(::PointsViewModel)
    viewModelOf(::FavoritesViewModel)
    viewModelOf(::FootprintsViewModel)
    viewModelOf(::MessagesViewModel)
    viewModelOf(::SecurityViewModel)
    viewModelOf(::MyCouponsViewModel)
}
