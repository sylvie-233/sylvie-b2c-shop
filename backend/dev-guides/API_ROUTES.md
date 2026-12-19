# 后端接口与业务实现指南（web/admin 前端共用口径）

本文件是后端各业务模块的实现基线。所有路由必须使用 `platform/web` 的 `publicGet/publicPost/portalGet/portalPost/portalPut/portalDelete/adminGet/adminPost/adminPut/adminDelete` 辅助函数：
- 返回值自动包装为 `ApiResponse.ok(data)`；返回 `null/Unit` 输出 okEmpty；返回 `FileResult` 输出文件流。
- `admin*` 的 `permission` 必须使用 `backend/dev-guides/PERMISSIONS.md` 中的权限码；`permission = ""` 表示只要求管理员登录不校验权限（仅用于 `/auth/me`、`/auth/logout`、`/auth/password`、文件上传预签名）。
- 请求/响应 DTO 使用 `@Serializable data class`，金额字段用 `String`（`Money.format`），时间字段用 ISO 字符串 `TimeUtils.formatIso`，分页响应 `PageResult.of(list, total, query)`。
- 校验失败用 `paramError(...)` / `Validators.*`；业务错误用 `bizError(ErrorCodes.XXX, "...")`。
- 表定义继承 `BaseTable`，字段与 `backend/dev-guides/SCHEMA_TABLES.md` 完全一致；查询/更新必须带 `is_deleted=0`（`Table.notDeleted()` 扩展需要显式接收者，如 `SysAdminTable.notDeleted()`）。
- 写操作使用 `insertAudited { }` / `updateAudited({ }) { }`；`TINYINT UNSIGNED` 对应 Exposed `short(...)`，赋值必须 `.toShort()`；不要在 insert/update 中手写 7 个基础字段。
- `dbTx` / `dbQuery` 的 block 是非 suspend lambda，不能在内部调用 suspend 函数；需要返回数据时在事务外查询。
- **Kotlin 注释中禁止出现 `/*` 字符序列**（如 `modules/*` 会触发嵌套注释吞掉后续代码）。
- Koin：app 已统一绑定并注入以下基础单例，模块内**不要重复定义**：`JwtService`、`PasswordHasher`、`TokenService`、`CacheClient`、`ShopRedis`、`LockExecutor`、`RateLimiter`、`BizNoGenerator`、`EventPublisher`、`ObjectStorage`、`SmsSender`、`LogisticsProvider`、`PayChannelAdapter`、`SettingProvider`、`AdminAuthorizer`、`TokenRepository`、`OperationLogRecorder`、`NotificationService`。各模块的 Koin module 只绑定自己的 Repository、Service、对外端口实现（`MemberQuery`/`ProductQuery`/`InventoryCommand`/…）、`ApiModule`、`EventHandler`、`ScheduledJob`。
- 模块统一拆分为 `:modules:<module>-api`（契约，目录 `modules/<module>/api`）与 `:modules:<module>-impl`（实现，目录 `modules/<module>/impl`，见 ADR-009）；跨模块只能依赖对方 `-api` 子项目并 import 其 `*.api` / `*.api.spi` 包；禁止依赖任何 `-impl`（仅 `app` 组合根可依赖）。只读依赖已有 API，不要改他人模块代码；如需新增公共 API 在本模块 `api` 子项目声明并在汇报中说明；consumer-side SPI 放 `api.spi` 并登记 `gradle/port-rules.txt`。
- `ApiCall` 提供：`query(name)`、`queryInt/queryLong`、`queryPage()`、`param/longParam/intParam`、`header`、`clientIp()`、`userAgent()`、`portalPrincipal()`、`adminPrincipal()`、`body<T>()`、`opSummary/opObjectId`。
- 访问原始请求体（支付回调）可用 `call.receiveText()`（`io.ktor.server.request.receiveText`）。

---

## 1. member 模块（成员：`memberKoinModule`）

表：`usr_member`、`usr_address`、`usr_point_log`、`usr_favorite`、`usr_footprint`、`usr_login_log`。实现并绑定 `MemberQuery`。依赖：`SettingProvider`、`CacheClient`、`SmsSender`、`TokenService`、`PasswordHasher`、`BizNoGenerator`（可选）。

### 前台 `/api/portal/auth`
| 方法 | 路径 | 鉴权 | 说明 |
| --- | --- | --- | --- |
| POST | `/sms-code` | public | 请求 `{mobile, scene}`；scene ∈ login/register/bind/reset。手机号校验；60 秒 1 条（`CacheKeys.smsInterval`）、每日 10 条（`CacheKeys.smsDailyLimit`）；生成 6 位数字码存 `CacheKeys.smsCode(scene, mobile)` TTL=5 分钟；调用 `SmsSender.send(mobile,"sms_verify_code",{code})`；返回 `{expiresInSeconds, devCode}`（仅当 `SmsSender.provider == "mock"` 返回 devCode，否则省略/空）。 |
| POST | `/login` | public | 请求 `{mobile, code?, password?, scene?}`。密码登录：校验成员存在且 Argon2id；连续 5 次失败锁 30 分钟（`CacheKeys.loginFail("member:$mobile")`，错误码 `LOGIN_LOCKED`）。验证码登录：校验并删除 `CacheKeys.smsCode(scene ?: "login", mobile)`，不存在/错误抛 `SMS_CODE_INVALID`；成员不存在时自动注册（昵称「用户」+手机后 4 位）。`status=1` 或 `cancel_status!=0` 禁止登录（`BLACKLISTED`）。写 `usr_login_log`、更新 `last_login_at/ip`；签发 TokenPair（`SubjectType.MEMBER`, `Audience.PORTAL`）；返回 `LoginResponse`。 |
| POST | `/register` | public | 请求 `{mobile, code, password?, nickname?}`；手机号必须未注册（`MOBILE_EXISTS`）；校验验证码；创建成员（昵称默认「用户」+后 4 位，密码可选，`register_source=0`），签发 TokenPair。 |
| POST | `/refresh` | public | `{refreshToken}` → `TokenRefreshResponse`（`TokenService.refresh(..., MEMBER, PORTAL)`）。 |
| POST | `/logout` | portal | `{refreshToken}` → `TokenService.revoke`，返回 null。 |
| GET | `/me` | portal | 返回 `MemberProfileDto`（见下）。 |

### 前台 `/api/portal/member`
- `GET /profile`（portal）→ `MemberProfileDto {id, mobile, maskedMobile, nickname, avatarUrl, gender, status, level, pointsBalance, registerSource, createdAt}`（`maskedMobile` 用 `MaskUtils.maskMobile`）。
- `PUT /profile`（portal）`{nickname?, avatarUrl?, gender?}`：昵称 2–20 字、gender 0–2、avatarUrl 可选；返回最新 profile。
- `PUT /password`（portal）`{oldPassword?, newPassword}`：新密码 6–32；已有密码必须验证 `oldPassword`，无密码（验证码注册）可直接设置；成功后 `TokenService.revokeAll(MEMBER, userId)`，返回 null。
- `POST /mobile/change`（portal）`{oldCode, newMobile, newCode}`：校验当前手机号 `bind` 场景旧码与新手机号 `bind` 场景新码；新号未被占用（`MOBILE_EXISTS`）；更新 mobile；返回 profile。
- `POST /cancel`（portal）：设置 `cancel_status=1, cancel_apply_at=now`；`revokeAll`；返回 null（7 天后由定时任务匿名化：`cancel_status=2`，mobile 改写为 `原值__del_{id}` 且 `deleted_at=now`）。
- `GET /addresses`（portal）→ 地址列表（默认在前，其余按 `updated_at DESC`）：`AddressDto {id, receiverName, receiverPhone, province, city, district, detailAddress, postalCode, tag, isDefault}`。
- `POST /addresses`（portal）`{receiverName, receiverPhone, province, city, district, detailAddress, postalCode?, tag?, isDefault?}`：上限 20（`ADDRESS_LIMIT_EXCEEDED`）；详细地址 5–100 字；手机号格式；首条自动默认；`isDefault=true` 时清除其他默认；返回 AddressDto。
- `PUT /addresses/{id}`（portal）同上字段，校验归属；返回 AddressDto。
- `DELETE /addresses/{id}`（portal）物理删除（`deleteWhere`）；若删的是默认地址，把剩余最新一条设为默认；返回 null。
- `PUT /addresses/{id}/default`（portal）清除其他默认并设该条；返回 AddressDto。
- `GET /points?type=&page=&size`（portal）→ `{balance, page: PageResult<PointLogDto>}`；`PointLogDto {id, changeQty, balanceAfter, type, typeText, bizNo, remark, createdAt}`；typeText：0下单赠送 1消费抵扣 2退款扣回 3后台调整 4过期。
- `GET /favorites?page=&size`（portal）→ `PageResult<{id, productId, createdAt}>`（按 created_at desc；前端用 `/products/batch` 补全商品信息）。
- `POST /favorites/{productId}`（portal）：幂等收藏（已存在直接返回）；返回 `{favorited: true}`。
- `DELETE /favorites/{productId}`（portal）：物理删除；返回 null。
- `POST /footprints`（portal）`{productId}`：upsert（存在则更新 `viewed_at=now`）；返回 null。
- `GET /footprints?page=&size`（portal）→ `PageResult<{productId, viewedAt}>` 按 viewed_at desc。
- `DELETE /footprints`（portal）清空；`DELETE /footprints/{productId}` 删单条；返回 null。

### 后台 `/api/admin/members`
- `GET /members`（`member:view`）query：`keyword`(手机号/昵称)、`status`、`startDate`、`endDate`、`page`、`size` → `PageResult<MemberAdminDto {id, mobile, nickname, avatarUrl, gender, status, blacklistReason, level, pointsBalance, registerSource, lastLoginAt, createdAt}>`。
- `GET /members/{id}`（`member:view`）→ `{profile: MemberAdminDto, addresses: [AddressDto], pointLogs: [PointLogDto 最近20条], loginLogs: [{id, ip, userAgent, loginType, success, createdAt} 最近10条]}`。
- `PUT /members/{id}/status`（`member:manage`，action「调整会员状态」）`{status: 0|1, reason?}`：status=1 记黑名单原因并 `revokeAll(MEMBER,id)`；返回 MemberAdminDto；`opObjectId/id`。
- `POST /members/{id}/points`（`member:points`，action「调整会员积分」）`{changeQty, reason}`：`changeQty != 0`、`abs(changeQty) <= 10000`（超限 `POINTS_LIMIT_EXCEEDED`）、reason 必填；扣减后余额不得为负（`POINTS_NOT_ENOUGH`）；写 `usr_point_log(type=3)`；返回 MemberAdminDto。
- `GET /members/{id}/point-logs?page=&size`（`member:view`）→ `PageResult<PointLogDto>`。

### 跨模块行为
- `MemberQuery.deductPoints`：事务内读余额，足够则扣减并写流水（type=1，bizNo=orderNo），返回 `{success, deducted, balanceAfter}`；不足返回 success=false 不抛异常。
- `restorePoints`：加回余额并写流水（type=2 或 4? 用 type=2 备注「订单取消退回」；bizNo 去重：若同一 bizNo 已存在退回流水则忽略）。
- `grantPoints`：加余额写流水（type=0）；`bizNo` 唯一幂等（已存在则忽略）。
- `isNewUserWithinDays`：`created_at >= now - days`。
- `bootstrapDemoMember()`：若无成员，创建 `13800138000` / 密码 `123456`（昵称「演示会员」、积分 500、status 0）并添加默认地址（张三 / 13800138000 / 上海市 / 上海市 / 浦东新区 / 世纪大道 100 号 / 200120 / 家），日志打印账号密码；由 app 启动调用。
- 定时任务：`CancelCooldownJob`（每日 03:00，完成 7 天冷静期注销）。

---

## 2. product 模块（`productKoinModule`）

表：`pms_category`、`pms_brand`、`pms_attribute`、`pms_attribute_value`、`pms_spec_template`、`pms_product`、`pms_product_detail`、`pms_product_sku`、`pms_product_attribute`、`pms_review`、`pms_review_like`、`pms_question`、`pms_answer`、`pms_sensitive_word`。实现并绑定 `ProductQuery`、`ProductReviewCommand`。依赖注入：`SkuStockPort`（inventory 叶子适配器 `InventoryStockQueryAdapter` 实现）、`ActivityOfferPort`（marketing 实现）、`ProductOrderUsagePort`（order 实现），均位于 `product.api.spi`；生产装配必需绑定（fail-fast，禁止 `getOrNull`/空实现兜底），模块测试使用显式 fake；`SettingProvider`。

### 前台 `/api/portal`
- `GET /categories/tree`（public）：is_show=1 且未删除，按 sort,id 组成 3 级 `CategoryNodeDto {id, name, parentId, level, iconUrl, children}`。
- `GET /brands`（public）：启用品牌列表 `BrandDto {id, name, logoUrl, description, sort, status, createdAt}`，按 sort,id 升序（前台筛选）。
- `GET /categories/{id}/attributes`（public）：指定类目启用且 `isFilter=true` 的属性及可选值 `CategoryAttributeDto[]`（前台列表筛选）。
- `GET /products`（public）query：`keyword`、`categoryId`（含所有后代类目）、`brandId`、`minPrice`、`maxPrice`、`sort`（default|sales|priceAsc|priceDesc|newest）、`attrs`（格式 `attributeId:value,attributeId:value`，同属性多值 OR、不同属性 AND）、`page`、`size` → `PageResult<ProductCardDto>`：
  `ProductCardDto {id, name, subtitle, mainImage, priceMin, priceMax, marketPrice, salesCount, stockTotal, tags: List<String>, soldOut: Boolean, isNew, isHot}`。
  - 仅 status=1 且未删除；keyword 模糊匹配商品名/副标题/品牌名/类目名；价格过滤 `price_min >= minPrice` / `price_max <= maxPrice`（若两者都填按区间重叠：`price_max >= min AND price_min <= max`）；attrs 过滤按 `pms_product_attribute`。
  - `tags` 自动生成：`is_new`→新品、`is_hot`→热销、任一 SKU activityOffer 存在→限时/秒杀、服务标签含包邮→包邮；最多 3 个。
  - `stockTotal` = 各 SKU `stockPort.availableStock` 之和（可能为 0 → soldOut=true）；价格取上架启用 SKU 的 min/max。
  - 排序：default 用加权（销量 40% + 上新 30% + 库存 30%，各自 max 归一化）；sales=sales_count desc；priceAsc/Desc 按 price_min；newest=created_at desc。匹配集合在内存中排序分页（上限 2000 条候选，先按基础过滤查询）。
