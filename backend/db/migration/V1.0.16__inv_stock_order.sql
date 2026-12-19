SET NAMES utf8mb4;

-- ============================================================
-- 入库 / 出库单（inv_stock_order / inv_stock_order_item）与菜单权限
-- ============================================================

CREATE TABLE IF NOT EXISTS `inv_stock_order` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `order_no` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '单据编号',
  `type` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '类型：0入库单 1出库单',
  `status` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0待确认 1已确认 2已取消',
  `remark` VARCHAR(255) NOT NULL DEFAULT '' COMMENT '备注',
  `operator_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '制单人管理员ID',
  `confirmed_at` DATETIME(3) NULL DEFAULT NULL COMMENT '确认时间，NULL 表示未确认',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `is_deleted` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 未删除，1 已删除',
  `created_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '创建人ID，0=系统',
  `updated_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '更新人ID，0=系统',
  `version` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_inv_so_no` (`order_no`),
  KEY `idx_inv_so_status_created` (`status`, `created_at`),
  KEY `idx_inv_so_type_created` (`type`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci ROW_FORMAT=DYNAMIC COMMENT='入库/出库单';

CREATE TABLE IF NOT EXISTS `inv_stock_order_item` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `order_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '单据ID',
  `sku_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'SKU ID',
  `product_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '商品ID',
  `sku_code` VARCHAR(64) NOT NULL DEFAULT '' COMMENT 'SKU 编码快照',
  `product_name` VARCHAR(128) NOT NULL DEFAULT '' COMMENT '商品名称快照',
  `sku_name` VARCHAR(128) NOT NULL DEFAULT '' COMMENT 'SKU 名称快照',
  `quantity` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '数量',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `is_deleted` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 未删除，1 已删除',
  `created_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '创建人ID，0=系统',
  `updated_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '更新人ID，0=系统',
  `version` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  PRIMARY KEY (`id`),
  KEY `idx_inv_soi_order` (`order_id`),
  KEY `idx_inv_soi_sku` (`sku_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci ROW_FORMAT=DYNAMIC COMMENT='入库/出库单明细';

INSERT INTO `sys_permission` (`id`, `parent_id`, `code`, `name`, `type`, `path`, `component`, `icon`, `sort`, `visible`, `status`, `created_at`, `updated_at`, `is_deleted`, `created_by`, `updated_by`, `version`) VALUES
  (1204, 1200, 'inventory:order', '入出库单', 0, '/inventory/orders', '', 'boxes', 4, 1, 0, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0);

INSERT INTO `sys_role_permission` (`id`, `role_id`, `permission_id`, `created_at`, `updated_at`, `is_deleted`, `created_by`, `updated_by`, `version`) VALUES
  (5051, 1, 1204, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0),
  (5052, 2, 1204, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0),
  (5053, 5, 1204, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0);
