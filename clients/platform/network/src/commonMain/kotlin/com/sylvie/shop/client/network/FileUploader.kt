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
        val safeName = sanitizeFileName(file.name)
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

    private fun sanitizeFileName(name: String): String {
        val cleaned = name.trim().replace(Regex("""[^\w.-]"""), "_").trim('.', '_')
        return cleaned.ifBlank { "image_${randomUuid().take(8)}.jpg" }.take(120)
    }

    companion object {
        const val MAX_IMAGE_BYTES: Long = 5L * 1024L * 1024L
        const val DEFAULT_MAX_REVIEW_IMAGES = 9
        const val DEFAULT_MAX_AFTERSALE_IMAGES = 5
        const val DEFAULT_MAX_TICKET_IMAGES = 5
        val ALLOWED_MIME_TYPES = setOf("image/jpeg", "image/png", "image/webp", "image/gif")
        val ALLOWED_BIZ_TYPES = setOf("avatar", "review", "aftersale", "ticket")
    }
}