- `GET /products/batch?ids=1,2,3`（public）→ `List<ProductCardDto>`（保持传入顺序，过滤不存在/下架？保留上架；用于收藏/足迹/专题）。
- `GET /products/recommend?type=new|hot|forYou&limit=8`（public）→ `List<ProductCardDto>`：new=is_new desc/created_at desc；hot=sales desc；forYou=is_recommend desc + sales desc 兜底。
- `GET /products/{id}`（public）→ `ProductDetailDto`：
  `{id, name, subtitle, productNo, categoryId, categoryName, brandId, brandName, mainImage, images: List<String>, videoUrl, priceMin, priceMax, marketPrice, memberPriceMin, serviceTags: List<String>, specs: List<SpecDimensionDto {name, values: List<String>}>, skus: List<SkuDto>, attributes: List<AttributeDto {id, name, value}>, detailHtml, detailImages: List<String>, tags: List<String>, isNew, isHot, soldOut, reviewSummary: ReviewSummaryDto}`
  `SkuDto {id, skuCode, name, specValues: Map<String,String>, price, marketPrice, memberPrice, activityPrice: String?, activityId: Long?, activityName: String?, activityType: Int?, activityEndAt: String?, effectivePrice, stockAvailable, stockStatus: Int(0有货 1紧张 2售罄), imageUrl, perUserLimit, activityLimitPerUser, status}`。
  - 活动报价经 `activityOfferPort.bestOffers(skuIds)` 注入；`effectivePrice = PricingRules.effectiveUnitPrice(price, memberPrice, activityPrice)`；`images` = mainImage + detail.images；detail 取 `pms_product_detail`；`attributes` 取 `pms_product_attribute`；`specs` 从 `specs_json` 解析（结构 `[{"name":"颜色","values":["黑色","白色"]}]`）；`reviewSummary` 仅统计 `is_show=1 & audit_status=0 & is_deleted=0`。
  - 商品不存在/下架前端处理：不存在抛 `PRODUCT_NOT_FOUND`；下架仍返回详情但 `status` 字段? `ProductDetailDto` 加 `status: Int`，便于前端提示已下架。
- `GET /products/{id}/skus`（public）→ `List<SkuDto>`。
- `GET /products/{id}/reviews?page=&size=&rating=&hasImage=&sort=newest|imagesFirst`（public）→ `{summary: {reviewCount, goodRate: String(0-100 两位小数或如 "96.50"), ratingCounts: {"5":n,..."1":n}, withImageCount}, page: PageResult<ReviewDto>}`。
  `ReviewDto {id, productId, skuId, skuName, userNickname(匿名时「匿名用户」), userAvatar(匿名空), rating, content, images, isAnonymous, appendContent, appendImages, appendAt?, merchantReply, repliedAt?, likeCount, liked: Boolean, createdAt}`。`liked` 根据可选登录用户（portalGet auth=false + principal 可能为 null）查询 `pms_review_like`。排序：imagesFirst 先有图（append 也算）再 created_at desc；默认 newest。
- `POST /reviews/{id}/like`（portal）→ `{liked: Boolean, likeCount}`：幂等切换（已赞或取消均可；文档"重复点赞幂等，可取消"——实现为 toggle：有记录则删除并 like_count-1，无则插入并 +1；返回当前状态）。
- `POST /reviews/{id}/append`（portal）`{content (≤500), images?}`：仅评价本人、首次评价 30 天内、未追评过；写 append_content/append_images_json/append_at；返回 ReviewDto。
- `GET /products/{id}/questions?page=&size`（public）→ `PageResult<QuestionDto {id, productId, userNickname, content, isAnonymous, answerCount, createdAt, answers: [{id, userNickname, content, isMerchant, createdAt}]}>`，仅问题 `audit_status=0 & status=1`，回答同样过滤。
- `POST /questions`（portal）`{productId, content (≤200), isAnonymous?}`：命中敏感词→`audit_status=1,status=0`（待审核不展示）；否则 `audit_status=0,status=1`；返回 `{id}`。
- `POST /questions/{id}/answers`（portal）`{content (≤500)}`：问题需存在且通过审核；命中敏感词同上；返回 `{id}`。

### 后台 `/api/admin`
- `GET /products`（`product:list`）query：`keyword`、`categoryId`、`brandId`、`status`、`minStock`、`maxStock`、`page`、`size` → `PageResult<AdminProductItemDto {id, productNo, name, subtitle, mainImage, categoryId, categoryName, brandId, brandName, priceMin, priceMax, stockTotal, salesCount, status, isNew, isHot, isRecommend, skuCount, createdAt}>`。库存过滤在内存结合 `stockPort` 完成（拉取匹配的基础集后计算再分页）。
- `GET /products/{id}`（`product:list`）→ `AdminProductDetailDto`：含基础字段、detailHtml/detailImages、attributes、specs、skus（每个含 stockAvailable、id、skuCode、name、specValues、price、marketPrice、memberPrice、costPrice、weight、barcode、imageUrl、perUserLimit、status、sort、initialStock=stockAvailable）、创建时间。
- `POST /products`（`product:create`，action「新增商品」）请求 `ProductSaveRequest`：
  `{name, subtitle, categoryId, brandId, unit, weight (string), mainImage, videoUrl, serviceTags: List<String>, detailHtml, detailImages: List<String>, isNew, isHot, isRecommend, sort, status(0/1), specs: List<SpecDimensionDto>, skus: List<SkuSaveInput>, attributes: List<AttrValueInput {attributeId, value}>}`
  `SkuSaveInput {id(可选), skuCode, name, specValues: Map<String,String>, price, marketPrice, memberPrice, costPrice, weight, barcode, imageUrl, perUserLimit, status, sort, initialStock: Int(默认0)}`。
  校验：类目存在且为 3 级（否则 `CATEGORY_NOT_FOUND`/`CATEGORY_LEVEL_EXCEEDED`）、品牌存在、名称/主图必填、SKU 至少 1 个、编码唯一（`SKU_CODE_EXISTS`）、价格 >0、status=1 上架前检查主图与价格；生成 `product_no = SP` + BizNo？直接 `"SP" + BizNoGenerator.next("")` 截取或 `SP`+日期+序列（≤32）；插入 product/detail/skus/attributes；`stockPort.initStock(skuId, productId, initialStock)`；回填 `price_min/price_max/market_price/stock_total`；返回 AdminProductDetailDto。
- `PUT /products/{id}`（`product:update`，action「编辑商品」）：同请求；SKU 按 `id` 匹配更新、`id` 为空新增（并 initStock）、请求中缺失的已有 SKU 执行软删除（`is_deleted=1, deleted_at=now`，sku_code 唯一键配合）；校验编码唯一（排除自身）；更新聚合价格字段；产品 `status` 按请求更新；返回详情。不修改已有 SKU 库存。
- `DELETE /products/{id}`（`product:delete`，action「删除商品」）：若 `ProductOrderUsagePort.hasOrders(productId)`（或任一 SKU）为 true 抛 `PRODUCT_HAS_ORDER`「商品已有订单关联，只能下架不能删除」；否则软删除商品、SKU、详情、属性；返回 null。
- `POST /products/{id}/publish`（`product:publish`，action「商品上下架」）`{publish: Boolean}`：上架前校验主图、≥1 启用 SKU 且 price>0、库存不为负；更新 status；`opSummary` 记录上下架；返回 AdminProductItemDto。
- `POST /products/batch-publish`（`product:publish`，action「批量上下架」）`{ids: List<Long> (≤100), publish: Boolean}` → `{successCount, failCount, errors: [{id, message}]}`。
- `POST /products/{id}/copy`（`product:update`，action「复制商品」）：复制主表/详情/SKU/属性；新 product_no、name + "（副本）"、sku_code + "-COPY" + 序号确保唯一、status=0、sales_count=0；新 SKU 调 `stockPort.initStock(...,0)`；返回新详情。
- `GET /products/import-template`（`product:import`）：`FileResult("商品导入模板.csv","text/csv; charset=utf-8", csv字节)`，列：`商品标识,商品名称,副标题,类目ID,品牌ID,主图,SKU编码,规格值,售价,划线价,成本价,重量,初始库存`；规格值格式 `颜色:黑色|容量:256GB`；附一行示例。
- `POST /products/import`（`product:import`，action「批量导入商品」）请求 `{content: String}`（CSV 文本，≤2000 数据行，超限 `IMPORT_VALIDATION_FAILED`）：按商品标识分组，同组第一行决定商品信息，每行一个 SKU；逐行校验类目/品牌/价格/SKU 编码重复；合法商品入库、失败行记录原因；返回 `{totalRows, successRows, failRows, errors: [{row, skuCode, message}]}`。不要用 multipart。
- `GET /categories/tree`（`category:view`）：全部类目树（含隐藏）。
- `POST /categories`（`category:manage`，action「新增类目」）`{parentId, name, sort, iconUrl, isShow}`：父类目 level ≤2，子级 level=父+1，最多 3 级（`CATEGORY_LEVEL_EXCEEDED`）；返回节点。
- `PUT /categories/{id}`（`category:manage`，action「修改类目」）`{name, sort, iconUrl, isShow}`；返回节点。
- `DELETE /categories/{id}`（`category:manage`，action「删除类目」）：有子类目 → `CATEGORY_HAS_CHILDREN`；有商品 → `CATEGORY_HAS_PRODUCTS`；软删除。
- `PUT /categories/sort`（`category:manage`，action「类目排序」）`{items: [{id, sort}]}`：批量更新 sort；返回 null。
- `GET /brands`（`brand:view`）query `keyword`、`status`、`page`、`size` → `PageResult<BrandDto {id, name, logoUrl, description, sort, status, createdAt}>`。
- `POST /brands`（`brand:manage`，action「新增品牌」）`{name, logoUrl, description, sort, status}`：同名冲突 `BRAND_NAME_EXISTS`；返回 BrandDto。
- `PUT /brands/{id}`（`brand:manage`，action「修改品牌」）同上；`DELETE /brands/{id}`（`brand:manage`，action「删除品牌」）：品牌下有商品则 `CONFLICT`「品牌下存在商品」；软删除。
- `GET /attributes?categoryId=`（`attribute:view`）→ `List<AttributeDto {id, categoryId, name, inputType, isFilter, isParam, sort, status, values: List<AttributeValueDto {id, value, sort}>}>`；categoryId 必填。
- `POST /attributes`（`attribute:manage`，action「新增属性」）`{categoryId, name, inputType, isFilter, isParam, sort, status, values: List<String>}`：校验类目存在；同名冲突；插入属性与值（去重、按顺序 sort）。返回 AttributeDto。`PUT /attributes/{id}`（`attribute:manage`，action「修改属性」）：同上（values 全量替换：删除旧值重建，注意若已有商品属性值引用属性值？属性值表仅模板；直接重建但保留被商品使用的值？为安全：保留同名字段 id，新增缺失，删除多余）；返回。`DELETE /attributes/{id}`（`attribute:manage`，action「删除属性」）：同时软删除属性值与商品属性？若有商品使用 → 允许软删除属性并从商品属性过滤（保留历史）；软删除属性及值。
- `GET /spec-templates`（`spec:manage`）→ `List<SpecTemplateDto {id, name, dimensions: List<{name, values}>, sort, status}>`。
- `POST /spec-templates`（`spec:manage`，action「新增规格模板」）`{name, dimensions, sort, status}`：name 唯一、dimensions 非空（≤3 维，每维 ≤10 值）；`dimensions_json` 存 JSON；返回。`PUT /spec-templates/{id}`（`spec:manage`）、`DELETE /spec-templates/{id}`（`spec:manage`，软删除）。
- 评价管理（`/api/admin`）：
  - `GET /reviews`（`review:view`）query `productId`、`rating`、`hasImage`、`isShow`、`auditStatus`、`keyword`、`page`、`size` → `PageResult<AdminReviewDto {id, orderNo, productId, productName, skuName, userNickname, rating, content, images, isAnonymous, isShow, auditStatus, hideReason, merchantReply, repliedAt, likeCount, createdAt}>`。
  - `PUT /reviews/{id}/hide`（`review:manage`，action「隐藏评价」）`{hidden: Boolean, reason?}`：hidden=true 需 reason；更新 is_show/hide_reason；返回 AdminReviewDto。
  - `PUT /reviews/{id}/audit`（`review:manage`，action「审核评价」）`{auditStatus: 0|2}`：0 通过→is_show=1；2 驳回→is_show=0, hide_reason=驳回原因；返回 AdminReviewDto。
  - `POST /reviews/{id}/reply`（`review:manage`，action「回复评价」）`{content (1..500)}`：写 merchant_reply/replied_at；返回 AdminReviewDto。
  - `GET /questions`（`review:view`）query `productId`、`auditStatus`、`status`、`page`、`size` → `PageResult<AdminQuestionDto {id, productId, productName, userNickname, content, auditStatus, status, answerCount, createdAt, answers: [...]}>`。
  - `PUT /questions/{id}/audit`（`review:manage`，action「审核问答」）`{auditStatus: 0|2}`：0 通过→audit_status=0,status=1；2 驳回→audit_status=2,status=0。`PUT /questions/{id}/status`（`review:manage`，action「显示/隐藏问答」）`{status: 0|1}`；`DELETE /questions/{id}`（`review:manage`，action「删除问答」）软删除。`PUT /answers/{id}/audit`（`review:manage`，action「审核回答」）`{auditStatus, status?}` 同理。
  - `GET /sensitive-words`（`review:view`）query `keyword`、`page`、`size` → `PageResult<{id, word, status, createdAt}>`。
  - `POST /sensitive-words`（`review:manage`，action「新增敏感词」）`{word}`：去重 `CONFLICT`；返回项。
  - `DELETE /sensitive-words/{id}`（`review:manage`，action「删除敏感词」）软删除；`POST /sensitive-words/import`（`review:manage`，action「导入敏感词」）`{words: List<String>}`：去重插入，返回 `{importedCount, skippedCount}`。

