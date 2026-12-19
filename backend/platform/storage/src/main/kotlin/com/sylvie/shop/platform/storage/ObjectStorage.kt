package com.sylvie.shop.platform.storage

import com.sylvie.shop.platform.common.BizException
import com.sylvie.shop.platform.common.ErrorCodes
import com.sylvie.shop.platform.common.TimeUtils
import org.slf4j.LoggerFactory
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider
import software.amazon.awssdk.core.sync.RequestBody
import software.amazon.awssdk.regions.Region
import software.amazon.awssdk.services.s3.S3Client
import software.amazon.awssdk.services.s3.model.CORSConfiguration
import software.amazon.awssdk.services.s3.model.CORSRule
import software.amazon.awssdk.services.s3.model.CreateBucketRequest
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest
import software.amazon.awssdk.services.s3.model.GetObjectRequest
import software.amazon.awssdk.services.s3.model.HeadBucketRequest
import software.amazon.awssdk.services.s3.model.PutBucketCorsRequest
import software.amazon.awssdk.services.s3.model.PutBucketPolicyRequest
import software.amazon.awssdk.services.s3.model.PutObjectRequest
import software.amazon.awssdk.services.s3.model.PutObjectResponse
import software.amazon.awssdk.services.s3.presigner.S3Presigner
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest
import software.amazon.awssdk.services.s3.presigner.model.PutObjectPresignRequest
import java.net.URI
import java.time.Duration
import java.util.UUID

data class StorageConfig(
    val endpoint: String = "http://127.0.0.1:9000",
    val accessKey: String = "sylvieadmin",
    val secretKey: String = "sylvieadmin123",
    val bucket: String = "sylvie-shop-dev",
    val publicBaseUrl: String = "http://127.0.0.1:9000/sylvie-shop-dev",
    val region: String = "us-east-1",
    val publicRead: Boolean = true,
    /** 允许浏览器直传（预签名 PUT）的来源；开发环境默认放行，生产按域名配置 */
    val corsAllowedOrigins: List<String> = listOf("*"),
    /**
     * 浏览器访问对象存储的地址（用于生成预签名 URL）。
     * 容器内网与浏览器可达地址不同时必须显式配置（如容器内 http://rustfs:9000、浏览器 http://localhost:9000）。
     */
    val publicEndpoint: String = endpoint,
)

data class PresignResult(
    val uploadUrl: String,
    val fileKey: String,
    val publicUrl: String,
    val expiresInSeconds: Long,
)

data class StoredObject(
    val key: String,
    val size: Long,
    val contentType: String,
)

/**
 * 对象存储抽象（RustFS / OSS 同一套 S3 协议实现）。
 * 约定：前端通过预签名 URL 直传，服务端只存 key 与派生 URL，文件流不经过应用服务器。
 */
interface ObjectStorage {
    fun ensureBucket()
    fun presignUpload(fileKey: String, contentType: String, ttlSeconds: Long = 600): PresignResult
    fun presignDownload(fileKey: String, ttlSeconds: Long = 600): String
    fun put(fileKey: String, bytes: ByteArray, contentType: String): StoredObject
    fun delete(fileKey: String)
    fun publicUrl(fileKey: String): String
    fun ping(): Boolean
}

object StorageKeys {
    private val allowedExt = setOf("jpg", "jpeg", "png", "webp", "gif", "mp4")
    private val imageExt = setOf("jpg", "jpeg", "png", "webp", "gif")

    /**
     * 生成对象 key：{bizType}/{yyyyMM}/{uuid}.{ext}。
     * 业务类型白名单由调用方校验；这里校验扩展名。
     */
    fun generate(bizType: String, originalName: String, imageOnly: Boolean = false): String {
        val safeBiz = bizType.replace(Regex("[^a-zA-Z0-9_-]"), "").ifEmpty { "common" }
        val ext = originalName.substringAfterLast('.', "").lowercase()
        val allowed = if (imageOnly) imageExt else allowedExt
        if (ext.isEmpty() || ext !in allowed) {
            throw BizException(ErrorCodes.FILE_TYPE_NOT_ALLOWED, "不支持的文件类型: $ext")
        }
        val month = TimeUtils.today().format(java.time.format.DateTimeFormatter.ofPattern("yyyyMM"))
        return "$safeBiz/$month/${UUID.randomUUID().toString().replace("-", "")}.$ext"
    }
}

class S3ObjectStorage(private val config: StorageConfig) : ObjectStorage {
    private val log = LoggerFactory.getLogger(S3ObjectStorage::class.java)
    private val credentials: StaticCredentialsProvider =
        StaticCredentialsProvider.create(AwsBasicCredentials.create(config.accessKey, config.secretKey))
    private val region: Region = Region.of(config.region)
    private val s3Client: S3Client
    private val presigner: S3Presigner
    @Volatile
    private var bucketReady = false
    @Volatile
    private var corsReady = false

    init {
        val endpoint = URI.create(config.endpoint)
        val publicEndpoint = URI.create(config.publicEndpoint.trimEnd('/'))
        s3Client = S3Client.builder()
            .endpointOverride(endpoint)
            .credentialsProvider(credentials)
            .region(region)
            .forcePathStyle(true)
            .build()
        presigner = S3Presigner.builder()
            .endpointOverride(publicEndpoint)
            .credentialsProvider(credentials)
            .region(region)
            .serviceConfiguration(software.amazon.awssdk.services.s3.S3Configuration.builder().pathStyleAccessEnabled(true).build())
            .build()
    }

