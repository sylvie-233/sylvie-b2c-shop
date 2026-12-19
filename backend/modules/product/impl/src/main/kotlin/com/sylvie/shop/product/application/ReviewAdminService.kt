package com.sylvie.shop.product.application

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
import com.sylvie.shop.platform.persistence.softDeleteWhere
import com.sylvie.shop.platform.persistence.updateAudited
import com.sylvie.shop.platform.web.FileResult
import com.sylvie.shop.product.infrastructure.PmsAnswerTable
import com.sylvie.shop.product.infrastructure.PmsProductSkuTable
import com.sylvie.shop.product.infrastructure.PmsProductTable
import com.sylvie.shop.product.infrastructure.PmsQuestionTable
import com.sylvie.shop.product.infrastructure.PmsReviewTable
import com.sylvie.shop.product.infrastructure.PmsSensitiveWordTable
import org.jetbrains.exposed.v1.core.*
import org.jetbrains.exposed.v1.jdbc.selectAll
import java.time.format.DateTimeFormatter

class ReviewAdminService {

    // ==================== 评价管理 ====================

    suspend fun listReviews(
        productId: Long?,
        rating: Int?,
        hasImage: Boolean?,
        isShow: Int?,
        auditStatus: Int?,
        keyword: String?,
        query: PageQuery,
    ): PageResult<AdminReviewDto> {
        if (rating != null && rating !in 1..5) paramError("评分筛选不合法", "rating")
        if (isShow != null && isShow !in listOf(0, 1)) paramError("isShow 取值不合法", "isShow")
        val kw = keyword?.trim()?.takeIf { it.isNotEmpty() }
        return dbQuery {
            fun cond(): Op<Boolean> {
                var c: Op<Boolean> = PmsReviewTable.notDeleted()
                if (productId != null) c = c and (PmsReviewTable.productId eq productId)
                if (rating != null) c = c and (PmsReviewTable.rating eq rating.toShort())
                if (isShow != null) c = c and (PmsReviewTable.isShow eq isShow.toShort())
                if (auditStatus != null) c = c and (PmsReviewTable.auditStatus eq auditStatus.toShort())
                if (hasImage == true) {
                    c = c and ((PmsReviewTable.imagesJson neq "[]") or (PmsReviewTable.appendImagesJson neq "[]"))
                } else if (hasImage == false) {
                    c = c and ((PmsReviewTable.imagesJson eq "[]") and (PmsReviewTable.appendImagesJson eq "[]"))
                }
                if (kw != null) {
                    val likePattern = "%$kw%"
                    var kwCond: Op<Boolean> = (PmsReviewTable.content like likePattern) or
                        (PmsReviewTable.userNickname like likePattern) or
                        (PmsReviewTable.orderNo like likePattern)
                    val matchedProductIds = PmsProductTable.selectAll()
                        .where { (PmsProductTable.name like likePattern) and PmsProductTable.notDeleted() }
                        .map { it[PmsProductTable.id] }
                    if (matchedProductIds.isNotEmpty()) {
                        kwCond = kwCond or (PmsReviewTable.productId inList matchedProductIds)
                    }
                    c = c and kwCond
                }
                return c
            }
            val total = PmsReviewTable.selectAll().where { cond() }.count()
            val rows = PmsReviewTable.selectAll().where { cond() }
                .orderBy(PmsReviewTable.createdAt to SortOrder.DESC, PmsReviewTable.id to SortOrder.DESC)
                .limit(query.safeSize)
                .offset(query.offset)
                .map { mapReviewRow(it) }
            val productNames = loadProductNames(rows.map { it.productId }.distinct())
            val skuNames = loadSkuNames(rows.map { it.skuId }.distinct())
            val dtos = rows.map { r ->
                reviewToAdminDto(r, productNames[r.productId].orEmpty(), skuNames[r.skuId].orEmpty())
            }
            PageResult.of(dtos, total, query)
        }
    }