### 跨模块行为
- `ProductQuery`：`getSkuSnapshots`（含库存 via port，活动报价 via port；商品/规格不存在不返回）、`getProduct`、`getProductCards`、`getCategoryTree`、`addSales(skuId, quantity)`（pms_product_sku.sales_count +qty，同时 pms_product.sales_count +qty）、`getReviewSummary(productId)`、`getReviewBriefById`、`allSkuSnapshots()`。
- `ProductReviewCommand.createReview`：校验 rating 1–5、content ≤500、images ≤9、orderItemId 唯一（`REVIEW_ALREADY_EXISTS`）；敏感词命中（启用词包含于内容）→ `audit_status=1, is_show=0`，否则 `audit_status=0, is_show=1`；对 `is_anonymous` 在查询时显示「匿名用户」；返回 id。
- `ProductOrderUsagePort` 由 order 模块实现，app 绑定。
- 定时任务：`HotKeywordJob`（每 2 小时）刷新 `CacheKeys.hotKeywords()` 热搜词（Top 10，可按品牌名+热销商品关键词生成并写入 Redis）；`/search/hot` 读缓存失败时使用默认词 `["手机","笔记本","耳机","手表","电视","秒杀","新品"]`；`/search/suggest?keyword=` 长度 ≥2，最多 8 条（商品名 LIKE + 类目名 + 热搜词去重）。

---

## 3. inventory 模块（`inventoryKoinModule`）

表：`inv_stock`、`inv_stock_log`、`inv_reservation`、`inv_stocktake`、`inv_stocktake_item`、`inv_stock_order`、`inv_stock_order_item`。`InventoryCore` 实现并绑定 `InventoryCommand`（含只读 `InventoryQuery`）；`SkuStockPort` 由独立叶子适配器 `InventoryStockQueryAdapter` 实现（只依赖库存表 + `CacheClient`，不注入 product Bean）。依赖 `CacheClient`（Lua + 库存 key）、`ProductQuery`、`ArrivalNotifyPort`、`BizNoGenerator`、`LockExecutor`（可选）。

### 核心规则
- `inv_stock.stock`=在库总量；`locked_stock`=预占；可用 = stock - locked（最小 0）。
- Redis key `CacheKeys.stockKey(skuId)` 存**可用库存**（无 TTL，`setPersistent`）。应用/调整/回补时与 DB 同步；`reserve` 用 Lua 原子：先检查全部 key 的可用量是否足够，足够再统一 DECRBY。key 不存在（返回 2）时从 DB 初始化后重试一次。
- Lua 预占脚本（KEYS=stockKeys，ARGV=需要数量）：
  ```lua
  local n = #KEYS
  for i = 1, n do
    local cur = tonumber(redis.call('GET', KEYS[i]) or '-1')
    local need = tonumber(ARGV[i])
    if cur < 0 then return {2, i, 0} end
    if cur < need then return {1, i, cur} end
  end
  for i = 1, n do redis.call('DECRBY', KEYS[i], tonumber(ARGV[i])) end
  return {0}
  ```
  通过 `cache.evalList(script, keys, args)` 获取 `List<Any?>`（Long 值）。
- `reserve(orderNo, items, ttl=1200)`：按 skuId 汇总数量（重复 SKU 相加）；若已有 `inv_reservation` 记录：status 0/1 返回成功幂等，status 2/3 返回失败；初始化缺失 key；执行 Lua；失败返回 `ReserveResult(false, failSkuId, available, "库存不足")`；成功后在 `dbTx` 中：为每个 SKU 条件更新 `inv_stock` 使 `locked_stock + qty <= stock`（条件不满足抛异常触发回滚），写流水（change_type=2，change_qty=-qty，before/after 记录，biz_no=orderNo，remark="下单预占"）；插入 `inv_reservation`（status=0，expire_at=now+ttl，items_json）；任一步失败则执行释放 Lua（INCRBY 回去）并返回失败。
- `confirm(orderNo)`：查 reservation；status=1 → true；status=2/3 → false；status=0 → `dbTx`：更新 status=1, confirmed_at；每个 SKU 条件更新 `stock = stock - qty AND locked_stock = locked_stock - qty`（条件 `locked_stock >= qty AND stock >= qty`），写流水（change_type=4，change_qty=-qty）；Redis 不变；返回 true。
- `release(orderNo)`：status=2 → true；status=1 → false；status=0 → `dbTx` 更新 status=2, released_at；每个 SKU `locked_stock -= qty`（条件 locked>=qty），写流水（change_type=3，change_qty=+qty）；Redis 对这些 key 执行 Lua INCRBY qty（若 key 不存在则以 DB 新可用初始化）；返回 true。
- `restore(skuId, qty, bizNo, reason, operatorId)`：`dbTx` 更新 stock += qty，写流水 change_type=5 change_qty=+qty；Redis 同步（存在则 INCRBY，不存在设 DB 可用）；返回 true。
- `adjust(skuId, changeType, quantity, reason, operatorId)`：changeType ∈ {0入库, 1出库, 6盘点调整}（其它抛 PARAM_ERROR）。入库：stock += quantity；出库：stock -= quantity 且需 `stock - locked_stock >= quantity`（否则 `STOCK_NOT_ENOUGH`）；盘点调整：quantity 为有符号增量（可负），调整后 `stock - locked_stock >= 0`。写流水（0/1/6，change_qty=有符号变动值）；Redis key 同步为新可用（存在则 INCRBY 差额，不存在则 SET）；返回 StockInfo。
- `initStock(skuId, productId, stock, threshold=5)`：若 `inv_stock` 已有该 sku 则忽略；否则插入（stock=max(0,stock), locked=0），写流水 change_type=7 change_qty=+stock，Redis SET 可用；幂等。
- `SkuStockPort.availableStock(skuIds)`：查 inv_stock 返回 `(stock - locked).coerceAtLeast(0)`（缺行返回 0 不包含或包含 0；建议包含 0）；`getStocks` 返回 StockInfo map；`allStocks()` 全部。
- 定时任务：`ReleaseExpiredReservationsJob` 每分钟：status=0 且 expire_at < now 的 reservation 调 `release`。`InventoryReconcileJob` 每日 02:00：比对所有 SKU 的 DB 可用与 Redis 值，有差异则 Redis 以 DB 为准覆盖并记录日志（可写流水 remark"对账校准"或仅日志）。

### 后台 `/api/admin/inventory`
- `GET /stocks`（`inventory:view`）query `keyword`、`productId`、`skuCode`、`categoryId`、`lowStockOnly`、`page`、`size` → `PageResult<StockItemDto {skuId, productId, skuCode, productName, skuName, categoryId, imageUrl, stock, lockedStock, available, lowStockThreshold, lowStock, salesCount}>`（商品信息经 `ProductQuery.getSkuSnapshots` 获取；keyword 匹配商品名/SKU 名/编码）。
- `GET /alerts`（`inventory:view`）→ 低库存列表（available <= lowStockThreshold），同 StockItemDto 列表（不分页或按 available 升序）。
- `POST /stocks/adjust`（`inventory:adjust`，action「调整库存」）`{skuId, changeType, quantity, reason}`（quantity 对 6 为有符号整数，其余正整数；reason 必填）；调 `adjust`；`opObjectId = skuId`，`opSummary` 记录前后库存；返回 StockItemDto。
- `GET /logs`（`inventory:log`）query `skuId`、`productId`、`changeType`、`bizNo`、`startDate`、`endDate`、`page`、`size` → `PageResult<StockLogDto {id, skuId, productId, productName, skuName, skuCode, changeType, changeTypeText, changeQty, beforeStock, afterStock, beforeLocked, afterLocked, bizNo, remark, operatorId, createdAt}>`。changeTypeText：0入库 1出库 2下单锁定 3释放锁定 4支付扣减 5退款回补 6盘点调整 7初始入库。
- `GET /stocktakes`（`inventory:stocktake`）query `status`、`page`、`size` → `PageResult<StocktakeItemDto {id, stocktakeNo, status, remark, operatorId, itemCount, diffCount, createdAt, finishedAt}>`。
- `POST /stocktakes`（`inventory:stocktake`，action「创建盘点单」）`{skuIds?: List<Long>}`：未传则全部库存；生成盘点单号 `ST`+BizNo；每个 SKU 生成 item（system_stock=当前 stock, actual_stock=同, diff=0）；返回详情。
- `GET /stocktakes/{id}`（`inventory:stocktake`）→ `{...盘点单字段, items: [StocktakeItemRow {id, skuId, skuCode, productName, skuName, systemStock, actualStock, diffQty}]}`。
- `PUT /stocktakes/{id}/items`（`inventory:stocktake`，action「录入盘点结果」）`{items: [{itemId, actualStock}]}`：仅 status=0；更新 actual_stock 与 diff_qty=actual-system；返回详情。
- `POST /stocktakes/{id}/finish`（`inventory:stocktake`，action「完成盘点」）`{items?: [{itemId, actualStock}]}`：可先保存传入的实盘数；仅 status=0；对 diff!=0 的行调用库存调整（type 6，quantity=diff，reason="盘点单 {no}"，bizNo=stocktakeNo）；更新 status=1, finished_at；返回详情。
- `POST /stocktakes/{id}/cancel`（`inventory:stocktake`，action「取消盘点」）：仅 status=0 → status=2；返回详情。
- 路由 basePath：`/api/admin/inventory`。

---

## 4. cart 模块（`cartKoinModule`）

表：`oms_cart_item`。实现并绑定 `CartApi`。依赖 `ProductQuery`、`SettingProvider`（`max_cart_items` 默认 50，`freight_free_threshold` 默认 99）。

### 前台 `/api/portal/cart`（全部 portal 鉴权）
`CartView` 结构：
```
{ items: [CartItemDto], summary: { totalQuantity, selectedCount, selectedGoodsAmount, freeShippingThreshold, gapToFreeShipping, allSelected, validCount, invalidCount } }
CartItemDto { id, skuId, productId, productName, subtitle, skuName, specValues: Map, imageUrl, price, originalPrice, marketPrice, memberPrice, activityPrice?, effectivePrice, quantity, selected: Boolean, subtotal, stockAvailable, maxQuantity, valid: Boolean, invalidReason: String }
```
- `GET ""` → CartView：按 created_at desc；商品快照经 `ProductQuery.getSkuSnapshots`；无效原因：SKU 不存在「商品已失效」、下架/禁用「商品已下架」、库存 0「已售罄」、库存不足但仍展示（valid=false，invalidReason「库存不足，仅剩 N 件」，除非 qty > stock）；`maxQuantity = min(库存, perUserLimit>0?limit:99, 99)`；`subtotal = effectivePrice * quantity`；`selectedGoodsAmount` 只统计 valid 且 selected 的行；`gapToFreeShipping = max(0, threshold - selectedGoodsAmount)`；`allSelected` = 有效行全选且至少一行有效。**注意**：库存与上下架实时校验。下架商品即使 selected 也标记 invalid 且不计入金额。
- `GET /count` → `{count, itemCount}`（count=有效/所有条目数量之和，按所有行 selected? 购物车角标通常为总数量：返回所有行数量之和；`selectedCount` 用 selected；简单返回 `{count=总数量, itemCount=行数}`）。
- `POST /items` `{skuId, quantity}`（quantity 1..99）：快照不存在→`SKU_NOT_FOUND`；下架→`PRODUCT_OFF_SHELF`；库存 0→`STOCK_NOT_ENOUGH`；新增/累加后超过 `maxQuantity`→ `PURCHASE_LIMIT_EXCEEDED`（若由库存导致用 `STOCK_NOT_ENOUGH`；消息包含可加数量）；购物车行数上限 `max_cart_items`（新 SKU 且达上限 → `CONFLICT`「购物车已满」）；upsert 并置 selected=1；返回 CartView。
- `PUT /items/{id}` `{quantity?, selected?}`：归属校验（`CART_ITEM_NOT_FOUND`）；quantity 非法（<1 或 >max）→ `CART_ITEM_INVALID`/`STOCK_NOT_ENOUGH`；更新后返回 CartView。
- `POST /select-all` `{selected}`：更新该用户所有行；返回 CartView。
- `DELETE /items/{id}`：物理删除归属行；返回 CartView。
- `POST /remove` `{ids: List<Long>}`：批量物理删除归属行；返回 CartView。
- `POST /clear` `{onlyInvalid?: Boolean}`：onlyInvalid=true 时仅删除失效行（按当前快照判定），否则清空；返回 CartView。
- `POST /merge` `{items: [{skuId, quantity}]}`：游客本地购物车合并；对每项校验（不存在/下架/库存0/达上限 → 跳过并记录原因）；已存在行数量相加截断到 maxQuantity；返回 `{mergedCount, skipped: [{skuId, reason}], cart: CartView}`。

### CartApi 实现
- `getLines(userId, cartItemIds?)`：ids 为 null → 返回该用户 selected=1 的行；否则返回 id in ids 且属于该用户的行（保持请求顺序）。
- `removeLines(userId, ids)`：物理删除归属行，返回删除行数。
- `count(userId)`：行数。
- `addItem(userId, skuId, quantity)`：复用加购逻辑（不要求登录态细节；捕获 BizException 返回 `AddCartResult(false, reason=message)`，成功返回 itemId）。

---

## 5. order 模块（`orderKoinModule`）

