SET NAMES utf8mb4;

-- ============================================================
-- 库存（inv_*）初始化表结构
-- ============================================================

CREATE TABLE IF NOT EXISTS `inv_stock` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `sku_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'SKU ID',
  `product_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '商品ID',
  `stock` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '实物在库总量',
  `locked_stock` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '已预占（待支付）数量',
  `low_stock_threshold` INT UNSIGNED NOT NULL DEFAULT 5 COMMENT '低库存预警阈值',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `is_deleted` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 未删除，1 已删除',
  `created_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '创建人ID，0=系统',
  `updated_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '更新人ID，0=系统',
  `version` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_stock_sku` (`sku_id`),
  KEY `idx_stock_product` (`product_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci ROW_FORMAT=DYNAMIC COMMENT='SKU 库存';

CREATE TABLE IF NOT EXISTS `inv_stock_log` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `sku_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'SKU ID',
  `product_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '商品ID',
  `change_type` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '类型：0入库 1出库 2下单锁定 3释放锁定 4支付扣减 5退款回补 6盘点调整 7初始入库',
  `change_qty` INT NOT NULL DEFAULT 0 COMMENT '变动数量，正增负减',
  `before_stock` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '变动前在库数量',
  `after_stock` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '变动后在库数量',
  `before_locked` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '变动前锁定数量',
  `after_locked` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '变动后锁定数量',
  `biz_no` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '关联业务编号，如订单号、盘点单号',
  `remark` VARCHAR(255) NOT NULL DEFAULT '' COMMENT '备注',
  `operator_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '操作人ID，0=系统',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `is_deleted` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 未删除，1 已删除',
  `created_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '创建人ID，0=系统',
  `updated_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '更新人ID，0=系统',
  `version` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  PRIMARY KEY (`id`),
  KEY `idx_slog_sku_created` (`sku_id`, `created_at`),
  KEY `idx_slog_biz` (`biz_no`),
  KEY `idx_slog_type_created` (`change_type`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci ROW_FORMAT=DYNAMIC COMMENT='库存流水';

CREATE TABLE IF NOT EXISTS `inv_reservation` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `order_no` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '订单号',
  `user_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '会员ID',
  `items_json` VARCHAR(1024) NOT NULL DEFAULT '[]' COMMENT '预占条目 [{"skuId":1,"quantity":1}]',
  `status` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0锁定 1已确认 2已释放 3已过期',
  `expire_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '预占过期时间',
  `confirmed_at` DATETIME(3) NULL DEFAULT NULL COMMENT '确认时间，NULL 表示未确认',
  `released_at` DATETIME(3) NULL DEFAULT NULL COMMENT '释放时间，NULL 表示未释放',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `is_deleted` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 未删除，1 已删除',
  `created_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '创建人ID，0=系统',
  `updated_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '更新人ID，0=系统',
  `version` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_inv_res_order` (`order_no`),
  KEY `idx_inv_res_status_expire` (`status`, `expire_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci ROW_FORMAT=DYNAMIC COMMENT='库存预占记录';

CREATE TABLE IF NOT EXISTS `inv_stocktake` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `stocktake_no` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '盘点单号',
  `status` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0盘点中 1已完成 2已取消',
  `remark` VARCHAR(255) NOT NULL DEFAULT '' COMMENT '备注',
  `operator_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '盘点操作人ID',
  `finished_at` DATETIME(3) NULL DEFAULT NULL COMMENT '完成时间，NULL 表示未完成',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `is_deleted` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 未删除，1 已删除',
  `created_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '创建人ID，0=系统',
  `updated_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '更新人ID，0=系统',
  `version` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_stocktake_no` (`stocktake_no`),
  KEY `idx_stocktake_status_created` (`status`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci ROW_FORMAT=DYNAMIC COMMENT='盘点单';

CREATE TABLE IF NOT EXISTS `inv_stocktake_item` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `stocktake_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '盘点单ID',
  `sku_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'SKU ID',
  `product_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '商品ID',
  `sku_code` VARCHAR(64) NOT NULL DEFAULT '' COMMENT 'SKU 编码快照',
  `product_name` VARCHAR(128) NOT NULL DEFAULT '' COMMENT '商品名称快照',
  `sku_name` VARCHAR(128) NOT NULL DEFAULT '' COMMENT 'SKU 名称快照',
  `system_stock` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '系统账面库存',
  `actual_stock` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '实际盘点库存',
  `diff_qty` INT NOT NULL DEFAULT 0 COMMENT '差异数量，实际-系统',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `is_deleted` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 未删除，1 已删除',
  `created_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '创建人ID，0=系统',
  `updated_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '更新人ID，0=系统',
  `version` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_sti_stocktake_sku` (`stocktake_id`, `sku_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci ROW_FORMAT=DYNAMIC COMMENT='盘点明细';
