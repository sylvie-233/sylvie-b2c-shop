# 数据库表设计清单（开发实现基线）

本文件是 `docs/MySQL数据库SQL设计规范-v1.md` 在本项目中的落地清单，SQL 迁移脚本必须完全按此实现。
字段语义后缀、类型、基础字段要求以规范文档为准；本清单补充每张表的业务字段与索引。

## 通用硬规则

- 每张表都必须包含 7 个基础字段（名称/类型/默认值/注释 100% 一致，顺序固定在表尾）：
  - `id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键'`
  - `created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间'`
  - `updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间'`
  - `is_deleted TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 未删除，1 已删除'`
  - `created_by BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '创建人ID，0=系统'`
  - `updated_by BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '更新人ID，0=系统'`
  - `version INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '乐观锁版本号'`
  - 顺序：`id` → 业务字段 → 上述 6 个基础字段（created_at ... version）。
- 表结尾固定：`ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci ROW_FORMAT=DYNAMIC COMMENT='中文表注释';`
- 每张表：表注释 + 每个字段注释必填（中文、状态枚举写全）；单表列数 ≤ 40；索引数（含主键）≤ 5；无外键、无触发器、无存储过程、无 ENUM/SET；TEXT/JSON 列允许 `NULL DEFAULT NULL` 并在注释说明；其余字段 NOT NULL + 默认值。
- 金额 `DECIMAL(12,2)`，比率 `DECIMAL(8,6)`，数量 `INT UNSIGNED`，状态/类型 `TINYINT UNSIGNED`，布尔 `TINYINT UNSIGNED (0/1)`，时间 `DATETIME(3)`，手机号/编号 `VARCHAR`。
- 脚本首行 `SET NAMES utf8mb4;`；禁止 `USE` 或库名；关键字大写、标识符小写并反引号；禁止 `SELECT *`。
- 逻辑删除与唯一索引：手机号 `usr_member.mobile`、SKU 编码 `pms_product_sku.sku_code`、管理员账号 `sys_admin.username` 额外加 `deleted_at DATETIME(3) NULL DEFAULT NULL COMMENT '删除时间，唯一键配合字段'`，唯一索引为 `(字段, deleted_at)`。其他一次性编号（order_no/payment_no 等）唯一索引只建在编号列上。
- 索引命名：`uk_{表名去前缀}_{列简写}`、`idx_{表名去前缀}_{列简写}`；联合索引区分度高的列放最左。

## 迁移文件拆分为（backend/db/migration/）

| 文件 | 内容 |
| --- | --- |
| `V1.0.1__sys_init_schema.sql` | sys_* 表 |
| `V1.0.2__usr_init_schema.sql` | usr_* 表 |
| `V1.0.3__pms_init_schema.sql` | pms_* 表 |
| `V1.0.4__inv_init_schema.sql` | inv_* 表 |
| `V1.0.5__oms_init_schema.sql` | oms_* 表 |
| `V1.0.6__pay_init_schema.sql` | pay_* 表 |
| `V1.0.7__aft_init_schema.sql` | aft_* 表 |
| `V1.0.8__mkt_init_schema.sql` | mkt_* 表 |
| `V1.0.9__cms_init_schema.sql` | cms_* 表 |
| `V1.0.10__fin_init_schema.sql` | fin_* 表 |
| `V1.0.11__seed_base_data.sql` | 角色权限、参数、字典、消息模板、类目/品牌/属性/规格模板、帮助中心 |
| `V1.0.12__seed_demo_data.sql` | 商品/SKU/库存、首页楼层/Banner/专题/公告、优惠券/活动 |

---

## sys_（V1.0.1）

1. **sys_admin**（管理员账号）
   `username VARCHAR(32) NOT NULL DEFAULT ''`、`password_hash VARCHAR(100) NOT NULL DEFAULT ''`、`nickname VARCHAR(32) NOT NULL DEFAULT ''`、`avatar_url VARCHAR(512) NOT NULL DEFAULT ''`、`mobile VARCHAR(20) NOT NULL DEFAULT ''`、`email VARCHAR(128) NOT NULL DEFAULT ''`、`is_super TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '是否超管：0否 1是'`、`status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0启用 1禁用'`、`last_login_at DATETIME(3) NULL DEFAULT NULL COMMENT '最后登录时间'`、`last_login_ip VARCHAR(45) NOT NULL DEFAULT ''`、`remark VARCHAR(255) NOT NULL DEFAULT ''`、`deleted_at DATETIME(3) NULL DEFAULT NULL COMMENT '删除时间，唯一键配合字段'`。
   索引：PK；`uk_admin_username(username, deleted_at)`；`idx_admin_status_created(status, created_at)`；`idx_admin_mobile(mobile)`。
2. **sys_role**（角色）
   `code VARCHAR(32) NOT NULL DEFAULT ''`、`name VARCHAR(32) NOT NULL DEFAULT ''`、`data_scope TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '数据范围：0全部 1仅本人创建 2无'`、`status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0启用 1禁用'`、`is_system TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '内置角色：0否 1是'`、`remark VARCHAR(255) NOT NULL DEFAULT ''`。
   索引：PK；`uk_role_code(code)`。
3. **sys_permission**（权限点：菜单/按钮/接口）
   `parent_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`code VARCHAR(64) NOT NULL DEFAULT ''`、`name VARCHAR(64) NOT NULL DEFAULT ''`、`type TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '类型：0菜单 1按钮 2接口'`、`path VARCHAR(128) NOT NULL DEFAULT ''`、`component VARCHAR(128) NOT NULL DEFAULT ''`、`icon VARCHAR(64) NOT NULL DEFAULT ''`、`sort INT UNSIGNED NOT NULL DEFAULT 0`、`visible TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '菜单可见：0否 1是'`、`status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0启用 1禁用'`。
   索引：PK；`uk_perm_code(code)`；`idx_perm_parent_sort(parent_id, sort)`。
4. **sys_admin_role**（管理员-角色关联）
   `admin_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`role_id BIGINT UNSIGNED NOT NULL DEFAULT 0`。
   索引：PK；`uk_admin_role(admin_id, role_id)`；`idx_admin_role_role(role_id)`。
5. **sys_role_permission**（角色-权限关联）
   `role_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`permission_id BIGINT UNSIGNED NOT NULL DEFAULT 0`。
   索引：PK；`uk_role_perm(role_id, permission_id)`；`idx_role_perm_perm(permission_id)`。
6. **sys_operation_log**（操作日志，只追加）
   `admin_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`admin_name VARCHAR(32) NOT NULL DEFAULT ''`、`module VARCHAR(32) NOT NULL DEFAULT ''`、`action VARCHAR(64) NOT NULL DEFAULT ''`、`method VARCHAR(16) NOT NULL DEFAULT ''`、`path VARCHAR(255) NOT NULL DEFAULT ''`、`object_id VARCHAR(64) NOT NULL DEFAULT ''`、`summary VARCHAR(512) NOT NULL DEFAULT ''`、`request_json TEXT NULL COMMENT '请求摘要（脱敏），NULL 表示无'`、`ip VARCHAR(45) NOT NULL DEFAULT ''`、`user_agent VARCHAR(255) NOT NULL DEFAULT ''`、`result TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '结果：0成功 1失败'`、`error_msg VARCHAR(512) NOT NULL DEFAULT ''`、`trace_id VARCHAR(64) NOT NULL DEFAULT ''`、`duration_ms INT UNSIGNED NOT NULL DEFAULT 0`。
   索引：PK；`idx_oplog_admin_created(admin_id, created_at)`；`idx_oplog_module_created(module, created_at)`；`idx_oplog_created(created_at)`。
7. **sys_config**（系统参数）
   `config_key VARCHAR(64) NOT NULL DEFAULT ''`、`config_value VARCHAR(1024) NOT NULL DEFAULT ''`、`value_type VARCHAR(16) NOT NULL DEFAULT 'STRING' COMMENT '类型：STRING/INT/DECIMAL/BOOL/JSON'`、`name VARCHAR(64) NOT NULL DEFAULT ''`、`group_name VARCHAR(32) NOT NULL DEFAULT 'common'`、`remark VARCHAR(255) NOT NULL DEFAULT ''`、`is_builtin TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '内置参数：0否 1是'`。
   索引：PK；`uk_config_key(config_key)`；`idx_config_group(group_name)`。
8. **sys_dict_type**（字典类型）
   `code VARCHAR(64) NOT NULL DEFAULT ''`、`name VARCHAR(64) NOT NULL DEFAULT ''`、`status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0启用 1停用'`、`remark VARCHAR(255) NOT NULL DEFAULT ''`。
   索引：PK；`uk_dict_type_code(code)`。
