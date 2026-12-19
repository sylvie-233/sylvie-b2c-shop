# MySQL 数据库 SQL 设计规范 v1

| 项目 | 内容 |
| --- | --- |
| 适用项目 | sylvie-b2c-shop（单商户自营 B2C） |
| 数据库基线 | MySQL 8.0.x，InnoDB，`utf8mb4` / `utf8mb4_0900_ai_ci` |
| 适用范围 | 建表 DDL、变更脚本、ORM 实体、Code Review、数据修复脚本 |
| 核心目标 | **表可以千差万别，基础字段必须一字不差**；靠规范 + 检测 SQL 双重兜底，不靠口头约定 |

---

## 一、总原则

1. **统一优先于聪明**。同一件事只有一种写法，不提供"也可以"的备选。
2. **约定优于配置**。基础字段由框架统一填充，业务代码不重复声明、不手写。
3. **可检测**。每条硬性规则都要能用 `information_schema` 查出违规表，否则不算规范，只是建议。
4. **变更可回放**。所有结构变更以版本化 SQL 脚本入库，禁止手工改生产库。

---

## 二、命名规范

### 2.1 对象命名

| 对象 | 规则 | 示例 |
| --- | --- | --- |
| 库 | 小写下划线，`{项目}_{环境}` | `sylvie_shop_dev`、`sylvie_shop_prod` |
| 表 | 小写下划线、**单数**、带领域前缀 | `oms_order`、`pms_product_sku` |
| 字段 | 小写下划线，禁止拼音、禁止缩写自造词 | `receiver_phone`、`pay_amount` |
| 主键 | 固定 `PRIMARY`，字段名固定 `id` | — |
| 唯一索引 | `uk_{表名去前缀}_{列简写}` | `uk_order_order_no` |
| 普通索引 | `idx_{表名去前缀}_{列简写}` | `idx_order_user_created` |
| 外键 | **禁止创建** | — |
| 临时表 / 备份表 | `tmp_` / `bak_` + 原表名 + 日期 | `bak_order_20261219` |

### 2.2 领域前缀（固定枚举，不得新增）

| 前缀 | 领域 | 典型表 |
| --- | --- | --- |
| `sys_` | 系统管理 | `sys_user`、`sys_role`、`sys_dict`、`sys_operation_log` |
| `usr_` | 会员账户 | `usr_member`、`usr_address`、`usr_point_log` |
| `pms_` | 商品 | `pms_product`、`pms_product_sku`、`pms_category`、`pms_brand` |
| `inv_` | 库存 | `inv_stock`、`inv_stock_log` |
| `oms_` | 订单 | `oms_order`、`oms_order_item`、`oms_order_delivery` |
| `pay_` | 支付 | `pay_payment`、`pay_refund`、`pay_channel_bill` |
| `aft_` | 售后 | `aft_after_sale`、`aft_after_sale_log` |
| `mkt_` | 营销 | `mkt_coupon`、`mkt_coupon_record`、`mkt_activity` |
| `cms_` | 内容 | `cms_banner`、`cms_article`、`cms_floor` |
| `fin_` | 财务 | `fin_daily_settlement`、`fin_invoice` |

> 前缀只表达归属，不表达关联。**禁止用表名前缀拼出"看起来像外键"的字段名**（如 `order_user_id`），关联字段统一叫 `user_id` / `order_id`。

### 2.3 字段名语义后缀（强制）

| 后缀 | 含义 | 类型 |
| --- | --- | --- |
| `_id` | 关联主键 | `BIGINT UNSIGNED` |
| `_no` | 业务编号（对外可见） | `VARCHAR` |
| `_status` | 状态 | `TINYINT UNSIGNED` |
| `_type` | 类型 / 渠道 | `TINYINT UNSIGNED` |
| `_amount` | 金额 | `DECIMAL(12,2)` |
| `_price` | 单价 | `DECIMAL(12,2)` |
| `_rate` | 比率（0~1 小数存储） | `DECIMAL(8,6)` |
| `_qty` | 数量 | `INT UNSIGNED` |
| `_at` | 时间点 | `DATETIME(3)` |
| `_url` | 链接 | `VARCHAR(512)` |
| `_json` | 扩展结构 | `JSON` |
| `is_` 前缀 | 布尔 | `TINYINT UNSIGNED` |

