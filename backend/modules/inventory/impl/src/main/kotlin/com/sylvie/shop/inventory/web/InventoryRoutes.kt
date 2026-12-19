package com.sylvie.shop.inventory.web

import com.sylvie.shop.inventory.application.InventoryAdminService
import com.sylvie.shop.inventory.application.InventoryChangeTypes
import com.sylvie.shop.inventory.application.StockAdjustRequest
import com.sylvie.shop.inventory.application.StockOrderCreateRequest
import com.sylvie.shop.inventory.application.StocktakeCreateRequest
import com.sylvie.shop.inventory.application.StocktakeFinishRequest
import com.sylvie.shop.inventory.application.StocktakeUpdateItemsRequest
import com.sylvie.shop.platform.web.ApiModule
import com.sylvie.shop.platform.web.adminGet
import com.sylvie.shop.platform.web.adminPost
import com.sylvie.shop.platform.web.adminPut
import com.sylvie.shop.platform.web.body
import com.sylvie.shop.platform.web.bodyOrNull
import io.ktor.server.routing.Route

/** 后台库存管理：/api/admin/inventory */
class AdminInventoryApiModule(
    private val service: InventoryAdminService,
) : ApiModule {
    override val basePath: String = "/api/admin/inventory"

    override fun Route.register() {
        registerStocks()
        registerLogs()
        registerStocktakes()
        registerStockOrders()
    }

    private fun Route.registerStocks() {
        adminGet("/stocks", "inventory:view", "库存管理") {
            service.listStocks(
                keyword = query("keyword"),
                productId = queryLong("productId"),
                skuCode = query("skuCode"),
                categoryId = queryLong("categoryId"),
                lowStockOnly = parseBoolean(query("lowStockOnly")),
                query = queryPage(),
            )
        }
        adminGet("/alerts", "inventory:view", "库存管理") {
            service.listAlerts()
        }
        adminPost("/stocks/adjust", "inventory:adjust", "库存管理", "调整库存") {
            val req = body<StockAdjustRequest>()
            val result = service.adjustStock(req, adminPrincipal().adminId)
            opObjectId = req.skuId.toString()
            val changeText = InventoryChangeTypes.text(req.changeType)
            val signedQty = when (req.changeType) {
                InventoryChangeTypes.OUTBOUND -> "-${req.quantity}"
                InventoryChangeTypes.STOCKTAKE -> if (req.quantity >= 0) "+${req.quantity}" else req.quantity.toString()
                else -> "+${req.quantity}"
            }
            opSummary = (
                "SKU ${req.skuId} $changeText ${signedQty}：库存 ${result.before.stock}->${result.after.stock}，" +
                    "可用 ${result.before.available}->${result.after.available}，原因：${req.reason.trim()}"
                ).take(512)
            result.after
        }
    }

    private fun Route.registerLogs() {
        adminGet("/logs", "inventory:log", "库存管理") {
            service.listLogs(
                skuId = queryLong("skuId"),
                productId = queryLong("productId"),
                changeType = queryInt("changeType"),
                bizNo = query("bizNo"),
                startDate = query("startDate"),
                endDate = query("endDate"),
                query = queryPage(),
            )
        }
    }

    private fun Route.registerStocktakes() {
        adminGet("/stocktakes", "inventory:stocktake", "库存管理") {
            service.listStocktakes(queryInt("status"), queryPage())
        }
        adminPost("/stocktakes", "inventory:stocktake", "库存管理", "创建盘点单") {
            val req = bodyOrNull<StocktakeCreateRequest>() ?: StocktakeCreateRequest()
            val created = service.createStocktake(req, adminPrincipal().adminId)
            opObjectId = created.id.toString()
            opSummary = "创建盘点单 ${created.stocktakeNo}，明细 ${created.itemCount} 条"
            created
        }
        adminGet("/stocktakes/{id}", "inventory:stocktake", "库存管理") {
            service.getStocktakeDetail(longParam("id"))
        }
        adminPut("/stocktakes/{id}/items", "inventory:stocktake", "库存管理", "录入盘点结果") {
            val id = longParam("id")
            val req = body<StocktakeUpdateItemsRequest>()
            val detail = service.updateStocktakeItems(id, req)
            opObjectId = id.toString()
            opSummary = "盘点单 ${detail.stocktakeNo} 录入 ${req.items.size} 条盘点结果"
            detail
        }
        adminPost("/stocktakes/{id}/finish", "inventory:stocktake", "库存管理", "完成盘点") {
            val id = longParam("id")
            val req = bodyOrNull<StocktakeFinishRequest>() ?: StocktakeFinishRequest()
            val detail = service.finishStocktake(id, req, adminPrincipal().adminId)
            opObjectId = id.toString()
            opSummary = "完成盘点单 ${detail.stocktakeNo}，明细 ${detail.itemCount} 条，差异 ${detail.diffCount} 条"
            detail
        }
        adminPost("/stocktakes/{id}/cancel", "inventory:stocktake", "库存管理", "取消盘点") {
            val id = longParam("id")
            val detail = service.cancelStocktake(id)
            opObjectId = id.toString()
            opSummary = "取消盘点单 ${detail.stocktakeNo}"
            detail
        }
    }

        private fun Route.registerStockOrders() {
            adminGet("/stock-orders", "inventory:order", "库存管理") {
                service.listStockOrders(
                    type = queryInt("type"),
                    status = queryInt("status"),
                    keyword = query("keyword"),
                    query = queryPage(),
                )
            }
            adminPost("/stock-orders", "inventory:order", "库存管理", "创建入库/出库单") {
                val req = body<StockOrderCreateRequest>()
                val created = service.createStockOrder(req, adminPrincipal().adminId)
                opObjectId = created.id.toString()
                opSummary = "创建${created.typeText} ${created.orderNo}，明细 ${created.itemCount} 条，共 ${created.totalQuantity} 件"
                created
            }
            adminGet("/stock-orders/{id}", "inventory:order", "库存管理") {
                service.getStockOrderDetail(longParam("id"))
            }
            adminPost("/stock-orders/{id}/confirm", "inventory:order", "库存管理", "确认入库/出库单") {
                val id = longParam("id")
                val detail = service.confirmStockOrder(id, adminPrincipal().adminId)
                opObjectId = id.toString()
                opSummary = "确认${detail.typeText} ${detail.orderNo}，明细 ${detail.itemCount} 条，共 ${detail.totalQuantity} 件"
                detail
            }
            adminPost("/stock-orders/{id}/cancel", "inventory:order", "库存管理", "取消入库/出库单") {
                val id = longParam("id")
                val detail = service.cancelStockOrder(id)
                opObjectId = id.toString()
                opSummary = "取消${detail.typeText} ${detail.orderNo}"
                detail
            }
        }
}

private fun parseBoolean(raw: String?): Boolean {
    return when (raw?.trim()?.lowercase()) {
        "true", "1", "yes", "y", "on" -> true
        else -> false
    }
}
