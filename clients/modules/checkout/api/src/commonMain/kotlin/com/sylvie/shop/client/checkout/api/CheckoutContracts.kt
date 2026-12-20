package com.sylvie.shop.client.checkout.api

/**
 * 结算域对外契约预留包。
 * 当前结算/收银台由 apps:shell 接入；跨模块仅消费 cart-api（刷新角标）与 platform:navigation。
 * 后续如需其它模块唤起结算，可在此声明 CheckoutLauncher Port 并登记 module-rules.txt。
 */
object CheckoutContracts {
    const val MODULE_NAME = "checkout"
}
