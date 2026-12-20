package com.sylvie.shop.client.core.id

import java.util.UUID

actual fun randomUuid(): String = UUID.randomUUID().toString()
