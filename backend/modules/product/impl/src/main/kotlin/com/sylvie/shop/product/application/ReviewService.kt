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
import com.sylvie.shop.platform.persistence.dbTxBlocking
import com.sylvie.shop.platform.persistence.insertAudited
import com.sylvie.shop.platform.persistence.notDeleted
import com.sylvie.shop.platform.persistence.updateAudited
import com.sylvie.shop.product.api.CreateReviewCommand
import com.sylvie.shop.product.api.ProductReviewCommand
import com.sylvie.shop.product.infrastructure.PmsAnswerTable
import com.sylvie.shop.product.infrastructure.PmsProductSkuTable
import com.sylvie.shop.product.infrastructure.PmsProductTable
import com.sylvie.shop.product.infrastructure.PmsQuestionTable
import com.sylvie.shop.product.infrastructure.PmsReviewLikeTable
import com.sylvie.shop.product.infrastructure.PmsReviewTable
import com.sylvie.shop.product.infrastructure.PmsSensitiveWordTable
import org.jetbrains.exposed.v1.core.*
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.selectAll

internal fun loadEnabledSensitiveWords(): List<String> =
    PmsSensitiveWordTable.selectAll()
        .where { (PmsSensitiveWordTable.status eq 0.toShort()) and PmsSensitiveWordTable.notDeleted() }
        .map { it[PmsSensitiveWordTable.word] }

internal fun reviewRecordToDto(
    r: ReviewRecord,
    skuName: String,
    liked: Boolean,
    mine: Boolean = false,
): ReviewDto = ReviewDto(
    id = r.id,
    productId = r.productId,
    skuId = r.skuId,
    skuName = skuName,
    userNickname = displayNickname(r.userNickname, r.isAnonymous),
    userAvatar = if (r.isAnonymous) "" else r.userAvatar,
    rating = r.rating,
    content = r.content,
    images = r.images,
    isAnonymous = r.isAnonymous,
    appendContent = r.appendContent,
    appendImages = r.appendImages,
    appendAt = r.appendAt?.let { TimeUtils.formatIso(it) },
    merchantReply = r.merchantReply,
    repliedAt = r.repliedAt?.let { TimeUtils.formatIso(it) },
    likeCount = r.likeCount,
    liked = liked,
    mine = mine,
    createdAt = TimeUtils.formatIso(r.createdAt) ?: "",
)

