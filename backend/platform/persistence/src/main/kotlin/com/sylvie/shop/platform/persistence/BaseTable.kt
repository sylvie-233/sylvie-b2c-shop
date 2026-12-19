package com.sylvie.shop.platform.persistence

import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.javatime.datetime

/**
 * 所有业务表统一继承本类，保证 7 个基础字段的名称/类型与《SQL 设计规范》4.1 节完全一致：
 * id / created_at / updated_at / is_deleted / created_by / updated_by / version。
 *
 * 业务表定义只写业务字段，基础字段的赋值统一由 insertAudited / updateAudited / softDelete 完成，
 * 业务代码禁止显式 set 审计字段。
 */
abstract class BaseTable(name: String) : Table(name) {
    val id = long("id").autoIncrement()
    val createdAt = datetime("created_at")
    val updatedAt = datetime("updated_at")
    val isDeleted = short("is_deleted").default(0)
    val createdBy = long("created_by").default(0)
    val updatedBy = long("updated_by").default(0)
    val version = integer("version").default(0)

    override val primaryKey = PrimaryKey(id)
}