    suspend fun hideReview(id: Long, req: HideReviewRequest): AdminReviewDto {
        val reason = req.reason.trim()
        if (req.hidden && reason.isEmpty()) paramError("隐藏原因不能为空", "reason")
        dbTx {
            val exists = PmsReviewTable.selectAll()
                .where { (PmsReviewTable.id eq id) and PmsReviewTable.notDeleted() }
                .count() > 0
            if (!exists) bizError(ErrorCodes.REVIEW_NOT_FOUND, "评价不存在")
            PmsReviewTable.updateAudited({ (PmsReviewTable.id eq id) and PmsReviewTable.notDeleted() }) {
                it[PmsReviewTable.isShow] = (if (req.hidden) 0 else 1).toShort()
                it[PmsReviewTable.hideReason] = if (req.hidden) reason.take(255) else ""
            }
        }
        return loadAdminReview(id)
    }

    suspend fun auditReview(id: Long, req: AuditReviewRequest): AdminReviewDto {
        if (req.auditStatus !in listOf(0, 2)) paramError("审核状态不合法", "auditStatus")
        dbTx {
            val exists = PmsReviewTable.selectAll()
                .where { (PmsReviewTable.id eq id) and PmsReviewTable.notDeleted() }
                .count() > 0
            if (!exists) bizError(ErrorCodes.REVIEW_NOT_FOUND, "评价不存在")
            val hideReason = if (req.auditStatus == 2) req.reason.trim().ifBlank { "审核驳回" }.take(255) else ""
            PmsReviewTable.updateAudited({ (PmsReviewTable.id eq id) and PmsReviewTable.notDeleted() }) {
                it[PmsReviewTable.auditStatus] = req.auditStatus.toShort()
                it[PmsReviewTable.isShow] = (if (req.auditStatus == 0) 1 else 0).toShort()
                it[PmsReviewTable.hideReason] = hideReason
            }
        }
        return loadAdminReview(id)
    }

    suspend fun replyReview(id: Long, req: ReplyReviewRequest): AdminReviewDto {
        val content = req.content.trim()
        Validators.requireLength(content, 1, 500, "content")
        dbTx {
            val exists = PmsReviewTable.selectAll()
                .where { (PmsReviewTable.id eq id) and PmsReviewTable.notDeleted() }
                .count() > 0
            if (!exists) bizError(ErrorCodes.REVIEW_NOT_FOUND, "评价不存在")
            PmsReviewTable.updateAudited({ (PmsReviewTable.id eq id) and PmsReviewTable.notDeleted() }) {
                it[PmsReviewTable.merchantReply] = content
                it[PmsReviewTable.repliedAt] = TimeUtils.now()
            }
        }
        return loadAdminReview(id)
    }

    private suspend fun loadAdminReview(id: Long): AdminReviewDto = dbQuery {
        val row = PmsReviewTable.selectAll()
            .where { (PmsReviewTable.id eq id) and PmsReviewTable.notDeleted() }
            .limit(1)
            .firstOrNull()
            ?.let { mapReviewRow(it) }
            ?: bizError(ErrorCodes.REVIEW_NOT_FOUND, "评价不存在")
        val productNames = loadProductNames(listOf(row.productId))
        val skuNames = loadSkuNames(listOf(row.skuId))
        reviewToAdminDto(row, productNames[row.productId].orEmpty(), skuNames[row.skuId].orEmpty())
    }

    private fun reviewToAdminDto(r: ReviewRecord, productName: String, skuName: String): AdminReviewDto =
        AdminReviewDto(
            id = r.id,
            orderNo = r.orderNo,
            productId = r.productId,
            productName = productName,
            skuName = skuName,
            userNickname = r.userNickname,
            rating = r.rating,
            content = r.content,
            images = r.images,
            isAnonymous = r.isAnonymous,
            isShow = r.isShow,
            auditStatus = r.auditStatus,
            hideReason = r.hideReason,
            merchantReply = r.merchantReply,
            repliedAt = r.repliedAt?.let { TimeUtils.formatIso(it) },
            likeCount = r.likeCount,
            appendContent = r.appendContent,
            appendImages = r.appendImages,
            appendAt = r.appendAt?.let { TimeUtils.formatIso(it) },
            createdAt = TimeUtils.formatIso(r.createdAt) ?: "",
        )

