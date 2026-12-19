SET NAMES utf8mb4;

-- ============================================================
-- 会员账户（usr_*）初始化表结构
-- ============================================================

CREATE TABLE IF NOT EXISTS `usr_member` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `mobile` VARCHAR(20) NOT NULL DEFAULT '' COMMENT '手机号',
  `password_hash` VARCHAR(100) NOT NULL DEFAULT '' COMMENT '密码哈希（Argon2id），空字符串表示未设置密码',
  `nickname` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '昵称',
  `avatar_url` VARCHAR(512) NOT NULL DEFAULT '' COMMENT '头像地址',
  `gender` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '性别：0未知 1男 2女',
  `status` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '状态：0正常 1禁用/黑名单',
  `blacklist_reason` VARCHAR(255) NOT NULL DEFAULT '' COMMENT '拉黑原因，空字符串表示无',
  `level` TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '会员等级，单等级固定 1',
  `points_balance` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '积分余额',
  `register_source` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '注册来源：0PC 1H5 2小程序',
  `last_login_at` DATETIME(3) NULL DEFAULT NULL COMMENT '最后登录时间',
  `last_login_ip` VARCHAR(45) NOT NULL DEFAULT '' COMMENT '最后登录IP，空字符串表示无',
  `cancel_status` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '注销状态：0正常 1冷静期 2已注销',
  `cancel_apply_at` DATETIME(3) NULL DEFAULT NULL COMMENT '注销申请时间',
  `deleted_at` DATETIME(3) NULL DEFAULT NULL COMMENT '删除时间，唯一键配合字段',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `is_deleted` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 未删除，1 已删除',
  `created_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '创建人ID，0=系统',
  `updated_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '更新人ID，0=系统',
  `version` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_member_mobile` (`mobile`, `deleted_at`),
  KEY `idx_member_status_created` (`status`, `created_at`),
  KEY `idx_member_registered` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci ROW_FORMAT=DYNAMIC COMMENT='会员';

CREATE TABLE IF NOT EXISTS `usr_address` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `user_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '会员ID',
  `receiver_name` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '收货人姓名',
  `receiver_phone` VARCHAR(20) NOT NULL DEFAULT '' COMMENT '收货人手机号',
  `province` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '省',
  `city` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '市',
  `district` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '区/县',
  `detail_address` VARCHAR(128) NOT NULL DEFAULT '' COMMENT '详细地址',
  `postal_code` VARCHAR(10) NOT NULL DEFAULT '' COMMENT '邮政编码',
  `tag` VARCHAR(16) NOT NULL DEFAULT '' COMMENT '地址标签，如 家/公司',
  `is_default` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '是否默认地址：0否 1是',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `is_deleted` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 未删除，1 已删除',
  `created_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '创建人ID，0=系统',
  `updated_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '更新人ID，0=系统',
  `version` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  PRIMARY KEY (`id`),
  KEY `idx_addr_user` (`user_id`, `is_default`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci ROW_FORMAT=DYNAMIC COMMENT='收货地址';

CREATE TABLE IF NOT EXISTS `usr_point_log` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `user_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '会员ID',
  `change_qty` INT NOT NULL DEFAULT 0 COMMENT '积分变动值，正为增加负为扣减',
  `balance_after` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '变动后余额',
  `type` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '类型：0下单赠送 1消费抵扣 2退款扣回 3后台调整 4过期',
  `biz_no` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '关联业务编号，如订单号',
  `remark` VARCHAR(255) NOT NULL DEFAULT '' COMMENT '备注',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `is_deleted` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 未删除，1 已删除',
  `created_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '创建人ID，0=系统',
  `updated_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '更新人ID，0=系统',
  `version` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  PRIMARY KEY (`id`),
  KEY `idx_point_user_created` (`user_id`, `created_at`),
  KEY `idx_point_biz` (`biz_no`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci ROW_FORMAT=DYNAMIC COMMENT='积分流水';

CREATE TABLE IF NOT EXISTS `usr_favorite` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `user_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '会员ID',
  `product_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '商品ID',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `is_deleted` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 未删除，1 已删除',
  `created_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '创建人ID，0=系统',
  `updated_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '更新人ID，0=系统',
  `version` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_favorite_user_product` (`user_id`, `product_id`),
  KEY `idx_favorite_product` (`product_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci ROW_FORMAT=DYNAMIC COMMENT='收藏';

CREATE TABLE IF NOT EXISTS `usr_footprint` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `user_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '会员ID',
  `product_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '商品ID',
  `viewed_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '最近浏览时间',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `is_deleted` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 未删除，1 已删除',
  `created_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '创建人ID，0=系统',
  `updated_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '更新人ID，0=系统',
  `version` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_footprint_user_product` (`user_id`, `product_id`),
  KEY `idx_footprint_user_viewed` (`user_id`, `viewed_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci ROW_FORMAT=DYNAMIC COMMENT='浏览足迹';

CREATE TABLE IF NOT EXISTS `usr_login_log` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `user_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '会员ID',
  `ip` VARCHAR(45) NOT NULL DEFAULT '' COMMENT '登录IP',
  `user_agent` VARCHAR(255) NOT NULL DEFAULT '' COMMENT '客户端 User-Agent',
  `login_type` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '登录方式：0验证码 1密码 2微信',
  `success` TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '结果：0失败 1成功',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `is_deleted` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 未删除，1 已删除',
  `created_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '创建人ID，0=系统',
  `updated_by` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '更新人ID，0=系统',
  `version` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  PRIMARY KEY (`id`),
  KEY `idx_login_user_created` (`user_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci ROW_FORMAT=DYNAMIC COMMENT='会员登录日志';