表：`oms_order`、`oms_order_extra`、`oms_order_item`、`oms_order_status_log`、`oms_order_delivery`、`oms_order_idempotency`。实现并绑定 `OrderAftersaleApi`、`OrderReportApi`、`ProductOrderUsagePort`。依赖：`ProductQuery`、`InventoryCommand`、`MarketingQuery`、`MemberQuery`、`PaymentApi`、`CartApi`、`SettingProvider`、`EventPublisher`、`BizNoGenerator`、`LogisticsProvider`、`CacheClient`（可选）。EventHandler：`PaymentSucceededHandler`（consumerName `order-payment-succeeded`，订阅 `Topics.PAYMENT_SUCCEEDED`）。

### 价格计算（服务端唯一口径，金额全走 `Money`）
1. 取每行 `CheckoutLine(lineKey, skuId, productId, categoryId, originalUnitPrice=sku.price, memberPrice=if(member_price_enabled) sku.memberPrice else 0, activityPrice=offer?.activityPrice, activityId=offer?.activityId, quantity)`；若 offer.activityType==4（新人专享）且 `!memberQuery.isNewUserWithinDays(userId, 7)` 则忽略该 offer；若 offer.limitPerUser>0 且 qty>limit → `ACTIVITY_LIMIT_EXCEEDED`；`line.unitPrice = PricingRules.effectiveUnitPrice(...)`；`lineAmount = unitPrice*qty`。
2. `goodsAmount = Σ lineAmount`。
3. 优惠券：`MarketingQuery.calculateCoupon(userId, couponRecordId, goodsAmount, lines)` → `discountAmount` 与 `allocatedByLine`（无券为 0/空）；不可用抛 `COUPON_NOT_APPLICABLE`。
4. 积分：`pointsPerYuanDeduct` 默认 100；`pointsDeductRate` 默认 0.2；`maxDeductPoints = floor(min(goodsAmount * pointsDeductRate, goodsAmount - couponDiscount) * pointsPerYuanDeduct)`；再与余额、`requestedPoints` 取小（若 usePoints=false 则 0）；`pointAmount = points / pointsPerYuanDeduct`（保留 2 位，积分整数保证精确）。
5. 运费：`totalWeight = Σ sku.weight * qty`（kg）；`baseFee = 0` 若 `goodsAmount >= freight_free_threshold`(99)，否则 `freight_base_fee`(10) + `max(0, ceil(totalWeight - freight_base_weight_kg))*freight_extra_per_kg`（首重 1kg，续重不足 1kg 按 1kg）；若地址省份包含任一 `freight_remote_provinces` 中的省份（contains）加 `freight_remote_surcharge`(15)；四舍五入 2 位。无地址时运费按 0 且 `needAddress=true`（仅预览）。
6. `payAmount = goodsAmount - couponDiscount - pointAmount + freightAmount`（不得为负）。
7. 分摊：`couponAlloc = Money.allocate(couponDiscount, eligibleLines lines)`（由 marketing 返回）；积分按**全部行**金额比例 `Money.allocate(pointAmount, allLines)`；活动/会员优惠行级：`(originalPrice - unitPrice)*qty` 已隐含在 item 的 `price`/`originalPrice` 中。
8. 订单 item：`goodsAmount = lineAmount`；`couponAmount = couponAlloc[line]`；`pointAmount = pointAlloc[line]`；`discountAmount = (originalPrice - unitPrice)*qty + couponAmount + pointAmount`；`payAmount = goodsAmount - couponAmount - pointAmount`；`costPrice=sku.costPrice`；`activityId`、`activityPrice`。
9. 订单：`goodsAmount`、`freightAmount`、`couponAmount`、`pointAmount`、`discountAmount = Σ item.discountAmount`、`payAmount`、`costAmount = Σ sku.costPrice*qty`、`couponRecordId`、`pointsUsed`。

### 前台 `/api/portal/checkout`
- `POST /preview`（portal）请求 `PreviewRequest {cartItemIds?: List<Long>, items?: List<{skuId, quantity}>, addressId?: Long, couponRecordId?: Long, usePoints?: Boolean, pointsToUse?: Int?}`：
  - 行来源：`items` 优先（立即购买），否则 `cartApi.getLines(userId, cartItemIds)`；为空 → `CART_EMPTY`。合并同 SKU 数量并校验 1..99。
  - 返回 `PreviewResponse`：
    `{items: List<PreviewItem {lineKey, skuId, productId, productName, skuName, specValues, imageUrl, unitPrice, originalPrice, quantity, lineAmount, activityId, activityName, activityType, stockAvailable, valid, invalidReason}>, addressId: Long?, addresses: List<AddressDto>, needAddress: Boolean, goodsAmount, freightAmount, couponAmount, pointAmount, pointsUsed, discountAmount, payAmount, freeShippingThreshold, gapToFreeShipping, coupons: List<CouponOption {recordId, couponName, couponType, amount, discountRate, minAmount, validEndAt, discountAmount, applicable, reason}>, selectedCouponRecordId: Long?, points: {balance, maxDeductPoints, maxDeductAmount, pointsPerYuanDeduct, deductRate}, priceChanged: Boolean}`
    - `coupons`：取该用户未使用且未过期的券（marketing 仅提供可用券 → 用 `getUsableCoupons`；每个通过 `calculateCoupon` 计算折扣，按 discountAmount 降序）；`selectedCouponRecordId`：请求指定则用之（不可用则 applicable=false, discountAmount=0 并在 reason 说明），否则默认选最优可用券（如 usePoints/coupon 未显式取消；提供 `couponRecordId=0` 表示不用券）；`couponAmount` 按所选券计算。
    - 积分按 preview 参数：`pointsToUse` 显式传则用；`usePoints=true` 且未传则自动取最大值；否则 0。
    - `valid=false` 的行不参与金额计算，valid 为 false 时保留原因「商品已下架」/「商品已失效」/「库存不足，仅剩 N 件」；若所有行无效仍返回预览（提交时再拦截）。
    - `addressId`：请求传入且属于该用户 → 选中；否则默认地址；无地址 needAddress=true。`addresses` 用 `memberQuery.listAddresses(userId)`。
    - `priceChanged`：false（提交时再比对）。

### 前台 `/api/portal/orders`
- `POST ""`（portal，Header `Idempotency-Key` 必填，缺失 `paramError`）请求 `CreateOrderRequest {addressId, cartItemIds?, items?, couponRecordId?, usePoints?, pointsToUse?, remark (≤200), invoice?: {type: 1|2, title, taxNo?, email?}, source?: 0..4}`：
  - 处理顺序：
    1. 幂等：查 `oms_order_idempotency(userId, idemKey)` 且 expire_at > now → 返回已有订单摘要 `CreateOrderResponse {orderNo, payAmount, payDeadline, createdAt, idempotent: true}`（不再下单）。
    2. 地址：`memberQuery.getAddress(userId, addressId)` 不存在 → `ADDRESS_REQUIRED`。
    3. 构建行、快照、金额（同上）；任一行无效 → 对应业务错误（下架/失效/库存/限购）；库存检查以 `inventoryCommand.getStocks` 为准（available >= qty，否则 `STOCK_NOT_ENOUGH` 带 sku 名称与剩余量）。限购：`sku.perUserLimit>0 && qty>limit` → `PURCHASE_LIMIT_EXCEEDED`；每日限购校验（`per_user_sku_daily_limit` 默认 5，统计该用户今日非取消订单中同 sku 数量 + qty > 阈值 → `PURCHASE_LIMIT_EXCEEDED`）；每日下单次数（`per_user_daily_order_limit` 默认 20，今日订单数 ≥ 阈值 → `RATE_LIMITED`「今日下单次数已达上限」）；黑名单用户（`memberQuery.getMember(userId)?.status==1`）→ `BLACKLISTED`。发票若传：type 1/2、title 必填、企业需 taxNo、email 格式校验（`INVOICE_INVALID`）。
    4. 生成 orderNo = `biz.NoGenerator.next("")`（`yyyyMMdd` + 8 位）；now；payDeadline = now + `order_pay_timeout_minutes`(15)；lock 订单号唯一。
    5. 预占：`inventoryCommand.reserve(orderNo, items, ttl = timeout*60 + 300)`；失败 → 抛 `STOCK_NOT_ENOUGH`（消息含具体 SKU 名称与剩余 available）。活动库存：`marketingQuery.reserveActivityStock(orderNo, activityItems)`；失败 → `inventoryCommand.release(orderNo)` 后抛 `ACTIVITY_STOCK_NOT_ENOUGH`。
    6. 核销券：`couponRecordId>0` → `marketingQuery.useCoupon(recordId, userId, orderNo)`，失败则回滚预占/活动库存并抛 `COUPON_USED`；积分扣减：`pointsUsed>0` → `memberQuery.deductPoints(userId, pointsUsed, orderNo, "订单抵扣")`，失败（余额不足/并发）→ 回滚券（restoreCoupon）、预占、活动库存并抛 `POINTS_NOT_ENOUGH`。
    7. `dbTx` 插入 `oms_order`（status 0, pay_status 0, delivery_status 0, closed_by 0, source 默认 0, pay_deadline, ...）、`oms_order_extra`（收货快照、remark、发票抬头）、`oms_order_item`、状态流水（from=0,to=0,action="下单",operator_type=0,operator_id=userId,operator_name=省事用 nickname 或 "会员"）、`oms_order_idempotency`（expire_at = now + 10 分钟）、Outbox 事件 `Topics.ORDER_SUBMITTED`（payload `OrderSubmittedEvent`）；调用 `cartApi.removeLines(userId, cartItemIds)`（若来自购物车）；如唯一键冲突（并发同 idemKey）→ 回滚补偿后查询已有订单返回 `idempotent: true`。
    8. 任意步骤失败：补偿调用 `inventoryCommand.release(orderNo)`、`marketingQuery.releaseActivityStock(orderNo)`、`marketingQuery.restoreCoupon(...)`、`memberQuery.restorePoints(...)`（仅对已完成步骤），再抛出原异常。
  - 返回 `CreateOrderResponse {orderNo, payAmount, payDeadline, createdAt, idempotent}`。
- `GET ""`（portal）query `status`（0..5，可省略）、`page`、`size` → `PageResult<OrderListItemDto {orderNo, orderStatus, payStatus, deliveryStatus, payAmount, goodsAmount, freightAmount, createdAt, payDeadline, paidAt?, cancelReason, items: List<{productId, skuId, productName, skuName, imageUrl, price, quantity}>, totalQuantity, actions: {canCancel, canConfirm, canExtend, canAfterSale, canRebuy}}>`，按 created_at desc。
- `GET /counts`（portal）→ `{status: {"0": n, "1": n, "2": n, "3": n, "4": n, "5": n}, afterSale: n}`（status5 数；afterSale 同）。
- `GET /{no}`（portal）→ `OrderDetailDto`：`{orderNo, orderStatus, payStatus, deliveryStatus, goodsAmount, freightAmount, couponAmount, pointAmount, discountAmount, payAmount, refundedAmount, pointsUsed, payMethod, source, payDeadline, createdAt, paidAt, deliveredAt, receivedAt, finishedAt, cancelledAt, cancelReason, autoConfirmAt, extendCount, receiver: {name, phone(明文或脱敏? 本人订单明文), province, city, district, address, postalCode}, buyerRemark, invoiceType, items: [{id, productId, skuId, productName, skuName, specValues, imageUrl, price, originalPrice, quantity, goodsAmount, couponAmount, pointAmount, payAmount, refundedQty, refundedAmount, reviewed, activityId}], statusLogs: [{fromStatus, toStatus, action, operatorType, reason, createdAt}], deliveries: [{companyCode, companyName, trackingNo, deliveredAt, remark}], payment: PaymentSnapshotDto?, invoice: InvoiceDto?}`。归属校验：非本人 `ORDER_NOT_BELONG_TO_USER`。payment 取 `paymentApi.getPaymentByOrder(orderNo)`；invoice 取 `paymentApi.getInvoiceByOrder(orderNo)`。
- `POST /{no}/cancel`（portal）`{reason?}`：仅 status=0（否则 `ORDER_CANNOT_CANCEL`）；条件更新 `WHERE order_status=0 AND pay_status=0` → status=4, cancelled_at, cancelled_by? closed_by=1, cancel_reason；流水 from=0,to=4,action="用户取消",operator_type=0；Outbox `ORDER_CANCELLED`；成功后补偿释放：`inventoryCommand.release(no)`、`marketingQuery.releaseActivityStock(no)`、`restoreCoupon`（若 couponRecordId>0）、`memberQuery.restorePoints`（若 pointsUsed>0）；返回 `{orderNo, orderStatus: 4}`（失败补偿步骤 log 不抛）。
- `POST /{no}/confirm`（portal）：仅 status=2（`ORDER_CANNOT_CONFIRM`）；条件更新 2→3，delivery_status=2, received_at=now, finished_at=now；流水 action="确认收货"；Outbox `ORDER_COMPLETED`；之后 `memberQuery.grantPoints(userId, floor(payAmount * points_per_yuan), orderNo, "确认收货赠送")`（失败仅日志，不阻断）；返回 `{orderNo, orderStatus: 3}`。
- `POST /{no}/extend-receipt`（portal）：仅 status=2 且 extend_count=0（`ORDER_CANNOT_EXTEND`）；`auto_confirm_at += order_extend_days`(3 天)；extend_count=1；流水 action="延长收货"；返回 detail 或 `{autoConfirmAt}`。
- `GET /{no}/logistics`（portal）：查 `oms_order_delivery`（最新一条）；无 → `{delivered: false, companyName: "", trackingNo: "", state: "", traces: []}`；有 → 调 `LogisticsProvider.query(code, name, trackingNo)`，返回 `{delivered: true, companyCode, companyName, trackingNo, deliveredAt, state, traces: [{time, description, location}]}`。
- `POST /{no}/rebuy`（portal）：逐 item 调 `cartApi.addItem(userId, skuId, quantity)`（数量取原订单 quantity，min 99）；返回 `{addedCount, skipped: [{productName, reason}]}`。
- `POST /{no}/invoice`（portal）`{type, title, taxNo?, email}`：仅订单 status=3 且 pay_status in (1,3)（否则 `INVOICE_INVALID`「订单完成后可申请发票」）；校验字段与邮箱；调用 `paymentApi.applyInvoice(InvoiceApplyCommand(orderId, orderNo, userId, type, title, taxNo, email, payAmount, "商品明细"))`；返回 InvoiceDto；同时更新 order.invoice_type（可选）。
- 前台积分/购物车要求登录（auth=true）。

