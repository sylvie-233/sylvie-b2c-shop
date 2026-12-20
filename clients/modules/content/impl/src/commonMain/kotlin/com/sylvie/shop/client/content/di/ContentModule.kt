package com.sylvie.shop.client.content.di

import com.sylvie.shop.client.content.data.ContentRepository
import com.sylvie.shop.client.content.ui.AnnouncementDetailViewModel
import com.sylvie.shop.client.content.ui.AnnouncementsViewModel
import com.sylvie.shop.client.content.ui.ArticleDetailViewModel
import com.sylvie.shop.client.content.ui.HelpViewModel
import com.sylvie.shop.client.content.ui.ServiceViewModel
import com.sylvie.shop.client.content.ui.TicketDetailViewModel
import com.sylvie.shop.client.content.ui.TopicViewModel
import org.koin.core.module.dsl.viewModel
import org.koin.core.module.dsl.viewModelOf
import org.koin.dsl.module

fun contentModule() = module {
    single { ContentRepository(apiClient = get()) }

    viewModelOf(::AnnouncementsViewModel)
    viewModel { params ->
        AnnouncementDetailViewModel(announcementId = params.get(), repository = get())
    }
    viewModelOf(::HelpViewModel)
    viewModel { params ->
        ArticleDetailViewModel(articleId = params.get(), repository = get())
    }
    viewModel { params ->
        TopicViewModel(code = params.get(), repository = get())
    }
    viewModel { params ->
        ServiceViewModel(
            initialOrderNo = params.get<String>().takeIf { it.isNotBlank() },
            repository = get(),
            sessionManager = get(),
            uploader = get(),
        )
    }
    viewModel { params ->
        TicketDetailViewModel(ticketNo = params.get(), repository = get())
    }
}
