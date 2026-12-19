package com.sylvie.shop.member

import com.sylvie.shop.member.api.MemberQuery
import com.sylvie.shop.member.api.MemberTagRulePort
import com.sylvie.shop.member.application.MemberTagService
import com.sylvie.shop.member.application.CancelCooldownJob
import com.sylvie.shop.member.application.MemberAddressService
import com.sylvie.shop.member.application.MemberAdminService
import com.sylvie.shop.member.application.MemberProfileService
import com.sylvie.shop.member.application.MemberQueryImpl
import com.sylvie.shop.member.web.AdminMemberApiModule
import com.sylvie.shop.member.web.PortalAuthApiModule
import com.sylvie.shop.member.web.PortalMemberApiModule
import com.sylvie.shop.platform.cache.CacheClient
import com.sylvie.shop.platform.common.BizNoGenerator
import com.sylvie.shop.platform.common.DefaultSettingProvider
import com.sylvie.shop.platform.common.SettingProvider
import com.sylvie.shop.platform.jobs.ScheduledJob
import com.sylvie.shop.platform.security.PasswordHasher
import com.sylvie.shop.platform.security.TokenService
import com.sylvie.shop.platform.support.SmsSender
import com.sylvie.shop.platform.web.ApiModule
import org.koin.core.Koin
import org.koin.core.qualifier.named
import org.koin.dsl.module

val memberKoinModule = module {
    single { MemberQueryImpl(getOrNull<MemberTagRulePort>()) }
    single<MemberQuery> { get<MemberQueryImpl>() }
    single { MemberTagService(getOrNull<MemberTagRulePort>()) }

    single {
        MemberAuthService(
            passwordHasher = get<PasswordHasher>(),
            tokenService = get<TokenService>(),
            cache = get<CacheClient>(),
            smsSender = get<SmsSender>(),
            settingProvider = getOrNull<SettingProvider>() ?: DefaultSettingProvider,
        )
    }
    single {
        MemberProfileService(
            passwordHasher = get<PasswordHasher>(),
            tokenService = get<TokenService>(),
            cache = get<CacheClient>(),
        )
    }
    single { MemberAddressService() }
    single {
        MemberAdminService(
            tokenService = get<TokenService>(),
            bizNoGenerator = getOrNull<BizNoGenerator>(),
            tagService = get<MemberTagService>(),
        )
    }

    single { CancelCooldownJob() }
    single<ScheduledJob>(named("member-scheduledjob-1")) { get<CancelCooldownJob>() }

    single<ApiModule>(named("member-apimodule-2")) { PortalAuthApiModule(get()) }
    single<ApiModule>(named("member-apimodule-3")) { PortalMemberApiModule(get(), get()) }
    single<ApiModule>(named("member-apimodule-4")) { AdminMemberApiModule(get(), get()) }
}

// 启动引导入口：app 可通过 Koin 扩展或 get<MemberAuthService>().bootstrapDemoMember() 调用
fun Koin.bootstrapDemoMember(): Boolean = get<MemberAuthService>().bootstrapDemoMember()