不要把单位写进字段名再靠注释说明（`price_fen`、`amount_yuan` 一律禁止），**金额统一以"元"为单位、两位小数存储**。

---

## 三、库表级固定参数

每张业务表结尾必须一字不差地带上：

```sql
ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci ROW_FORMAT=DYNAMIC COMMENT='中文表注释'
```

**禁止项**：`MyISAM`、`MEMORY`、`外键`、`触发器`、`存储过程`、`ENUM/SET` 类型、`MyISAM 全文索引`。
MySQL 5.7 兼容场景（如客户旧环境）排序规则降级为 `utf8mb4_unicode_ci`，其余不变，且需在评审记录中登记。

---

## 四、基础字段统一定义（本文档核心）

### 4.1 标准基础字段表

**所有业务表必须包含以下 7 个字段，名称、类型、是否可空、默认值、注释完全一致：**

| 字段名 | 类型 | 可空 | 默认值 | 注释（原样复制） | 作用 |
| --- | --- | --- | --- | --- | --- |
| `id` | `BIGINT UNSIGNED` | NOT NULL | `AUTO_INCREMENT` | 主键 | 聚簇主键 |
| `created_at` | `DATETIME(3)` | NOT NULL | `CURRENT_TIMESTAMP(3)` | 创建时间 | 审计 |
| `updated_at` | `DATETIME(3)` | NOT NULL | `CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)` | 更新时间 | 审计 / 增量同步 |
| `is_deleted` | `TINYINT UNSIGNED` | NOT NULL | `0` | 逻辑删除：0 未删除，1 已删除 | 逻辑删除 |
| `created_by` | `BIGINT UNSIGNED` | NOT NULL | `0` | 创建人ID，0=系统 | 审计 |
| `updated_by` | `BIGINT UNSIGNED` | NOT NULL | `0` | 更新人ID，0=系统 | 审计 |
| `version` | `INT UNSIGNED` | NOT NULL | `0` | 乐观锁版本号 | 并发控制 |

### 4.2 物理顺序（固定，不允许自由排列）

```
id
→ 业务字段（按业务语义分组，关联 ID 在前、金额数量居中、文本与 JSON 在后）
→ created_at
→ updated_at
→ is_deleted
→ created_by
→ updated_by
→ version
```

理由：基础字段永远在末尾同一位置，`ALTER TABLE ... ADD COLUMN` 加业务字段时不会打乱基础字段位置，比对 `SHOW CREATE TABLE` 差异时一眼能看出"只有业务字段变了"。

### 4.3 强制规则（违反即打回）

1. **禁止改名**：`create_time`、`gmt_create`、`add_time`、`update_time`、`modify_time`、`del_flag`、`dr`、`revision` 全部不合法。
2. **禁止改类型**：`created_at` 不允许写成 `TIMESTAMP`、`DATETIME`（无精度）、`BIGINT` 时间戳；`is_deleted` 不允许 `BIT(1)` / `CHAR(1)` / `BOOLEAN`。
3. **禁止缺省**：不允许"这张表不需要删，所以没有 is_deleted"。若确实只追加不修改，走 4.5 例外登记，不能默默省略。
4. **业务语义不得借用基础字段**：不要用 `is_deleted=1` 表示"下架""作废""关闭"；这些是 `status` 的事。反之，删除就是 `is_deleted=1`，不要用 `status=9`。
5. **基础字段由框架填充**：业务代码禁止在 `INSERT/UPDATE` 中显式赋值 `created_at / updated_at / created_by / updated_by / is_deleted / version`（数据修复脚本除外，且需注明）。
6. **`id` 只做内部主键**：对外暴露一律用 `xxx_no` 业务编号，禁止把自增 ID 直接暴露给前端（防遍历、便于未来切雪花算法）。
7. **`version` 只用于乐观锁**：更新时必须 `WHERE id=? AND version=?` 且 `SET version=version+1`，禁止手写 `version=固定值`。

