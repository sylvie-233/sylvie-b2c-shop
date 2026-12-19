package com.sylvie.shop.system.application

import com.sylvie.shop.platform.common.BizException
import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.common.PageQuery
import com.sylvie.shop.platform.common.PageResult
import com.sylvie.shop.platform.common.TimeUtils
import com.sylvie.shop.platform.common.Validators
import com.sylvie.shop.platform.common.bizError
import com.sylvie.shop.platform.common.paramError
import com.sylvie.shop.platform.persistence.dbQuery
import com.sylvie.shop.platform.persistence.dbTx
import com.sylvie.shop.platform.persistence.insertAudited
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.platform.persistence.softDeleteById
import com.sylvie.shop.platform.persistence.updateAudited
import com.sylvie.shop.platform.storage.ObjectStorage
import com.sylvie.shop.platform.storage.StorageKeys
import com.sylvie.shop.platform.support.SmsSender
import com.sylvie.shop.system.infrastructure.SysConfigTable
import com.sylvie.shop.system.infrastructure.SysDictItemTable
import com.sylvie.shop.system.infrastructure.SysDictTypeTable
import com.sylvie.shop.system.infrastructure.SysFileTable
import com.sylvie.shop.system.infrastructure.SysMessageTemplateTable
import com.sylvie.shop.system.infrastructure.SysNotificationTable
import kotlinx.serialization.Serializable
import org.jetbrains.exposed.v1.core.*
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.slf4j.LoggerFactory

// ==================== 系统参数 ====================

@Serializable
data class SettingItemDto(
    val key: String,
    val value: String,
    val valueType: String = "STRING",
    val name: String = "",
    val groupName: String = "common",
    val remark: String = "",
    val isBuiltin: Boolean = false,
)

@Serializable
data class SettingUpdateItem(val key: String = "", val value: String = "")

@Serializable
data class SettingUpdateRequest(val items: List<SettingUpdateItem> = emptyList())

class SettingService(private val provider: SettingProviderImpl) {
    suspend fun list(): List<SettingItemDto> = dbQuery {
        SysConfigTable.selectAll()
            .where { SysConfigTable.notDeleted() }
            .orderBy(SysConfigTable.groupName to SortOrder.ASC, SysConfigTable.id to SortOrder.ASC)
            .map { row ->
                SettingItemDto(
                    key = row[SysConfigTable.configKey],
                    value = row[SysConfigTable.configValue],
                    valueType = row[SysConfigTable.valueType],
                    name = row[SysConfigTable.name],
                    groupName = row[SysConfigTable.groupName],
                    remark = row[SysConfigTable.remark],
                    isBuiltin = row[SysConfigTable.isBuiltin] == 1.toShort(),
                )
            }
    }

    suspend fun batchUpdate(req: SettingUpdateRequest): List<SettingItemDto> {
        if (req.items.isEmpty()) paramError("参数列表不能为空", "items")
        ValidateSettings.validate(req.items)
        dbTx {
            req.items.forEach { item ->
                val key = item.key.trim()
                val exists = SysConfigTable.selectAll()
                    .where { (SysConfigTable.configKey eq key) and SysConfigTable.notDeleted() }
                    .count() > 0
                if (!exists) bizError(ErrorCodes.CONFIG_NOT_FOUND, "参数不存在: $key")
                SysConfigTable.updateAudited({ SysConfigTable.configKey eq key }) {
                    it[configValue] = item.value.take(1024)
                }
            }
        }
        req.items.forEach { provider.evict(it.key.trim()) }
        return list()
    }
}

/** 参数值格式校验（配置中心保存前拦截明显错误）。 */
object ValidateSettings {
    fun validate(items: List<SettingUpdateItem>) {
        items.forEach { item ->
            val key = item.key.trim()
            if (key.isEmpty()) paramError("参数 key 不能为空", "key")
            val value = item.value.trim()
            when {
                key.endsWith("_threshold") || key.endsWith("_amount") || key.endsWith("_fee") ||
                    key.endsWith("_per_kg") || key.endsWith("_surcharge") || key.endsWith("_rate") || key == "freight_base_weight_kg" -> {
                    val d = value.toBigDecimalOrNull() ?: paramError("参数 $key 必须为数字", "value")
                    if (d.signum() < 0) paramError("参数 $key 不能小于 0", "value")
                }
                key.endsWith("_minutes") || key.endsWith("_days") || key.endsWith("_hours") ||
                    key.endsWith("_limit") || key.endsWith("_per_yuan") || key.endsWith("_deduct") || key.endsWith("_threshold") -> {
                    val n = value.toIntOrNull() ?: paramError("参数 $key 必须为整数", "value")
                    if (n < 0) paramError("参数 $key 不能小于 0", "value")
                }
                value.contains(",") || key.endsWith("_enabled") -> { /* 字符串列表/布尔由业务容忍 */ }
            }
        }
    }
}

