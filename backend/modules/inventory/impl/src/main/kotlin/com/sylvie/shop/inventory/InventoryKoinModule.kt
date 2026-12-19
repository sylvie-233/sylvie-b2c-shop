package com.sylvie.shop.inventory

import com.sylvie.shop.inventory.api.InventoryCommand
import com.sylvie.shop.inventory.api.InventoryQuery
import com.sylvie.shop.inventory.application.InventoryAdminService
import com.sylvie.shop.inventory.application.InventoryCore
import com.sylvie.shop.inventory.application.InventoryStockQueryAdapter
import com.sylvie.shop.inventory.jobs.InventoryReconcileJob
import com.sylvie.shop.inventory.jobs.ReleaseExpiredReservationsJob
import com.sylvie.shop.inventory.web.AdminInventoryApiModule
import com.sylvie.shop.platform.cache.CacheClient
import com.sylvie.shop.platform.common.BizNoGenerator
import com.sylvie.shop.platform.jobs.ScheduledJob
import com.sylvie.shop.platform.web.ApiModule
import com.sylvie.shop.product.api.ArrivalNotifyPort
import com.sylvie.shop.product.api.ProductQuery
import com.sylvie.shop.product.api.spi.SkuStockPort
import org.koin.core.qualifier.named
import org.koin.dsl.module

/**
 * inventory 模块 Koin 装配。
 * 基础单例 CacheClient / BizNoGenerator / ProductQuery 由 app 统一提供，本模块不重复定义。
 */
val inventoryKoinModule = module {
    single { InventoryCore(get<CacheClient>(), get<ArrivalNotifyPort>()) }
    single<InventoryCommand> { get<InventoryCore>() }
    single<InventoryQuery> { get<InventoryCore>() }
    single<SkuStockPort> { InventoryStockQueryAdapter(get<CacheClient>()) }

    single { InventoryAdminService(get<InventoryCore>(), get<ProductQuery>(), get<BizNoGenerator>()) }

    single<ApiModule>(named("inventory-apimodule-1")) { AdminInventoryApiModule(get<InventoryAdminService>()) }

    single<ScheduledJob>(named("inventory-scheduledjob-2")) { ReleaseExpiredReservationsJob(get<InventoryCore>()) }
    single<ScheduledJob>(named("inventory-scheduledjob-3")) { InventoryReconcileJob(get<InventoryCore>()) }
}
