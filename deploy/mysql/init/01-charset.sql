-- 仅在数据卷首次初始化时执行；业务表结构与种子数据由后端 Flyway 统一管理
-- （backend/db/migration），不在此处混写。
SET NAMES utf8mb4;