    // ==================== 问答管理 ====================

    suspend fun listQuestions(
        productId: Long?,
        auditStatus: Int?,
        status: Int?,
        query: PageQuery,
    ): PageResult<AdminQuestionDto> = dbQuery {
        fun cond(): Op<Boolean> {
            var c: Op<Boolean> = PmsQuestionTable.notDeleted()
            if (productId != null) c = c and (PmsQuestionTable.productId eq productId)
            if (auditStatus != null) c = c and (PmsQuestionTable.auditStatus eq auditStatus.toShort())
            if (status != null) c = c and (PmsQuestionTable.status eq status.toShort())
            return c
        }
        val total = PmsQuestionTable.selectAll().where { cond() }.count()
        val rows = PmsQuestionTable.selectAll().where { cond() }
            .orderBy(PmsQuestionTable.createdAt to SortOrder.DESC, PmsQuestionTable.id to SortOrder.DESC)
            .limit(query.safeSize)
            .offset(query.offset)
            .map { mapQuestionRow(it) }
        if (rows.isEmpty()) return@dbQuery PageResult.of(emptyList<AdminQuestionDto>(), total, query)
        val qids = rows.map { it.id }
        val answers = PmsAnswerTable.selectAll()
            .where { (PmsAnswerTable.questionId inList qids) and PmsAnswerTable.notDeleted() }
            .orderBy(PmsAnswerTable.createdAt to SortOrder.ASC, PmsAnswerTable.id to SortOrder.ASC)
            .map { mapAnswerRow(it) }
            .groupBy { it.questionId }
        val productNames = loadProductNames(rows.map { it.productId }.distinct())
        val dtos = rows.map { q ->
            val qAnswers = answers[q.id].orEmpty()
            AdminQuestionDto(
                id = q.id,
                productId = q.productId,
                productName = productNames[q.productId].orEmpty(),
                userNickname = q.userNickname,
                content = q.content,
                isAnonymous = q.isAnonymous,
                auditStatus = q.auditStatus,
                status = q.status,
                answerCount = qAnswers.size,
                createdAt = TimeUtils.formatIso(q.createdAt) ?: "",
                answers = qAnswers.map { it.toDto() },
            )
        }
        PageResult.of(dtos, total, query)
    }

    private data class QuestionRow(
        val id: Long,
        val productId: Long,
        val userNickname: String,
        val content: String,
        val isAnonymous: Boolean,
        val auditStatus: Int,
        val status: Int,
        val createdAt: java.time.LocalDateTime,
    )

    private data class AnswerRow(
        val id: Long,
        val questionId: Long,
        val userId: Long,
        val userNickname: String,
        val content: String,
        val isMerchant: Boolean,
        val auditStatus: Int,
        val status: Int,
        val createdAt: java.time.LocalDateTime,
    ) {
        fun toDto(): AdminAnswerDto = AdminAnswerDto(
            id = id,
            questionId = questionId,
            userId = userId,
            userNickname = userNickname,
            content = content,
            isMerchant = isMerchant,
            auditStatus = auditStatus,
            status = status,
            createdAt = TimeUtils.formatIso(createdAt) ?: "",
        )
    }

    private fun mapQuestionRow(row: ResultRow): QuestionRow = QuestionRow(
        id = row[PmsQuestionTable.id],
        productId = row[PmsQuestionTable.productId],
        userNickname = row[PmsQuestionTable.userNickname],
        content = row[PmsQuestionTable.content],
        isAnonymous = row[PmsQuestionTable.isAnonymous] == 1.toShort(),
        auditStatus = row[PmsQuestionTable.auditStatus].toInt(),
        status = row[PmsQuestionTable.status].toInt(),
        createdAt = row[PmsQuestionTable.createdAt],
    )

