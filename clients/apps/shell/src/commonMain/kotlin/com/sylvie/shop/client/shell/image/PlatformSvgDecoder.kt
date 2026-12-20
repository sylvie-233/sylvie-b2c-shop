package com.sylvie.shop.client.shell.image

import coil3.decode.Decoder

/**
 * 平台 SVG 解码器工厂：
 * - Android：Coil 默认的 AndroidSVG 解码器（支持 CSS 与 `<text>`）；
 * - Desktop：Skia SVGDOM 不支持 `<text>`，改用 Batik 光栅化后再交给 Coil，保证运营 Banner / 专题图文字完整显示。
 */
internal expect fun platformSvgDecoderFactory(): Decoder.Factory
