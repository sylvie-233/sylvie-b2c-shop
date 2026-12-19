# 权限点与角色分配（后端路由 / 种子数据 / 前端按钮共用唯一口径）

权限码即 `sys_permission.code`；`adminGet/adminPost/adminPut/adminDelete` 的 `permission` 参数必须使用本文件中的码。

## 1. 菜单权限点（type=0，用于后台菜单树与路由守卫）

| id | parent | code | name | path | icon | 说明 |
| --- | --- | --- | --- | --- | --- | --- |
| 1000 | 0 | `report:dashboard` | 数据看板 | `/dashboard` | `dashboard` | 顶层 |
| 1100 | 0 | `product:menu` | 商品管理 | `/products` | `box` | 目录 |
| 1101 | 1100 | `product:list` | 商品列表 | `/products/list` | `list` | |
| 1102 | 1100 | `category:view` | 类目管理 | `/products/categories` | `folder` | |
| 1103 | 1100 | `brand:view` | 品牌管理 | `/products/brands` | `tag` | |
| 1104 | 1100 | `attribute:view` | 属性管理 | `/products/attributes` | `sliders` | |
| 1105 | 1100 | `spec:manage` | 规格模板 | `/products/specs` | `layers` | |
| 1106 | 1100 | `review:view` | 评价管理 | `/products/reviews` | `message-square` | |
| 1200 | 0 | `inventory:menu` | 库存管理 | `/inventory` | `warehouse` | 目录 |
| 1201 | 1200 | `inventory:view` | 库存查询 | `/inventory/stocks` | `boxes` | |
| 1202 | 1200 | `inventory:log` | 库存流水 | `/inventory/logs` | `history` | |
| 1203 | 1200 | `inventory:stocktake` | 盘点管理 | `/inventory/stocktakes` | `clipboard-check` | |
| 1300 | 0 | `order:menu` | 订单管理 | `/orders` | `file-text` | 目录 |
| 1301 | 1300 | `order:view` | 订单列表 | `/orders/list` | `list` | |
| 1400 | 0 | `aftersale:menu` | 售后管理 | `/after-sales` | `rotate-ccw` | 目录 |
| 1401 | 1400 | `aftersale:view` | 售后列表 | `/after-sales/list` | `list` | |
| 1500 | 0 | `marketing:menu` | 营销管理 | `/marketing` | `megaphone` | 目录 |
| 1501 | 1500 | `coupon:view` | 优惠券 | `/marketing/coupons` | `ticket` | |
| 1502 | 1500 | `activity:view` | 活动管理 | `/marketing/activities` | `zap` | |
| 1503 | 1500 | `marketing:stats` | 活动效果 | `/marketing/stats` | `trending-up` | |
| 1600 | 0 | `member:view` | 会员管理 | `/members` | `users` | |
| 1700 | 0 | `content:menu` | 内容管理 | `/content` | `layout` | 目录 |
| 1701 | 1700 | `content:floor` | 首页楼层 | `/content/floors` | `layout-grid` | |
| 1702 | 1700 | `content:banner` | Banner 管理 | `/content/banners` | `image` | |
| 1703 | 1700 | `content:topic` | 专题页 | `/content/topics` | `sparkles` | |
| 1704 | 1700 | `content:announcement` | 公告管理 | `/content/announcements` | `bell` | |
| 1705 | 1700 | `content:help` | 帮助中心 | `/content/help` | `book-open` | |
| 1800 | 0 | `finance:menu` | 财务对账 | `/finance` | `wallet` | 目录 |
| 1801 | 1800 | `finance:payment` | 收款流水 | `/finance/payments` | `receipt` | |
| 1802 | 1800 | `finance:refund` | 退款流水 | `/finance/refunds` | `undo` | |
| 1803 | 1800 | `finance:bill` | 对账单 | `/finance/reconciliation` | `file-check` | |
| 1804 | 1800 | `finance:invoice` | 发票管理 | `/finance/invoices` | `file-text` | |
| 1805 | 1800 | `finance:summary` | 日/月汇总 | `/finance/summary` | `calculator` | |
| 1900 | 0 | `report:menu` | 数据报表 | `/reports` | `bar-chart` | 目录 |
| 1901 | 1900 | `report:product` | 商品排行 | `/reports/products` | `list` | |
| 1902 | 1900 | `report:inventory` | 库存报表 | `/reports/inventory` | `boxes` | |
| 2000 | 0 | `system:menu` | 系统管理 | `/system` | `settings` | 目录 |
| 2001 | 2000 | `system:admin` | 管理员 | `/system/admins` | `user-cog` | |
| 2002 | 2000 | `system:role` | 角色权限 | `/system/roles` | `shield` | |
| 2003 | 2000 | `system:log` | 操作日志 | `/system/logs` | `scroll-text` | |
| 2004 | 2000 | `system:setting` | 参数配置 | `/system/settings` | `sliders` | |
| 2005 | 2000 | `system:dict` | 字典管理 | `/system/dicts` | `book` | |
| 2006 | 2000 | `system:template` | 消息模板 | `/system/templates` | `mail` | |

## 2. 按钮/接口权限点（type=1）

