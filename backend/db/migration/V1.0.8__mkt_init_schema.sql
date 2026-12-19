SET NAMES utf8mb4;

-- ============================================================
-- 营销（mkt_*）初始化表结构
-- ============================================================

CREATE TABLE IF NOT EXISTS `mkt_coupon` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `coupon_no` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '优惠券编号',
  `name` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '优惠券名称',
  `type` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '类型：0满减 1折扣 2新人',
  `amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00 COMMENT '满减/新人券面额',
  `discount_rate` DECIMAL(8,6) NOT NULL DEFAULT 1.000000 COMMENT '折扣率，如 0.850000 表示 85 折',
  `max_discount_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00 COMMENT '折扣券最高优惠，0=不限',
  `min_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00 COMMENT '使用门槛（按商品小计）',
  `scope_type` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '适用范围：0全场 1类目 2指定商品',
  `valid_type` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '有效期类型：0固定时间段 1领取后N天',
  `start_at` DATETIME(3) NULL DEFAULT NULL COMMENT '固定有效期开始时间，NULL 表示不适用',
  `end_at` DATETIME(3) NULL DEFAULT NULL COMMENT '固定有效期结束时间，NULL 表示不适用',
  `valid_days` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '领取后有效天数，0=不适用',
  `receive_start_at` DATETIME(3) NULL DEFAULT NULL COMMENT '领取开始时间，NULL 表示不限',
  `receive_end_at` DATETIME(3) NULL DEFAULT NULL COMMENT '领取结束时间，NULL 表示不限',
  `total_count` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '发行总量，0=不限',
  `received_count` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '已领取数量',
  `used_count` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '已使用数量',
  `per_user_limit` INT UNSIGNED NOT NULL DEFAULT 1 COMMENT '每人限领数量',
  `is_public` TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '公开领取：0定向 1公开',
  `status` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0停用 1启用 2已作废',
  `description` VARCHAR(255) NOT NULL DEFAULT '' COMMENT '使用说明',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `is_deleted` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 未删除，1 已删除',
  `created_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '创建人ID，0=系统',
  `updated_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '更新人ID，0=系统',
  `version` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_coupon_no` (`coupon_no`),
  KEY `idx_coupon_status_created` (`status`, `created_at`),
  KEY `idx_coupon_receive_time` (`receive_start_at`, `receive_end_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci ROW_FORMAT=DYNAMIC COMMENT='优惠券模板';

CREATE TABLE IF NOT EXISTS `mkt_coupon_scope` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `coupon_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '优惠券ID',
  `ref_type` TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '范围类型：1类目 2商品',
  `ref_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '范围对象ID（类目ID或商品ID）',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `is_deleted` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 未删除，1 已删除',
  `created_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '创建人ID，0=系统',
  `updated_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '更新人ID，0=系统',
  `version` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_coupon_scope` (`coupon_id`, `ref_type`, `ref_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci ROW_FORMAT=DYNAMIC COMMENT='券适用范围';

CREATE TABLE IF NOT EXISTS `mkt_coupon_record` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `record_no` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '券记录编号',
  `coupon_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '优惠券ID',
  `user_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '持券会员ID',
  `status` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0未使用 1已使用 2已过期 3已作废',
  `receive_source` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '来源：0公开领取 1定向发放 2新人赠送',
  `valid_start_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '有效期开始时间',
  `valid_end_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '有效期结束时间',
  `used_at` DATETIME(3) NULL DEFAULT NULL COMMENT '使用时间，NULL 表示未使用',
  `order_no` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '使用订单号，空字符串表示未使用',
  `issued_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '发放人ID，0=系统或公开领取',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `is_deleted` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 未删除，1 已删除',
  `created_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '创建人ID，0=系统',
  `updated_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '更新人ID，0=系统',
  `version` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_coupon_record_no` (`record_no`),
  KEY `idx_record_user_status` (`user_id`, `status`, `valid_end_at`),
  KEY `idx_record_coupon_user` (`coupon_id`, `user_id`),
  KEY `idx_record_status_end` (`status`, `valid_end_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci ROW_FORMAT=DYNAMIC COMMENT='用户领取的优惠券';

CREATE TABLE IF NOT EXISTS `mkt_activity` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `activity_no` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '活动编号',
  `name` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '活动名称',
  `type` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '类型：0限时折扣 1满减 2满赠 3秒杀 4新人专享',
  `start_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '活动开始时间',
  `end_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '活动结束时间',
  `status` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0草稿 1启用 2停用 3已结束',
  `description` VARCHAR(255) NOT NULL DEFAULT '' COMMENT '活动说明',
  `rule_json` JSON NULL DEFAULT NULL COMMENT '规则配置：满减阶梯 [{"threshold":300,"discount":40}] / 赠品清单',
  `limit_per_user` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '每人限购，0=不限',
  `scope_type` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '适用范围：0全场 1类目 2商品',
  `cover_url` VARCHAR(512) NOT NULL DEFAULT '' COMMENT '活动封面图地址',
  `sort` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '排序值，升序',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `is_deleted` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 未删除，1 已删除',
  `created_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '创建人ID，0=系统',
  `updated_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '更新人ID，0=系统',
  `version` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_activity_no` (`activity_no`),
  KEY `idx_activity_type_status` (`type`, `status`, `start_at`, `end_at`),
  KEY `idx_activity_status_created` (`status`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci ROW_FORMAT=DYNAMIC COMMENT='营销活动';

CREATE TABLE IF NOT EXISTS `mkt_activity_item` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `activity_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '活动ID',
  `product_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '商品ID',
  `sku_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'SKU ID',
  `activity_price` DECIMAL(12,2) NOT NULL DEFAULT 0.00 COMMENT '活动价（元）',
  `activity_stock` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '活动独立库存，0=不限',
  `locked_count` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '下单锁定数量',
  `sold_count` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '已售数量',
  `limit_per_user` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '每人限购，0=不限',
  `sort` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '排序值，升序',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `is_deleted` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 未删除，1 已删除',
  `created_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '创建人ID，0=系统',
  `updated_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '更新人ID，0=系统',
  `version` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_activity_item` (`activity_id`, `sku_id`),
  KEY `idx_activity_item_product` (`product_id`),
  KEY `idx_activity_item_sku` (`sku_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci ROW_FORMAT=DYNAMIC COMMENT='活动商品/SKU';

CREATE TABLE IF NOT EXISTS `mkt_activity_order` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `order_no` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '订单号',
  `activity_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '活动ID',
  `user_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '会员ID',
  `status` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0锁定 1已确认 2已释放',
  `items_json` VARCHAR(1024) NOT NULL DEFAULT '[]' COMMENT '活动预占条目 JSON',
  `expire_at` DATETIME(3) NULL DEFAULT NULL COMMENT '预占过期时间，NULL 表示无',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `is_deleted` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 未删除，1 已删除',
  `created_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '创建人ID，0=系统',
  `updated_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '更新人ID，0=系统',
  `version` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_activity_order_no` (`order_no`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci ROW_FORMAT=DYNAMIC COMMENT='活动库存预占';