### 后台 `/api/admin/orders`
- `GET /orders`（`order:view`）query：`orderNo`、`userId`、`mobile`（收货手机号）、`receiverName`、`productName`、`status`、`payStatus`、`payMethod`、`startDate`、`endDate`、`page`、`size` → `PageResult<AdminOrderItemDto {id, orderNo, userId, receiverName, receiverPhone, orderStatus, payStatus, deliveryStatus, payMethod, source, goodsAmount, freightAmount, payAmount, refundedAmount, itemCount, productSummary(首个商品名+等N件), createdAt, paidAt, deliveredAt, trackingNo}>`（按 created_at desc）。
- `GET /orders/{no}`（`order:view`）→ `AdminOrderDetailDto`：在 `OrderDetailDto` 基础上加 `userId, memberNickname?, adminRemark, costAmount, statusLogs(含 operatorName), deliveries(全部), payment, invoice, aftersales? 无（前端单独查）`。用户昵称可从 memberQuery.getMember(userId)。
- `POST /orders/{no}/price`（`order:price`，action「订单改价」）`{payAmount: String, reason}`：仅 status=0；`reason` 必填；`newPay = Money.of(req.payAmount)`；`newPay > 0`；`newPay <= 原 pay_amount`（不支持加价，`ORDER_PRICE_INVALID`）；若 `order_price_min_cost_enabled`(true)：`newPay + freightAmount? 阈值：newPay - freightAmount >= costAmount`？简化：`newPay >= costAmount`（`ORDER_PRICE_INVALID`「改价金额不得低于成本价」）；更新 pay_amount、discount_amount += (oldPay - newPay)；写流水 action="后台改价" reason；调用 `paymentApi.cancelPendingPayments(no)`；Outbox `ORDER_PRICE_CHANGED` payload `OrderPriceChangedEvent`；返回 detail。`opSummary = "改价 old -> new，原因: ..."`。
- `POST /orders/{no}/remark`（`order:remark`，action「修改商家备注」）`{remark (≤300)}`：更新 `oms_order_extra.admin_remark`；返回 detail。
- `POST /orders/{no}/deliver`（`order:deliver`，action「订单发货」）`{expressCompanyCode, expressCompanyName, trackingNo, remark?}`：仅 status=1（否则 `ORDER_DELIVER_INVALID`）；单号非空且全局唯一（`TRACKING_NO_EXISTS`）；插入 delivery（delivered_by=adminId）；更新 order status 2, delivery_status=1, delivered_at=now, auto_confirm_at = now + order_auto_confirm_days；流水 action="发货"；Outbox `ORDER_DELIVERED`；返回 detail。`opObjectId = orderNo`。
- `POST /orders/batch-deliver`（`order:deliver`，action「批量发货」）`{items: [{orderNo, expressCompanyCode, expressCompanyName, trackingNo, remark?}]}`（≤200）：逐条独立处理（单条失败不影响其他），返回 `{successCount, failCount, results: [{orderNo, success, message}]}`。
- `POST /orders/{no}/deliver/update`（`order:deliver`，action「修改物流单号」）`{trackingNo, expressCompanyCode?, expressCompanyName?, reason}`：仅已发货且 `delivered_at >= now - 24h`；tracking 唯一（排除自身）；更新 delivery tracking_no、公司、modify_reason、modified_at；流水 action="修改物流单号" reason；返回 detail。
- `POST /orders/{no}/close`（`order:close`，action「关闭订单」）`{reason}`：仅 status=0（已支付关闭需走售后/退款）；条件更新 status=4, closed_by=3, cancelled_at, cancel_reason；流水 action="后台关闭"；Outbox `ORDER_CANCELLED`；补偿释放库存/活动库存/券/积分；返回 detail。
- `POST /orders/{no}/address`（`order:address`，action「修改收货地址」）`{receiverName, receiverPhone, province, city, district, detailAddress, postalCode?, reason}`：仅 status=1；更新 `oms_order_extra` 快照；流水 action="修改收货地址" reason；返回 detail。
- `GET /orders/export`（`order:export`）：同列表过滤；上限 50000 行（超出 `EXPORT_TOO_LARGE`）；生成 CSV（UTF-8 BOM）`FileResult("orders_yyyyMMddHHmmss.csv","text/csv; charset=utf-8", bytes)`；列：订单号,下单时间,订单状态,支付状态,支付方式,商品名称,规格,数量,单价,实付金额,收货人,收货电话,省,市,区,详细地址,快递公司,快递单号,买家备注,商家备注。
- `GET /orders/abnormal`（`order:view`）→ 异常订单列表（pay_status in (1,3) 且 status=0，或 status=4 且 pay_status in (1,3)），返回 AdminOrderItemDto 列表。
- 路由 basePath：`/api/admin/orders`。

### 订单状态机与 EventHandler
- 允许流转仅：0→1（支付成功）、0→4（取消/超时/后台关闭）、1→2（发货）、1→4（全部商品仅退款完成）、2→3（确认收货/自动确认/退货退款完成）、3→5（申请售后）、5→3（售后关闭/完成）、3→4?（已完成不支持取消）。所有更新必须条件 `WHERE order_status = 期望状态`（乐观并发），失败返回对应错误。
- `PaymentSucceededHandler.handle(event)`：解析 `PaymentSucceededEvent`；查订单：
  - 订单不存在：日志忽略（或退款? 记日志）。
  - `order_status == 0`：条件更新 0→1，pay_status=1，pay_method=channel，paid_at=事件时间；流水 action="支付成功", operator_type=2；Outbox `ORDER_PAID`（payload `OrderPaidEvent`）；调用 `inventoryCommand.confirm(orderNo)`、`marketingQuery.confirmActivityStock(orderNo)`、`productQuery.addSales`（逐 item）；`op`无；若 `inventory.confirm` 失败：日志告警并继续（或进入异常；不抛异常避免重复重试覆盖状态）。
  - `order_status == 4`（已取消/已关闭）：调用 `paymentApi.createRefund(RefundCommand(orderId, orderNo, paymentNo, afterSaleNo="", amount, reason="订单已关闭自动退款", operatorType=2, operatorId=0))`；写流水 action="关单后支付自动退款"。
  - `order_status in 1..5`：重复支付检查：`paymentApi.getPaymentByOrder(orderNo)` 若其 paymentNo == 本次 paymentNo 且已支付 → 跳过（幂等）；否则调用 `paymentApi.createRefund(... reason="重复支付自动退款")`。
  - Handler 内异常向上抛出由 Outbox 重试；保证幂等（消费表 + 状态检查）。
- `OrderAftersaleApi`：
  - `getOrder` / `getOrderItem` / `getOrderItems` 按 no/id 查（关联 extra 返回 receiver 字段）。
  - `canApplyAfterSale(orderNo, itemId, type)`：订单归属由 aftersale 校验；状态规则：status=5 → 不允许「订单存在处理中的售后」；status=0/4 → 不允许；type=0 允许 status ∈ {1,2}；type=1/2 允许 status ∈ {2,3} 且若 status=3 则 `finishedAt`（无则 receivedAt? 用 finishedAt/createdAt）在 `aftersale_apply_days`(7) 天内，否则 `AFTER_SALE_EXPIRED`；item 需属于订单；`refundedQty >= quantity` → 不允许「该商品已全额退款」；返回 `AfterSaleEligibility(allowed, reason, maxQty=quantity-refundedQty, maxAmount=item.payAmount - item.refundedAmount)`。
  - `markAfterSaleInProgress`：status=3 → 条件更新 3→5，流水 action="申请售后"；status ∈ {1,2} 保持状态但写流水（action="申请售后"）；status=5 返回 true；其他 false。
  - `cancelAfterSale`：status=5 → 条件更新 5→3；其他不变；返回 true。
  - `completeAfterSale(...)`：事务内更新 item.refundedQty/refundedAmount（累加，不超过 quantity/payAmount）；更新 order.refundedAmount；pay_status：refunded>=payAmount → 2，refunded>0 → 3（type=2 换货且 refundAmount=0 不改）；订单状态：若 type=0 且 status=1：重新统计所有 item，若全部 `refundedQty >= quantity` → 条件更新 1→4（cancelled_at, closed_by=2, cancel_reason="售后全额退款"），否则保持 1；若 status=5 → 3；若 type=1 且 status=2 → 3（received_at=now, delivery_status=2, finished_at=now）；流水 action="售后完成"（reason 含 afterSaleNo）；返回 true。
  - `markItemReviewed`：item.reviewed=1；已 reviewed 返回 false。
  - `OrderReportApi.findOrders/findPaidOrders/findOrderItemsByOrderIds/findOrdersByUser`。
  - `ProductOrderUsagePort`：`oms_order_item` 统计 product_id / sku_id 行数（排除？所有历史订单都算关联；用 count>0）。
- 定时任务：
  - `CloseUnpaidOrdersJob` 每分钟：status=0 且 pay_deadline < now；条件更新 0→4（closed_by=2, cancel_reason="超时未支付"）；流水；Outbox ORDER_CANCELLED；补偿释放库存/活动库存/券/积分；`ORDER_PAY_TIMEOUT` 的关单前 1 分钟提醒可发布站内信事件（可选，用缓存标记避免重复）。
  - `AutoConfirmOrdersJob` 每小时：status=2 且 auto_confirm_at <= now；条件更新 2→3（delivery_status=2, received_at=now, finished_at=now）；流水 action="自动确认收货"；Outbox ORDER_COMPLETED；发放积分。

---

## 6. payment 模块（`paymentKoinModule`）

表：`pay_payment`、`pay_refund`、`pay_callback_log`、`pay_channel_bill`、`pay_channel_bill_item`、`pay_reconciliation_diff`、`fin_invoice`。实现并绑定 `PaymentApi`、`PaymentReportApi`。依赖 `PayChannelAdapter`、`EventPublisher`、`BizNoGenerator`、`SettingProvider`（可选）。

### 业务规则
- 支付单号 `PAY`+BizNo；退款单号 `REF`+BizNo；发票号 `INV`+BizNo；账单号 `BILL`+BizNo。
- `createPayment(cmd)`：校验 channel ∈ {1,2}（`PAYMENT_CHANNEL_UNSUPPORTED`），tradeType ∈ 0..3，amount>0；若该订单已有 status=1 支付单 → `DUPLICATE_PAYMENT`「订单已支付」；关闭该订单其它 status=0 的待支付单（status=2）；生成 paymentNo，调 `payChannelAdapter.createPayment(PayCreateRequest(paymentNo, orderNo, amount, subject, channel, tradeType, clientIp, notifyUrl="", returnUrl="", expireAt))`；插入 `pay_payment`（status=0, pay_url, provider=adapter.provider, expire_at）；返回 snapshot。
- `mockPay(paymentNo)`：仅 `adapter.provider == "mock"`（否则 `PAYMENT_CHANNEL_UNSUPPORTED`）；payment 不存在 `PAYMENT_NOT_FOUND`；status=1 幂等返回；status!=0 → `PAYMENT_STATUS_INVALID`；构造 transactionNo=`MOCKTX`+paymentNo，调用内部 `markSuccess(payment, txNo, paidAt=now, raw="mock-pay")`；返回 snapshot。
- `markSuccess(payment, txNo, paidAt, raw)`：`dbTx`：条件更新 `WHERE id=? AND status=0` → status=1, transaction_no=txNo, paid_at, callback_json=raw；若更新 0 行则幂等返回；写 Outbox `Topics.PAYMENT_SUCCEEDED`（payload `PaymentSucceededEvent(paymentNo, orderNo, userId, amount=Money.format(amount), channel, transactionNo, paidAt ISO)`）。若 `transaction_no` 唯一键冲突（同渠道流水重复）→ 视为已处理返回。
- `handleCallback(channel, headers, body)`：调用 `payChannelAdapter.parseCallback(channel, headers, body)`；null → 写 callback_log(verify_result=0) 并抛 `CALLBACK_SIGNATURE_INVALID`；payment 不存在 → `PAYMENT_NOT_FOUND`；校验 payment.channel==channel 且金额相等（否则写日志并抛 `PAYMENT_AMOUNT_MISMATCH`）；status=1 已成功 → 写日志 process_result="重复回调"，返回 true；status=2 已关闭：仍 markSuccess（订单侧会退款）或保持关闭并触发退款？按 FR-PAY-07：关单后回调到达自动全额退款并记录异常单——若 payment 已关闭，将其重新成功并发布事件，由订单侧（订单已取消）自动退款；简单做：markSuccess 即使 status=2 也更新为 1（条件 `status IN (0,2)`）。校验金额一致。**回调验签失败严禁修改状态**。
- `queryPayment(paymentNo)`：返回当前 snapshot（mock 不做远程查询；真实渠道可扩展）。
- `getPaymentByOrder(orderNo)`：优先返回 status=1 的（最新），否则最新创建的支付单（id desc）。
- `createRefund(cmd)`：定位支付单（cmd.paymentNo 为空用 getPaymentByOrder）；须 status ∈ {1,4}（`REFUND_FAILED`「当前支付状态不可退款」）；amount>0；`payment.refundedAmount + amount <= payment.amount`（否则 `REFUND_FAILED`「退款金额超过可退余额」）；若 afterSaleNo 非空且已有同 after_sale_no 且 status in (0,1,2) 的退款单 → 幂等返回该退款单结果；若同订单已有 status in (0,1) 的其它退款单 → `REFUND_STATUS_INVALID`「存在处理中的退款单」；创建 refundNo，插入 `pay_refund` status=0；调用 `adapter.refund(RefundChannelRequest(... payment.transactionNo ?: "", amount, reason, channel))`：成功 → 更新 refund status=2, channel_refund_no, processed_at, finished_at；支付单 refunded_amount += amount；pay_payment.status = if refunded >= amount then 3 else 4；Outbox `PAYMENT_REFUND_SUCCEEDED`（`RefundSucceededEvent`）；失败 → refund status=3, error_msg, retry_count=1, finished_at；Outbox `PAYMENT_REFUND_FAILED`（`RefundFailedEvent`）；返回 `RefundResult(success, snapshot, message)`。
- `retryRefund(refundNo)`：仅 status=3（失败）或 1；retry_count+1；重新调 adapter；成功则更新支付单退款累计与状态、发布成功事件；失败更新 error_msg/retry_count 并发布失败事件；返回结果。
- `cancelPendingPayments(orderNo)`：将该订单 status=0 的支付单更新为 status=2（已关闭）；幂等。
- 发票：`applyInvoice(cmd)`：校验 type 1/2、title、企业必填 taxNo（`INVOICE_INVALID`）；该订单已有 status 0/1 发票 → `CONFLICT`「该订单已申请发票」；生成 invoiceNo，插入 `fin_invoice` status=0；返回 snapshot。`getInvoiceByOrder(orderNo)`：最新一条（优先非红冲？取 id desc 第一条）。
- 定时任务：`CloseExpiredPaymentsJob` 每 5 分钟把 status=0 且 expire_at < now 的支付单置 status=2。