### 4.4 为什么是这几项（避免"加字段式膨胀"）

| 决策 | 结论 | 理由 |
| --- | --- | --- |
| 主键类型 | `BIGINT UNSIGNED` 自增 | 8 字节、有序、聚簇写入友好；类型固定后未来切雪花/分库分表不用改字段 |
| 时间类型 | `DATETIME(3)` | 毫秒精度足够业务；`TIMESTAMP` 有 2038 上限且受会话时区影响，跨时区导出会漂移 |
| 时区口径 | 服务端、连接串、数据库统一 `Asia/Shanghai` | 连接串固定 `serverTimezone=Asia/Shanghai`，库里存本地时间，运维直查不换算 |
| 逻辑删除 | `is_deleted` 单字段 | 只需"是否删除"，删除时间可用 `updated_at`；少一个字段就少一处不一致 |
| 操作人 | `created_by / updated_by` 存用户 ID | 冗余存姓名会在改名后失真，展示时再关联 |
| 版本号 | `version` | 后台改价、库存调整、订单状态流转必须乐观锁，否则并发覆盖 |
| 不做 `tenant_id` | 本期不建 | 单商户自营；一旦要多租户，统一在 `id` 后插入 `tenant_id` 并全表重建索引，规则预留而非字段预留 |

### 4.5 例外登记（必须显式写进附录 A，不允许口头豁免）

| 表类型 | 允许省略的基础字段 | 仍然必须保留 |
| --- | --- | --- |
| 纯关联表（如 `pms_product_category_rel`） | `id`（可用联合主键）、`created_by`、`updated_by`、`version` | `created_at`、`is_deleted` |
| 只追加流水表（如 `inv_stock_log`、`sys_operation_log`） | `updated_at`、`updated_by`、`is_deleted`、`version` | `id`、`created_at`、`created_by` |
| 统计汇总表（如 `fin_daily_settlement`） | `is_deleted`（重算覆盖） | `id`、`created_at`、`updated_at`、`version` |
| 字典 / 配置表（如 `sys_dict`） | 无（全字段保留） | 全部 7 项 |

> 除上表四类，任何省略都视为违规。新增例外类型必须先改本文档再建表。

### 4.6 逻辑删除与唯一索引冲突（必须提前想清楚）

`uk_order_order_no` + `is_deleted` 是天生的坑：删除后重建同号会撞唯一键，而 `(order_no, is_deleted)` 只能容纳一条已删除记录。

**规范做法**：

- **订单号、支付流水号、退款单号这类"一次生成永不复用"的编号**：唯一索引只建在编号列上，删除时不释放编号 → 无冲突。
- **手机号、用户名、SKU 编码这类"删除后允许重新占用"的字段**：该表额外增加 `deleted_at DATETIME(3) NULL DEFAULT NULL COMMENT '删除时间，唯一键配合字段'`，唯一索引建为 `(mobile, deleted_at)`。MySQL 唯一索引允许多个 `NULL`，因此**未删除行仍保证唯一**，已删除行可无限累积。该字段仅此类表允许出现，并登记进附录 A。
- **兜底**：删除时把唯一列改写为 `原值 + '__del_' + id`（如 `13800000000__del_1024`），适用于不想加字段的老表迁移。

---

## 五、字段类型规范

