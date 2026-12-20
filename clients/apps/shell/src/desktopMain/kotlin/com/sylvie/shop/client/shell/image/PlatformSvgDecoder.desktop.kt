package com.sylvie.shop.client.shell.image

import coil3.ImageLoader
import coil3.decode.DecodeResult
import coil3.decode.Decoder
import coil3.decode.ImageSource
import coil3.fetch.SourceFetchResult
import coil3.request.Options
import coil3.size.Dimension
import okio.BufferedSource
import org.apache.batik.transcoder.SVGAbstractTranscoder
import org.apache.batik.transcoder.TranscoderInput
import org.apache.batik.transcoder.TranscoderOutput
import org.apache.batik.transcoder.image.PNGTranscoder
import org.jetbrains.skia.Canvas
import org.jetbrains.skia.Image as SkiaImage
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream

internal actual fun platformSvgDecoderFactory(): Decoder.Factory = DesktopSvgDecoderFactory()


/**
 * Batik 版桌面 SVG 解码器：
 * Skiko 自带的 SVGDOM 会丢弃所有 `<text>`（导致 Banner/专题图上标题、价格、按钮文案为空），
 * Batik 完整支持 `<style>` 与文字，并复用系统字体（Windows 下 Microsoft YaHei / Segoe UI 均可用）。
 * 非 SVG 图片返回 null，交回 Coil 后续解码器处理。
 */
private class DesktopSvgDecoderFactory : Decoder.Factory {
    override fun create(result: SourceFetchResult, options: Options, imageLoader: ImageLoader): Decoder? {
        val mimeSvg = result.mimeType?.contains("svg", ignoreCase = true) == true
        if (!mimeSvg && !looksLikeSvg(result.source)) return null
        return DesktopSvgDecoder(result.source, options)
    }

    private fun looksLikeSvg(source: ImageSource): Boolean = runCatching {
        val peek: BufferedSource = source.source().peek()
        val head = peek.readByteArray(HEADER_PEEK_BYTES.toLong())
        head.decodeToString(throwOnInvalidSequence = false).contains("<svg", ignoreCase = true)
    }.getOrDefault(false)

    private companion object {
        const val HEADER_PEEK_BYTES = 2048
    }
}

private class DesktopSvgDecoder(
    private val source: ImageSource,
    private val options: Options,
) : Decoder {
    override suspend fun decode(): DecodeResult? {
        val svgBytes = source.source().readByteArray()
        val pngBytes = rasterize(svgBytes, options) ?: return null
        val image = SkiaImage.makeFromEncoded(pngBytes)
        return DecodeResult(image = SkiaCoilImage(image), isSampled = true)
    }

    private fun rasterize(svgBytes: ByteArray, options: Options): ByteArray? = runCatching {
        val prepared = preprocessSvgForBatik(svgBytes.decodeToString())
        // 按 Coil 请求的显示像素宽渲染（图标等小图不再被放大到默认宽度，显著缩短首屏耗时）；
        // 未指定尺寸（ORIGINAL）时不加宽度提示，使用 SVG 自身尺寸。
        val requestedWidth = (options.size.width as? Dimension.Pixels)?.px
        val transcoder = PNGTranscoder()
        requestedWidth?.let { px ->
            transcoder.addTranscodingHint(PNGTranscoder.KEY_WIDTH, px.coerceIn(MIN_WIDTH, MAX_WIDTH).toFloat())
        }
        // 关闭脚本与外部资源加载，避免渲染演示资源时访问网络或执行脚本
        transcoder.addTranscodingHint(SVGAbstractTranscoder.KEY_ALLOWED_SCRIPT_TYPES, "")
        transcoder.addTranscodingHint(SVGAbstractTranscoder.KEY_ALLOW_EXTERNAL_RESOURCES, java.lang.Boolean.FALSE)
        // 安卓端优先使用系统默认中文字体渲染 <text>，避免依赖特定字体名
        transcoder.addTranscodingHint(SVGAbstractTranscoder.KEY_DEFAULT_FONT_FAMILY, "Microsoft YaHei")
        val output = ByteArrayOutputStream()
        transcoder.transcode(
            TranscoderInput(ByteArrayInputStream(prepared.toByteArray(Charsets.UTF_8))),
            TranscoderOutput(output),
        )
        output.toByteArray()
    }.onFailure {
        com.sylvie.shop.client.core.logging.AppLog.w("DesktopSvgDecoder", "SVG 光栅化失败", it)
    }.getOrNull()

    private companion object {
        const val MIN_WIDTH = 16
        const val MAX_WIDTH = 1600
    }
}

/**
 * Batik 1.18 只支持 SVG 1.1 滤镜，遇到 SVG 2 的 `<feDropShadow>` 会直接抛错导致整张图无法显示。
 * 渲染前移除滤镜定义与 `filter="url(#...)"` 引用（仅损失投影效果，保留全部图形与文字）。
 */
internal fun preprocessSvgForBatik(svg: String): String {
    var result = svg
    result = result.replace(Regex("""<filter\b[^>]*>.*?</filter>""", RegexOption.DOT_MATCHES_ALL), "")
    result = result.replace(Regex("""<filter\b[^>]*/>"""), "")
    result = result.replace(Regex("""<feDropShadow\b[^>]*/>"""), "")
    result = result.replace(Regex("""\s+filter="url\(#[^)]*\)""""), "")
    return result
}

/** 把 Skia 光栅图包装为 Coil 3 的 [coil3.Image]。 */
private class SkiaCoilImage(private val image: SkiaImage) : coil3.Image {
    override val width: Int get() = image.width
    override val height: Int get() = image.height
    override val size: Long get() = width.toLong() * height.toLong() * 4L
    override val shareable: Boolean get() = true

    override fun draw(canvas: Canvas) {
        canvas.drawImage(image, 0f, 0f)
    }
}
