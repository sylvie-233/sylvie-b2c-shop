package com.sylvie.shop.client.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import com.sylvie.shop.client.ui.LocalMediaUrlResolver
import com.sylvie.shop.client.ui.theme.SylvieColors

@Composable
fun rememberMediaUrl(path: String?): String? = LocalMediaUrlResolver.current.resolve(path)

/**
 * 通用网络图片：统一解析 `/media/...` 相对路径、占位底色、圆角裁剪与 SVG 支持（Coil 3 + SvgDecoder）。
 * 调用方需给出确定的尺寸或 aspectRatio。
 */
@Composable
fun SylvieImage(
    url: String?,
    contentDescription: String?,
    modifier: Modifier = Modifier,
    contentScale: ContentScale = ContentScale.Crop,
    cornerRadius: Dp = 0.dp,
    backgroundColor: Color = SylvieColors.surfaceMuted,
) {
    val resolved = rememberMediaUrl(url)
    val shape = RoundedCornerShape(cornerRadius)
    Box(
        modifier = modifier.clip(shape).background(backgroundColor),
        contentAlignment = Alignment.Center,
    ) {
        if (!resolved.isNullOrBlank()) {
            AsyncImage(
                model = resolved,
                contentDescription = contentDescription,
                contentScale = contentScale,
                modifier = Modifier.matchParentSize(),
            )
        }
    }
}