| 业务语义 | 唯一合法类型 | 禁止 |
| --- | --- | --- |
| 金额（元） | `DECIMAL(12,2)` | `FLOAT`、`DOUBLE`、`INT`（分）、`VARCHAR` |
| 比率 / 折扣率 | `DECIMAL(8,6)`（0.850000 表示 85 折） | 百分数存 85、`FLOAT` |
| 数量 / 库存 | `INT UNSIGNED`（超 42 亿用 `BIGINT UNSIGNED`） | `SMALLINT`（易溢出）、`VARCHAR` |
| 状态 / 类型枚举 | `TINYINT UNSIGNED` + 注释写全枚举值 | `ENUM`、`VARCHAR('PAID')`、`CHAR(1)` |
| 布尔 | `TINYINT UNSIGNED`，0/1 | `BIT`、`BOOLEAN`、`CHAR('Y'/'N')` |
| 时间点 | `DATETIME(3)` | `TIMESTAMP`、`INT` 时间戳、`VARCHAR` 日期 |
| 日期（仅日期） | `DATE` | `VARCHAR(10)` |
| 手机号 | `VARCHAR(20)` | `BIGINT`（丢前导 0、无法存国际号） |
| 邮箱 | `VARCHAR(128)` | `VARCHAR(255)` 无脑放大 |
| 身份证 / 银行卡 | `VARCHAR(32)`，**加密存储** | 明文、`BIGINT` |
| 密码 | `VARCHAR(100)` 存 `Argon2id` 哈希 | 明文、MD5、SHA1 |
| 短文本（名称、标题） | `VARCHAR(n)`，n 按实际长度取 32/64/128/255 | 一律 255 |
| 长文本（商品详情、富文本） | `MEDIUMTEXT`，且拆到 `pms_product_detail` | 放在主表里拖慢查询 |
| 哈希 / 签名 | `CHAR(64)`（SHA-256）/ `CHAR(32)`（MD5） | `VARCHAR(255)` |
| IP | `VARCHAR(45)` | `INT UNSIGNED`（不支持 IPv6） |
| 扩展结构 | `JSON`，仅存非检索、非核心的附加信息 | 把价格、状态、SKU 塞进 JSON |

**补充规则**：

- 所有字段 **`NOT NULL` + 显式 `DEFAULT`**（字符串默认 `''`，数值默认 `0`，时间默认 `CURRENT_TIMESTAMP(3)`）。只有"确实未知 / 不适用"才允许 `NULL`，且必须在注释里写清 NULL 的语义。
- MySQL 8.0.19+ 已废弃整数显示宽度，写 `INT` 不要写 `INT(11)`；`BIGINT` 同理。
- 字符串长度超过 191 且需要索引时，用前缀索引 `KEY idx_xxx (col(64))` 并说明原因。

---

## 六、索引与约束

1. **每表必须有主键**，且为 `id`（关联表可用联合主键，见 4.5）。
2. 单表索引总数（含主键）**≤ 5**；联合索引字段数 **≤ 5**；联合索引**区分度高的列放最左**。
3. **禁止**在低基数列上单独建索引：`is_deleted`、`status`、`type`、`is_default`。需要时放进联合索引尾部，如 `idx_order_status_created(status, created_at)`。
4. **禁止外键约束**，关联完整性由应用层 + 定期对账 SQL 保证。
5. 唯一约束只在业务确实唯一时建立，命名 `uk_`；"暂时没想清楚是否唯一"就不建。
6. `ORDER BY`、`GROUP BY`、分页的排序列必须能被索引覆盖，列表接口统一按 `(过滤列..., created_at DESC, id DESC)` 建索引，避免深分页排序。
7. 全文检索不上 MySQL 全文索引，走 ES / 搜索引擎（本项目 MVP 可用 `LIKE '关键词%'` + 热搜词表过渡）。

---

## 七、表设计细则

| 项 | 限制 / 要求 |
| --- | --- |
| 字段数 | 单表 ≤ 40 列，超出说明该拆表 |
| 行宽 | 尽量 ≤ 8KB，避免行溢出影响性能 |
| 注释 | **表注释、每个字段注释必填**，中文，状态字段写全枚举：`0待付款 1待发货 2待收货 3已完成 4已取消` |
| 大字段 | 商品详情、文章正文、图片/视频列表拆独立 `_detail` 表，主表只放列表页需要的字段 |
| 表数据量 | 预估 > 2000 万行 或 > 20GB 时，建表阶段就要在评审中给出归档 / 分区 / 分表方案 |
| 保留字 | 字段名不得使用 MySQL 保留字（`order`、`desc`、`key`、`status` 可用但需反引号，建议直接避开 `order`、`desc`） |
| 冗余字段 | 允许适度冗余（如订单快照存商品名、SKU 规格），但必须注释"快照，不随商品变更" |
| 快照 | 订单类表必须存下单时的价格、名称、规格快照，禁止只存 `product_id` 靠关联查询 |