### 路由
- 回调 basePath `/api/portal/payments`：`POST /callback/wechat`、`POST /callback/alipay`（public）：取 `call.receiveText()` 与请求头 Map；调 `handleCallback(channel, headers, body)`；返回 `{received: true}`。回调日志写入 `pay_callback_log`（body、headers_json、verify_result、process_result）。
- 管理后台 basePath `/api/admin/finance`（权限见 PERMISSIONS）：
  - `GET /payments`（`finance:payment`）query `channel`、`status`、`orderNo`、`paymentNo`、`startDate`、`endDate`、`page`、`size` → `PageResult<PaymentAdminDto {id, paymentNo, orderId, orderNo, userId, channel, tradeType, amount, status, refundedAmount, transactionNo, provider, paidAt, expireAt, createdAt}>`。
  - `GET /refunds`（`finance:refund`）query `channel`、`status`、`orderNo`、`refundNo`、`startDate`、`endDate`、`page`、`size` → `PageResult<RefundAdminDto {id, refundNo, paymentNo, orderId, orderNo, afterSaleNo, userId, channel, amount, reason, status, channelRefundNo, errorMsg, retryCount, operatorType, operatorId, finishedAt, createdAt}>`。
  - `GET /bills`（`finance:bill`）query `channel`、`status`、`page`、`size` → `PageResult<BillDto {id, billNo, channel, billDate, fileName, totalCount, totalAmount, matchedCount, diffCount, status, importedBy, importedAt, createdAt}>`。
  - `POST /bills/import`（`finance:bill_import`，action「导入对账单」）`{channel: 1|2, billDate: "yyyy-MM-dd", fileName?, content: String}`（CSV 文本，列：`渠道交易号,支付单号,金额,类型(收款/退款),交易时间`，上限 5000 行）：创建 `pay_channel_bill`（status 1）+ `pay_channel_bill_item`；对每行：类型收款按 `transaction_no = 渠道交易号` 或 `payment_no = 支付单号` 匹配 `pay_payment`，金额一致→matched；金额不一致→diff(2, system_amount=payment.amount, channel_amount=行金额)；找不到→diff(1 短款, system=0, channel=行金额)；退款行匹配 `pay_refund.channel_refund_no` 同理；再扫描该账期（billDate 当日 00:00~24:00，按 paid_at）系统已成功但账单未出现的支付单→diff(0 长款, system=amount, channel=0)；写 `pay_reconciliation_diff`；更新 bill 统计；返回 `{bill: BillDto, diffs: List<DiffDto>}`。`opObjectId = billNo`。
  - `GET /reconciliation/diffs`（`finance:bill`）query `billId`、`status`、`page`、`size` → `PageResult<DiffDto {id, billId, channel, channelTradeNo, paymentNo, diffType, diffTypeText, systemAmount, channelAmount, status, handleRemark, handledBy, handledAt, createdAt}>`；diffTypeText：0长款 1短款 2金额不一致。
  - `POST /reconciliation/diffs/{id}/handle`（`finance:bill_import`，action「处理对账差异」）`{status: 1已处理|2已忽略, remark}`：更新 diff；返回 DiffDto。
  - `GET /invoices`（`finance:invoice`）query `status`、`orderNo`、`page`、`size` → `PageResult<InvoiceDto>`。
  - `POST /invoices`（`finance:invoice_manage`，action「新增发票」）`{orderId?, orderNo?, userId, type, title, taxNo?, email, amount, content?, remark?}`：手工登记/开票记录；返回 InvoiceDto。
  - `PUT /invoices/{id}/issue`（`finance:invoice_manage`，action「开具发票」）`{remark?}`：status=0 → 1，invoiced_at=now；返回 InvoiceDto。
  - `PUT /invoices/{id}/red-flush`（`finance:invoice_manage`，action「发票红冲」）`{remark?}`：status=1 → 2，red_flushed_at=now；返回 InvoiceDto。
  - `InvoiceDto {id, invoiceNo, orderId, orderNo, userId, type, title, taxNo, email, amount, content, status, invoicedAt, redFlushedAt, remark, createdAt}`
- `PaymentReportApi.findPayments/findRefunds(start,end)` 按 createdAt 范围（null 表示不限）返回全部。
- 注意：前台创建支付单、查询支付、模拟支付由 **app 聚合路由** `/api/portal/payments` 实现（调用 order.api + PaymentApi），不在 payment 模块内。

---

## 7. aftersale 模块（`aftersaleKoinModule`）

表：`aft_after_sale`、`aft_after_sale_log`。依赖 `OrderAftersaleApi`、`PaymentApi`、`InventoryCommand`、`ProductQuery`、`SettingProvider`、`EventPublisher`、`BizNoGenerator`。EventHandler 可选：`RefundResultHandler`（订阅 `Topics.PAYMENT_REFUND_SUCCEEDED` / `PAYMENT_REFUND_FAILED`，用于异步退款完成时推进售后单；同步创建退款路径需幂等避免重复推进）。

### 业务规则
- 售后单号 `AS`+BizNo。
- 状态：0待审核 1待寄回 2待收货 3退款中 4换货发货 5已完成 6已拒绝 7已关闭。
- 申请校验：`orderApi.getOrder(orderNo)` 归属（`AFTER_SALE_NOT_ALLOWED`「订单不存在或无权操作」）；`getOrderItem` 属于订单；`canApplyAfterSale(orderNo, itemId, type)` 不通过 → `AFTER_SALE_NOT_ALLOWED`/`AFTER_SALE_EXPIRED`；同一订单项存在 status in (0,1,2,3,4) 的售后 → `AFTER_SALE_STATUS_INVALID`「该商品有处理中的售后」；该订单项历史售后单数（不含已关闭/已拒绝? 文档「同一订单项最多 2 次售后申请」——统计全部记录）≥ 2 → `AFTER_SALE_LIMIT_EXCEEDED`；quantity 1..eligibility.maxQty；金额：type=2 时 applyAmount=0；否则 `applyAmount` 未传则 `Money.of(item.payAmount * quantity / item.quantity)`，传入则校验 `0 < applyAmount <= eligibility.maxAmount`（`AFTER_SALE_AMOUNT_EXCEEDED`）；类型 0 仅退款、1 退货退款、2 换货（`AFTER_SALE_ITEM_INVALID` 无效类型）；reasonCode 必填（字典值可不强校验）、描述 ≤500、图片 ≤5。
- 创建：插入 aft_after_sale（status 0），写 log（from=-? 用 0→0 action="提交申请", operator_type=0, operator_id=userId），`orderApi.markAfterSaleInProgress(orderNo, no)`；Outbox `Topics.AFTER_SALE_CREATED` payload JSON `{"afterSaleNo","orderNo","userId","type","status":0}`；返回详情。
- 取消（用户）：status ∈ {0,1} → 7 已关闭，close_reason="用户取消"；log；`orderApi.cancelAfterSale(orderNo, no)`；Outbox AFTER_SALE_UPDATED。
- 寄回：type ∈ {1,2} 且 status=1；`{companyName, trackingNo}` 非空；→ status=2, return_company_name, return_tracking_no, return_shipped_at；log；Outbox updated。
- 申诉：status=6 且 appeal_status=0；`{reason ≤500}` → appeal_status=1, appeal_text, appeal_at, status=0（重新待审核）；log action="用户申诉"；Outbox updated。
- 审核（admin）：仅 status=0（若为申诉重新审核也走此接口）；`approved=false`：rejectReason 必填 → status=6, reject_reason, audited_by, audited_at；log action="拒绝售后"；`orderApi.cancelAfterSale(orderNo, no)`；Outbox updated；返回详情。
  `approved=true`：`approvedAmount` 默认 applyAmount；校验 0 < approvedAmount <= applyAmount；audited_by/at；log；
  - type=0：status=3 退款中；调用内部 `executeRefund(no, approvedAmount, operatorType=1, operatorId)`；成功→ status=5 已完成、finished_at、refund_no、refund_amount? 用实际退款金额；库存回补：若订单原状态=1（待发货）则 `inventoryCommand.restore(item.skuId, quantity, orderNo, "售后仅退款回补", operatorId)`；`orderApi.completeAfterSale(orderNo, itemId, no, type=0, refundQty=quantity, refundAmount=amount)`；失败→保持 status=3，记录 error；Outbox updated；返回详情。
  - type=1：status=1 待寄回；返回详情。
  - type=2：status=1 待寄回；返回详情。
- 确认收货（admin）：仅 status=2；`{received: Boolean, remark?}`：
  - received=false：status=1 待寄回，close_reason=remark 或 "商品影响二次销售，已退回"；log action="退回商品"；Outbox updated；返回。
  - received=true：received_at=now；type=1：status=3 → 调 `executeRefund`；成功→ inventory.restore(item.skuId, quantity, orderNo, "退货入库", operatorId)（退款/退货入库回补）；`orderApi.completeAfterSale(type=1, refundQty=quantity, refundAmount=amount)`；status=5, finished_at；失败保持 status=3；type=2：status=4 换货发货；`inventoryCommand.restore(item.skuId, quantity, orderNo, "换货退回入库", operatorId)`；log；Outbox updated；返回。
- 执行退款（admin，`aftersale:refund`）：用于 status=3 重试/手动执行；`{amount?}`：amount 默认 approved_amount；若 refund_no 已存在且对应支付退款失败 → `paymentApi.retryRefund(refundNo)`；否则 `paymentApi.createRefund(RefundCommand(orderId, orderNo, paymentNo=paymentApi.getPaymentByOrder(orderNo)?.paymentNo ?: ""， afterSaleNo=no, amount, reason=reason_text, operatorType=1, operatorId))`；成功则按类型完成（同审核成功分支，含库存回补/订单回写，注意避免重复回补：仅当 aftersale 未完成时）；失败保持 3 并记录；返回详情。
- 换货发货（admin，`aftersale:exchange`）：仅 type=2 且 status=4；`{companyName, trackingNo}`；写 exchange 字段，exchange_delivered_at=now，status=5，finished_at；`inventoryCommand.adjust(item.skuId, 1, quantity, "换货重新发货", operatorId)`（扣减库存；若库存不足允许为负? adjust 出库会校验 available；换货已回补应足够，失败则记录不阻断？让 adjust 抛错则整单失败；可先校验）；`orderApi.completeAfterSale(orderNo, itemId, no, type=2, refundQty=0, refundAmount=0)`；log；Outbox updated；返回详情。
- 退款事件 Handler（`RefundResultHandler`）：`PAYMENT_REFUND_SUCCEEDED`：payload `RefundSucceededEvent`；按 afterSaleNo 查售后单；若 status=3 → 幂等完成（更新 refund_no、refund_amount、status=5/finished_at、库存回补、orderApi.completeAfterSale）；若已完成跳过。`PAYMENT_REFUND_FAILED`：若 status=3 记录 error 日志（不改变状态，等待重试）。consumerName=`aftersale-refund-result`。
- 定时任务：
  - `AutoAuditAfterSaleJob` 每 10 分钟：status=0 且 created_at <= now - `aftersale_audit_timeout_hours`(72)：系统自动同意（approved 逻辑同审核通过，operatorType=2, operatorId=0；仅退款自动执行退款；退货/换货进入待寄回）；log action="超时自动同意"；Outbox updated。
  - `CloseUnshippedAfterSaleJob` 每小时：status=1 且 audited_at <= now - `aftersale_return_days`(7) → status=7 已关闭，close_reason="超时未寄回"；`orderApi.cancelAfterSale`；log。
  - （可选）`RemindAuditAfterSaleJob`：48 小时未审核提醒运营（写站内信或日志）；可省略。

### 路由
- 前台 basePath `/api/portal/after-sales`（全部 portal 鉴权）：
  - `POST ""`：请求 `ApplyAfterSaleRequest {orderNo, orderItemId, type, reasonCode, reasonText?, description?, images?: List<String>, quantity, applyAmount?: String}`；返回 `AfterSaleDetailDto`。
  - `GET ""` query `status`、`page`、`size` → `PageResult<AfterSaleListItemDto {afterSaleNo, orderNo, orderItemId, type, status, reasonText, quantity, applyAmount, approvedAmount, refundAmount, productName, skuName, imageUrl, createdAt, updatedAt, appealStatus}>`（本人）。
  - `GET /{no}` → `AfterSaleDetailDto`：所有售后字段 + `order: {orderNo, orderStatus, payAmount}` + `item: {productId, skuId, productName, skuName, imageUrl, price, quantity, payAmount}` + `logs: [{fromStatus, toStatus, action, operatorType, operatorName, remark, createdAt}]`。归属校验。
  - `POST /{no}/cancel` `{reason?}`；`POST /{no}/ship-back` `{companyName, trackingNo}`；`POST /{no}/appeal` `{reason}`；返回 detail。
