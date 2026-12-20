# 客户端默认不开启混淆（release 保持 isMinifyEnabled=false 以降低 KMP 反射/序列化风险）。
# 若后续启用 R8，请保留 kotlinx.serialization / Ktor / Koin / JNA 的 consumer rules 并回归全链路。
