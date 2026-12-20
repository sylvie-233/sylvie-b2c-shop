package com.sylvie.shop.client.catalog.api

/**
 * 商品域对外契约预留包。
 * 当前目录/搜索/详情/评价问答页面均通过 platform:navigation 跳转，加购依赖 cart-api 的 CartFacade；
 * 暂无其它业务模块需要依赖的端口。如需跨模块商品查询，在此声明 Port 并登记 module-rules.txt。
 */
object CatalogContracts {
    const val MODULE_NAME = "catalog"
}
