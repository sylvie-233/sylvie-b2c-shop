SET NAMES utf8mb4;

-- ============================================================
-- 财务（fin_*）初始化表结构
-- ============================================================

CREATE TABLE IF NOT EXISTS `fin_invoice` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `invoice_no` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '发票编号',
  `order_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '订单ID',
  `order_no` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '订单号',
  `user_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '会员ID',
  `type` TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '类型：1个人 2企业',
  `title` VARCHAR(128) NOT NULL DEFAULT '' COMMENT '发票抬头',
  `tax_no` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '纳税人识别号',
  `email` VARCHAR(128) NOT NULL DEFAULT '' COMMENT '发票接收邮箱',
  `amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00 COMMENT '开票金额（元）',
  `content` VARCHAR(128) NOT NULL DEFAULT '商品明细' COMMENT '发票内容',
  `status` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0待开 1已开 2已红冲',
  `invoiced_at` DATETIME(3) NULL DEFAULT NULL COMMENT '开票时间，NULL 表示未开',
  `red_flushed_at` DATETIME(3) NULL DEFAULT NULL COMMENT '红冲时间，NULL 表示未红冲',
  `remark` VARCHAR(255) NOT NULL DEFAULT '' COMMENT '备注',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `is_deleted` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 未删除，1 已删除',
  `created_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '创建人ID，0=系统',
  `updated_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '更新人ID，0=系统',
  `version` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_invoice_no` (`invoice_no`),
  KEY `idx_invoice_order_no` (`order_no`),
  KEY `idx_invoice_user` (`user_id`),
  KEY `idx_invoice_status_created` (`status`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci ROW_FORMAT=DYNAMIC COMMENT='发票';

CREATE TABLE IF NOT EXISTS `fin_daily_settlement` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `settle_date` DATE NOT NULL COMMENT '结算日期',
  `order_count` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '当日订单总数',
  `paid_order_count` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '当日支付订单数',
  `pay_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00 COMMENT '当日收款金额（元）',
  `refund_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00 COMMENT '当日退款金额（元）',
  `net_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00 COMMENT '当日净收入（元）',
  `fee_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00 COMMENT '当日渠道手续费（元）',
  `cancel_count` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '当日取消订单数',
  `avg_order_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00 COMMENT '当日客单价（元）',
  `generated_at` DATETIME(3) NULL DEFAULT NULL COMMENT '汇总生成时间，NULL 表示未生成',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `is_deleted` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 未删除，1 已删除',
  `created_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '创建人ID，0=系统',
  `updated_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '更新人ID，0=系统',
  `version` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_settle_date` (`settle_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci ROW_FORMAT=DYNAMIC COMMENT='日结汇总';