    private fun mapAnswerRow(row: ResultRow): AnswerRow = AnswerRow(
        id = row[PmsAnswerTable.id],
        questionId = row[PmsAnswerTable.questionId],
        userId = row[PmsAnswerTable.userId],
        userNickname = row[PmsAnswerTable.userNickname],
        content = row[PmsAnswerTable.content],
        isMerchant = row[PmsAnswerTable.isMerchant] == 1.toShort(),
        auditStatus = row[PmsAnswerTable.auditStatus].toInt(),
        status = row[PmsAnswerTable.status].toInt(),
        createdAt = row[PmsAnswerTable.createdAt],
    )

    private suspend fun loadAdminQuestionDto(id: Long): AdminQuestionDto = dbQuery {
        val row = PmsQuestionTable.selectAll()
            .where { (PmsQuestionTable.id eq id) and PmsQuestionTable.notDeleted() }
            .limit(1)
            .firstOrNull()
            ?.let { mapQuestionRow(it) }
            ?: bizError(ErrorCodes.QUESTION_NOT_FOUND, "问题不存在")
        val answerRows = PmsAnswerTable.selectAll()
            .where { (PmsAnswerTable.questionId eq id) and PmsAnswerTable.notDeleted() }
            .orderBy(PmsAnswerTable.createdAt to SortOrder.ASC, PmsAnswerTable.id to SortOrder.ASC)
            .map { mapAnswerRow(it) }
        val productNames = loadProductNames(listOf(row.productId))
        AdminQuestionDto(
            id = row.id,
            productId = row.productId,
            productName = productNames[row.productId].orEmpty(),
            userNickname = row.userNickname,
            content = row.content,
            isAnonymous = row.isAnonymous,
            auditStatus = row.auditStatus,
            status = row.status,
            answerCount = answerRows.size,
            createdAt = TimeUtils.formatIso(row.createdAt) ?: "",
            answers = answerRows.map { it.toDto() },
        )
    }

    suspend fun auditQuestion(id: Long, req: QuestionAuditRequest): AdminQuestionDto {
        if (req.auditStatus !in listOf(0, 2)) paramError("审核状态不合法", "auditStatus")
        dbTx {
            val exists = PmsQuestionTable.selectAll()
                .where { (PmsQuestionTable.id eq id) and PmsQuestionTable.notDeleted() }
                .count() > 0
            if (!exists) bizError(ErrorCodes.QUESTION_NOT_FOUND, "问题不存在")
            val newStatus = if (req.auditStatus == 0) 1 else 0
            PmsQuestionTable.updateAudited({ (PmsQuestionTable.id eq id) and PmsQuestionTable.notDeleted() }) {
                it[PmsQuestionTable.auditStatus] = req.auditStatus.toShort()
                it[PmsQuestionTable.status] = newStatus.toShort()
            }
        }
        return loadAdminQuestionDto(id)
    }

    suspend fun updateQuestionStatus(id: Long, req: QuestionStatusRequest): AdminQuestionDto {
        if (req.status !in listOf(0, 1)) paramError("展示状态不合法", "status")
        dbTx {
            val exists = PmsQuestionTable.selectAll()
                .where { (PmsQuestionTable.id eq id) and PmsQuestionTable.notDeleted() }
                .count() > 0
            if (!exists) bizError(ErrorCodes.QUESTION_NOT_FOUND, "问题不存在")
            PmsQuestionTable.updateAudited({ (PmsQuestionTable.id eq id) and PmsQuestionTable.notDeleted() }) {
                it[PmsQuestionTable.status] = req.status.toShort()
            }
        }
        return loadAdminQuestionDto(id)
    }