// ==================== 字典 ====================

@Serializable
data class DictTypeDto(
    val id: Long,
    val code: String,
    val name: String,
    val status: Int = 0,
    val remark: String = "",
    val itemCount: Int = 0,
    val createdAt: String = "",
)

@Serializable
data class DictItemDto(
    val id: Long,
    val dictTypeId: Long,
    val label: String,
    val value: String,
    val sort: Int = 0,
    val status: Int = 0,
    val remark: String = "",
)

@Serializable
data class DictTypeSaveRequest(
    val code: String = "",
    val name: String = "",
    val status: Int = 0,
    val remark: String = "",
)

@Serializable
data class DictItemSaveRequest(
    val label: String = "",
    val value: String = "",
    val sort: Int = 0,
    val status: Int = 0,
    val remark: String = "",
)

@Serializable
data class DictItemPublicDto(val label: String, val value: String)

class DictService {
    suspend fun listTypes(): List<DictTypeDto> = dbQuery {
        val types = SysDictTypeTable.selectAll().where { SysDictTypeTable.notDeleted() }
            .orderBy(SysDictTypeTable.id to SortOrder.ASC).toList()
        val counts = SysDictItemTable.selectAll().where { SysDictItemTable.notDeleted() }.groupingBy { it[SysDictItemTable.dictTypeId] }.eachCount()
        types.map { row ->
            DictTypeDto(
                id = row[SysDictTypeTable.id],
                code = row[SysDictTypeTable.code],
                name = row[SysDictTypeTable.name],
                status = row[SysDictTypeTable.status].toInt(),
                remark = row[SysDictTypeTable.remark],
                itemCount = counts[row[SysDictTypeTable.id]] ?: 0,
                createdAt = TimeUtils.formatIso(row[SysDictTypeTable.createdAt]) ?: "",
            )
        }
    }

    suspend fun createType(req: DictTypeSaveRequest): DictTypeDto {
        val code = req.code.trim()
        Validators.requireLength(code, 2, 64, "code")
        Validators.require(code.matches(Regex("^[a-z0-9_]+$")), "字典编码只能包含小写字母、数字、下划线", "code")
        Validators.requireLength(req.name.trim(), 1, 64, "name")
        val id = dbTx {
            val dup = SysDictTypeTable.selectAll().where { (SysDictTypeTable.code eq code) and SysDictTypeTable.notDeleted() }.count() > 0
            if (dup) bizError(ErrorCodes.CONFLICT, "字典编码已存在")
            SysDictTypeTable.insertAudited {
                it[SysDictTypeTable.code] = code
                it[SysDictTypeTable.name] = req.name.trim()
                it[SysDictTypeTable.status] = (if (req.status == 1) 1 else 0).toShort()
                it[SysDictTypeTable.remark] = req.remark.take(255)
            } get SysDictTypeTable.id
        }
        return listTypes().first { it.id == id }
    }

    suspend fun updateType(id: Long, req: DictTypeSaveRequest): DictTypeDto {
        dbTx {
            val exists = SysDictTypeTable.selectAll().where { (SysDictTypeTable.id eq id) and SysDictTypeTable.notDeleted() }.count() > 0
            if (!exists) bizError(ErrorCodes.DICT_NOT_FOUND, "字典类型不存在")
            Validators.requireLength(req.name.trim(), 1, 64, "name")
            SysDictTypeTable.updateAudited({ SysDictTypeTable.id eq id }) {
                it[name] = req.name.trim()
                it[status] = (if (req.status == 1) 1 else 0).toShort()
                it[remark] = req.remark.take(255)
            }
        }
        return listTypes().first { it.id == id }
    }

