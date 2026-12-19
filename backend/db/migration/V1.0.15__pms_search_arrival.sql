SET NAMES utf8mb4;

-- ============================================================
-- 搜索热词、搜索日志与到货提醒订阅
-- ============================================================

CREATE TABLE IF NOT EXISTS `pms_hot_keyword` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `keyword` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '热词',
  `sort` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '排序值，升序',
  `status` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0停用 1启用',
  `remark` VARCHAR(255) NOT NULL DEFAULT '' COMMENT '备注',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `is_deleted` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 未删除，1 已删除',
  `created_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '创建人ID，0=系统',
  `updated_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '更新人ID，0=系统',
  `version` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_hot_kw_keyword` (`keyword`),
  KEY `idx_hot_kw_status_sort` (`status`, `sort`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci ROW_FORMAT=DYNAMIC COMMENT='后台配置热搜词';

CREATE TABLE IF NOT EXISTS `pms_search_log` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `keyword` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '搜索关键词',
  `user_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '会员ID，0表示游客',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `is_deleted` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 未删除，1 已删除',
  `created_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '创建人ID，0=系统',
  `updated_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '更新人ID，0=系统',
  `version` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  PRIMARY KEY (`id`),
  KEY `idx_search_kw_created` (`keyword`, `created_at`),
  KEY `idx_search_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci ROW_FORMAT=DYNAMIC COMMENT='搜索关键词日志';

CREATE TABLE IF NOT EXISTS `pms_arrival_subscribe` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `user_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '会员ID',
  `product_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '商品ID',
  `sku_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'SKU ID',
  `status` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0待通知 1已通知 2已取消',
  `notified_at` DATETIME(3) NULL DEFAULT NULL COMMENT '通知时间，NULL 表示未通知',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `is_deleted` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 未删除，1 已删除',
  `created_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '创建人ID，0=系统',
  `updated_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '更新人ID，0=系统',
  `version` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_arrival_user_sku` (`user_id`, `sku_id`),
  KEY `idx_arrival_sku_status` (`sku_id`, `status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci ROW_FORMAT=DYNAMIC COMMENT='到货提醒订阅';

-- 搜索热词菜单（商品管理下）与授权
INSERT INTO `sys_permission` (`id`, `parent_id`, `code`, `name`, `type`, `path`, `component`, `icon`, `sort`, `visible`, `status`, `created_at`, `updated_at`, `is_deleted`, `created_by`, `updated_by`, `version`) VALUES
  (1107, 1100, 'product:hot_keyword', '搜索热词', 0, '/products/hot-keywords', '', 'search', 7, 1, 0, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0);

INSERT INTO `sys_role_permission` (`id`, `role_id`, `permission_id`, `created_at`, `updated_at`, `is_deleted`, `created_by`, `updated_by`, `version`) VALUES
  (5031, 1, 1107, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0),
  (5032, 2, 1107, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0);