    suspend fun deleteQuestion(id: Long) {
        dbTx {
            val exists = PmsQuestionTable.selectAll()
                .where { (PmsQuestionTable.id eq id) and PmsQuestionTable.notDeleted() }
                .count() > 0
            if (!exists) bizError(ErrorCodes.QUESTION_NOT_FOUND, "问题不存在")
            PmsQuestionTable.softDeleteById(id)
            PmsAnswerTable.softDeleteWhere {
                (PmsAnswerTable.questionId eq id) and PmsAnswerTable.notDeleted()
            }
        }
    }

    suspend fun auditAnswer(id: Long, req: AnswerAuditRequest): AdminAnswerDto {
        if (req.auditStatus !in listOf(0, 2)) paramError("审核状态不合法", "auditStatus")
        if (req.status != null && req.status !in listOf(0, 1)) paramError("展示状态不合法", "status")
        val updated = dbTx {
            PmsAnswerTable.selectAll()
                .where { (PmsAnswerTable.id eq id) and PmsAnswerTable.notDeleted() }
                .limit(1)
                .firstOrNull() ?: bizError(ErrorCodes.QUESTION_NOT_FOUND, "回答不存在")
            val newStatus = req.status ?: (if (req.auditStatus == 0) 1 else 0)
            PmsAnswerTable.updateAudited({ (PmsAnswerTable.id eq id) and PmsAnswerTable.notDeleted() }) {
                it[PmsAnswerTable.auditStatus] = req.auditStatus.toShort()
                it[PmsAnswerTable.status] = newStatus.toShort()
            }
            PmsAnswerTable.selectAll()
                .where { PmsAnswerTable.id eq id }
                .limit(1)
                .first()
                .let { mapAnswerRow(it) }
        }
        return updated.toDto()
    }

    // ==================== 敏感词 ====================

    suspend fun listSensitiveWords(keyword: String?, query: PageQuery): PageResult<SensitiveWordDto> = dbQuery {
        val kw = keyword?.trim()?.takeIf { it.isNotEmpty() }
        fun cond(): Op<Boolean> {
            var c: Op<Boolean> = PmsSensitiveWordTable.notDeleted()
            if (kw != null) c = c and (PmsSensitiveWordTable.word like "%$kw%")
            return c
        }
        val total = PmsSensitiveWordTable.selectAll().where { cond() }.count()
        val rows = PmsSensitiveWordTable.selectAll().where { cond() }
            .orderBy(PmsSensitiveWordTable.createdAt to SortOrder.DESC, PmsSensitiveWordTable.id to SortOrder.DESC)
            .limit(query.safeSize)
            .offset(query.offset)
            .map { toSensitiveWordDto(it) }
        PageResult.of(rows, total, query)
    }

    suspend fun createSensitiveWord(req: SensitiveWordSaveRequest): SensitiveWordDto {
        val word = req.word.trim()
        Validators.requireLength(word, 1, 64, "word")
        Validators.requireIn(req.status, listOf(0, 1), "status")
        val id = dbTx {
            val existing = PmsSensitiveWordTable.selectAll()
                .where { PmsSensitiveWordTable.word eq word }
                .limit(1)
                .firstOrNull()
            if (existing != null) {
                if (existing[PmsSensitiveWordTable.isDeleted] == 0.toShort()) {
                    bizError(ErrorCodes.CONFLICT, "敏感词已存在")
                }
                PmsSensitiveWordTable.updateAudited({ PmsSensitiveWordTable.id eq existing[PmsSensitiveWordTable.id] }) {
                    it[PmsSensitiveWordTable.isDeleted] = 0.toShort()
                    it[PmsSensitiveWordTable.status] = req.status.toShort()
                }
                existing[PmsSensitiveWordTable.id]
            } else {
                PmsSensitiveWordTable.insertAudited {
                    it[PmsSensitiveWordTable.word] = word
                    it[PmsSensitiveWordTable.status] = req.status.toShort()
                } get PmsSensitiveWordTable.id
            }
        }
        return dbQuery {
            PmsSensitiveWordTable.selectAll()
                .where { PmsSensitiveWordTable.id eq id }
                .limit(1)
                .first()
                .let { toSensitiveWordDto(it) }
        }
    }