class ReviewService(
    private val queryService: ProductQueryService,
) : ProductReviewCommand {

    // ==================== 跨模块评价写入 ====================

    override fun createReview(cmd: CreateReviewCommand): Long = dbTxBlocking {
        if (cmd.rating !in 1..5) paramError("评分需在 1-5 之间", "rating")
        val content = cmd.content.trim()
        if (content.length > 500) paramError("评价内容不能超过 500 字", "content")
        val images = cmd.images.map { it.trim() }.filter { it.isNotEmpty() }
        if (images.size > 9) paramError("评价图片最多 9 张", "images")
        val imagesJson = ProductJson.encode(images)
        if (imagesJson.length > 2048) paramError("评价图片列表过长", "images")
        val exists = PmsReviewTable.selectAll()
            .where { PmsReviewTable.orderItemId eq cmd.orderItemId }
            .count() > 0
        if (exists) bizError(ErrorCodes.REVIEW_ALREADY_EXISTS, "该订单商品已评价")
        val sensitive = containsSensitiveWord(content, loadEnabledSensitiveWords())
        try {
            PmsReviewTable.insertAudited {
                it[PmsReviewTable.orderId] = cmd.orderId
                it[PmsReviewTable.orderNo] = cmd.orderNo.take(32)
                it[PmsReviewTable.orderItemId] = cmd.orderItemId
                it[PmsReviewTable.productId] = cmd.productId
                it[PmsReviewTable.skuId] = cmd.skuId
                it[PmsReviewTable.userId] = cmd.userId
                it[PmsReviewTable.userNickname] = cmd.userNickname.take(32)
                it[PmsReviewTable.userAvatar] = cmd.userAvatar.take(512)
                it[PmsReviewTable.rating] = cmd.rating.toShort()
                it[PmsReviewTable.content] = content
                it[PmsReviewTable.imagesJson] = imagesJson
                it[PmsReviewTable.isAnonymous] = (if (cmd.isAnonymous) 1 else 0).toShort()
                it[PmsReviewTable.isShow] = (if (sensitive) 0 else 1).toShort()
                it[PmsReviewTable.auditStatus] = (if (sensitive) 1 else 0).toShort()
                it[PmsReviewTable.hideReason] = ""
                it[PmsReviewTable.merchantReply] = ""
                it[PmsReviewTable.repliedAt] = null
                it[PmsReviewTable.likeCount] = 0
                it[PmsReviewTable.appendContent] = ""
                it[PmsReviewTable.appendImagesJson] = "[]"
                it[PmsReviewTable.appendAt] = null
            } get PmsReviewTable.id
        } catch (e: Exception) {
            if (e.message?.contains("Duplicate", ignoreCase = true) == true) {
                bizError(ErrorCodes.REVIEW_ALREADY_EXISTS, "该订单商品已评价")
            }
            throw e
        }
    }

    // ==================== 评价列表 / 点赞 / 追评 ====================

    suspend fun listReviews(
        productId: Long,
        rating: Int?,
        hasImage: Boolean?,
        sort: String?,
        query: PageQuery,
        currentUserId: Long?,
    ): ReviewListResponseDto {
        if (rating != null && rating !in 1..5) paramError("评分筛选不合法", "rating")
        queryService.findProductRecord(productId) ?: bizError(ErrorCodes.PRODUCT_NOT_FOUND, "商品不存在")
        val filtered = dbQuery {
            val rows = PmsReviewTable.selectAll()
                .where {
                    (PmsReviewTable.productId eq productId) and
                        (PmsReviewTable.isShow eq 1.toShort()) and
                        (PmsReviewTable.auditStatus eq 0.toShort()) and
                        PmsReviewTable.notDeleted()
                }
                .orderBy(PmsReviewTable.createdAt to SortOrder.DESC, PmsReviewTable.id to SortOrder.DESC)
                .map { mapReviewRow(it) }
            var list = rows
            if (rating != null) list = list.filter { it.rating == rating }
            if (hasImage != null) {
                list = if (hasImage) {
                    list.filter { it.images.isNotEmpty() || it.appendImages.isNotEmpty() }
                } else {
                    list.filter { it.images.isEmpty() && it.appendImages.isEmpty() }
                }
            }
            if (sort?.trim()?.equals("imagesFirst", ignoreCase = true) == true) {
                list = list.sortedWith(
                    compareByDescending<ReviewRecord> { it.images.isNotEmpty() || it.appendImages.isNotEmpty() }
                        .thenByDescending { it.createdAt }
                        .thenByDescending { it.id }
                )
            }
            list
        }
        val summary = queryService.reviewSummaryDto(productId)
        val total = filtered.size.toLong()
        val from = query.offset.coerceAtMost(total).toInt()
        val to = (from + query.safeSize).coerceAtMost(filtered.size)
        val pageRows = if (from >= filtered.size) emptyList() else filtered.subList(from, to)
        val skuIds = pageRows.map { it.skuId }.distinct()
        val pageIds = pageRows.map { it.id }
        val (skuNames, likedIds) = dbQuery {
            val names: Map<Long, String> = if (skuIds.isEmpty()) emptyMap() else PmsProductSkuTable.selectAll()
                .where { PmsProductSkuTable.id inList skuIds }
                .map { it[PmsProductSkuTable.id] to it[PmsProductSkuTable.name] }
                .toMap()
            val liked: Set<Long> = if (currentUserId == null || pageIds.isEmpty()) {
                emptySet()
            } else {
                val uid: Long = currentUserId
                PmsReviewLikeTable.selectAll()
                    .where {
                        (PmsReviewLikeTable.userId eq uid) and
                            (PmsReviewLikeTable.reviewId inList pageIds) and
                            PmsReviewLikeTable.notDeleted()
                    }
                    .map { it[PmsReviewLikeTable.reviewId] }
                    .toSet()
            }
            names to liked
        }
        val dtos = pageRows.map { r ->
            reviewRecordToDto(
                r,
                skuNames[r.skuId].orEmpty(),
                r.id in likedIds,
                mine = currentUserId != null && r.userId == currentUserId,
            )
        }
        return ReviewListResponseDto(summary = summary, page = PageResult.of(dtos, total, query))
    }

    suspend fun toggleLike(reviewId: Long, userId: Long): LikeResponseDto = dbTx {
        val review = PmsReviewTable.selectAll()
            .where {
                (PmsReviewTable.id eq reviewId) and
                    PmsReviewTable.notDeleted() and
                    (PmsReviewTable.isShow eq 1.toShort()) and
                    (PmsReviewTable.auditStatus eq 0.toShort())
            }
            .limit(1)
            .firstOrNull() ?: bizError(ErrorCodes.REVIEW_NOT_FOUND, "评价不存在")
        val existing = PmsReviewLikeTable.selectAll()
            .where {
                (PmsReviewLikeTable.reviewId eq reviewId) and
                    (PmsReviewLikeTable.userId eq userId) and
                    PmsReviewLikeTable.notDeleted()
            }
            .limit(1)
            .firstOrNull()
        if (existing != null) {
            PmsReviewLikeTable.deleteWhere { PmsReviewLikeTable.id eq existing[PmsReviewLikeTable.id] }
            PmsReviewTable.updateAudited({
                (PmsReviewTable.id eq reviewId) and (PmsReviewTable.likeCount greater 0)
            }) {
                it[PmsReviewTable.likeCount] = PmsReviewTable.likeCount - 1
            }
            val count = PmsReviewTable.selectAll()
                .where { PmsReviewTable.id eq reviewId }
                .limit(1)
                .first()[PmsReviewTable.likeCount]
            LikeResponseDto(liked = false, likeCount = count)
        } else {
            PmsReviewLikeTable.insertAudited {
                it[PmsReviewLikeTable.reviewId] = reviewId
                it[PmsReviewLikeTable.userId] = userId
            }
            PmsReviewTable.updateAudited({ PmsReviewTable.id eq reviewId }) {
                it[PmsReviewTable.likeCount] = PmsReviewTable.likeCount + 1
            }
            val count = PmsReviewTable.selectAll()
                .where { PmsReviewTable.id eq reviewId }
                .limit(1)
                .first()[PmsReviewTable.likeCount]
            LikeResponseDto(liked = true, likeCount = count)
        }
    }

    suspend fun appendReview(reviewId: Long, userId: Long, req: ReviewAppendRequest): ReviewDto {
        val content = req.content.trim()
        Validators.requireLength(content, 1, 500, "content")
        val images = req.images.map { it.trim() }.filter { it.isNotEmpty() }
        if (images.size > 9) paramError("追评图片最多 9 张", "images")
        val imagesJson = ProductJson.encode(images)
        if (imagesJson.length > 2048) paramError("追评图片列表过长", "images")
        val updated = dbTx {
            val review = PmsReviewTable.selectAll()
                .where { (PmsReviewTable.id eq reviewId) and PmsReviewTable.notDeleted() }
                .limit(1)
                .firstOrNull() ?: bizError(ErrorCodes.REVIEW_NOT_FOUND, "评价不存在")
            if (review[PmsReviewTable.userId] != userId) {
                bizError(ErrorCodes.REVIEW_NOT_ALLOWED, "只能追评自己的评价")
            }
            if (review[PmsReviewTable.appendAt] != null || review[PmsReviewTable.appendContent].isNotBlank()) {
                bizError(ErrorCodes.REVIEW_NOT_ALLOWED, "该评价已追评过")
            }
            val createdAt = review[PmsReviewTable.createdAt]
            if (createdAt.isBefore(TimeUtils.now().minusDays(30))) {
                bizError(ErrorCodes.REVIEW_NOT_ALLOWED, "评价已超过 30 天追评期限")
            }
            val now = TimeUtils.now()
            val rows = PmsReviewTable.updateAudited({
                (PmsReviewTable.id eq reviewId) and
                    (PmsReviewTable.userId eq userId) and
                    PmsReviewTable.appendAt.isNull() and
                    (PmsReviewTable.appendContent eq "")
            }) {
                it[PmsReviewTable.appendContent] = content
                it[PmsReviewTable.appendImagesJson] = imagesJson
                it[PmsReviewTable.appendAt] = now
            }
            if (rows == 0) bizError(ErrorCodes.REVIEW_NOT_ALLOWED, "该评价已追评过")
            PmsReviewTable.selectAll()
                .where { PmsReviewTable.id eq reviewId }
                .limit(1)
                .first()
                .let { mapReviewRow(it) }
        }
        val (skuName, liked) = dbQuery {
            val skuName = PmsProductSkuTable.selectAll()
                .where { PmsProductSkuTable.id eq updated.skuId }
                .limit(1)
                .firstOrNull()
                ?.get(PmsProductSkuTable.name)
                .orEmpty()
            val liked = PmsReviewLikeTable.selectAll()
                .where {
                    (PmsReviewLikeTable.reviewId eq reviewId) and
                        (PmsReviewLikeTable.userId eq userId) and
                        PmsReviewLikeTable.notDeleted()
                }
                .count() > 0
            skuName to liked
        }
        return reviewRecordToDto(updated, skuName, liked, mine = true)
    }

    // ==================== 商品问答 ====================

    suspend fun listQuestions(productId: Long, query: PageQuery): PageResult<QuestionDto> = dbQuery {
        val productExists = PmsProductTable.selectAll()
            .where { (PmsProductTable.id eq productId) and PmsProductTable.notDeleted() }
            .count() > 0
        if (!productExists) bizError(ErrorCodes.PRODUCT_NOT_FOUND, "商品不存在")
        fun cond(): Op<Boolean> = (PmsQuestionTable.productId eq productId) and
            (PmsQuestionTable.auditStatus eq 0.toShort()) and
            (PmsQuestionTable.status eq 1.toShort()) and
            PmsQuestionTable.notDeleted()
        val total = PmsQuestionTable.selectAll().where { cond() }.count()
        val questions = PmsQuestionTable.selectAll().where { cond() }
            .orderBy(PmsQuestionTable.createdAt to SortOrder.DESC, PmsQuestionTable.id to SortOrder.DESC)
            .limit(query.safeSize)
            .offset(query.offset)
            .map { row ->
                QuestionRow(
                    id = row[PmsQuestionTable.id],
                    productId = row[PmsQuestionTable.productId],
                    userNickname = row[PmsQuestionTable.userNickname],
                    content = row[PmsQuestionTable.content],
                    isAnonymous = row[PmsQuestionTable.isAnonymous] == 1.toShort(),
                    createdAt = row[PmsQuestionTable.createdAt],
                )
            }
        if (questions.isEmpty()) return@dbQuery PageResult.of(emptyList<QuestionDto>(), total, query)
        val qids = questions.map { it.id }
        val answersByQuestion = PmsAnswerTable.selectAll()
            .where {
                (PmsAnswerTable.questionId inList qids) and
                    (PmsAnswerTable.auditStatus eq 0.toShort()) and
                    (PmsAnswerTable.status eq 1.toShort()) and
                    PmsAnswerTable.notDeleted()
            }
            .orderBy(PmsAnswerTable.createdAt to SortOrder.ASC, PmsAnswerTable.id to SortOrder.ASC)
            .map { row ->
                row[PmsAnswerTable.questionId] to AnswerDto(
                    id = row[PmsAnswerTable.id],
                    userNickname = row[PmsAnswerTable.userNickname],
                    content = row[PmsAnswerTable.content],
                    isMerchant = row[PmsAnswerTable.isMerchant] == 1.toShort(),
                    createdAt = TimeUtils.formatIso(row[PmsAnswerTable.createdAt]) ?: "",
                )
            }
            .groupBy({ it.first }, { it.second })
        val dtos = questions.map { q ->
            val answers = answersByQuestion[q.id].orEmpty()
            QuestionDto(
                id = q.id,
                productId = q.productId,
                userNickname = displayNickname(q.userNickname, q.isAnonymous),
                content = q.content,
                isAnonymous = q.isAnonymous,
                answerCount = answers.size,
                createdAt = TimeUtils.formatIso(q.createdAt) ?: "",
                answers = answers,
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
        val createdAt: java.time.LocalDateTime,
    )

    suspend fun createQuestion(userId: Long, req: QuestionCreateRequest): IdResponseDto {
        val content = req.content.trim()
        Validators.requireLength(content, 1, 200, "content")
        if (req.productId <= 0) paramError("商品 ID 不合法", "productId")
        val id = dbTx {
            val productExists = PmsProductTable.selectAll()
                .where { (PmsProductTable.id eq req.productId) and PmsProductTable.notDeleted() }
                .count() > 0
            if (!productExists) bizError(ErrorCodes.PRODUCT_NOT_FOUND, "商品不存在")
            val sensitive = containsSensitiveWord(content, loadEnabledSensitiveWords())
            PmsQuestionTable.insertAudited {
                it[PmsQuestionTable.productId] = req.productId
                it[PmsQuestionTable.userId] = userId
                it[PmsQuestionTable.userNickname] = "用户$userId".take(32)
                it[PmsQuestionTable.content] = content
                it[PmsQuestionTable.isAnonymous] = (if (req.isAnonymous) 1 else 0).toShort()
                it[PmsQuestionTable.auditStatus] = (if (sensitive) 1 else 0).toShort()
                it[PmsQuestionTable.status] = (if (sensitive) 0 else 1).toShort()
                it[PmsQuestionTable.answerCount] = 0
            } get PmsQuestionTable.id
        }
        return IdResponseDto(id)
    }

    suspend fun createAnswer(userId: Long, questionId: Long, req: AnswerCreateRequest): IdResponseDto {
        val content = req.content.trim()
        Validators.requireLength(content, 1, 500, "content")
        val id = dbTx {
            val question = PmsQuestionTable.selectAll()
                .where { (PmsQuestionTable.id eq questionId) and PmsQuestionTable.notDeleted() }
                .limit(1)
                .firstOrNull() ?: bizError(ErrorCodes.QUESTION_NOT_FOUND, "问题不存在")
            if (question[PmsQuestionTable.auditStatus] != 0.toShort() || question[PmsQuestionTable.status] != 1.toShort()) {
                bizError(ErrorCodes.QUESTION_NOT_ALLOWED, "问题未通过审核，暂不可回答")
            }
            val sensitive = containsSensitiveWord(content, loadEnabledSensitiveWords())
            val answerId = PmsAnswerTable.insertAudited {
                it[PmsAnswerTable.questionId] = questionId
                it[PmsAnswerTable.userId] = userId
                it[PmsAnswerTable.userNickname] = "用户$userId".take(32)
                it[PmsAnswerTable.content] = content
                it[PmsAnswerTable.isMerchant] = 0.toShort()
                it[PmsAnswerTable.auditStatus] = (if (sensitive) 1 else 0).toShort()
                it[PmsAnswerTable.status] = (if (sensitive) 0 else 1).toShort()
            } get PmsAnswerTable.id
            PmsQuestionTable.updateAudited({
                (PmsQuestionTable.id eq questionId) and PmsQuestionTable.notDeleted()
            }) {
                it[PmsQuestionTable.answerCount] = PmsQuestionTable.answerCount + 1
            }
            answerId
        }
        return IdResponseDto(id)
    }
}