---

## 八、DDL / SQL 脚本编写规范

1. **关键字大写，标识符小写**；表名、字段名一律用反引号包裹。
2. 一条 DDL 只操作一张表；同表的多个变更可合并为一条 `ALTER`（便于走 `ALGORITHM=INSTANT`）。
3. 迁移脚本命名：`V{主版本}.{次版本}.{序号}__{模块}_{动作}.sql`，例：`V1.0.3__oms_add_order_source.sql`。脚本入库路径固定 `backend/db/migration/`。
4. 脚本**只前进不回滚**；回滚单独写 `U{同版本}__{动作}_rollback.sql`，且必须先在预发验证。
5. 生产变更必须显式指定在线 DDL：
   ```sql
   ALTER TABLE `oms_order`
     ADD COLUMN `source_type` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '来源：0PC 1H5 2小程序',
     ALGORITHM=INPLACE, LOCK=NONE;
   ```
   大表（> 500 万行）加索引/改类型走 `gh-ost` 或 `pt-online-schema-change`，禁止直接 `ALTER`。
6. 脚本首行固定 `SET NAMES utf8mb4;`；禁止在脚本中写库名（`USE` 也不行），由执行环境指定。
7. 初始化拆两个文件：`schema.sql`（纯结构）+ `data.sql`（字典、类目、管理员等种子数据），禁止混写。
8. 业务 SQL：禁止 `SELECT *`；`UPDATE/DELETE` 必须带 `WHERE` 且优先带主键；批量操作单批 ≤ 500 行。
9. 禁止在应用代码里执行 DDL；禁止开发直连生产库改结构。

---

## 九、标准建表模板（直接复制改写）

```sql
CREATE TABLE `oms_order` (
  -- ===== 主键 =====
  `id`              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',

  -- ===== 业务字段 =====
  `order_no`        VARCHAR(32)     NOT NULL DEFAULT '' COMMENT '订单号，对外唯一编号',
  `user_id`         BIGINT UNSIGNED NOT NULL DEFAULT 0  COMMENT '下单会员ID',
  `order_status`    TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '订单状态：0待付款 1待发货 2待收货 3已完成 4已取消 5售后中',
  `pay_status`      TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '支付状态：0未支付 1已支付 2已退款',
  `goods_amount`    DECIMAL(12,2)   NOT NULL DEFAULT 0.00 COMMENT '商品金额（元）',
  `freight_amount`  DECIMAL(12,2)   NOT NULL DEFAULT 0.00 COMMENT '运费（元）',
  `discount_amount` DECIMAL(12,2)   NOT NULL DEFAULT 0.00 COMMENT '优惠金额（元）',
  `pay_amount`      DECIMAL(12,2)   NOT NULL DEFAULT 0.00 COMMENT '应付金额（元）',
  `receiver_name`   VARCHAR(32)     NOT NULL DEFAULT '' COMMENT '收货人姓名（快照）',
  `receiver_phone`  VARCHAR(20)     NOT NULL DEFAULT '' COMMENT '收货人手机号（快照）',
  `receiver_address` VARCHAR(255)   NOT NULL DEFAULT '' COMMENT '收货地址（快照）',
  `remark`          VARCHAR(255)    NOT NULL DEFAULT '' COMMENT '买家备注',
  `paid_at`         DATETIME(3)     NULL DEFAULT NULL COMMENT '支付时间，NULL 表示未支付',

  -- ===== 基础字段（固定顺序，禁止改动）=====
  `created_at`      DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
  `updated_at`      DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '更新时间',
  `is_deleted`      TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 未删除，1 已删除',
  `created_by`      BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '创建人ID，0=系统',
  `updated_by`      BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '更新人ID，0=系统',
  `version`         INT UNSIGNED    NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',

  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_order_order_no` (`order_no`),
  KEY `idx_order_user_created` (`user_id`, `created_at`),
  KEY `idx_order_status_created` (`order_status`, `created_at`)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci
  ROW_FORMAT=DYNAMIC
  COMMENT='订单主表';