    suspend fun deleteType(id: Long) {
        dbTx {
            val exists = SysDictTypeTable.selectAll().where { (SysDictTypeTable.id eq id) and SysDictTypeTable.notDeleted() }.count() > 0
            if (!exists) bizError(ErrorCodes.DICT_NOT_FOUND, "字典类型不存在")
            val itemCount = SysDictItemTable.selectAll().where { (SysDictItemTable.dictTypeId eq id) and SysDictItemTable.notDeleted() }.count()
            if (itemCount > 0) bizError(ErrorCodes.CONFLICT, "请先删除该字典下的字典项")
            SysDictTypeTable.softDeleteById(id)
        }
    }

    suspend fun listItems(typeId: Long): List<DictItemDto> = dbQuery {
        val exists = SysDictTypeTable.selectAll().where { (SysDictTypeTable.id eq typeId) and SysDictTypeTable.notDeleted() }.count() > 0
        if (!exists) bizError(ErrorCodes.DICT_NOT_FOUND, "字典类型不存在")
        SysDictItemTable.selectAll()
            .where { (SysDictItemTable.dictTypeId eq typeId) and SysDictItemTable.notDeleted() }
            .orderBy(SysDictItemTable.sort to SortOrder.ASC, SysDictItemTable.id to SortOrder.ASC)
            .map { row ->
                DictItemDto(
                    id = row[SysDictItemTable.id],
                    dictTypeId = row[SysDictItemTable.dictTypeId],
                    label = row[SysDictItemTable.label],
                    value = row[SysDictItemTable.value],
                    sort = row[SysDictItemTable.sort],
                    status = row[SysDictItemTable.status].toInt(),
                    remark = row[SysDictItemTable.remark],
                )
            }
    }

    suspend fun createItem(typeId: Long, req: DictItemSaveRequest): DictItemDto {
        Validators.requireLength(req.label.trim(), 1, 64, "label")
        Validators.requireLength(req.value.trim(), 1, 64, "value")
        val id = dbTx {
            val exists = SysDictTypeTable.selectAll().where { (SysDictTypeTable.id eq typeId) and SysDictTypeTable.notDeleted() }.count() > 0
            if (!exists) bizError(ErrorCodes.DICT_NOT_FOUND, "字典类型不存在")
            val dup = SysDictItemTable.selectAll()
                .where { (SysDictItemTable.dictTypeId eq typeId) and (SysDictItemTable.value eq req.value.trim()) and SysDictItemTable.notDeleted() }
                .count() > 0
            if (dup) bizError(ErrorCodes.CONFLICT, "字典值已存在")
            SysDictItemTable.insertAudited {
                it[dictTypeId] = typeId
                it[label] = req.label.trim()
                it[value] = req.value.trim()
                it[sort] = req.sort.coerceAtLeast(0)
                it[status] = (if (req.status == 1) 1 else 0).toShort()
                it[remark] = req.remark.take(255)
            } get SysDictItemTable.id
        }
        return listItems(typeId).first { it.id == id }
    }

    suspend fun updateItem(id: Long, req: DictItemSaveRequest): DictItemDto {
        val typeId = dbTx {
            val row = SysDictItemTable.selectAll().where { (SysDictItemTable.id eq id) and SysDictItemTable.notDeleted() }
                .limit(1).firstOrNull() ?: bizError(ErrorCodes.DICT_NOT_FOUND, "字典项不存在")
            Validators.requireLength(req.label.trim(), 1, 64, "label")
            Validators.requireLength(req.value.trim(), 1, 64, "value")
            val dup = SysDictItemTable.selectAll()
                .where {
                    (SysDictItemTable.dictTypeId eq row[SysDictItemTable.dictTypeId]) and
                        (SysDictItemTable.value eq req.value.trim()) and
                        (SysDictItemTable.id neq id) and SysDictItemTable.notDeleted()
                }.count() > 0
            if (dup) bizError(ErrorCodes.CONFLICT, "字典值已存在")
            SysDictItemTable.updateAudited({ SysDictItemTable.id eq id }) {
                it[label] = req.label.trim()
                it[value] = req.value.trim()
                it[sort] = req.sort.coerceAtLeast(0)
                it[status] = (if (req.status == 1) 1 else 0).toShort()
                it[remark] = req.remark.take(255)
            }
            row[SysDictItemTable.dictTypeId]
        }
        return listItems(typeId).first { it.id == id }
    }