9. **sys_dict_item**（字典项）
   `dict_type_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`label VARCHAR(64) NOT NULL DEFAULT ''`、`value VARCHAR(64) NOT NULL DEFAULT ''`、`sort INT UNSIGNED NOT NULL DEFAULT 0`、`status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0启用 1停用'`、`remark VARCHAR(255) NOT NULL DEFAULT ''`。
   索引：PK；`uk_dict_item_type_value(dict_type_id, value)`；`idx_dict_item_type_sort(dict_type_id, sort)`。
10. **sys_message_template**（消息模板）
    `code VARCHAR(64) NOT NULL DEFAULT ''`、`name VARCHAR(64) NOT NULL DEFAULT ''`、`channel TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '渠道：0站内信 1短信 2订阅消息'`、`title VARCHAR(128) NOT NULL DEFAULT ''`、`content VARCHAR(1024) NOT NULL DEFAULT ''`、`variables VARCHAR(255) NOT NULL DEFAULT '' COMMENT '模板变量，逗号分隔'`、`status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0启用 1停用'`、`remark VARCHAR(255) NOT NULL DEFAULT ''`。
    索引：PK；`uk_msg_tpl_code(code)`。
11. **sys_notification**（站内信）
    `user_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`type TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '类型：0系统通知 1订单通知 2营销通知'`、`title VARCHAR(128) NOT NULL DEFAULT ''`、`content VARCHAR(1024) NOT NULL DEFAULT ''`、`biz_type VARCHAR(32) NOT NULL DEFAULT ''`、`biz_no VARCHAR(64) NOT NULL DEFAULT ''`、`is_read TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '是否已读：0未读 1已读'`、`read_at DATETIME(3) NULL DEFAULT NULL COMMENT '阅读时间'`。
    索引：PK；`idx_notif_user_read(user_id, is_read, created_at)`；`idx_notif_user_type(user_id, type, created_at)`。
12. **sys_refresh_token**（刷新令牌）
    `subject_type TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '主体类型：0会员 1管理员'`、`subject_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`token_hash CHAR(64) NOT NULL DEFAULT ''`、`device VARCHAR(64) NOT NULL DEFAULT ''`、`ip VARCHAR(45) NOT NULL DEFAULT ''`、`user_agent VARCHAR(255) NOT NULL DEFAULT ''`、`expires_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)`、`revoked_at DATETIME(3) NULL DEFAULT NULL COMMENT '撤销时间，NULL 表示有效'`。
    索引：PK；`uk_token_hash(token_hash)`；`idx_token_subject(subject_type, subject_id)`。
13. **sys_outbox_event**（Outbox 事件）
    `event_id VARCHAR(64) NOT NULL DEFAULT ''`、`topic VARCHAR(64) NOT NULL DEFAULT ''`、`payload_json TEXT NULL COMMENT '事件载荷 JSON'`、`status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0待投递 1已投递 2失败待重试'`、`retry_count INT UNSIGNED NOT NULL DEFAULT 0`、`next_retry_at DATETIME(3) NULL DEFAULT NULL COMMENT '下次重试时间'`、`published_at DATETIME(3) NULL DEFAULT NULL COMMENT '投递成功时间'`、`last_error VARCHAR(512) NOT NULL DEFAULT ''`。
    索引：PK；`uk_outbox_event_id(event_id)`；`idx_outbox_status_next(status, next_retry_at)`。
14. **sys_event_consume**（消费幂等）
    `consumer VARCHAR(64) NOT NULL DEFAULT ''`、`event_id VARCHAR(64) NOT NULL DEFAULT ''`。
    索引：PK；`uk_consume_event(consumer, event_id)`。
15. **sys_file**（上传文件登记）
    `file_key VARCHAR(255) NOT NULL DEFAULT ''`、`file_name VARCHAR(255) NOT NULL DEFAULT ''`、`url VARCHAR(512) NOT NULL DEFAULT ''`、`content_type VARCHAR(128) NOT NULL DEFAULT ''`、`size BIGINT UNSIGNED NOT NULL DEFAULT 0`、`biz_type VARCHAR(32) NOT NULL DEFAULT ''`、`uploader_type TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '上传人类型：0会员 1管理员'`、`uploader_id BIGINT UNSIGNED NOT NULL DEFAULT 0`。
    索引：PK；`uk_file_key(file_key)`；`idx_file_uploader(uploader_type, uploader_id, created_at)`。
16. **sys_sms_log**（短信发送日志，只追加）
    `mobile VARCHAR(20) NOT NULL DEFAULT ''`、`scene VARCHAR(32) NOT NULL DEFAULT ''`、`template_code VARCHAR(64) NOT NULL DEFAULT ''`、`content VARCHAR(255) NOT NULL DEFAULT ''`、`provider VARCHAR(32) NOT NULL DEFAULT ''`、`status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0成功 1失败'`、`error_msg VARCHAR(255) NOT NULL DEFAULT ''`、`ip VARCHAR(45) NOT NULL DEFAULT ''`。
    索引：PK；`idx_sms_mobile_created(mobile, created_at)`；`idx_sms_created(created_at)`。

## usr_（V1.0.2）

1. **usr_member**（会员）
   `mobile VARCHAR(20) NOT NULL DEFAULT ''`、`password_hash VARCHAR(100) NOT NULL DEFAULT ''`、`nickname VARCHAR(32) NOT NULL DEFAULT ''`、`avatar_url VARCHAR(512) NOT NULL DEFAULT ''`、`gender TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '性别：0未知 1男 2女'`、`status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0正常 1禁用/黑名单'`、`blacklist_reason VARCHAR(255) NOT NULL DEFAULT ''`、`level TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '会员等级，单等级固定 1'`、`points_balance INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '积分余额'`、`register_source TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '注册来源：0PC 1H5 2小程序'`、`last_login_at DATETIME(3) NULL DEFAULT NULL COMMENT '最后登录时间'`、`last_login_ip VARCHAR(45) NOT NULL DEFAULT ''`、`cancel_status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '注销状态：0正常 1冷静期 2已注销'`、`cancel_apply_at DATETIME(3) NULL DEFAULT NULL COMMENT '注销申请时间'`、`deleted_at DATETIME(3) NULL DEFAULT NULL COMMENT '删除时间，唯一键配合字段'`。
   索引：PK；`uk_member_mobile(mobile, deleted_at)`；`idx_member_status_created(status, created_at)`；`idx_member_registered(created_at)`。
2. **usr_address**（收货地址）
   `user_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`receiver_name VARCHAR(32) NOT NULL DEFAULT ''`、`receiver_phone VARCHAR(20) NOT NULL DEFAULT ''`、`province VARCHAR(32) NOT NULL DEFAULT ''`、`city VARCHAR(32) NOT NULL DEFAULT ''`、`district VARCHAR(32) NOT NULL DEFAULT ''`、`detail_address VARCHAR(128) NOT NULL DEFAULT ''`、`postal_code VARCHAR(10) NOT NULL DEFAULT ''`、`tag VARCHAR(16) NOT NULL DEFAULT ''`、`is_default TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '是否默认地址：0否 1是'`。
   索引：PK；`idx_addr_user(user_id, is_default, created_at)`。
3. **usr_point_log**（积分流水）
   `user_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`change_qty INT NOT NULL DEFAULT 0 COMMENT '积分变动值，正为增加负为扣减'`、`balance_after INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '变动后余额'`、`type TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '类型：0下单赠送 1消费抵扣 2退款扣回 3后台调整 4过期'`、`biz_no VARCHAR(64) NOT NULL DEFAULT ''`、`remark VARCHAR(255) NOT NULL DEFAULT ''`。
   索引：PK；`idx_point_user_created(user_id, created_at)`；`idx_point_biz(biz_no)`。
4. **usr_favorite**（收藏）
   `user_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`product_id BIGINT UNSIGNED NOT NULL DEFAULT 0`。
   索引：PK；`uk_favorite_user_product(user_id, product_id)`；`idx_favorite_product(product_id)`。
5. **usr_footprint**（浏览足迹）
   `user_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`product_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`viewed_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '最近浏览时间'`。
   索引：PK；`uk_footprint_user_product(user_id, product_id)`；`idx_footprint_user_viewed(user_id, viewed_at)`。
6. **usr_login_log**（会员登录日志）
   `user_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`ip VARCHAR(45) NOT NULL DEFAULT ''`、`user_agent VARCHAR(255) NOT NULL DEFAULT ''`、`login_type TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '登录方式：0验证码 1密码 2微信'`、`success TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '结果：0失败 1成功'`。
   索引：PK；`idx_login_user_created(user_id, created_at)`。

## pms_（V1.0.3）

