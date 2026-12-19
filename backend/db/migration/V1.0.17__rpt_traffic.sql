SET NAMES utf8mb4;

-- ============================================================
-- 流量埋点与流量来源报表（rpt_traffic_log）
-- ============================================================

CREATE TABLE IF NOT EXISTS `rpt_traffic_log` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `visitor_id` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '访客标识（前端本地生成）',
  `user_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '会员ID，0表示游客',
  `source` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '流量来源：0直接访问 1搜索 2分享 3广告',
  `path` VARCHAR(255) NOT NULL DEFAULT '' COMMENT '访问路径',
  `product_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '商品ID，0表示非商品页',
  `event_type` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '事件类型：0页面浏览 1商品详情浏览 2提交订单 3支付成功',
  `order_no` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '关联订单号，空字符串表示无',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `is_deleted` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 未删除，1 已删除',
  `created_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '创建人ID，0=系统',
  `updated_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '更新人ID，0=系统',
  `version` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  PRIMARY KEY (`id`),
  KEY `idx_traffic_source_created` (`source`, `created_at`),
  KEY `idx_traffic_event_created` (`event_type`, `created_at`),
  KEY `idx_traffic_order` (`order_no`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci ROW_FORMAT=DYNAMIC COMMENT='流量埋点日志';

INSERT INTO `sys_permission` (`id`, `parent_id`, `code`, `name`, `type`, `path`, `component`, `icon`, `sort`, `visible`, `status`, `created_at`, `updated_at`, `is_deleted`, `created_by`, `updated_by`, `version`) VALUES
  (1903, 1900, 'report:traffic', '流量来源', 0, '/reports/traffic', '', 'trending-up', 3, 1, 0, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0);

INSERT INTO `sys_role_permission` (`id`, `role_id`, `permission_id`, `created_at`, `updated_at`, `is_deleted`, `created_by`, `updated_by`, `version`) VALUES
  (5061, 1, 1903, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0),
  (5062, 2, 1903, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0),
  (5063, 4, 1903, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0);
