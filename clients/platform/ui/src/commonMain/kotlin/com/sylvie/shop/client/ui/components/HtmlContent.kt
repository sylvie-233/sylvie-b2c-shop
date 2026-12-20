package com.sylvie.shop.client.ui.components

import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sylvie.shop.client.ui.theme.SylvieColors

/**
 * 轻量 HTML 富文本渲染（无 WebView 依赖，双端一致）：
 * - 仅解析商城内容常用的 h1-h3 / p / li / br / strong / b / img，其余标签一律剥离；
 * - script/style 及 `on*` 事件属性在解析前移除，避免注入风险；
 * - img 与 href 相对路径交由 [SylvieImage] 统一补全 API 基址。
 */
object HtmlUtils {
    private val SCRIPT_OR_STYLE = Regex("""(?is)<(script|style)[^>]*>.*?</\1>""")
    private val COMMENT = Regex("""(?s)<!--.*?-->""")
    private val IMG_TAG = Regex("""(?is)<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>""")
    private val HEADING_OPEN = Regex("""(?is)<h([1-3])[^>]*>""")
    private val HEADING_CLOSE = Regex("""(?is)</h[1-3]\s*>""")
    private val LI_OPEN = Regex("""(?is)<li[^>]*>""")
    private val BLOCK_BREAK = Regex("""(?is)</?(p|div|li|ul|ol|h[1-6]|section|article|tr|table|blockquote)\b[^>]*>""")
    private val BR_TAG = Regex("""(?is)<br\s*/?>""")
    private val BOLD_OPEN = Regex("""(?is)<(strong|b)\b[^>]*>""")
    private val BOLD_CLOSE = Regex("""(?is)</(strong|b)\s*>""")
    private val ANY_TAG = Regex("""(?s)<[^>]+>""")
    private val MULTI_SPACE = Regex("""[ \t\u00A0]+""")
    private val MULTI_NEWLINE = Regex("""\n{3,}""")
    private val NUMERIC_ENTITY = Regex("""&#(\d+);""")
    private val HEX_ENTITY = Regex("""&#x([0-9a-fA-F]+);""")
    private const val BOLD_START = "\u0001"
    private const val BOLD_END = "\u0002"

    private fun decodeEntities(text: String): String {
        var result = text
            .replace("&nbsp;", " ")
            .replace("&amp;", "&")
            .replace("&lt;", "<")
            .replace("&gt;", ">")
            .replace("&quot;", "\"")
            .replace("&#39;", "'")
            .replace("&apos;", "'")
        result = NUMERIC_ENTITY.replace(result) { match ->
            match.groupValues[1].toIntOrNull()?.let { codePoint -> codePointToChar(codePoint) } ?: match.value
        }
        result = HEX_ENTITY.replace(result) { match ->
            match.groupValues[1].toIntOrNull(16)?.let { codePoint -> codePointToChar(codePoint) } ?: match.value
        }
        return result
    }

    private fun codePointToChar(codePoint: Int): String =
        if (codePoint in 0..0x10FFFF) {
            // 仅处理 BMP 常用实体，超出范围的替换为 ? 避免平台差异
            if (codePoint <= 0xFFFF) codePoint.toChar().toString() else "?"
        } else "?"

    private fun sanitize(html: String): String {
        var text = html
        text = COMMENT.replace(text, "")
        text = SCRIPT_OR_STYLE.replace(text, "")
        text = IMG_TAG.replace(text) { match -> "\n[[IMG:${match.groupValues[1].trim()}]]\n" }
        text = HEADING_OPEN.replace(text) { match -> "\n[[H${match.groupValues[1]}]]" }
        text = HEADING_CLOSE.replace(text, "\n")
        text = LI_OPEN.replace(text, "\n• ")
        text = BR_TAG.replace(text, "\n")
        text = BLOCK_BREAK.replace(text, "\n")
        text = BOLD_OPEN.replace(text, BOLD_START)
        text = BOLD_CLOSE.replace(text, BOLD_END)
        text = ANY_TAG.replace(text, "")
        text = decodeEntities(text)
        text = MULTI_SPACE.replace(text, " ")
        text = MULTI_NEWLINE.replace(text, "\n\n")
        return text.trim()
    }