1. **pms_category**（类目，3 级）
   `parent_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`name VARCHAR(64) NOT NULL DEFAULT ''`、`level TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '层级：1一级 2二级 3三级'`、`sort INT UNSIGNED NOT NULL DEFAULT 0`、`icon_url VARCHAR(512) NOT NULL DEFAULT ''`、`is_show TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '前台展示：0否 1是'`。
   索引：PK；`idx_cat_parent_sort(parent_id, sort)`；`idx_cat_level_sort(level, sort)`。
2. **pms_brand**（品牌）
   `name VARCHAR(64) NOT NULL DEFAULT ''`、`logo_url VARCHAR(512) NOT NULL DEFAULT ''`、`description VARCHAR(512) NOT NULL DEFAULT ''`、`sort INT UNSIGNED NOT NULL DEFAULT 0`、`status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0启用 1停用'`。
   索引：PK；`uk_brand_name(name)`；`idx_brand_status_sort(status, sort)`。
3. **pms_attribute**（类目属性）
   `category_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`name VARCHAR(64) NOT NULL DEFAULT ''`、`input_type TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '输入方式：0单选 1多选 2自由输入'`、`is_filter TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '用于筛选：0否 1是'`、`is_param TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '用于参数表：0否 1是'`、`sort INT UNSIGNED NOT NULL DEFAULT 0`、`status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0启用 1停用'`。
   索引：PK；`uk_attr_cat_name(category_id, name)`；`idx_attr_category_sort(category_id, sort)`。
4. **pms_attribute_value**（属性可选值）
   `attribute_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`value VARCHAR(128) NOT NULL DEFAULT ''`、`sort INT UNSIGNED NOT NULL DEFAULT 0`。
   索引：PK；`uk_attr_value(attribute_id, value)`。
5. **pms_spec_template**（规格模板）
   `name VARCHAR(64) NOT NULL DEFAULT ''`、`dimensions_json JSON NULL COMMENT '规格维度 [{"name":"颜色","values":["黑色","白色"]}]'`、`sort INT UNSIGNED NOT NULL DEFAULT 0`、`status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0启用 1停用'`。
   索引：PK；`uk_spec_name(name)`。
6. **pms_product**（商品 SPU）
   `product_no VARCHAR(32) NOT NULL DEFAULT ''`、`name VARCHAR(128) NOT NULL DEFAULT ''`、`subtitle VARCHAR(255) NOT NULL DEFAULT ''`、`category_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`brand_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`unit VARCHAR(16) NOT NULL DEFAULT '件'`、`weight DECIMAL(10,3) NOT NULL DEFAULT 0.000 COMMENT '重量（kg）'`、`main_image VARCHAR(512) NOT NULL DEFAULT ''`、`video_url VARCHAR(512) NOT NULL DEFAULT ''`、`service_tags_json VARCHAR(1024) NOT NULL DEFAULT '[]' COMMENT '服务标签 JSON 数组'`、`price_min DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`price_max DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`market_price DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`stock_total INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '总库存冗余（展示用，由库存模块同步）'`、`sales_count INT UNSIGNED NOT NULL DEFAULT 0`、`status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0下架 1上架'`、`audit_status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '审核状态：0免审 1待审核 2已通过 3已驳回'`、`is_new TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '是否新品：0否 1是'`、`is_hot TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '是否热销：0否 1是'`、`is_recommend TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '是否推荐：0否 1是'`、`sort INT UNSIGNED NOT NULL DEFAULT 0`、`spec_template_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`specs_json JSON NULL COMMENT '商品规格维度定义'`。
   索引：PK；`uk_product_no(product_no)`；`idx_product_category_status(category_id, status, created_at)`；`idx_product_status_created(status, created_at)`；`idx_product_brand(brand_id, status)`。
7. **pms_product_detail**（商品详情大字段）
   `product_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`detail_html MEDIUMTEXT NULL COMMENT '图文详情 HTML'`、`images_json JSON NULL COMMENT '详情图列表 JSON'`、`params_json JSON NULL COMMENT '规格参数表 JSON'`。
   索引：PK；`uk_detail_product(product_id)`。
8. **pms_product_sku**（SKU）
   `product_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`sku_code VARCHAR(64) NOT NULL DEFAULT ''`、`name VARCHAR(128) NOT NULL DEFAULT '' COMMENT '规格拼接名称，如 黑色 256GB'`、`spec_values_json VARCHAR(512) NOT NULL DEFAULT '{}' COMMENT '规格值 KV JSON'`、`price DECIMAL(12,2) NOT NULL DEFAULT 0.00 COMMENT '售价'`、`market_price DECIMAL(12,2) NOT NULL DEFAULT 0.00 COMMENT '划线价'`、`member_price DECIMAL(12,2) NOT NULL DEFAULT 0.00 COMMENT '会员价，0=未设置'`、`cost_price DECIMAL(12,2) NOT NULL DEFAULT 0.00 COMMENT '成本价'`、`weight DECIMAL(10,3) NOT NULL DEFAULT 0.000 COMMENT '重量（kg）'`、`barcode VARCHAR(64) NOT NULL DEFAULT ''`、`image_url VARCHAR(512) NOT NULL DEFAULT ''`、`per_user_limit INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '每人限购，0=不限'`、`status TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '状态：0禁用 1启用'`、`sort INT UNSIGNED NOT NULL DEFAULT 0`、`sales_count INT UNSIGNED NOT NULL DEFAULT 0`、`deleted_at DATETIME(3) NULL DEFAULT NULL COMMENT '删除时间，唯一键配合字段'`。
   索引：PK；`uk_sku_code(sku_code, deleted_at)`；`idx_sku_product(product_id, status)`；`idx_sku_product_sort(product_id, sort)`。
9. **pms_product_attribute**（商品属性值，用于筛选与参数表）
   `product_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`attribute_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`attribute_name VARCHAR(64) NOT NULL DEFAULT ''`、`attribute_value VARCHAR(255) NOT NULL DEFAULT ''`。
   索引：PK；`idx_pattr_product(product_id)`；`idx_pattr_attribute(attribute_id, attribute_value)`。
10. **pms_review**（商品评价）
    `order_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`order_no VARCHAR(32) NOT NULL DEFAULT ''`、`order_item_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`product_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`sku_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`user_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`user_nickname VARCHAR(32) NOT NULL DEFAULT ''`、`user_avatar VARCHAR(512) NOT NULL DEFAULT ''`、`rating TINYINT UNSIGNED NOT NULL DEFAULT 5 COMMENT '星级：1-5'`、`content VARCHAR(1000) NOT NULL DEFAULT ''`、`images_json VARCHAR(2048) NOT NULL DEFAULT '[]'`、`is_anonymous TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '是否匿名：0否 1是'`、`is_show TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '前台展示：0隐藏 1展示'`、`audit_status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '审核状态：0通过 1待审核 2已驳回'`、`hide_reason VARCHAR(255) NOT NULL DEFAULT ''`、`merchant_reply VARCHAR(500) NOT NULL DEFAULT ''`、`replied_at DATETIME(3) NULL DEFAULT NULL COMMENT '商家回复时间'`、`like_count INT UNSIGNED NOT NULL DEFAULT 0`、`append_content VARCHAR(500) NOT NULL DEFAULT ''`、`append_images_json VARCHAR(2048) NOT NULL DEFAULT '[]'`、`append_at DATETIME(3) NULL DEFAULT NULL COMMENT '追评时间'`。
    索引：PK；`uk_review_order_item(order_item_id)`；`idx_review_product(product_id, is_show, created_at)`；`idx_review_user(user_id, created_at)`。
11. **pms_review_like**（评价点赞）
    `review_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`user_id BIGINT UNSIGNED NOT NULL DEFAULT 0`。
    索引：PK；`uk_review_like(review_id, user_id)`。
12. **pms_question**（商品问答-问题）
    `product_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`user_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`user_nickname VARCHAR(32) NOT NULL DEFAULT ''`、`content VARCHAR(500) NOT NULL DEFAULT ''`、`is_anonymous TINYINT UNSIGNED NOT NULL DEFAULT 0`、`audit_status TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '审核状态：0通过 1待审核 2已驳回'`、`status TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '展示状态：0隐藏 1展示'`、`answer_count INT UNSIGNED NOT NULL DEFAULT 0`。
    索引：PK；`idx_question_product(product_id, status, created_at)`；`idx_question_audit(audit_status)`。
13. **pms_answer**（商品问答-回答）
    `question_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`user_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`user_nickname VARCHAR(32) NOT NULL DEFAULT ''`、`content VARCHAR(500) NOT NULL DEFAULT ''`、`is_merchant TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '是否商家回答：0否 1是'`、`audit_status TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '审核状态：0通过 1待审核 2已驳回'`、`status TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '展示状态：0隐藏 1展示'`。
    索引：PK；`idx_answer_question(question_id, status)`。
14. **pms_sensitive_word**（敏感词）
    `word VARCHAR(64) NOT NULL DEFAULT ''`、`status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0启用 1停用'`。
    索引：PK；`uk_sensitive_word(word)`。