| parent | code | name | 用途 |
| --- | --- | --- | --- |
| 1101 | `product:create` | 新增商品 | POST /admin/products |
| 1101 | `product:update` | 编辑商品 | PUT /admin/products/{id}、复制 |
| 1101 | `product:delete` | 删除商品 | DELETE /admin/products/{id} |
| 1101 | `product:publish` | 上下架 | publish / batch-publish |
| 1101 | `product:import` | 批量导入 | import / 模板下载 |
| 1102 | `category:manage` | 类目维护 | 类目增删改排序 |
| 1103 | `brand:manage` | 品牌维护 | 品牌增删改 |
| 1104 | `attribute:manage` | 属性维护 | 属性增删改 |
| 1106 | `review:manage` | 评价管理 | 隐藏/恢复/回复/审核/敏感词 |
| 1201 | `inventory:adjust` | 库存调整 | 库存调整接口 |
| 1301 | `order:price` | 订单改价 | 改价 |
| 1301 | `order:remark` | 订单备注 | 商家备注 |
| 1301 | `order:deliver` | 订单发货 | 发货/批量发货/修改单号 |
| 1301 | `order:close` | 关闭订单 | 关闭订单 |
| 1301 | `order:export` | 导出订单 | CSV 导出 |
| 1301 | `order:address` | 修改收货地址 | 待发货改地址 |
| 1401 | `aftersale:audit` | 售后审核 | 同意/拒绝/申诉处理 |
| 1401 | `aftersale:receive` | 售后收货 | 退货收货确认 |
| 1401 | `aftersale:refund` | 退款执行 | 执行/重试退款 |
| 1401 | `aftersale:exchange` | 换货发货 | 换货重新发货 |
| 1501 | `coupon:manage` | 优惠券管理 | 创建/编辑/作废 |
| 1501 | `coupon:grant` | 优惠券定向发放 | grant |
| 1502 | `activity:manage` | 活动管理 | 创建/编辑/启停 |
| 1600 | `member:manage` | 会员管理 | 禁用/恢复/黑名单 |
| 1600 | `member:points` | 积分调整 | 手动增减积分 |
| 1600 | `member:tag` | 会员标签 | 菜单：/members/tags（标签 CRUD / 分配复用 `member:manage`） |
| 1100 | `product:hot_keyword` | 搜索热词 | 菜单 /products/hot-keywords，热词 CRUD |
| 1200 | `inventory:order` | 入出库单 | 菜单 /inventory/orders，单据创建/确认/取消 |
| 1900 | `report:traffic` | 流量来源 | 菜单 /reports/traffic，流量报表与导出 |
| 2100/2101/2102 | `csc:menu` / `csc:ticket` / `csc:canned` | 客服工单 | 工单列表/话术库菜单 |
| 2101 | `csc:ticket_handle` | 工单处理 | 分配/回复/内部备注/关闭/重开 |
| 2102 | `csc:canned_manage` | 话术维护 | 话术 CRUD |
| 1803 | `finance:bill_import` | 账单导入 | 对账单导入/差异处理 |
| 1804 | `finance:invoice_manage` | 发票管理 | 开票/红冲/新建 |

> 内容管理、系统管理、库存流水/盘点、评价查看、列表查询等写操作复用对应菜单权限码（如 `content:floor`、`system:admin`、`system:role`、`system:setting`、`system:dict`、`system:template`、`inventory:stocktake`），不再单列按钮码。

## 3. 角色分配（种子数据 sys_role_permission）

- **超管 `super_admin`**：全部权限点。
- **运营 `operator`**：`report:dashboard`；`product:menu`、`product:list`、`product:create`、`product:update`、`product:delete`、`product:publish`、`product:import`、`category:view`、`category:manage`、`brand:view`、`brand:manage`、`attribute:view`、`attribute:manage`、`spec:manage`、`review:view`、`review:manage`；`inventory:menu`、`inventory:view`、`inventory:adjust`、`inventory:log`、`inventory:stocktake`；`order:menu`、`order:view`、`order:price`、`order:remark`、`order:deliver`、`order:close`、`order:export`、`order:address`；`aftersale:menu`、`aftersale:view`、`aftersale:audit`、`aftersale:receive`、`aftersale:exchange`；`marketing:menu`、`coupon:view`、`coupon:manage`、`coupon:grant`、`activity:view`、`activity:manage`、`marketing:stats`；`member:view`、`member:manage`、`member:points`；`content:menu`、`content:floor`、`content:banner`、`content:topic`、`content:announcement`、`content:help`；`report:menu`、`report:product`、`report:inventory`、`report:traffic`；`member:tag`、`product:hot_keyword`、`inventory:order`；`csc:menu`、`csc:ticket`、`csc:canned`、`csc:ticket_handle`、`csc:canned_manage`。
- **客服 `service`**：`report:dashboard`；`product:menu`、`product:list`、`review:view`、`review:manage`；`order:menu`、`order:view`、`order:remark`；`aftersale:menu`、`aftersale:view`、`aftersale:audit`、`aftersale:receive`；`member:view`；`csc:menu`、`csc:ticket`、`csc:canned`、`csc:ticket_handle`、`csc:canned_manage`。
- **财务 `finance`**：`report:dashboard`；`order:menu`、`order:view`；`aftersale:menu`、`aftersale:view`、`aftersale:refund`；`finance:menu`、`finance:payment`、`finance:refund`、`finance:bill`、`finance:bill_import`、`finance:invoice`、`finance:invoice_manage`、`finance:summary`；`report:menu`、`report:product`、`report:inventory`、`report:traffic`。
- **仓储 `warehouse`**：`report:dashboard`；`product:menu`、`product:list`；`inventory:menu`、`inventory:view`、`inventory:adjust`、`inventory:log`、`inventory:stocktake`、`inventory:order`；`order:menu`、`order:view`、`order:deliver`、`order:export`。

## 4. 接口权限与权限矩阵对应关系（验收要点）

- 客服调用退款接口（`aftersale:refund` 未授予）→ 返回 HTTP 403 + 业务码 20003，并写入 `sys_operation_log`（result=1，error_msg 含缺少权限码）。
- 运营无财务、系统管理权限；仓储无改价/关单/审核退款权限。
- 超管绕过权限码校验。