- 后台 basePath `/api/admin/after-sales`：
  - `GET ""`（`aftersale:view`）query `status`、`type`、`orderNo`、`afterSaleNo`、`userId`、`startDate`、`endDate`、`page`、`size` → `PageResult<AdminAfterSaleItemDto>`（含列表字段 + `userId, orderItemId, description, images, rejectReason, auditedAt, remainingHours: Double, overdue: Boolean, refundNo, returnCompanyName, returnTrackingNo`）。`remainingHours` 仅 status=0 计算（审核截止 = createdAt + 72h - now，小时两位小数；≤0 overdue=true）。
  - `GET /{no}`（`aftersale:view`）→ 详情（同前台 detail + 管理字段 + `item` + `order` + logs）。
  - `GET /stats`（`aftersale:view`）query `startDate`、`endDate` → `{total, pending, completed, rejected, refundAmountTotal, byReason: [{reasonCode, reasonText, count, amount}], byType: [{"type": 0, count}], avgHandleHours}`。
  - `POST /{no}/audit`（`aftersale:audit`，action「售后审核」）`{approved, rejectReason?, approvedAmount?}` → detail。
  - `POST /{no}/confirm-receipt`（`aftersale:receive`，action「售后收货确认」）`{received, remark?}` → detail。
  - `POST /{no}/refund`（`aftersale:refund`，action「执行退款」）`{amount?}` → detail。
  - `POST /{no}/exchange-deliver`（`aftersale:exchange`，action「换货发货」）`{companyName, trackingNo}` → detail。

---

## 8. marketing 模块（`marketingKoinModule`）

表：`mkt_coupon`、`mkt_coupon_scope`、`mkt_coupon_record`、`mkt_activity`、`mkt_activity_item`、`mkt_activity_order`。实现并绑定 `MarketingQuery`、`ActivityOfferPort`、`MarketingAdminQuery`、`MarketingStatQuery`。依赖 `ProductQuery`、`MemberQuery`、`CacheClient`、`BizNoGenerator`、`LockExecutor`（可选）。

### 核心规则
- 编号：券 `CPN`+BizNo、券记录 `CR`+BizNo、活动 `ACT`+BizNo、活动预占以 orderNo 为键。
- 券计算 `calcCoupon`：按 `scope_type` 过滤行：0 全部行；1 行 `categoryId in scopeIds`；2 行 `productId in scopeIds`。`eligibleAmount = Σ line.lineAmount`；若 `eligibleAmount < minAmount` → 不可用（reason「未满使用门槛」）；type 0/2：`discount = min(amount, eligibleAmount)`；type 1：`discount = Money.of(eligibleAmount * (1 - discountRate))`，若 `maxDiscountAmount > 0` 则 `min(discount, maxDiscountAmount)`，再与 `eligibleAmount` 取小；`allocated = Money.allocate(discount, eligibleLines.associate { lineKey to lineAmount })`。返回 `CouponAllocation(discount, allocated)`。
- `getUsableCoupons(userId, goodsAmount, lines)`：用户 status=0 且 `valid_start_at <= now <= valid_end_at` 的记录，join `mkt_coupon` status=1；对每个尝试 calcCoupon，可用则返回 `CouponRecordSnapshot`（含 scopeIds 从 `mkt_coupon_scope` 读取），按折扣金额降序。若券适用范围为空导致 eligible=0 → 不可用。
- `calculateCoupon(userId, recordId, goodsAmount, lines)`：记录不存在/非本人 → `COUPON_RECORD_NOT_FOUND`；status!=0 → `COUPON_USED`；过期 → `COUPON_EXPIRED`；券停用/作废 → `COUPON_DISABLED`；不满足门槛/范围 → `COUPON_NOT_APPLICABLE`；否则返回计算。
- `useCoupon(recordId, userId, orderNo)`：事务内条件更新 record `WHERE id=? AND user_id=? AND status=0 AND valid_end_at >= now` → status=1, used_at=now, order_no=orderNo；0 行则按原因抛错；`mkt_coupon.used_count += 1`；返回 true。
- `restoreCoupon(recordId, userId, orderNo)`：仅 `status=1 AND order_no=orderNo` 时：若 `valid_end_at < now` → status=2（过期），否则 status=0；used_at=null, order_no=""；used_count -= 1（不小于 0）。幂等。
- 活动报价 `getOffer(skuId)` / `bestOffers(skuIds)`：查 status=1 且 `start_at <= now <= end_at` 且 type ∈ {0,3,4} 的活动；join `mkt_activity_item` 且 `sku_id in skuIds`；`activity_price > 0`；若 `activity_stock > 0` 且 `sold_count + locked_count >= activity_stock` 则跳过（售罄）；每个 SKU 取 `activity_price` 最低者；返回 `SkuActivityOffer(activityId, activityType, activityName, activityPrice, stockAvailable = if(activity_stock==0) 999999 else activity_stock - sold_count - locked_count, limitPerUser = item.limit_per_user ?: activity.limit_per_user, endAt)`。
- `reserveActivityStock(orderNo, items)`：空 items 返回 true；按 (activityId, skuId) 汇总数量；事务内：已有 `mkt_activity_order`（orderNo）→ status 0/1 true，2 false；逐个条件更新 `mkt_activity_item`：`WHERE activity_id=? AND sku_id=? AND (activity_stock = 0 OR sold_count + locked_count + qty <= activity_stock)` 设 `locked_count = locked_count + qty`；任一行 0 行 → 抛内部异常回滚返回 false；插入 `mkt_activity_order`(status=0, items_json, expire_at=now+30min)；返回 true。
- `confirmActivityStock(orderNo)`：status=1 → true；不存在或 status=2 → false；status=0：逐个 `sold_count += qty, locked_count -= qty`（条件 locked>=qty），更新 order status=1；返回 true。
- `releaseActivityStock(orderNo)`：status=2 → true；status=1 → false；不存在 → true；status=0：逐个 `locked_count -= qty`（条件 locked>=qty），更新 status=2；返回 true。
- `MarketingStatQuery.getActivityStats`：遍历日期范围内每天读取 Redis key `sylvie:mkt:stat:{activityId}:{yyyyMMdd}:exposure` 与 `:click`（用 scan 或逐个 activityId：先从 `MarketingAdminQuery.listActivityBriefs` 取全部 activityId，再按日期累加；`cache.get` 即可）；返回 map。
- 定时任务：`CouponExpireJob` 每小时：把 status=0 且 valid_end_at < now 的券记录置 status=2（已过期）。`ActivityAutoEndJob` 每小时：status=1 且 end_at < now 的活动置 status=3（已结束）。`ActivityReservationExpireJob` 每 10 分钟：`mkt_activity_order` status=0 且 expire_at < now → 释放锁定。

### 前台路由
basePath `/api/portal`：
- `GET /coupons/available`（public，可选登录态 `portalGet` auth=false 取 `principal`）：返回可领券列表 `CouponAvailableDto {id, couponNo, name, type, amount, discountRate, maxDiscountAmount, minAmount, scopeType, scopeText, validType, startAt, endAt, validDays, receiveStartAt, receiveEndAt, totalCount, receivedCount, perUserLimit, description, claimedCount (当前用户已领数量，未登录 0), canClaim}`。条件：status=1、is_public=1、当前时间在 `receive_start_at/receive_end_at` 内（为空表示不限）、总量未领完（total_count=0 或 received_count < total_count）。`scopeText`：全场/「指定类目」/「指定商品」（可用 product.getCategoryTree/getProduct 补名称，简化为"指定类目"/"指定商品"）；按 amount desc, id asc。
- `POST /coupons/{id}/claim`（portal）：校验可领（`COUPON_NOT_FOUND`/`COUPON_EXPIRED`/`COUPON_DISABLED`/`COUPON_SOLD_OUT`）；该用户已领数量（任意状态）≥ per_user_limit → `COUPON_ALREADY_RECEIVED`「已达领取上限」；有效期：validType 0 用券 start_at/end_at，validType 1 用 now..now+validDays；生成 recordNo，插入 record（status=0, receive_source=0）；条件更新券 `received_count = received_count + 1 WHERE id=? AND (total_count=0 OR received_count < total_count)`，0 行则回滚并 `COUPON_SOLD_OUT`；返回 `CouponRecordDto`。
- `GET /coupons/my`（portal）query `status`（0未使用 1已使用 2已过期，可省略全部）→ `List<CouponRecordDto {id, recordNo, couponId, couponName, couponType, amount, discountRate, maxDiscountAmount, minAmount, scopeType, scopeIds, scopeText, status, validStartAt, validEndAt, usedAt, orderNo, createdAt}>`。查询前先将本人 status=0 且 valid_end_at < now 的记录置为 2（惰性过期）；status 过滤按当前状态。
- `GET /activities`（public）query `type`（可选）、`limit`（默认 20）：status=1 且 now ∈ [start_at, end_at]；返回 `List<ActivityDto>`，按 end_at asc, sort asc；`ActivityDto {id, activityNo, name, type, startAt, endAt, description, coverUrl, rule: JsonValue?（解析 rule_json 为 JSON 数组/对象；用 kotlinx.serialization.json.Json.parseToJsonElement 作为字符串嵌套需自定义序列化器？——为避免复杂，直接返回 `ruleJson: String` 原文，前端 JSON.parse）, ruleJson: String, limitPerUser, scopeType, items: List<ActivityItemDto>}`；`ActivityItemDto {id, activityId, productId, skuId, productName, skuName, imageUrl, originalPrice, activityPrice, activityStock, soldCount, stockAvailable, limitPerUser, skuStatus}`（经 `ProductQuery.getSkuSnapshots` 补全；activity_stock=0 时 stockAvailable=999999）。
- `GET /activities/{id}`（public）→ `ActivityDto`（含 items；不要求处于活动期，详情页展示状态由前端根据时间判断）。
- `POST /activities/{id}/track`（public）`{action: "exposure"|"click"}`：校验活动存在；Redis key 递增加 TTL 7 天（`sylvie:mkt:stat:{id}:{yyyyMMdd}:{action}`）；返回 `{tracked: true}`。

### 后台路由
basePath `/api/admin`：
- 优惠券：
  - `GET /coupons`（`coupon:view`）query `keyword`、`status`、`page`、`size` → `PageResult<CouponAdminDto {id, couponNo, name, type, amount, discountRate, maxDiscountAmount, minAmount, scopeType, scopeIds, scopeText, validType, startAt, endAt, validDays, receiveStartAt, receiveEndAt, totalCount, receivedCount, usedCount, perUserLimit, isPublic, status, description, createdAt}>`。
  - `GET /coupons/{id}`（`coupon:view`）→ CouponAdminDto。
  - `POST /coupons`（`coupon:manage`，action「创建优惠券」）`CouponSaveRequest`：字段同上（不含计数）；校验：name 1–64；type ∈ 0,1,2；type ∈ 0,2 时 amount>0、minAmount>=0；type=1 时 `0 < discountRate < 1`、maxDiscountAmount>=0；scopeType ∈ 0,1,2，1/2 时 scopeIds 非空且去重；validType 0 时 startAt<endAt 且必填，validType 1 时 validDays>0；receiveStart/End 若都有则 start<end；totalCount>=0，perUserLimit>=1；status ∈ 0,1；生成 couponNo，插入 coupon + scopes；返回 CouponAdminDto。
  - `PUT /coupons/{id}`（`coupon:manage`，action「修改优惠券」）：可改 name、description、receiveStartAt/End、startAt/endAt、validDays、totalCount、perUserLimit、status(0/1)、scopeType/scopeIds；已作废(2)不可改；校验同创建；替换 scopes；返回。
  - `POST /coupons/{id}/invalidate`（`coupon:manage`，action「作废优惠券」）`{reason?}`：券 status=2；该券所有 status=0 的记录置 status=3（已作废）；写 opSummary；返回 CouponAdminDto。
  - `GET /coupons/{id}/records`（`coupon:view`）query `status`、`page`、`size` → `PageResult<CouponRecordAdminDto {id, recordNo, couponId, userId, userMobile(masked), userNickname, status, receiveSource, validStartAt, validEndAt, usedAt, orderNo, issuedBy, createdAt}>`（用 `memberQuery.getMember` 补全，手机号脱敏）。
  - `POST /coupons/{id}/grant`（`coupon:grant`，action「定向发放优惠券」）`{userIds?: List<Long>, mobiles?: List<String>, allUsers?: Boolean}`：解析收件人（mobiles 用 `memberQuery.findByMobile` 匹配，未找到记入 skipped；allUsers=true 用 `memberQuery.allMemberIds()`，建议上限 5000）；单次总人数上限 2000（`CONFLICT` 参数错误）；对每人：校验券启用且未作废；已领数量 >= perUserLimit 则 skipped；券总量已满（total_count>0 且 received_count>=total_count）则 skipped；否则插入 record（receive_source=1, issued_by=adminId），券 received_count += 1；返回 `{grantedCount, skippedCount, skipped: [{target, reason}]}`。
- 活动：
  - `GET /activities`（`activity:view`）query `type`、`status`、`keyword`、`page`、`size` → `PageResult<ActivityAdminDto {id, activityNo, name, type, status, startAt, endAt, description, ruleJson, limitPerUser, scopeType, coverUrl, sort, itemCount, totalStock, soldCount, createdAt}>`。
  - `GET /activities/{id}`（`activity:view`）→ `ActivityAdminDetailDto`（同 DTO + `items: List<ActivityItemAdminDto {id, productId, productName, skuId, skuName, skuCode, originalPrice, activityPrice, activityStock, lockedCount, soldCount, limitPerUser, sort}>`）。
  - `POST /activities`（`activity:manage`，action「创建活动」）`ActivitySaveRequest {name, type, startAt, endAt, description, ruleJson?, limitPerUser, scopeType, coverUrl, sort, status(0|1), items: List<ActivityItemSaveInput {productId, skuId, activityPrice, activityStock, limitPerUser, sort}>}`：校验 type 0..4、name、startAt<endAt；单品类型 0/3/4 要求 items 非空，每个 SKU 存在且上架（经 product.getSkuSnapshots），activityPrice>0 且 `< sku.price`（或 <= 售价？必须低于原价），activityStock>=0，同一活动 skuId 不重复；满减/满赠类型 1/2：ruleJson 必填且为合法 JSON（type=1 校验为数组且每项含 threshold>0, discount>0；type=2 可数组/对象）；冲突校验：对每个 item skuId，查询其它 status ∈ {0,1} 且时间区间重叠（`startAt < other.endAt AND endAt > other.startAt`）且 type ∈ {0,3,4} 的活动 item → `ACTIVITY_CONFLICT`「SKU 已参与活动「xxx」」；生成 activityNo；插入 activity + items；返回详情。
  - `PUT /activities/{id}`（`activity:manage`，action「修改活动」）：同校验（排除自身）；仅 status ∈ {0,1} 可改；替换 items（已有 locked/sold 的商品不允许删除或改库存低于已售+锁定）；更新；返回详情。
  - `PUT /activities/{id}/status`（`activity:manage`，action「启停活动」）`{status: 1|2|3}`：启用前校验单品活动有 items；更新 status；返回详情。
  - `DELETE /activities/{id}`（`activity:manage`，action「删除活动」）：仅 status∈{0,2,3} 且无活动订单（status in 0,1）→ 软删除；否则 `CONFLICT`；返回 null。