## inv_（V1.0.4）

1. **inv_stock**（SKU 库存）
   `sku_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`product_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`stock INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '实物在库总量'`、`locked_stock INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '已预占（待支付）数量'`、`low_stock_threshold INT UNSIGNED NOT NULL DEFAULT 5 COMMENT '低库存预警阈值'`。
   索引：PK；`uk_stock_sku(sku_id)`；`idx_stock_product(product_id)`。
2. **inv_stock_log**（库存流水，只追加）
   `sku_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`product_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`change_type TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '类型：0入库 1出库 2下单锁定 3释放锁定 4支付扣减 5退款回补 6盘点调整 7初始入库'`、`change_qty INT NOT NULL DEFAULT 0 COMMENT '变动数量，正增负减'`、`before_stock INT UNSIGNED NOT NULL DEFAULT 0`、`after_stock INT UNSIGNED NOT NULL DEFAULT 0`、`before_locked INT UNSIGNED NOT NULL DEFAULT 0`、`after_locked INT UNSIGNED NOT NULL DEFAULT 0`、`biz_no VARCHAR(64) NOT NULL DEFAULT ''`、`remark VARCHAR(255) NOT NULL DEFAULT ''`、`operator_id BIGINT UNSIGNED NOT NULL DEFAULT 0`。
   索引：PK；`idx_slog_sku_created(sku_id, created_at)`；`idx_slog_biz(biz_no)`；`idx_slog_type_created(change_type, created_at)`。
3. **inv_reservation**（库存预占记录）
   `order_no VARCHAR(32) NOT NULL DEFAULT ''`、`user_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`items_json VARCHAR(1024) NOT NULL DEFAULT '[]' COMMENT '预占条目 [{"skuId":1,"quantity":1}]'`、`status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0锁定 1已确认 2已释放 3已过期'`、`expire_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)`、`confirmed_at DATETIME(3) NULL DEFAULT NULL`、`released_at DATETIME(3) NULL DEFAULT NULL`。
   索引：PK；`uk_inv_res_order(order_no)`；`idx_inv_res_status_expire(status, expire_at)`。
4. **inv_stocktake**（盘点单）
   `stocktake_no VARCHAR(32) NOT NULL DEFAULT ''`、`status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0盘点中 1已完成 2已取消'`、`remark VARCHAR(255) NOT NULL DEFAULT ''`、`operator_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`finished_at DATETIME(3) NULL DEFAULT NULL`。
   索引：PK；`uk_stocktake_no(stocktake_no)`；`idx_stocktake_status_created(status, created_at)`。
5. **inv_stocktake_item**（盘点明细）
   `stocktake_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`sku_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`product_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`sku_code VARCHAR(64) NOT NULL DEFAULT ''`、`product_name VARCHAR(128) NOT NULL DEFAULT ''`、`sku_name VARCHAR(128) NOT NULL DEFAULT ''`、`system_stock INT UNSIGNED NOT NULL DEFAULT 0`、`actual_stock INT UNSIGNED NOT NULL DEFAULT 0`、`diff_qty INT NOT NULL DEFAULT 0 COMMENT '差异数量，实际-系统'`。
   索引：PK；`uk_sti_stocktake_sku(stocktake_id, sku_id)`。

## oms_（V1.0.5）

1. **oms_cart_item**（购物车条目）
   `user_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`sku_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`product_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`quantity INT UNSIGNED NOT NULL DEFAULT 1`、`selected TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '是否勾选：0否 1是'`。
   索引：PK；`uk_cart_user_sku(user_id, sku_id)`；`idx_cart_user(user_id, created_at)`。
2. **oms_order**（订单主表，≤40 列）
   `order_no VARCHAR(32) NOT NULL DEFAULT ''`、`user_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`order_status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '订单状态：0待付款 1待发货 2待收货 3已完成 4已取消 5售后中'`、`pay_status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '支付状态：0未支付 1已支付 2已退款 3部分退款'`、`delivery_status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '发货状态：0未发货 1已发货 2已签收'`、`goods_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`freight_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`coupon_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`point_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 COMMENT '优惠总额（活动+会员+券+积分）'`、`pay_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`refunded_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`cost_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 COMMENT '成本金额快照'`、`coupon_record_id BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '使用的优惠券记录ID，0=未使用'`、`points_used INT UNSIGNED NOT NULL DEFAULT 0`、`pay_method TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '支付方式：0未选 1微信 2支付宝'`、`source TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '来源：0PC 1H5 2小程序 3Android 4Windows'`、`pay_deadline DATETIME(3) NULL DEFAULT NULL COMMENT '支付截止时间'`、`paid_at DATETIME(3) NULL DEFAULT NULL`、`delivered_at DATETIME(3) NULL DEFAULT NULL`、`received_at DATETIME(3) NULL DEFAULT NULL`、`finished_at DATETIME(3) NULL DEFAULT NULL`、`cancelled_at DATETIME(3) NULL DEFAULT NULL`、`auto_confirm_at DATETIME(3) NULL DEFAULT NULL COMMENT '自动确认收货时间'`、`extend_count TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '延长收货次数'`、`invoice_type TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '发票类型：0不开票 1个人 2企业'`、`invoice_status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '发票状态：0未开 1已开'`、`closed_by TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '关闭方：0无 1用户 2系统 3管理员'`、`client_ip VARCHAR(45) NOT NULL DEFAULT ''`、`cancel_reason VARCHAR(255) NOT NULL DEFAULT ''`。
   索引：PK；`uk_order_order_no(order_no)`；`idx_order_user_created(user_id, created_at)`；`idx_order_status_created(order_status, created_at)`；`idx_order_paid_at(paid_at)`。
3. **oms_order_extra**（订单快照扩展：收货信息/备注/发票抬头）
   `order_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`order_no VARCHAR(32) NOT NULL DEFAULT ''`、`receiver_name VARCHAR(32) NOT NULL DEFAULT ''`、`receiver_phone VARCHAR(20) NOT NULL DEFAULT ''`、`receiver_province VARCHAR(32) NOT NULL DEFAULT ''`、`receiver_city VARCHAR(32) NOT NULL DEFAULT ''`、`receiver_district VARCHAR(32) NOT NULL DEFAULT ''`、`receiver_address VARCHAR(255) NOT NULL DEFAULT '' COMMENT '详细地址'`、`receiver_postal_code VARCHAR(10) NOT NULL DEFAULT ''`、`buyer_remark VARCHAR(255) NOT NULL DEFAULT ''`、`admin_remark VARCHAR(512) NOT NULL DEFAULT '' COMMENT '商家备注（用户不可见）'`、`invoice_title VARCHAR(128) NOT NULL DEFAULT ''`、`invoice_tax_no VARCHAR(32) NOT NULL DEFAULT ''`、`invoice_email VARCHAR(128) NOT NULL DEFAULT ''`。
   索引：PK；`uk_oextra_order(order_id)`；`idx_oextra_order_no(order_no)`。
4. **oms_order_item**（订单项快照）
   `order_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`order_no VARCHAR(32) NOT NULL DEFAULT ''`、`user_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`product_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`sku_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`product_name VARCHAR(128) NOT NULL DEFAULT ''`、`sku_name VARCHAR(128) NOT NULL DEFAULT ''`、`spec_values_json VARCHAR(512) NOT NULL DEFAULT '{}'`、`image_url VARCHAR(512) NOT NULL DEFAULT ''`、`price DECIMAL(12,2) NOT NULL DEFAULT 0.00 COMMENT '成交单价（活动/会员价后）'`、`original_price DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`quantity INT UNSIGNED NOT NULL DEFAULT 1`、`goods_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`coupon_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`point_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 COMMENT '优惠分摊合计（活动+会员+券+积分）'`、`pay_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 COMMENT '实付金额'`、`cost_price DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`refunded_qty INT UNSIGNED NOT NULL DEFAULT 0`、`refunded_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`reviewed TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '是否已评价：0否 1是'`、`activity_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`activity_price DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`category_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`brand_id BIGINT UNSIGNED NOT NULL DEFAULT 0`。
   索引：PK；`idx_oitem_order(order_id)`；`idx_oitem_order_no(order_no)`；`idx_oitem_product(product_id, created_at)`；`idx_oitem_sku(sku_id)`。
5. **oms_order_status_log**（订单状态流水）
   `order_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`order_no VARCHAR(32) NOT NULL DEFAULT ''`、`from_status TINYINT UNSIGNED NOT NULL DEFAULT 0`、`to_status TINYINT UNSIGNED NOT NULL DEFAULT 0`、`action VARCHAR(32) NOT NULL DEFAULT ''`、`operator_type TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '操作方：0用户 1管理员 2系统'`、`operator_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`operator_name VARCHAR(32) NOT NULL DEFAULT ''`、`reason VARCHAR(255) NOT NULL DEFAULT ''`。
   索引：PK；`idx_oslog_order(order_id, created_at)`；`idx_oslog_order_no(order_no)`。