    suspend fun deleteItem(id: Long) {
        dbTx {
            val exists = SysDictItemTable.selectAll().where { (SysDictItemTable.id eq id) and SysDictItemTable.notDeleted() }.count() > 0
            if (!exists) bizError(ErrorCodes.DICT_NOT_FOUND, "字典项不存在")
            SysDictItemTable.softDeleteById(id)
        }
    }

    suspend fun publicItems(code: String): List<DictItemPublicDto> = dbQuery {
        val type = SysDictTypeTable.selectAll()
            .where { (SysDictTypeTable.code eq code.trim()) and (SysDictTypeTable.status eq 0.toShort()) and SysDictTypeTable.notDeleted() }
            .limit(1).firstOrNull() ?: return@dbQuery emptyList()
        SysDictItemTable.selectAll()
            .where {
                (SysDictItemTable.dictTypeId eq type[SysDictTypeTable.id]) and
                    (SysDictItemTable.status eq 0.toShort()) and SysDictItemTable.notDeleted()
            }
            .orderBy(SysDictItemTable.sort to SortOrder.ASC, SysDictItemTable.id to SortOrder.ASC)
            .map { DictItemPublicDto(it[SysDictItemTable.label], it[SysDictItemTable.value]) }
    }
}

// ==================== 消息模板 ====================

@Serializable
data class MessageTemplateDto(
    val id: Long,
    val code: String,
    val name: String,
    val channel: Int = 0,
    val title: String = "",
    val content: String = "",
    val variables: String = "",
    val status: Int = 0,
    val remark: String = "",
)

@Serializable
data class MessageTemplateSaveRequest(
    val code: String = "",
    val name: String = "",
    val channel: Int = 0,
    val title: String = "",
    val content: String = "",
    val variables: String = "",
    val status: Int = 0,
    val remark: String = "",
)

@Serializable
data class TemplateTestRequest(val mobile: String = "")

@Serializable
data class TemplateTestResponse(val sent: Boolean, val message: String)

class MessageTemplateService(private val smsSender: SmsSender) {
    private val log = LoggerFactory.getLogger(MessageTemplateService::class.java)

    suspend fun list(): List<MessageTemplateDto> = dbQuery {
        SysMessageTemplateTable.selectAll().where { SysMessageTemplateTable.notDeleted() }
            .orderBy(SysMessageTemplateTable.id to SortOrder.ASC)
            .map { it.toDto() }
    }

    suspend fun create(req: MessageTemplateSaveRequest): MessageTemplateDto {
        validate(req)
        val id = dbTx {
            val dup = SysMessageTemplateTable.selectAll()
                .where { (SysMessageTemplateTable.code eq req.code.trim()) and SysMessageTemplateTable.notDeleted() }.count() > 0
            if (dup) bizError(ErrorCodes.CONFLICT, "模板编码已存在")
            SysMessageTemplateTable.insertAudited {
                it[code] = req.code.trim()
                it[name] = req.name.trim()
                it[channel] = req.channel.toShort()
                it[title] = req.title.take(128)
                it[content] = req.content.take(1024)
                it[variables] = req.variables.take(255)
                it[status] = (if (req.status == 1) 1 else 0).toShort()
                it[remark] = req.remark.take(255)
            } get SysMessageTemplateTable.id
        }
        return list().first { it.id == id }
    }

    suspend fun update(id: Long, req: MessageTemplateSaveRequest): MessageTemplateDto {
        validate(req)
        dbTx {
            val exists = SysMessageTemplateTable.selectAll().where { (SysMessageTemplateTable.id eq id) and SysMessageTemplateTable.notDeleted() }.count() > 0
            if (!exists) bizError(ErrorCodes.TEMPLATE_NOT_FOUND, "消息模板不存在")
            val dup = SysMessageTemplateTable.selectAll()
                .where { (SysMessageTemplateTable.code eq req.code.trim()) and (SysMessageTemplateTable.id neq id) and SysMessageTemplateTable.notDeleted() }.count() > 0
            if (dup) bizError(ErrorCodes.CONFLICT, "模板编码已存在")
            SysMessageTemplateTable.updateAudited({ SysMessageTemplateTable.id eq id }) {
                it[code] = req.code.trim()
                it[name] = req.name.trim()
                it[channel] = req.channel.toShort()
                it[title] = req.title.take(128)
                it[content] = req.content.take(1024)
                it[variables] = req.variables.take(255)
                it[status] = (if (req.status == 1) 1 else 0).toShort()
                it[remark] = req.remark.take(255)
            }
        }
        return list().first { it.id == id }
    }

