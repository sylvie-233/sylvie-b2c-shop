SET NAMES utf8mb4;

-- ============================================================
-- 会员标签（usr_member_tag / usr_member_tag_rel）与菜单权限
-- ============================================================

CREATE TABLE IF NOT EXISTS `usr_member_tag` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `name` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '标签名称',
  `color` VARCHAR(16) NOT NULL DEFAULT '' COMMENT '标签展示色值，空字符串使用默认色',
  `rule_type` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '规则类型：0手动标签 1N天未下单',
  `rule_days` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '规则天数（rule_type=1 时生效）',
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
  KEY `idx_mtag_status_sort` (`status`, `sort`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci ROW_FORMAT=DYNAMIC COMMENT='会员标签';

CREATE TABLE IF NOT EXISTS `usr_member_tag_rel` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `member_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '会员ID',
  `tag_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '标签ID',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `is_deleted` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 未删除，1 已删除',
  `created_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '创建人ID，0=系统',
  `updated_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '更新人ID，0=系统',
  `version` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_mtag_rel_member_tag` (`member_id`, `tag_id`),
  KEY `idx_mtag_rel_tag` (`tag_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci ROW_FORMAT=DYNAMIC COMMENT='会员-标签关联';

-- 内置标签示例
INSERT INTO `usr_member_tag` (`id`, `name`, `color`, `rule_type`, `rule_days`, `sort`, `status`, `remark`, `created_at`, `updated_at`, `is_deleted`, `created_by`, `updated_by`, `version`) VALUES
  (1, '新客', '#2563eb', 0, 0, 1, 1, '手动标签，可用于新人券定向发放', '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0),
  (2, '30天未下单', '#d97706', 1, 30, 2, 1, '规则标签：近 30 天无下单记录的会员', '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0);

-- 会员标签菜单与授权
INSERT INTO `sys_permission` (`id`, `parent_id`, `code`, `name`, `type`, `path`, `component`, `icon`, `sort`, `visible`, `status`, `created_at`, `updated_at`, `is_deleted`, `created_by`, `updated_by`, `version`) VALUES
  (1601, 1600, 'member:tag', '会员标签', 0, '/members/tags', '', 'tag', 2, 1, 0, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0);

INSERT INTO `sys_role_permission` (`id`, `role_id`, `permission_id`, `created_at`, `updated_at`, `is_deleted`, `created_by`, `updated_by`, `version`) VALUES
  (5021, 1, 1601, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0),
  (5022, 2, 1601, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0);