6. **oms_order_delivery**（发货物流单）
   `order_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`order_no VARCHAR(32) NOT NULL DEFAULT ''`、`express_company_code VARCHAR(32) NOT NULL DEFAULT ''`、`express_company_name VARCHAR(64) NOT NULL DEFAULT ''`、`tracking_no VARCHAR(64) NOT NULL DEFAULT ''`、`delivered_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)`、`delivered_by BIGINT UNSIGNED NOT NULL DEFAULT 0`、`remark VARCHAR(255) NOT NULL DEFAULT ''`、`modify_reason VARCHAR(255) NOT NULL DEFAULT ''`、`modified_at DATETIME(3) NULL DEFAULT NULL`。
   索引：PK；`uk_delivery_tracking(tracking_no)`；`idx_delivery_order_no(order_no)`。
7. **oms_order_idempotency**（下单幂等）
   `user_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`idem_key VARCHAR(64) NOT NULL DEFAULT ''`、`order_no VARCHAR(32) NOT NULL DEFAULT ''`、`expire_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)`。
   索引：PK；`uk_order_idem(user_id, idem_key)`。

## pay_（V1.0.6）

1. **pay_payment**（支付单）
   `payment_no VARCHAR(32) NOT NULL DEFAULT ''`、`order_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`order_no VARCHAR(32) NOT NULL DEFAULT ''`、`user_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`channel TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '渠道：1微信 2支付宝'`、`trade_type TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '交易类型：0H5/Web 1JSAPI 2NATIVE 3APP'`、`amount DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0待支付 1支付成功 2已关闭 3已退款 4部分退款'`、`refunded_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`transaction_no VARCHAR(64) NULL DEFAULT NULL COMMENT '渠道交易号，NULL=未支付'`、`pay_url VARCHAR(1024) NOT NULL DEFAULT ''`、`provider VARCHAR(16) NOT NULL DEFAULT 'mock'`、`paid_at DATETIME(3) NULL DEFAULT NULL`、`expire_at DATETIME(3) NULL DEFAULT NULL`、`client_ip VARCHAR(45) NOT NULL DEFAULT ''`、`callback_json TEXT NULL COMMENT '渠道回调原文'`、`error_msg VARCHAR(255) NOT NULL DEFAULT ''`。
   索引：PK；`uk_pay_payment_no(payment_no)`；`uk_pay_channel_tx(channel, transaction_no)`；`idx_pay_order_no(order_no)`；`idx_pay_created(created_at)`。
2. **pay_refund**（退款单）
   `refund_no VARCHAR(32) NOT NULL DEFAULT ''`、`payment_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`payment_no VARCHAR(32) NOT NULL DEFAULT ''`、`order_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`order_no VARCHAR(32) NOT NULL DEFAULT ''`、`after_sale_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`after_sale_no VARCHAR(32) NOT NULL DEFAULT ''`、`user_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`channel TINYINT UNSIGNED NOT NULL DEFAULT 1`、`amount DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`reason VARCHAR(255) NOT NULL DEFAULT ''`、`status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0待处理 1处理中 2成功 3失败 4已关闭'`、`channel_refund_no VARCHAR(64) NULL DEFAULT NULL`、`error_msg VARCHAR(255) NOT NULL DEFAULT ''`、`retry_count INT UNSIGNED NOT NULL DEFAULT 0`、`operator_type TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '操作方：0用户 1管理员 2系统'`、`operator_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`processed_at DATETIME(3) NULL DEFAULT NULL`、`finished_at DATETIME(3) NULL DEFAULT NULL`。
   索引：PK；`uk_refund_no(refund_no)`；`idx_refund_order_no(order_no)`；`idx_refund_payment_no(payment_no)`；`idx_refund_status_created(status, created_at)`。
3. **pay_callback_log**（支付回调日志）
   `channel TINYINT UNSIGNED NOT NULL DEFAULT 1`、`notify_id VARCHAR(64) NOT NULL DEFAULT ''`、`payment_no VARCHAR(32) NOT NULL DEFAULT ''`、`body TEXT NULL`、`headers_json TEXT NULL`、`verify_result TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '验签结果：0失败 1成功'`、`process_result VARCHAR(255) NOT NULL DEFAULT ''`。
   索引：PK；`idx_cb_payment_no(payment_no)`；`idx_cb_channel_created(channel, created_at)`。
4. **pay_channel_bill**（对账单）
   `bill_no VARCHAR(32) NOT NULL DEFAULT ''`、`channel TINYINT UNSIGNED NOT NULL DEFAULT 1`、`bill_date DATE NOT NULL`、`file_name VARCHAR(255) NOT NULL DEFAULT ''`、`total_count INT UNSIGNED NOT NULL DEFAULT 0`、`total_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`matched_count INT UNSIGNED NOT NULL DEFAULT 0`、`diff_count INT UNSIGNED NOT NULL DEFAULT 0`、`status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0处理中 1已完成 2失败'`、`imported_by BIGINT UNSIGNED NOT NULL DEFAULT 0`、`imported_at DATETIME(3) NULL DEFAULT NULL`。
   索引：PK；`uk_bill_no(bill_no)`；`idx_bill_channel_date(channel, bill_date)`。
5. **pay_channel_bill_item**（对账单明细）
   `bill_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`channel_trade_no VARCHAR(64) NOT NULL DEFAULT ''`、`payment_no VARCHAR(32) NOT NULL DEFAULT ''`、`amount DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`trade_type TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '类型：0收款 1退款'`、`trade_time DATETIME(3) NULL DEFAULT NULL`。
   索引：PK；`idx_bill_item_bill(bill_id)`；`idx_bill_item_trade_no(channel_trade_no)`。
6. **pay_reconciliation_diff**（对账差异）
   `bill_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`channel TINYINT UNSIGNED NOT NULL DEFAULT 1`、`channel_trade_no VARCHAR(64) NOT NULL DEFAULT ''`、`payment_no VARCHAR(32) NOT NULL DEFAULT ''`、`diff_type TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '差异类型：0长款(系统有渠道无) 1短款(渠道有系统无) 2金额不一致'`、`system_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`channel_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '处理状态：0待处理 1已处理 2已忽略'`、`handle_remark VARCHAR(255) NOT NULL DEFAULT ''`、`handled_by BIGINT UNSIGNED NOT NULL DEFAULT 0`、`handled_at DATETIME(3) NULL DEFAULT NULL`。
   索引：PK；`idx_diff_bill(bill_id)`；`idx_diff_status_created(status, created_at)`。

## aft_（V1.0.7）

1. **aft_after_sale**（售后单）
   `after_sale_no VARCHAR(32) NOT NULL DEFAULT ''`、`order_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`order_no VARCHAR(32) NOT NULL DEFAULT ''`、`order_item_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`user_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`type TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '类型：0仅退款 1退货退款 2换货'`、`reason_code VARCHAR(32) NOT NULL DEFAULT ''`、`reason_text VARCHAR(128) NOT NULL DEFAULT ''`、`description VARCHAR(512) NOT NULL DEFAULT ''`、`images_json VARCHAR(2048) NOT NULL DEFAULT '[]'`、`quantity INT UNSIGNED NOT NULL DEFAULT 1`、`apply_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`approved_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`refund_no VARCHAR(32) NOT NULL DEFAULT ''`、`refund_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`return_company_name VARCHAR(64) NOT NULL DEFAULT ''`、`return_tracking_no VARCHAR(64) NOT NULL DEFAULT ''`、`return_shipped_at DATETIME(3) NULL DEFAULT NULL`、`status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0待审核 1待寄回 2待收货 3退款中 4换货发货 5已完成 6已拒绝 7已关闭'`、`reject_reason VARCHAR(255) NOT NULL DEFAULT ''`、`audited_by BIGINT UNSIGNED NOT NULL DEFAULT 0`、`audited_at DATETIME(3) NULL DEFAULT NULL`、`received_at DATETIME(3) NULL DEFAULT NULL`、`exchange_company_name VARCHAR(64) NOT NULL DEFAULT ''`、`exchange_tracking_no VARCHAR(64) NOT NULL DEFAULT ''`、`exchange_delivered_at DATETIME(3) NULL DEFAULT NULL`、`finished_at DATETIME(3) NULL DEFAULT NULL`、`close_reason VARCHAR(255) NOT NULL DEFAULT ''`、`appeal_status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '申诉状态：0无 1已申诉'`、`appeal_text VARCHAR(512) NOT NULL DEFAULT ''`、`appeal_at DATETIME(3) NULL DEFAULT NULL`。
   索引：PK；`uk_after_sale_no(after_sale_no)`；`idx_as_order_no(order_no)`；`idx_as_user_status(user_id, status, created_at)`；`idx_as_status_created(status, created_at)`。