    suspend fun delete(id: Long) {
        dbTx {
            val exists = SysMessageTemplateTable.selectAll().where { (SysMessageTemplateTable.id eq id) and SysMessageTemplateTable.notDeleted() }.count() > 0
            if (!exists) bizError(ErrorCodes.TEMPLATE_NOT_FOUND, "消息模板不存在")
            SysMessageTemplateTable.softDeleteById(id)
        }
    }

    suspend fun testSend(id: Long, req: TemplateTestRequest): TemplateTestResponse {
        val tpl = list().firstOrNull { it.id == id } ?: bizError(ErrorCodes.TEMPLATE_NOT_FOUND, "消息模板不存在")
        if (tpl.channel == 1) {
            Validators.requireMobile(req.mobile, "mobile")
            val ok = runCatching {
                smsSender.send(req.mobile, tpl.code, mapOf("code" to "123456", "minutes" to "5"))
            }.getOrElse { e ->
                return TemplateTestResponse(false, "短信发送失败: ${e.message}")
            }
            return TemplateTestResponse(ok, if (ok) "测试短信已提交（provider=${smsSender.provider}）" else "短信发送失败")
        }
        log.info("[消息模板测试] code={} title={} content={}", tpl.code, tpl.title, tpl.content)
        return TemplateTestResponse(true, "站内信测试已记录（provider=${smsSender.provider}）")
    }

    private fun validate(req: MessageTemplateSaveRequest) {
        val code = req.code.trim()
        Validators.requireLength(code, 2, 64, "code")
        Validators.require(code.matches(Regex("^[a-z0-9_]+$")), "模板编码只能包含小写字母、数字、下划线", "code")
        Validators.requireLength(req.name.trim(), 1, 64, "name")
        Validators.requireIn(req.channel, listOf(0, 1, 2), "channel")
        Validators.requireLength(req.content, 1, 1024, "content")
    }

    private fun org.jetbrains.exposed.v1.core.ResultRow.toDto() = MessageTemplateDto(
        id = this[SysMessageTemplateTable.id],
        code = this[SysMessageTemplateTable.code],
        name = this[SysMessageTemplateTable.name],
        channel = this[SysMessageTemplateTable.channel].toInt(),
        title = this[SysMessageTemplateTable.title],
        content = this[SysMessageTemplateTable.content],
        variables = this[SysMessageTemplateTable.variables],
        status = this[SysMessageTemplateTable.status].toInt(),
        remark = this[SysMessageTemplateTable.remark],
    )
}

// ==================== 站内信查询 ====================

@Serializable
data class NotificationDto(
    val id: Long,
    val type: Int,
    val title: String,
    val content: String,
    val bizType: String = "",
    val bizNo: String = "",
    val isRead: Boolean = false,
    val readAt: String? = null,
    val createdAt: String = "",
)

class NotificationQueryService {
    suspend fun list(userId: Long, type: Int?, query: PageQuery): PageResult<NotificationDto> = dbQuery {
        fun cond(): Op<Boolean> {
            var c: Op<Boolean> = (SysNotificationTable.userId eq userId) and SysNotificationTable.notDeleted()
            if (type != null) c = c and (SysNotificationTable.type eq type.toShort())
            return c
        }
        val total = SysNotificationTable.selectAll().where { cond() }.count()
        val rows = SysNotificationTable.selectAll().where { cond() }
            .orderBy(SysNotificationTable.createdAt to SortOrder.DESC, SysNotificationTable.id to SortOrder.DESC)
            .limit(query.safeSize).offset(query.offset)
            .map { row ->
                NotificationDto(
                    id = row[SysNotificationTable.id],
                    type = row[SysNotificationTable.type].toInt(),
                    title = row[SysNotificationTable.title],
                    content = row[SysNotificationTable.content],
                    bizType = row[SysNotificationTable.bizType],
                    bizNo = row[SysNotificationTable.bizNo],
                    isRead = row[SysNotificationTable.isRead] == 1.toShort(),
                    readAt = TimeUtils.formatIso(row[SysNotificationTable.readAt]),
                    createdAt = TimeUtils.formatIso(row[SysNotificationTable.createdAt]) ?: "",
                )
            }
        PageResult.of(rows, total, query)
    }

