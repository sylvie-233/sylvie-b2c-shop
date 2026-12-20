package com.sylvie.shop.client.account.api

/**
 * 账号模块对外契约预留包。
 *
 * 当前账号能力（登录、会员中心、地址、积分、收藏足迹、消息、券包、账户安全）均被 apps:shell 直接装配，
 * 暂无其它业务模块需要依赖的端口。后续如 order/checkout 需要复用会员资料或地址选择，
 * 在此声明 consumer-side Port，并在 gradle/module-rules.txt 登记。
 */
object AccountContracts {
    const val MODULE_NAME = "account"
}