2. **aft_after_sale_log**（售后状态流水）
   `after_sale_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`after_sale_no VARCHAR(32) NOT NULL DEFAULT ''`、`from_status TINYINT UNSIGNED NOT NULL DEFAULT 0`、`to_status TINYINT UNSIGNED NOT NULL DEFAULT 0`、`action VARCHAR(32) NOT NULL DEFAULT ''`、`operator_type TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '操作方：0用户 1管理员 2系统'`、`operator_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`operator_name VARCHAR(32) NOT NULL DEFAULT ''`、`remark VARCHAR(255) NOT NULL DEFAULT ''`。
   索引：PK；`idx_aslog_as(after_sale_id, created_at)`。

## mkt_（V1.0.8）

1. **mkt_coupon**（优惠券模板）
   `coupon_no VARCHAR(32) NOT NULL DEFAULT ''`、`name VARCHAR(64) NOT NULL DEFAULT ''`、`type TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '类型：0满减 1折扣 2新人'`、`amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 COMMENT '满减/新人券面额'`、`discount_rate DECIMAL(8,6) NOT NULL DEFAULT 1.000000 COMMENT '折扣率，如 0.850000 表示 85 折'`、`max_discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 COMMENT '折扣券最高优惠，0=不限'`、`min_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 COMMENT '使用门槛（按商品小计）'`、`scope_type TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '适用范围：0全场 1类目 2指定商品'`、`valid_type TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '有效期类型：0固定时间段 1领取后N天'`、`start_at DATETIME(3) NULL DEFAULT NULL`、`end_at DATETIME(3) NULL DEFAULT NULL`、`valid_days INT UNSIGNED NOT NULL DEFAULT 0`、`receive_start_at DATETIME(3) NULL DEFAULT NULL`、`receive_end_at DATETIME(3) NULL DEFAULT NULL`、`total_count INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '发行总量，0=不限'`、`received_count INT UNSIGNED NOT NULL DEFAULT 0`、`used_count INT UNSIGNED NOT NULL DEFAULT 0`、`per_user_limit INT UNSIGNED NOT NULL DEFAULT 1`、`is_public TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '公开领取：0定向 1公开'`、`status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0停用 1启用 2已作废'`、`description VARCHAR(255) NOT NULL DEFAULT ''`。
   索引：PK；`uk_coupon_no(coupon_no)`；`idx_coupon_status_created(status, created_at)`；`idx_coupon_receive_time(receive_start_at, receive_end_at)`。
2. **mkt_coupon_scope**（券适用范围）
   `coupon_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`ref_type TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '范围类型：1类目 2商品'`、`ref_id BIGINT UNSIGNED NOT NULL DEFAULT 0`。
   索引：PK；`uk_coupon_scope(coupon_id, ref_type, ref_id)`。
3. **mkt_coupon_record**（用户领取的优惠券）
   `record_no VARCHAR(32) NOT NULL DEFAULT ''`、`coupon_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`user_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0未使用 1已使用 2已过期 3已作废'`、`receive_source TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '来源：0公开领取 1定向发放 2新人赠送'`、`valid_start_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)`、`valid_end_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)`、`used_at DATETIME(3) NULL DEFAULT NULL`、`order_no VARCHAR(32) NOT NULL DEFAULT ''`、`issued_by BIGINT UNSIGNED NOT NULL DEFAULT 0`。
   索引：PK；`uk_coupon_record_no(record_no)`；`idx_record_user_status(user_id, status, valid_end_at)`；`idx_record_coupon_user(coupon_id, user_id)`；`idx_record_status_end(status, valid_end_at)`。
4. **mkt_activity**（营销活动）
   `activity_no VARCHAR(32) NOT NULL DEFAULT ''`、`name VARCHAR(64) NOT NULL DEFAULT ''`、`type TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '类型：0限时折扣 1满减 2满赠 3秒杀 4新人专享'`、`start_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)`、`end_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)`、`status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0草稿 1启用 2停用 3已结束'`、`description VARCHAR(255) NOT NULL DEFAULT ''`、`rule_json JSON NULL COMMENT '规则配置：满减阶梯 [{"threshold":300,"discount":40}] / 赠品清单'`、`limit_per_user INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '每人限购，0=不限'`、`scope_type TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '适用范围：0全场 1类目 2商品'`、`cover_url VARCHAR(512) NOT NULL DEFAULT ''`、`sort INT UNSIGNED NOT NULL DEFAULT 0`。
   索引：PK；`uk_activity_no(activity_no)`；`idx_activity_type_status(type, status, start_at, end_at)`；`idx_activity_status_created(status, created_at)`。
5. **mkt_activity_item**（活动商品/SKU）
   `activity_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`product_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`sku_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`activity_price DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`activity_stock INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '活动独立库存，0=不限'`、`locked_count INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '下单锁定数量'`、`sold_count INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '已售数量'`、`limit_per_user INT UNSIGNED NOT NULL DEFAULT 0`、`sort INT UNSIGNED NOT NULL DEFAULT 0`。
   索引：PK；`uk_activity_item(activity_id, sku_id)`；`idx_activity_item_product(product_id)`；`idx_activity_item_sku(sku_id)`。
6. **mkt_activity_order**（活动库存预占）
   `order_no VARCHAR(32) NOT NULL DEFAULT ''`、`activity_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`user_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0锁定 1已确认 2已释放'`、`items_json VARCHAR(1024) NOT NULL DEFAULT '[]'`、`expire_at DATETIME(3) NULL DEFAULT NULL`。
   索引：PK；`uk_activity_order_no(order_no)`。

## cms_（V1.0.9）

1. **cms_banner**
   `title VARCHAR(128) NOT NULL DEFAULT ''`、`image_url VARCHAR(512) NOT NULL DEFAULT ''`、`link_type TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '跳转类型：0无 1商品 2类目 3专题 4H5链接'`、`link_value VARCHAR(255) NOT NULL DEFAULT ''`、`position TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '位置：0首页轮播 1类目页 2活动页'`、`sort INT UNSIGNED NOT NULL DEFAULT 0`、`start_at DATETIME(3) NULL DEFAULT NULL`、`end_at DATETIME(3) NULL DEFAULT NULL`、`status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0停用 1启用'`。
   索引：PK；`idx_banner_pos_status_sort(position, status, sort)`。
2. **cms_floor**
   `name VARCHAR(64) NOT NULL DEFAULT ''`、`type TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '楼层类型：0轮播Banner 1金刚区 2专题区 3商品瀑布 4公告条'`、`sort INT UNSIGNED NOT NULL DEFAULT 0`、`config_json JSON NULL COMMENT '楼层配置 JSON'`、`start_at DATETIME(3) NULL DEFAULT NULL`、`end_at DATETIME(3) NULL DEFAULT NULL`、`status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0停用 1启用'`。
   索引：PK；`idx_floor_status_sort(status, sort)`。
3. **cms_topic**
   `code VARCHAR(32) NOT NULL DEFAULT ''`、`title VARCHAR(128) NOT NULL DEFAULT ''`、`cover_url VARCHAR(512) NOT NULL DEFAULT ''`、`config_json JSON NULL COMMENT '专题楼层配置（结构同首页楼层）'`、`share_title VARCHAR(128) NOT NULL DEFAULT ''`、`share_desc VARCHAR(255) NOT NULL DEFAULT ''`、`status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0停用 1启用'`、`published_at DATETIME(3) NULL DEFAULT NULL`。
   索引：PK；`uk_topic_code(code)`。
4. **cms_announcement**
   `title VARCHAR(128) NOT NULL DEFAULT ''`、`content MEDIUMTEXT NULL`、`is_top TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '是否置顶：0否 1是'`、`start_at DATETIME(3) NULL DEFAULT NULL`、`end_at DATETIME(3) NULL DEFAULT NULL`、`status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0停用 1启用'`。
   索引：PK；`idx_ann_status_top(status, is_top, start_at)`。
5. **cms_article_category**
   `name VARCHAR(64) NOT NULL DEFAULT ''`、`sort INT UNSIGNED NOT NULL DEFAULT 0`、`status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0停用 1启用'`。
   索引：PK；`idx_article_cat_status_sort(status, sort)`。
6. **cms_article**
   `category_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`title VARCHAR(128) NOT NULL DEFAULT ''`、`content MEDIUMTEXT NULL`、`cover_url VARCHAR(512) NOT NULL DEFAULT ''`、`sort INT UNSIGNED NOT NULL DEFAULT 0`、`status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0停用 1启用'`、`view_count INT UNSIGNED NOT NULL DEFAULT 0`、`published_at DATETIME(3) NULL DEFAULT NULL`。
   索引：PK；`idx_article_category(category_id, status, sort)`；`idx_article_status_created(status, created_at)`。

