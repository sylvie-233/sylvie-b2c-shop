package com.sylvie.shop.client.shell.image

import coil3.decode.Decoder
import coil3.svg.SvgDecoder

internal actual fun platformSvgDecoderFactory(): Decoder.Factory = SvgDecoder.Factory()
