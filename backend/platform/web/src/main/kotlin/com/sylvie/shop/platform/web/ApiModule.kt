package com.sylvie.shop.platform.web

import io.ktor.server.routing.Route

/**
 * 路由自注册契约：每个模块提供 Portal / Admin 的 ApiModule 实现，
 * app 通过 Koin `getAll<ApiModule>()` 收集并挂载到各自 basePath，新增模块不改 app。
 */
interface ApiModule {
    val basePath: String
    fun Route.register()
}