```

---

## 十、ORM / 代码侧对齐（规范能不能守住的关键）

```java
@Data
public abstract class BaseEntity implements Serializable {

    @TableId(type = IdType.AUTO)
    private Long id;

    @TableField(value = "created_at", fill = FieldFill.INSERT)
    private LocalDateTime createdAt;

    @TableField(value = "updated_at", fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;

    @TableLogic(value = "0", delval = "1")
    @TableField("is_deleted")
    private Integer isDeleted;

    @TableField(value = "created_by", fill = FieldFill.INSERT)
    private Long createdBy;

    @TableField(value = "updated_by", fill = FieldFill.INSERT_UPDATE)
    private Long updatedBy;

    @Version
    @TableField("version")
    private Integer version;
}
```

约束：

- 所有实体 `extends BaseEntity`，**禁止在子类重复声明这 7 个属性**（重复声明会覆盖注解，导致填充、逻辑删除、乐观锁全部失效，是最常见的"字段不统一"根因）。
- 统一 `MetaObjectHandler` 从 `SecurityContext` 取用户 ID，取不到填 `0`，禁止各处自己 `setCreatedBy`。
- 数据库 `snake_case` ↔ Java `camelCase` 由 `map-underscore-to-camel-case=true` 统一映射，禁止逐字段 `@TableField` 写库列名（`@TableField` 只用于非标准映射）。
- Jackson 全局配置时间格式 `yyyy-MM-dd HH:mm:ss.SSS`，禁止各接口自定义格式。

---

## 十一、一致性检测 SQL（落地兜底，每周跑一次）

### 11.1 找出"缺基础字段"的表

```sql
SELECT t.table_name,
       COUNT(c.column_name) AS base_col_count,
       GROUP_CONCAT(c.column_name ORDER BY c.column_name) AS has_cols
FROM information_schema.tables t
LEFT JOIN information_schema.columns c
       ON c.table_schema = t.table_schema
      AND c.table_name   = t.table_name
      AND c.column_name IN ('id','created_at','updated_at','is_deleted','created_by','updated_by','version')
WHERE t.table_schema = DATABASE()
  AND t.table_type   = 'BASE TABLE'
  AND t.table_name NOT LIKE 'tmp\_%'
  AND t.table_name NOT LIKE 'bak\_%'
GROUP BY t.table_name
HAVING base_col_count < 7
ORDER BY base_col_count;
```

> 结果逐条对照第 4.5 节的例外登记表：登记过的放过，没登记的补字段。

### 11.2 找出"字段名对了但类型/默认值不对"的表

```sql
SELECT table_name, column_name, column_type, is_nullable, column_default, extra, column_comment
FROM information_schema.columns
WHERE table_schema = DATABASE()
  AND (
       (column_name = 'id'         AND column_type <> 'bigint unsigned')
    OR (column_name IN ('created_by','updated_by') AND (column_type <> 'bigint unsigned' OR column_default <> '0'))
    OR (column_name = 'is_deleted'  AND (column_type <> 'tinyint unsigned' OR column_default <> '0'))
    OR (column_name = 'version'     AND (column_type <> 'int unsigned' OR column_default <> '0'))
    OR (column_name IN ('created_at','updated_at')
        AND (column_type <> 'datetime(3)' OR is_nullable <> 'NO' OR column_default IS NULL))
  )
ORDER BY table_name, column_name;
```

### 11.3 找出"基础字段注释为空"的表

```sql
SELECT table_name, column_name
FROM information_schema.columns
WHERE table_schema = DATABASE()
  AND column_comment = ''
ORDER BY table_name, ordinal_position;
```

### 11.4 找出"用了非法别名"的历史表

```sql
SELECT table_name, column_name
FROM information_schema.columns
WHERE table_schema = DATABASE()
  AND column_name IN ('create_time','update_time','gmt_create','gmt_modified','add_time','modify_time','del_flag','deleted','dr','revision')
ORDER BY table_name;
```

> 命中后写迁移脚本：`ALTER TABLE ... CHANGE COLUMN create_time created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间'`，并同步改实体映射。

---

## 十二、建表 / SQL 评审 Checklist

- [ ] 表名带合法领域前缀、单数、小写
- [ ] 表注释、所有字段注释齐全；状态字段注释列全枚举
- [ ] 7 个基础字段齐全，名称 / 类型 / 顺序 / 默认值 / 注释与第 4.1 节完全一致（或已登记为例外）
- [ ] 金额是 `DECIMAL(12,2)`，没有 `FLOAT`；手机号、编号是 `VARCHAR` 不是 `BIGINT`
- [ ] 状态是 `TINYINT UNSIGNED`，没有 `ENUM` / `VARCHAR` 状态
- [ ] 时间全是 `DATETIME(3)`，没有 `TIMESTAMP`
- [ ] 有主键；索引 ≤ 5 个；无外键；无低基数单列索引
- [ ] 逻辑删除与唯一索引的冲突已处理（见 4.6）
- [ ] 大字段已拆表；订单类表有价格 / 规格快照字段
- [ ] 实体继承 `BaseEntity`，未重复声明基础字段
- [ ] 变更脚本命名规范、带在线 DDL 参数、已在预发验证
- [ ] 已跑第十一章检测 SQL，结果为空

---

## 附录 A：例外登记表

| 表名 | 例外类型 | 省略的字段 | 原因 | 登记人 | 日期 |
| --- | --- | --- | --- | --- | --- |
| `pms_product_category_rel` | 纯关联表 | `id`、`created_by`、`updated_by`、`version` | 联合主键 `(product_id, category_id)` | — | — |
| `inv_stock_log` | 只追加流水 | `updated_at`、`updated_by`、`is_deleted`、`version` | 只追加不修改，不允许删改 | — | — |

## 附录 B：正例 / 反例对照

| 场景 | ❌ 反例 | ✅ 正例 |
| --- | --- | --- |
| 创建时间 | `create_time TIMESTAMP` | `created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)` |
| 逻辑删除 | `del_flag CHAR(1) DEFAULT 'N'` | `is_deleted TINYINT UNSIGNED NOT NULL DEFAULT 0` |
| 金额 | `price FLOAT` / `amount BIGINT`（分） | `price DECIMAL(12,2)` |
| 手机号 | `phone BIGINT` | `receiver_phone VARCHAR(20)` |
| 状态 | `status ENUM('UNPAID','PAID')` | `order_status TINYINT UNSIGNED` + 注释枚举 |
| 访问量 | `view_count INT(11)` | `view_count INT UNSIGNED` |
| 唯一 + 逻辑删除 | `UNIQUE KEY uk_mobile(mobile) WHERE del_flag=0`（MySQL 不支持部分索引） | `UNIQUE KEY uk_mobile(mobile, deleted_at)` |
| 字符串 | 所有 VARCHAR 一律 255 | 按实际长度 `VARCHAR(32/64/128)` |
| 关联完整性 | `FOREIGN KEY (user_id) REFERENCES usr_member(id)` | 应用层校验 + 定期对账 SQL |
| 实体 | 子类再写一遍 `private LocalDateTime createTime;` | 继承 `BaseEntity`，不重复声明 |

---

**版本记录**

| 版本 | 日期 | 变更 |
| --- | --- | --- |
| v1 | 2026-12-19 | 初版：命名、库表参数、基础字段统一定义、类型规范、索引、DDL、模板、检测 SQL、评审清单 |