## fin_（V1.0.10）

1. **fin_invoice**（发票）
   `invoice_no VARCHAR(32) NOT NULL DEFAULT ''`、`order_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`order_no VARCHAR(32) NOT NULL DEFAULT ''`、`user_id BIGINT UNSIGNED NOT NULL DEFAULT 0`、`type TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '类型：1个人 2企业'`、`title VARCHAR(128) NOT NULL DEFAULT ''`、`tax_no VARCHAR(32) NOT NULL DEFAULT ''`、`email VARCHAR(128) NOT NULL DEFAULT ''`、`amount DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`content VARCHAR(128) NOT NULL DEFAULT '商品明细'`、`status TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0待开 1已开 2已红冲'`、`invoiced_at DATETIME(3) NULL DEFAULT NULL`、`red_flushed_at DATETIME(3) NULL DEFAULT NULL`、`remark VARCHAR(255) NOT NULL DEFAULT ''`。
   索引：PK；`uk_invoice_no(invoice_no)`；`idx_invoice_order_no(order_no)`；`idx_invoice_user(user_id)`；`idx_invoice_status_created(status, created_at)`。
2. **fin_daily_settlement**（日结汇总）
   `settle_date DATE NOT NULL`、`order_count INT UNSIGNED NOT NULL DEFAULT 0`、`paid_order_count INT UNSIGNED NOT NULL DEFAULT 0`、`pay_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`refund_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`net_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`fee_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`cancel_count INT UNSIGNED NOT NULL DEFAULT 0`、`avg_order_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00`、`generated_at DATETIME(3) NULL DEFAULT NULL`。
   索引：PK；`uk_settle_date(settle_date)`。

---

## 种子数据要求

### V1.0.11 基础数据

**角色**（id 显式）：1 超管 `super_admin`（data_scope 0, is_system 1）；2 运营 `operator`（data_scope 0）；3 客服 `service`（data_scope 0）；4 财务 `finance`（data_scope 0）；5 仓储 `warehouse`（data_scope 0）。
**权限点**：严格按 `backend/dev-guides/PERMISSIONS.md` 的菜单/按钮清单插入 `sys_permission`（显式 id，菜单 `type=0` 含 `path/icon/sort/parent_id`，按钮 `type=1`）。`sys_role_permission` 按 PERMISSIONS.md 的角色分配。
**系统参数** `sys_config`（key / value / type / name / group）：
`freight_free_threshold` 99 DECIMAL 包邮门槛（元） freight；`freight_base_fee` 10 DECIMAL 首重运费（元） freight；`freight_base_weight_kg` 1 DECIMAL 首重重量（kg） freight；`freight_extra_per_kg` 5 DECIMAL 续重每公斤（元） freight；`freight_remote_provinces` 新疆,西藏,内蒙古,青海,宁夏,海南,甘肃 STRING 偏远地区 freight；`freight_remote_surcharge` 15 DECIMAL 偏远地区加价（元） freight；`order_pay_timeout_minutes` 15 INT 未支付关单时长（分钟） order；`order_auto_confirm_days` 10 INT 发货后自动确认收货天数 order；`order_extend_days` 3 INT 延长收货天数 order；`points_per_yuan` 1 INT 每元发放积分 member；`points_per_yuan_deduct` 100 INT 多少积分抵1元 member；`points_deduct_rate` 0.2 DECIMAL 积分抵扣上限占商品金额比例 member；`aftersale_audit_timeout_hours` 72 INT 售后自动同意时限（小时） after_sale；`aftersale_return_days` 7 INT 寄回时限（天） after_sale；`aftersale_max_times_per_item` 2 INT 单订单项最多售后次数 after_sale；`aftersale_apply_days` 7 INT 确认收货后售后申请天数 after_sale；`low_stock_default_threshold` 5 INT 默认低库存阈值 inventory；`review_edit_days` 15 INT 订单完成后可评价天数 review；`per_user_sku_daily_limit` 5 INT 单用户单 SKU 每日限购 risk；`per_user_daily_order_limit` 20 INT 单用户每日下单次数 risk；`sms_code_ttl_minutes` 5 INT 验证码有效期（分钟） security；`sms_daily_limit` 10 INT 单手机号每日验证码上限 security；`order_price_min_cost_enabled` true BOOL 改价不得低于成本价 order；`member_price_enabled` true BOOL 启用会员价 member；`max_cart_items` 50 INT 购物车最大条目数 cart。
**字典**：`after_sale_reason`（不想要了/拍错了/质量问题/少件漏发/发错货/其他）；`cancel_reason`（不想要了/信息填错/重复下单/其他）；`express_company`（SF 顺丰速运 / YTO 圆通速递 / ZTO 中通快递 / YD 韵达快递 / JD 京东物流 / EMS EMS）；`pay_method`（1 微信支付 / 2 支付宝）；`invoice_type`（1 个人 / 2 企业）。
**消息模板**：`order_submitted`（订单提交成功）、`payment_success`、`order_delivered`、`refund_success`、`coupon_expiring`、`after_sale_update`、`sms_verify_code`（含变量说明）。
**类目**（3 级，显式 id，父 id 正确）：
- 一级：1 手机数码、2 电脑办公、3 智能穿戴、4 家用电器、5 影音娱乐、6 生活周边
- 二级/三级：手机数码下 7 手机、8 手机配件；7 下 9 旗舰手机、10 中端手机；8 下 11 充电配件、12 手机壳膜。电脑办公下 13 笔记本、14 电脑配件；13 下 15 轻薄本、16 游戏本。智能穿戴下 17 智能手表、18 无线耳机。家用电器下 19 电视、20 生活电器。影音娱乐下 21 音箱耳机、22 摄影摄像。生活周边下 23 智能家居、24 灯具照明。共 24 个类目，一级 `icon_url` 用 `/media/icons/icon-*.svg`。
**品牌**（1 小米、2 红米、3 华为、4 苹果、5 联想、6 索尼、7 大疆、8 漫步者、9 米家）。
**属性**：为末级类目配置 2-4 个属性及可选值，例如：旗舰手机（9）：处理器[骁龙8至尊版,天玑9400,A18 Pro]、屏幕尺寸[6.1英寸,6.7英寸,6.8英寸]、内存[12GB,16GB]；轻薄本（15）：处理器[酷睿Ultra7,酷睿Ultra5,Ryzen AI 9]、内存[16GB,32GB]、屏幕尺寸[14英寸,16英寸]；智能手表（17）：表盘[1.43英寸,1.32英寸]、续航[7天,14天]；无线耳机（18）：降噪[主动降噪,无]；电视（19）：尺寸[65英寸,75英寸,85英寸]；生活电器（20）：类型[净化器,台灯,扫地机]；摄影摄像（22）：类型[运动相机,云台相机]；智能家居（23）：类型[音箱,网关]；手机配件（11）：功率[67W,90W,120W]；电脑配件（14）：类型[键盘,鼠标,扩展坞]；灯具照明（24）：类型[台灯,吸顶灯]；音箱耳机（21）：类型[蓝牙音箱,头戴耳机]。`input_type` 0 单选；`is_filter=1, is_param=1`。
**规格模板**（1 颜色+容量、2 颜色+版本、3 颜色、4 尺寸、5 颜色+套装、6 颜色+规格），`dimensions_json` 合法 JSON。
**帮助中心**：分类 1 购物指南、2 配送方式、3 支付方式、4 售后服务；每类 2 篇文章（富文本简单 HTML）。

### V1.0.12 演示数据

图片路径必须使用 `/media/...` 下的静态资源（与 `backend/app/src/main/resources/static/media` 对应）：
- `/media/products/phone-black.svg`、`phone-white.svg`、`phone-green.svg`、`phone-blue.svg`、`phone-gold.svg`、`phone-titanium.svg`
- `/media/products/laptop-silver.svg`、`laptop-gray.svg`
- `/media/products/watch-black.svg`、`watch-silver.svg`、`watch-gold.svg`
- `/media/products/earbuds-white.svg`、`earbuds-black.svg`
- `/media/products/headphone-black.svg`、`headphone-silver.svg`
- `/media/products/tv-black.svg`、`tv-silver.svg`
- `/media/products/appliance-white.svg`、`appliance-gray.svg`
- `/media/products/camera-black.svg`、`speaker-white.svg`、`speaker-black.svg`、`lamp-white.svg`
- `/media/banners/banner-1.svg` … `banner-4.svg`、`topic-new.svg`、`topic-sale.svg`
- `/media/icons/icon-phone.svg`、`icon-laptop.svg`、`icon-watch.svg`、`icon-tv.svg`、`icon-audio.svg`、`icon-home.svg`

