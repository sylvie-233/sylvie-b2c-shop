package com.sylvie.shop.client.network

import com.sylvie.shop.client.contract.model.PresignRequest
import com.sylvie.shop.client.contract.model.PresignResponse
import com.sylvie.shop.client.core.id.randomUuid
import com.sylvie.shop.client.core.result.AppError
import com.sylvie.shop.client.core.result.AppException
import com.sylvie.shop.client.core.result.AppResult
import com.sylvie.shop.client.core.result.appCatching
import com.sylvie.shop.client.runtime.PickedFile

/**
 * 图片上传流程（契约 `POST /api/portal/files/presign` → PUT 预签名 URL 直传）：
 * - 仅允许 jpeg/png/webp/gif，单张 ≤ 5MB；
 * - bizType：avatar / review / aftersale / ticket；
 * - PUT 不带门户 Authorization，Content-Type 必须与预签名申请一致。
 */
class FileUploader(
    private val apiClient: ApiClient,
) {
    suspend fun uploadImage(file: PickedFile, bizType: String): AppResult<String> = appCatching {
        validate(file, bizType)
        val safeName = sanitizeFileName(file.name, file.mimeType)
        val presign: PresignResponse = apiClient.post(
            path = "/api/portal/files/presign",
            body = PresignRequest(
                fileName = safeName,
                contentType = file.mimeType,
                bizType = bizType,
            ),
        )
        if (presign.uploadUrl.isBlank() || presign.publicUrl.isBlank()) {
            throw AppException(AppError.Unknown("上传凭证响应异常，请稍后重试"))
        }
        apiClient.putBinary(presign.uploadUrl, file.bytes, file.mimeType)
        presign.publicUrl
    }

    private fun validate(file: PickedFile, bizType: String) {
        if (bizType !in ALLOWED_BIZ_TYPES) {
            throw AppException(AppError.Validation("不支持的图片业务类型"))
        }
        if (file.mimeType !in ALLOWED_MIME_TYPES) {
            throw AppException(AppError.Validation("仅支持 JPG、PNG、WebP、GIF 格式图片"))
        }
        if (file.sizeBytes <= 0L) {
            throw AppException(AppError.Validation("图片内容为空"))
        }
        if (file.sizeBytes > MAX_IMAGE_BYTES) {
            throw AppException(AppError.Validation("图片大小不能超过 5 MB"))
        }
    }

    private fun sanitizeFileName(name: String, mimeType: String): String {
        val cleaned = name.trim().replace(Regex("""[^\w.-]"""), "_").trim('.', '_')
        val base = cleaned.ifBlank { "image_${randomUuid().take(8)}" }
        val lower = base.lowercase()
        val actualExt = when {
            lower.endsWith(".jpeg") -> ".jpeg"
            lower.endsWith(".jpg") -> ".jpg"
            lower.endsWith(".png") -> ".png"
            lower.endsWith(".webp") -> ".webp"
            lower.endsWith(".gif") -> ".gif"
            else -> when (mimeType) {
                "image/png" -> ".png"
                "image/webp" -> ".webp"
                "image/gif" -> ".gif"
                else -> ".jpg"
            }
        }
        val withExt = if (lower.endsWith(actualExt)) base else "$base$actualExt"
        if (withExt.length <= MAX_FILE_NAME_LENGTH) return withExt
        // 截断文件名时保留扩展名，避免把后缀截掉
        val stem = withExt.removeSuffix(actualExt)
        return stem.take(MAX_FILE_NAME_LENGTH - actualExt.length).trimEnd('.', '_') + actualExt
    }

    companion object {
        private const val MAX_FILE_NAME_LENGTH = 120
        const val MAX_IMAGE_BYTES: Long = 5L * 1024L * 1024L
        const val DEFAULT_MAX_REVIEW_IMAGES = 9
        const val DEFAULT_MAX_AFTERSALE_IMAGES = 5
        const val DEFAULT_MAX_TICKET_IMAGES = 5
        val ALLOWED_MIME_TYPES = setOf("image/jpeg", "image/png", "image/webp", "image/gif")
        val ALLOWED_BIZ_TYPES = setOf("avatar", "review", "aftersale", "ticket")
    }
}