    suspend fun deleteSensitiveWord(id: Long) {
        dbTx {
            val exists = PmsSensitiveWordTable.selectAll()
                .where { (PmsSensitiveWordTable.id eq id) and PmsSensitiveWordTable.notDeleted() }
                .count() > 0
            if (!exists) bizError(ErrorCodes.NOT_FOUND, "敏感词不存在")
            PmsSensitiveWordTable.softDeleteById(id)
        }
    }

    suspend fun importSensitiveWords(req: SensitiveWordImportRequest): SensitiveWordImportResult = dbTx {
        var imported = 0
        var skipped = 0
        val seen = HashSet<String>()
        req.words.forEach { raw ->
            val word = raw.trim()
            if (word.isEmpty() || word.length > 64) {
                skipped++
                return@forEach
            }
            if (!seen.add(word)) {
                skipped++
                return@forEach
            }
            val existing = PmsSensitiveWordTable.selectAll()
                .where { PmsSensitiveWordTable.word eq word }
                .limit(1)
                .firstOrNull()
            if (existing == null) {
                PmsSensitiveWordTable.insertAudited {
                    it[PmsSensitiveWordTable.word] = word
                    it[PmsSensitiveWordTable.status] = 0.toShort()
                }
                imported++
            } else if (existing[PmsSensitiveWordTable.isDeleted] == 0.toShort()) {
                skipped++
            } else {
                PmsSensitiveWordTable.updateAudited({ PmsSensitiveWordTable.id eq existing[PmsSensitiveWordTable.id] }) {
                    it[PmsSensitiveWordTable.isDeleted] = 0.toShort()
                    it[PmsSensitiveWordTable.status] = 0.toShort()
                }
                imported++
            }
        }
        SensitiveWordImportResult(importedCount = imported, skippedCount = skipped)
    }

    suspend fun exportSensitiveWords(): FileResult {
        val rows = dbQuery {
            PmsSensitiveWordTable.selectAll()
                .where { PmsSensitiveWordTable.notDeleted() }
                .orderBy(PmsSensitiveWordTable.id to SortOrder.ASC)
                .map { listOf(it[PmsSensitiveWordTable.word], if (it[PmsSensitiveWordTable.status] == 0.toShort()) "启用" else "停用") }
        }
        val fileName = "sensitive_words_" + TimeUtils.now().format(DateTimeFormatter.ofPattern("yyyyMMddHHmmss")) + ".csv"
        return FileResult(fileName = fileName, contentType = "text/csv; charset=utf-8", bytes = csvBytes(listOf("敏感词", "状态"), rows))
    }

    private fun toSensitiveWordDto(row: ResultRow): SensitiveWordDto = SensitiveWordDto(
        id = row[PmsSensitiveWordTable.id],
        word = row[PmsSensitiveWordTable.word],
        status = row[PmsSensitiveWordTable.status].toInt(),
        createdAt = TimeUtils.formatIso(row[PmsSensitiveWordTable.createdAt]) ?: "",
    )

    // ==================== 公共辅助 ====================

    private fun loadProductNames(ids: List<Long>): Map<Long, String> {
        if (ids.isEmpty()) return emptyMap()
        return PmsProductTable.selectAll()
            .where { PmsProductTable.id inList ids }
            .map { it[PmsProductTable.id] to it[PmsProductTable.name] }
            .toMap()
    }

    private fun loadSkuNames(ids: List<Long>): Map<Long, String> {
        if (ids.isEmpty()) return emptyMap()
        return PmsProductSkuTable.selectAll()
            .where { PmsProductSkuTable.id inList ids }
            .map { it[PmsProductSkuTable.id] to it[PmsProductSkuTable.name] }
            .toMap()
    }
}