    sealed interface Block {
        data class Heading(val level: Int, val text: String) : Block
        data class Paragraph(val text: String) : Block
        data class Image(val url: String) : Block
    }

    fun toBlocks(html: String?): List<Block> {
        if (html.isNullOrBlank()) return emptyList()
        val sanitized = sanitize(html)
        val blocks = mutableListOf<Block>()
        sanitized.split('\n').forEach { rawLine ->
            val line = rawLine.trim()
            if (line.isEmpty()) return@forEach
            val imageMatch = Regex("""^\[\[IMG:(.+)]]$""").find(line)
            if (imageMatch != null) {
                blocks += Block.Image(imageMatch.groupValues[1])
                return@forEach
            }
            val headingMatch = Regex("""^\[\[H([1-3])]](.*)$""").find(line)
            if (headingMatch != null) {
                val content = headingMatch.groupValues[2].trim()
                if (content.isNotEmpty()) {
                    blocks += Block.Heading(headingMatch.groupValues[1].toIntOrNull() ?: 2, content)
                }
                return@forEach
            }
            blocks += Block.Paragraph(line)
        }
        return blocks
    }

    /** 列表摘要：去标签/实体/压缩空白，取前 [maxChars] 字并补省略号。 */
    fun plainText(html: String?, maxChars: Int = 80): String {
        if (html.isNullOrBlank()) return ""
        val sanitized = sanitize(html)
            .replace(BOLD_START, "")
            .replace(BOLD_END, "")
            .replace(Regex("""\[\[IMG:[^]]+]]"""), "")
            .replace(Regex("""\[\[H[1-3]]]"""), "")
        val flat = sanitized.replace('\n', ' ').replace(Regex("""\s+"""), " ").trim()
        return if (flat.length <= maxChars) flat else flat.take(maxChars).trimEnd() + "…"
    }
}

private fun richText(raw: String): AnnotatedString =
    buildAnnotatedString {
        val bold = SpanStyle(fontWeight = FontWeight.SemiBold)
        var index = 0
        var boldDepth = 0
        while (index < raw.length) {
            when (raw[index]) {
                '\u0001' -> { pushStyle(bold); boldDepth++ }
                '\u0002' -> if (boldDepth > 0) { pop(); boldDepth-- }
                else -> append(raw[index])
            }
            index++
        }
        repeat(boldDepth) { pop() }
    }

@Composable
fun HtmlContent(
    html: String?,
    modifier: Modifier = Modifier,
    emptyText: String = "",
) {
    val blocks = HtmlUtils.toBlocks(html)
    if (blocks.isEmpty()) {
        if (emptyText.isNotBlank()) {
            Text(emptyText, fontSize = 13.sp, color = SylvieColors.textMuted, modifier = modifier.padding(vertical = 8.dp))
        }
        return
    }
    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        blocks.forEach { block ->
            when (block) {
                is HtmlUtils.Block.Heading -> {
                    val size = when (block.level) {
                        1 -> 20.sp
                        2 -> 17.sp
                        else -> 15.sp
                    }
                    Text(
                        text = richText(block.text),
                        fontSize = size,
                        fontWeight = FontWeight.SemiBold,
                        color = SylvieColors.text,
                        lineHeight = (size.value * 1.4f).sp,
                    )
                }
                is HtmlUtils.Block.Paragraph -> {
                    // 允许桌面端鼠标选中/复制正文（RichText 段落不包含图片，不影响滚动）
                    SelectionContainer {
                        Text(
                            text = richText(block.text),
                            fontSize = 14.sp,
                            lineHeight = 23.sp,
                            color = SylvieColors.ink700,
                        )
                    }
                }
                is HtmlUtils.Block.Image -> {
                    SylvieImage(
                        url = block.url,
                        contentDescription = "详情图片",
                        modifier = Modifier.fillMaxWidth().aspectRatio(16f / 10f).padding(top = 2.dp),
                        contentScale = ContentScale.Fit,
                        cornerRadius = 10.dp,
                    )
                }
            }
        }
    }
}

/** 富文本正文中以 `[[...]]` 之外的纯文本构建；保留给需要自定义样式的页面。 */
fun annotatedFromRich(raw: String): AnnotatedString = richText(raw)