**商品**（显式 id 1-15，product_no 如 SP20260001；status 1 上架；价格/库存自洽；含 `pms_product_detail`、`pms_product_sku`、`pms_product_attribute`、`inv_stock`）：
1. 小米 15 Pro｜旗舰手机(9)｜小米(1)｜`phone-black.svg`｜售价 4999/5499（256GB/512GB），划线 5299/5799，会员价 4899/5399；规格 颜色[黑色,白色,原野绿]×容量[256GB,512GB]（6 SKU）
2. Redmi K80 至尊版｜中端手机(10)｜红米(2)｜`phone-blue.svg`｜2599/2999；颜色[蓝色,黑色]×容量[256GB,512GB]（4 SKU）
3. 华为 Mate 70 Pro｜旗舰手机(9)｜华为(3)｜`phone-green.svg`｜6499/7299；颜色[绿色,金色]×容量[256GB,512GB]（4 SKU）
4. iPhone 16 Pro｜旗舰手机(9)｜苹果(4)｜`phone-titanium.svg`｜7999/8999；颜色[原色钛金属,黑色钛金属]×容量[128GB,256GB]（4 SKU）
5. 小米笔记本 Pro 16｜轻薄本(15)｜小米(1)｜`laptop-silver.svg`｜6499/7499；颜色[银色,深空灰]×内存[16GB,32GB]（4 SKU）
6. 联想小新 Pro 14｜轻薄本(15)｜联想(5)｜`laptop-gray.svg`｜5499/5999；颜色[灰色]×内存[16GB,32GB]（2 SKU）
7. 小米手表 S4｜智能手表(17)｜小米(1)｜`watch-black.svg`｜999/1299；颜色[黑色,银色]（2 SKU）
8. 华为 Watch GT5｜智能手表(17)｜华为(3)｜`watch-gold.svg`｜1488；颜色[金色,黑色]（2 SKU）
9. 小米 Buds 5 Pro｜无线耳机(18)｜小米(1)｜`earbuds-white.svg`｜699；颜色[白色,黑色]（2 SKU）
10. 索尼 WH-1000XM5｜音箱耳机(21)｜索尼(6)｜`headphone-black.svg`｜2399/2499；颜色[黑色,铂金银]（2 SKU）
11. 小米电视 S Pro 75｜电视(19)｜小米(1)｜`tv-black.svg`｜4999/5999；尺寸[65英寸,75英寸]（2 SKU）
12. 米家空气净化器 5｜生活电器(20)｜米家(9)｜`appliance-white.svg`｜999/1299；颜色[白色,灰色]（2 SKU）
13. 大疆 Osmo Pocket 3｜摄影摄像(22)｜大疆(7)｜`camera-black.svg`｜3499/3999；套装[标准套装,全能套装]（2 SKU）
14. 漫步者 花再音箱｜音箱耳机(21)｜漫步者(8)｜`speaker-white.svg`｜199；颜色[白色,黑色]（2 SKU）
15. 米家台灯 Pro｜灯具照明(24)｜米家(9)｜`lamp-white.svg`｜299；颜色[白色]（1 SKU）
要求：`sales_count` 给不同值便于排序（如 1200、980、860、1500、430、510、760、640、1120、380、290、900、210、560、330）；`inv_stock` 对应每个 SKU 库存（30-500，其中至少 1 个 SKU 库存 ≤ 3 用于售罄/仅剩展示，1 个 SKU 库存为 0 售罄）；`low_stock_threshold` 5；`pms_product.price_min/price_max/stock_total` 与 SKU/库存一致；`service_tags_json` 如 `["7天无理由","正品保障","满99包邮"]`。部分商品 `is_new=1 / is_hot=1 / is_recommend=1`。至少商品 1 配 `member_price`。
**首页楼层**（cms_floor，sort 1..6，status 1）：
1. 轮播Banner（type 0）config `{"position":0,"autoplay":5000}`；
2. 金刚区（type 1）config `{"items":[{"title":"手机数码","icon":"/media/icons/icon-phone.svg","linkType":2,"linkValue":"1"},{"title":"电脑办公","icon":"/media/icons/icon-laptop.svg","linkType":2,"linkValue":"2"},{"title":"智能穿戴","icon":"/media/icons/icon-watch.svg","linkType":2,"linkValue":"3"},{"title":"家用电器","icon":"/media/icons/icon-tv.svg","linkType":2,"linkValue":"4"},{"title":"影音娱乐","icon":"/media/icons/icon-audio.svg","linkType":2,"linkValue":"5"},{"title":"生活周边","icon":"/media/icons/icon-home.svg","linkType":2,"linkValue":"6"}]}`；
3. 公告条（type 4）config `{"limit":5,"title":"商城公告"}`；
4. 专题区（type 2）config `{"title":"新品首发","topicCode":"new-arrivals","subtitle":"探索最新科技好物","image":"/media/banners/topic-new.svg"}`；
5. 商品瀑布-新品（type 3）config `{"title":"新品首发","subtitle":"上架 30 天内的新品","productIds":[1,3,4,9,13],"source":"new"}`；
6. 商品瀑布-热销（type 3）config `{"title":"热销榜单","subtitle":"近 30 天热销","productIds":[2,5,9,10,11,14],"source":"hot"}`。
**Banner**（position 0，status 1，sort 1..4）：banner-1「小米 15 Pro 新品上市」linkType 1 linkValue "1"；banner-2「电脑办公季 至高省 500」linkType 2 linkValue "2"；banner-3「新品首发专题」linkType 3 linkValue "new-arrivals"；banner-4「限时秒杀 每晚 8 点」linkType 3 linkValue "flash-sale"。
**专题**：`new-arrivals`（新品首发，cover `topic-new.svg`）与 `flash-sale`（限时秒杀，cover `topic-sale.svg`），`config_json` 使用 `{"floors":[ ...同首页楼层结构... ]}`（至少含一个商品瀑布楼层引用相关商品）。
**公告**：3 条（含置顶，如「双旦焕新季 满 300 减 40」「关于加强账号安全的提醒」「春节发货公告」）。
**优惠券**（mkt_coupon，有效期 2026-01-01 00:00:00.000 ~ 2027-12-31 23:59:59.000，status 1，is_public 1）：
1. `CPN20260001` 新人专享券 满99减20（type 0 amount 20 min 99 scope 0，total 1000，per_user 1）
2. `CPN20260002` 全场满200减30（type 0 amount 30 min 200 scope 0，total 5000，per_user 2）
3. `CPN20260003` 手机数码满1000减100（type 0 amount 100 min 1000 scope 1，scope 类目 7、9、10）
4. `CPN20260004` 全场 9 折券（type 1 rate 0.900000 max_discount 50 min 299 scope 0，total 2000，per_user 1）
5. `CPN20260005` 小米 15 Pro 专享券 满 500 减 50（type 0 amount 50 min 500 scope 2，ref 商品 1，total 500，per_user 1）
**活动**（mkt_activity，status 1，start_at `2026-12-01 00:00:00.000`，end_at `2027-01-31 23:59:59.000`）：
1. `ACT20260001` 限时折扣·小米 Buds 5 Pro 立减 100（type 0，商品 9 的两个 SKU，activity_price 599，stock 200，limit 0）
2. `ACT20260002` 限时秒杀·小米电视 S Pro 75 英寸 4299（type 3，商品 11 的 75 英寸 SKU，activity_price 4299，activity_stock 20，limit_per_user 1）
3. `ACT20260003` 全场满减 满 300 减 40 / 满 600 减 100（type 1，scope 0，rule_json 阶梯，无 items）
4. `ACT20260004` 新人专享·米家台灯 Pro 249 元（type 4，商品 15 的 SKU，activity_price 249，stock 100，limit 1）
（注意：同商品同时间段不重复单品活动。）


---

## 增量表（V1.0.13+ 实现补充）

- `csc_ticket` / `csc_ticket_log` / `csc_canned_reply`（V1.0.13）：客服工单、工单流转记录、话术库；权限 `csc:*`，系统参数 `csc_*`（在线客服地址/服务时间/电话/SLA 时限）。
- `usr_member_tag` / `usr_member_tag_rel`（V1.0.14）：会员手动标签与规则标签（N 天未下单）；菜单 `member:tag`。
- `pms_hot_keyword` / `pms_search_log` / `pms_arrival_subscribe`（V1.0.15）：后台热搜词、搜索日志、到货提醒订阅；菜单 `product:hot_keyword`。
- `inv_stock_order` / `inv_stock_order_item`（V1.0.16）：入库/出库单及明细；菜单 `inventory:order`。
- `rpt_traffic_log`（V1.0.17）：流量埋点日志（来源/访客/事件类型/订单号）；菜单 `report:traffic`。
