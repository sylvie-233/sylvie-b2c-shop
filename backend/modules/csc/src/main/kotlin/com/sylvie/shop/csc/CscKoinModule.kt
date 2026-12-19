package com.sylvie.shop.csc

import com.sylvie.shop.csc.application.CscAdminService
import com.sylvie.shop.csc.application.CscPortalService
import com.sylvie.shop.csc.application.CscSlaJob
import com.sylvie.shop.csc.web.AdminCscApiModule
import com.sylvie.shop.csc.web.PortalCscApiModule
import com.sylvie.shop.platform.common.BizNoGenerator
import com.sylvie.shop.platform.common.DefaultSettingProvider
import com.sylvie.shop.platform.common.SettingProvider
import com.sylvie.shop.platform.jobs.ScheduledJob
import com.sylvie.shop.platform.web.ApiModule
import com.sylvie.shop.system.api.AdminDirectory
import com.sylvie.shop.system.api.NotificationService
import org.koin.core.qualifier.named
import org.koin.dsl.module

val cscKoinModule = module {
    single {
        CscPortalService(
            memberQuery = get(),
            bizNoGenerator = get<BizNoGenerator>(),
            settingProvider = getOrNull<SettingProvider>() ?: DefaultSettingProvider,
        )
    }
    single {
        CscAdminService(
            memberQuery = get(),
            notificationService = get<NotificationService>(),
            adminDirectory = get<AdminDirectory>(),
            settingProvider = getOrNull<SettingProvider>() ?: DefaultSettingProvider,
        )
    }
    single { CscSlaJob(getOrNull<SettingProvider>() ?: DefaultSettingProvider) }
    single<ScheduledJob>(named("csc-scheduledjob-1")) { get<CscSlaJob>() }

    single<ApiModule>(named("csc-apimodule-1")) { PortalCscApiModule(get(), get()) }
    single<ApiModule>(named("csc-apimodule-2")) { AdminCscApiModule(get(), get()) }
}
