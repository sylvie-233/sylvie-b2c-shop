SET NAMES utf8mb4;

-- ============================================================
-- 客服工单（csc_*）初始化表结构、菜单权限与在线客服参数
-- ============================================================

CREATE TABLE IF NOT EXISTS `csc_ticket` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `ticket_no` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '工单编号',
  `user_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '提交会员ID',
  `type` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '工单类型：0投诉 1咨询 2建议 3售后协助',
  `priority` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '优先级：0普通 1紧急 2高',
  `order_no` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '关联订单号，空字符串表示无',
  `description` VARCHAR(1024) NOT NULL DEFAULT '' COMMENT '问题描述',
  `contact` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '联系方式',
  `images_json` VARCHAR(1024) NOT NULL DEFAULT '[]' COMMENT '凭证图片地址 JSON 数组',
  `status` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0待分配 1处理中 2已回复 3已关闭',
  `assignee_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '处理人管理员ID，0表示未分配',
  `assignee_name` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '处理人姓名快照',
  `first_reply_at` DATETIME(3) NULL DEFAULT NULL COMMENT '首次回复时间，NULL 表示未回复',
  `last_reply_at` DATETIME(3) NULL DEFAULT NULL COMMENT '最近回复时间，NULL 表示未回复',
  `closed_at` DATETIME(3) NULL DEFAULT NULL COMMENT '关闭时间，NULL 表示未关闭',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `is_deleted` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 未删除，1 已删除',
  `created_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '创建人ID，0=系统',
  `updated_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '更新人ID，0=系统',
  `version` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_ticket_no` (`ticket_no`),
  KEY `idx_ticket_user_created` (`user_id`, `created_at`),
  KEY `idx_ticket_status_created` (`status`, `created_at`),
  KEY `idx_ticket_assignee_status` (`assignee_id`, `status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci ROW_FORMAT=DYNAMIC COMMENT='客服工单';

CREATE TABLE IF NOT EXISTS `csc_ticket_log` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `ticket_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '工单ID',
  `operator_type` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '操作方：0会员 1管理员 2系统',
  `operator_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '操作人ID，0=系统',
  `operator_name` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '操作人名称快照',
  `action` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '动作：0提交 1分配 2内部备注 3回复 4关闭 5重开 6会员追问',
  `content` VARCHAR(1024) NOT NULL DEFAULT '' COMMENT '内容',
  `is_internal` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '是否内部备注：0否 1是',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `is_deleted` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 未删除，1 已删除',
  `created_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '创建人ID，0=系统',
  `updated_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '更新人ID，0=系统',
  `version` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  PRIMARY KEY (`id`),
  KEY `idx_ticket_log_ticket_created` (`ticket_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci ROW_FORMAT=DYNAMIC COMMENT='工单流转记录';

CREATE TABLE IF NOT EXISTS `csc_canned_reply` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `category` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '话术分类',
  `title` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '话术标题',
  `content` VARCHAR(1024) NOT NULL DEFAULT '' COMMENT '话术内容，支持 {orderNo} {nickname} 变量',
  `variables` VARCHAR(255) NOT NULL DEFAULT '' COMMENT '变量列表，英文逗号分隔',
  `sort` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '排序值，升序',
  `status` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0停用 1启用',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `is_deleted` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 未删除，1 已删除',
  `created_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '创建人ID，0=系统',
  `updated_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '更新人ID，0=系统',
  `version` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  PRIMARY KEY (`id`),
  KEY `idx_canned_status_sort` (`status`, `sort`),
  KEY `idx_canned_category` (`category`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci ROW_FORMAT=DYNAMIC COMMENT='客服话术库';

-- 菜单与权限
INSERT INTO `sys_permission` (`id`, `parent_id`, `code`, `name`, `type`, `path`, `component`, `icon`, `sort`, `visible`, `status`, `created_at`, `updated_at`, `is_deleted`, `created_by`, `updated_by`, `version`) VALUES
  (2100, 0, 'csc:menu', '客服工单', 0, '/csc', '', 'message-square', 55, 1, 0, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0),
  (2101, 2100, 'csc:ticket', '工单列表', 0, '/csc/tickets', '', 'headset', 1, 1, 0, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0),
  (2102, 2100, 'csc:canned', '话术库', 0, '/csc/canned', '', 'book', 2, 1, 0, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0),
  (210101, 2101, 'csc:ticket_handle', '工单处理', 1, '', '', '', 1, 0, 0, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0),
  (210201, 2102, 'csc:canned_manage', '话术维护', 1, '', '', '', 1, 0, 0, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0);

-- 角色授权：1 超管、2 运营、3 客服
INSERT INTO `sys_role_permission` (`id`, `role_id`, `permission_id`, `created_at`, `updated_at`, `is_deleted`, `created_by`, `updated_by`, `version`) VALUES
  (5001, 1, 2100, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0),
  (5002, 1, 2101, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0),
  (5003, 1, 2102, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0),
  (5004, 1, 210101, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0),
  (5005, 1, 210201, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0),
  (5006, 2, 2100, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0),
  (5007, 2, 2101, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0),
  (5008, 2, 2102, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0),
  (5009, 2, 210101, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0),
  (5010, 2, 210201, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0),
  (5011, 3, 2100, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0),
  (5012, 3, 2101, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0),
  (5013, 3, 2102, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0),
  (5014, 3, 210101, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0),
  (5015, 3, 210201, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0);

-- 在线客服与 SLA 参数
INSERT INTO `sys_config` (`config_key`, `config_value`, `value_type`, `name`, `group_name`, `remark`, `is_builtin`, `created_at`, `updated_at`, `is_deleted`, `created_by`, `updated_by`, `version`) VALUES
  ('csc_online_service_url', '', 'STRING', '在线客服链接', 'csc', '第三方在线客服（企业微信/美洽）接入地址，留空时展示客服电话', 1, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0),
  ('csc_online_service_hours', '每日 9:00-22:00', 'STRING', '在线客服服务时间', 'csc', '前台客服中心展示的服务时间', 1, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0),
  ('csc_service_phone', '400-800-1234', 'STRING', '客服电话', 'csc', '前台客服中心展示的客服电话', 1, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0),
  ('csc_first_response_hours', '4', 'INT', '首次响应 SLA（小时）', 'csc', '工单超过该时长未首次回复标记为超时', 1, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0),
  ('csc_resolve_hours', '24', 'INT', '解决 SLA（小时）', 'csc', '工单超过该时长未关闭标记为超时', 1, '2026-12-19 10:00:00.000', '2026-12-19 10:00:00.000', 0, 0, 0, 0);