    suspend fun unreadCount(userId: Long): Long = dbQuery {
        SysNotificationTable.selectAll()
            .where {
                (SysNotificationTable.userId eq userId) and
                    (SysNotificationTable.isRead eq 0.toShort()) and SysNotificationTable.notDeleted()
            }.count()
    }

    suspend fun markRead(userId: Long, id: Long) {
        dbTx {
            val row = SysNotificationTable.selectAll()
                .where { (SysNotificationTable.id eq id) and (SysNotificationTable.userId eq userId) and SysNotificationTable.notDeleted() }
                .limit(1).firstOrNull() ?: bizError(ErrorCodes.NOT_FOUND, "消息不存在")
            if (row[SysNotificationTable.isRead] == 1.toShort()) return@dbTx
            SysNotificationTable.updateAudited({ SysNotificationTable.id eq id }) {
                it[isRead] = 1.toShort()
                it[readAt] = TimeUtils.now()
            }
        }
    }

    suspend fun markAllRead(userId: Long, type: Int?) {
        dbTx {
            var cond: Op<Boolean> = (SysNotificationTable.userId eq userId) and
                (SysNotificationTable.isRead eq 0.toShort()) and SysNotificationTable.notDeleted()
            if (type != null) cond = cond and (SysNotificationTable.type eq type.toShort())
            SysNotificationTable.updateAudited({ cond }) {
                it[isRead] = 1.toShort()
                it[readAt] = TimeUtils.now()
            }
        }
    }
}

// ==================== 文件预签名上传 ====================

@Serializable
data class PresignRequest(
    val fileName: String = "",
    val contentType: String = "",
    val bizType: String = "other",
)

@Serializable
data class PresignResponse(
    val uploadUrl: String,
    val fileKey: String,
    val publicUrl: String,
    val expiresInSeconds: Long,
)

class FileService(private val objectStorage: ObjectStorage) {
    private val adminBizTypes = setOf("product", "banner", "topic", "article", "avatar", "content", "brand", "activity", "category", "help", "other")
    private val portalBizTypes = setOf("avatar", "review", "aftersale", "ticket")

    suspend fun presign(uploaderType: Int, uploaderId: Long, req: PresignRequest): PresignResponse {
        Validators.requireNotBlank(req.fileName, "fileName")
        val contentType = req.contentType.trim().lowercase()
        val allowedTypes = if (uploaderType == 1) {
            setOf("image/jpeg", "image/png", "image/webp", "image/gif", "video/mp4")
        } else {
            setOf("image/jpeg", "image/png", "image/webp", "image/gif")
        }
        if (contentType !in allowedTypes) bizError(ErrorCodes.FILE_TYPE_NOT_ALLOWED, "不支持的文件类型: $contentType")
        val bizType = req.bizType.trim().ifEmpty { "other" }
        val allowedBiz = if (uploaderType == 1) adminBizTypes else portalBizTypes
        if (bizType !in allowedBiz) paramError("不支持的业务类型: $bizType", "bizType")
        if (contentType == "video/mp4" && uploaderType != 1) bizError(ErrorCodes.FILE_TYPE_NOT_ALLOWED, "仅管理后台上传视频")

        val key = StorageKeys.generate(bizType, req.fileName.trim(), imageOnly = !contentType.startsWith("video/"))
        val presign = objectStorage.presignUpload(key, contentType, ttlSeconds = 600)
        dbTx {
            SysFileTable.insertAudited {
                it[fileKey] = key
                it[fileName] = req.fileName.trim().take(255)
                it[url] = presign.publicUrl
                it[this.contentType] = contentType
                it[size] = 0
                it[SysFileTable.bizType] = bizType
                it[SysFileTable.uploaderType] = uploaderType.toShort()
                it[SysFileTable.uploaderId] = uploaderId
            }
        }
        return PresignResponse(
            uploadUrl = presign.uploadUrl,
            fileKey = key,
            publicUrl = presign.publicUrl,
            expiresInSeconds = presign.expiresInSeconds,
        )
    }
}
