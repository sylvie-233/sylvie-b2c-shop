package com.sylvie.shop.report.infrastructure

import com.sylvie.shop.platform.persistence.BaseTable

/** rpt_traffic_log：流量埋点日志（页面浏览、商品详情浏览、下单、支付成功）。 */
object RptTrafficLogTable : BaseTable("rpt_traffic_log") {
    val visitorId = varchar("visitor_id", 64)
    val userId = long("user_id")
    val trafficSource = short("source")
    val path = varchar("path", 255)
    val productId = long("product_id")
    val eventType = short("event_type")
    val orderNo = varchar("order_no", 32)
}
