package com.sylvie.shop.client.core.id

/** 跨平台 UUID 生成（Android/Desktop 均为 JVM 实现）。 */
expect fun randomUuid(): String

/** 下单幂等键（契约要求 `Idempotency-Key` 请求头为 UUID）。 */
fun newIdempotencyKey(): String = randomUuid()