    @Synchronized
    override fun ensureBucket() {
        if (bucketReady) {
            // CORS 可能在上次启动时因存储未就绪而失败，后续调用时继续重试
            if (!corsReady) applyCorsRule()
            return
        }
        val head = HeadBucketRequest.builder().bucket(config.bucket).build()
        val exists = runCatching { s3Client.headBucket(head) }.isSuccess
        if (!exists) {
            val created = runCatching {
                s3Client.createBucket(CreateBucketRequest.builder().bucket(config.bucket).build())
            }
            if (created.isSuccess) {
                log.info("已创建对象存储 bucket: {}", config.bucket)
            } else {
                // 并发创建时可能由其他实例先建好，再探测一次
                val existsNow = runCatching { s3Client.headBucket(head) }.isSuccess
                if (!existsNow) {
                    log.warn("对象存储 bucket 不可用（{}）: {}", config.bucket, created.exceptionOrNull()?.message)
                    throw BizException(ErrorCodes.STORAGE_ERROR, "对象存储暂不可用，请稍后重试")
                }
            }
        }
        if (config.publicRead) {
            applyPublicReadPolicy()
        }
        applyCorsRule()
        bucketReady = true
    }

    /** 配置 bucket CORS，使浏览器可直传预签名 PUT 并读取响应；失败时保持未就绪，下次调用重试。 */
    private fun applyCorsRule() {
        val origins = config.corsAllowedOrigins.map { it.trim() }.filter { it.isNotEmpty() }.ifEmpty { listOf("*") }
        val rule = CORSRule.builder()
            .allowedOrigins(origins)
            .allowedMethods("GET", "PUT", "HEAD")
            .allowedHeaders("*")
            .exposeHeaders("ETag")
            .maxAgeSeconds(3600)
            .build()
        runCatching {
            s3Client.putBucketCors(
                PutBucketCorsRequest.builder()
                    .bucket(config.bucket)
                    .corsConfiguration(CORSConfiguration.builder().corsRules(rule).build())
                    .build()
            )
        }.onSuccess {
            corsReady = true
            log.info("已配置对象存储 CORS: {}", origins)
        }.onFailure {
            log.warn("设置对象存储 CORS 失败（浏览器直传可能被拦截，将在后续请求重试）: {}", it.message)
        }
    }

    private fun applyPublicReadPolicy() {
        val policy = """
            {
              "Version": "2012-10-17",
              "Statement": [{
                "Effect": "Allow",
                "Principal": {"AWS": ["*"]},
                "Action": ["s3:GetObject"],
                "Resource": ["arn:aws:s3:::${config.bucket}/*"]
              }]
            }
        """.trimIndent()
        runCatching {
            s3Client.putBucketPolicy(
                PutBucketPolicyRequest.builder().bucket(config.bucket).policy(policy).build()
            )
        }.onFailure { log.warn("设置开发环境 bucket 公共读策略失败（不影响预签名上传）: {}", it.message) }
    }

    override fun presignUpload(fileKey: String, contentType: String, ttlSeconds: Long): PresignResult {
        return try {
            ensureBucket()
            val putRequest = PutObjectRequest.builder()
                .bucket(config.bucket)
                .key(fileKey)
                .contentType(contentType)
                .build()
            val presignRequest = PutObjectPresignRequest.builder()
                .signatureDuration(Duration.ofSeconds(ttlSeconds.coerceIn(60, 3600)))
                .putObjectRequest(putRequest)
                .build()
            val url = presigner.presignPutObject(presignRequest).url().toString()
            PresignResult(
                uploadUrl = url,
                fileKey = fileKey,
                publicUrl = publicUrl(fileKey),
                expiresInSeconds = ttlSeconds,
            )
        } catch (e: BizException) {
            throw e
        } catch (e: Exception) {
            log.error("生成上传预签名失败: {}", e.message)
            throw BizException(ErrorCodes.STORAGE_ERROR, "对象存储暂不可用，请稍后重试")
        }
    }

    override fun presignDownload(fileKey: String, ttlSeconds: Long): String {
        return try {
            ensureBucket()
            val getRequest = GetObjectRequest.builder().bucket(config.bucket).key(fileKey).build()
            val presignRequest = GetObjectPresignRequest.builder()
                .signatureDuration(Duration.ofSeconds(ttlSeconds.coerceIn(60, 7 * 24 * 3600)))
                .getObjectRequest(getRequest)
                .build()
            presigner.presignGetObject(presignRequest).url().toString()
        } catch (e: Exception) {
            log.error("生成下载预签名失败: {}", e.message)
            throw BizException(ErrorCodes.STORAGE_ERROR, "对象存储暂不可用，请稍后重试")
        }
    }

    override fun put(fileKey: String, bytes: ByteArray, contentType: String): StoredObject {
        return try {
            ensureBucket()
            val request = PutObjectRequest.builder()
                .bucket(config.bucket)
                .key(fileKey)
                .contentType(contentType)
                .build()
            s3Client.putObject(request, RequestBody.fromBytes(bytes))
            StoredObject(key = fileKey, size = bytes.size.toLong(), contentType = contentType)
        } catch (e: Exception) {
            log.error("上传对象失败: {}", e.message)
            throw BizException(ErrorCodes.STORAGE_ERROR, "对象存储暂不可用，请稍后重试")
        }
    }

    override fun delete(fileKey: String) {
        runCatching {
            s3Client.deleteObject(DeleteObjectRequest.builder().bucket(config.bucket).key(fileKey).build())
        }.onFailure { log.warn("删除对象失败 {}: {}", fileKey, it.message) }
    }

    override fun publicUrl(fileKey: String): String = "${config.publicBaseUrl.trimEnd('/')}/$fileKey"

    override fun ping(): Boolean = try {
        ensureBucket()
        s3Client.headBucket(HeadBucketRequest.builder().bucket(config.bucket).build())
        true
    } catch (e: Exception) {
        false
    }
}