- 路由 basePath：`/api/admin`（与 system 模块同 basePath 会合并路由，不冲突）。

---

## 9. content 模块（`contentKoinModule`）

表：`cms_banner`、`cms_floor`、`cms_topic`、`cms_announcement`、`cms_article_category`、`cms_article`。实现并绑定 `ContentQuery`。依赖 `CacheClient`（可选）。

### 后台 basePath `/api/admin`
- 楼层：
  - `GET /floors`（`content:floor`）→ 全部楼层按 sort,id 升序 `FloorDto {id, name, type, sort, configJson, startAt, endAt, status, createdAt}`（configJson 为原始 JSON 字符串）。
  - `POST /floors`（`content:floor`，action「新增楼层」）`FloorSaveRequest {name, type, sort, configJson, startAt?, endAt?, status}`：type 0..4；configJson 必须为合法 JSON 对象（`Json.parseToJsonElement` 校验）；启用楼层总数 ≤12（`CONFLICT`「首页最多 12 个楼层」）；插入；返回 FloorDto。
  - `PUT /floors/{id}`（`content:floor`，action「修改楼层」）：同上；返回。
  - `DELETE /floors/{id}`（`content:floor`，action「删除楼层」）：软删除；返回 null。
  - `PUT /floors/sort`（`content:floor`，action「楼层排序」）`{ids: List<Long>}`：按顺序更新 sort=1..n（不存在的 id 忽略）；返回 null。
- Banner：
  - `GET /banners`（`content:banner`）query `position`、`status`、`keyword`、`page`、`size` → `PageResult<BannerDto {id, title, imageUrl, linkType, linkValue, position, sort, startAt, endAt, status, createdAt}>`。
  - `POST /banners`（`content:banner`，action「新增Banner」）`BannerSaveRequest {title, imageUrl, linkType, linkValue, position, sort, startAt?, endAt?, status}`：imageUrl 必填，linkType 0..4，linkType!=0 时 linkValue 必填，position 0..2，start<end（若都有）；返回 BannerDto。`PUT /banners/{id}` 同上；`DELETE /banners/{id}` 软删除。
- 专题：
  - `GET /topics`（`content:topic`）query `keyword`、`status`、`page`、`size` → `PageResult<TopicDto {id, code, title, coverUrl, configJson, shareTitle, shareDesc, status, publishedAt, createdAt}>`。
  - `GET /topics/{id}`（`content:topic`）→ TopicDto。
  - `POST /topics`（`content:topic`，action「新增专题」）`TopicSaveRequest {code, title, coverUrl, configJson, shareTitle, shareDesc, status}`：code 正则 `^[a-z0-9-]{2,32}$` 唯一（`CONFLICT`）；configJson 合法 JSON（对象且含 floors 数组为宜）；publishedAt=status==1? now : null；返回。`PUT /topics/{id}` 同上（code 不可改或校验唯一）；`DELETE /topics/{id}` 软删除；`POST /topics/{id}/copy`（`content:topic`，action「复制专题」）：code + "-copy" 确保唯一（追加序号），title + "（副本）"，status=0；返回新专题。
- 公告：
  - `GET /announcements`（`content:announcement`）query `keyword`、`status`、`page`、`size` → `PageResult<AnnouncementDto {id, title, content, isTop, startAt, endAt, status, createdAt}>`。
  - `POST /announcements`（`content:announcement`，action「新增公告」）`AnnouncementSaveRequest {title, content, isTop, startAt?, endAt?, status}`；`PUT /announcements/{id}`；`DELETE /announcements/{id}` 软删除。
- 帮助中心：
  - `GET /help/categories`（`content:help`）→ `List<ArticleCategoryDto {id, name, sort, status, articleCount}>`；`POST /help/categories`（`content:help`，action「新增帮助分类」）`{name, sort, status}`；`PUT /help/categories/{id}`；`DELETE /help/categories/{id}`（存在文章 → `CONFLICT`）。
  - `GET /help/articles`（`content:help`）query `categoryId`、`keyword`、`status`、`page`、`size` → `PageResult<ArticleAdminDto {id, categoryId, categoryName, title, content, coverUrl, sort, status, viewCount, publishedAt, createdAt}>`。
  - `GET /help/articles/{id}`（`content:help`）→ 同上；`POST /help/articles`（`content:help`，action「新增帮助文章」）`ArticleSaveRequest {categoryId, title, content, coverUrl, sort, status, publishedAt?}`：分类存在；标题/正文必填；publishedAt 默认 status==1? now。`PUT /help/articles/{id}`；`DELETE /help/articles/{id}` 软删除。

### 前台 basePath `/api/portal`（public）
- `GET /announcements?limit=5`：status=1 且（startAt 为空或 <=now）且（endAt 为空或 >=now），order is_top desc, created_at desc；返回 `List<AnnouncementDto>`（截断 content 摘要可选，直接返回全量 content 也可）。
- `GET /announcements/{id}`：同上条件；不存在 `NOT_FOUND`；返回 AnnouncementDto。
- `GET /help/categories`：status=1 分类 + 已发布文章数，按 sort,id。
- `GET /help/articles?categoryId=&keyword=&page=&size`：仅 status=1；keyword 标题模糊；返回 `PageResult<ArticleListDto {id, categoryId, categoryName, title, summary(去 HTML 标签后前 80 字), coverUrl, viewCount, publishedAt}>`。
- `GET /help/articles/{id}`：仅 status=1；view_count += 1；返回 `ArticleDetailDto`（含 content 完整 HTML）。

### ContentQuery 实现
- `listActiveFloors`：status=1 且时间有效，sort 升序；`FloorView`（configJson 原文、startAt/endAt 可空）。
- `listActiveBanners(position)`：status=1 且时间有效，position 匹配，sort 升序。
- `getTopicByCode(code)`：status=1。
- `listActiveAnnouncements(limit)` / `getAnnouncement(id)`：同上。

---

## 10. report 模块（`reportKoinModule`）

自有流量埋点表 `rpt_traffic_log`（`/api/portal/track/events` 写入），其余为只读聚合。依赖：`OrderReportApi`、`PaymentReportApi`、`ProductQuery`、`InventoryQuery`（只读，不依赖写命令）、`MarketingStatQuery`、`SettingProvider` 等（以 `modules/report/impl/build.gradle.kts` 为准）。报表接口为 `adminGet`。

basePath `/api/admin`：
- `GET /reports/dashboard`（`report:dashboard`）query `days`（默认 7，1..90）或 `startDate`+`endDate`（yyyy-MM-dd，优先）：返回 `DashboardDto`：
  `{range: {startDate, endDate, days}, metrics: {gmv, netSales, orderCount, paidOrderCount, avgOrderAmount, refundRate, pendingDeliverCount, lowStockCount, pendingAfterSaleCount(固定 0 或 由订单状态 5 计), memberCount? 不需要}, compare: {gmvRate, orderCountRate, paidOrderCountRate, avgOrderAmountRate}（环比上一等长周期，百分比数值保留两位，如 12.50；上期为 0 时 0）, trend: [{date: "yyyy-MM-dd", gmv, orderCount, paidOrderCount, refundAmount}], topProducts: [{productId, productName, imageUrl, salesQty, gmv} 前 5], orderStatusCounts: {"0": n, ... "5": n}, recentOrders: [{orderNo, payAmount, orderStatus, createdAt, userId}] 前 5}`。
  计算口径：
  - GMV = Σ `findPaidOrders(start,end)` 中订单 `goodsAmount`（按 paid_at 归属；不扣退款）。
  - 退款金额 = Σ `findRefunds(start,end)` 中 status=2 的 `amount`（按 createdAt 归属；口径修正：文档按退款成功时间，RefundSnapshot 有 finishedAt，用 finishedAt 落在区间更准确，若为 null 用 createdAt）。
  - netSales = GMV - 退款金额。
  - orderCount = `findOrders(start,end).size`（按 created_at）。
  - paidOrderCount = `findPaidOrders(start,end).size`。
  - avgOrderAmount = 已支付订单中 pay_status != 2 的 payAmount 之和 ÷ 这些订单数（剔除全额退款；为 0 则 "0.00"）。
  - refundRate = 区间内退款成功且 distinct orderNo 的数量 ÷ paidOrderCount（百分比两位小数，如 "5.20"）。
  - compare：同长度上一周期计算 gmv/orderCount/paidOrderCount/avgOrderAmount 并计算增长率（保留两位，字符串）。
  - trend：按区间内每天统计；区间超过 31 天时按天全部输出（最多 90 天）。
  - topProducts：基于 `findPaidOrders` 的订单 id 查 `findOrderItemsByOrderIds`；按 productId 聚合 quantity 与 goodsAmount；用 `ProductQuery.getProduct` 补名称图片；取前 5。
  - lowStockCount：`inventoryCommand.allStocks()` 中 available <= lowStockThreshold 的数量。
  - pendingDeliverCount：`findOrders(null,null)` 中 orderStatus==1 数量。
  - 金额字符串用 `Money.format`。
- `GET /reports/products`（`report:product`）query `startDate`、`endDate`（默认近 30 天）、`sort`（sales|amount，默认 amount）、`categoryId`、`limit`（默认 50，≤100）→ `List<ProductRankDto {rank, productId, productName, imageUrl, categoryId, salesQty, gmv, orderCount, refundQty, refundAmount}>`。基于已支付订单（paid_at 区间）的 items 聚合；`refundQty/refundAmount` 取 item.refundedQty/refundedAmount。
- `GET /reports/inventory`（`report:inventory`）→ `InventoryReportDto {skuCount, totalStock, totalStockValue, lowStockCount, slowMovingCount, turnoverDays, slowMoving: [{skuId, productId, productName, skuName, skuCode, stock, stockValue, salesQty90d}]}`：
  - 用 `productQuery.allSkuSnapshots()` + `inventoryCommand.allStocks()` 关联；库存金额 = Σ stock * costPrice；低库存 = available <= threshold。
  - 近 30 天已支付订单成本额 = Σ paid order items (costPrice * quantity)（用 `findPaidOrders(now-30d, now)` + items）；日均销售成本 = 成本额 / 30；turnoverDays = totalStockValue / 日均销售成本（若分母 0 → 0，保留 1 位字符串或数字）。
  - 90 天销量：近 90 天已支付订单 items 按 skuId 聚合；salesQty90d == 0 的 SKU 为滞销，按库存金额降序取前 50。
- `GET /marketing/stats`（`marketing:stats`）query `startDate`、`endDate`（默认近 30 天）→ `List<ActivityEffectDto {activityId, activityNo, name, type, status, startAt, endAt, exposure, click, orderCount, gmv, discountAmount, roi}>`：
  - 活动列表来自 `MarketingAdminQuery.listActivityBriefs()`；曝光/点击来自 `MarketingStatQuery.getActivityStats(start.toLocalDate(), end.toLocalDate())`。
  - 订单指标：取区间内 `findPaidOrders` 及 items，按 `activityId`（>0）聚合：`orderCount` = distinct orderId；`gmv` = Σ items.goodsAmount；`discountAmount` = Σ (originalPrice - price) * quantity（活动+会员优惠，简化）；`roi = discountAmount>0 ? gmv / discountAmount : 0`（两位小数）。
- `GET /finance/summary`（`finance:summary`）query `startDate`、`endDate`（默认近 30 天）、`granularity`（day|month，默认 day）→ `FinanceSummaryDto {startDate, endDate, totals: {orderCount, paidOrderCount, payAmount, refundAmount, netAmount, feeAmount, cancelCount, avgOrderAmount}, rows: [{date, orderCount, paidOrderCount, payAmount, refundAmount, netAmount, feeAmount, cancelCount, avgOrderAmount}]}`：
  - 按天（或按月聚合）统计：orderCount = 当日创建订单数；paidOrderCount = 当日支付成功订单数（paid_at；pay_status in 1,2,3）；payAmount = 这些订单 payAmount 之和；refundAmount = 当日成功退款（finishedAt/createdAt）金额；netAmount = payAmount - refundAmount；feeAmount = 0；cancelCount = 当日取消订单数（cancelledAt 当日）；avgOrderAmount = payAmount / paidOrderCount（0 则 0.00）。
  - 区间最大 366 天；金额字符串。

---

## 11. app 层聚合（由主代理实现，其他代理不要创建以下路由）
- `/api/portal/home/floors`（内容+商品聚合首页楼层）
- `/api/portal/topics/{code}`（专题楼层聚合）
- `/api/portal/payments`（POST 创建支付单、GET `/{no}`、POST `/{no}/query`、POST `/{no}/mock-pay`）
- `/api/portal/reviews`（POST 发表评价：order.api 校验资格 → `ProductReviewCommand.createReview` → `orderApi.markItemReviewed`）
- `/api/portal/auth/...` 不在 app；`/health/live`、`/health/ready`；静态 `/media`。
- 事件通知处理器（订单/退款/售后站内信与 mock 短信）由 app 装配。
