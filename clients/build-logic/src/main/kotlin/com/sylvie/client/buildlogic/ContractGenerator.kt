package com.sylvie.client.buildlogic

import org.yaml.snakeyaml.Yaml
import java.io.File

/**
 * 从 contracts/openapi.yaml 生成 Kotlin 客户端需要的 Portal DTO。
 *
 * 设计取舍：
 * - 只生成 `/api/portal` 前缀接口可达的 schema（含 ApiError），避免把管理后台 DTO 带入客户端；
 * - 契约约定服务端 `explicitNulls=false`：可空字段省略即 null，因此可空/非必填字段统一生成 `T? = null`；
 * - 响应字段保持非空强类型，金额/时间保留字符串由 platform:core 的 Money/TimeUtils 处理；
 * - 枚举保持原始类型（Int/String），避免契约新增枚举值时反序列化失败；
 * - 输出完全确定（按 schema 名排序、保留属性声明顺序），可直接纳入版本管理并由 verify 任务校验漂移。
 */
object ContractGenerator {
    private const val HEADER = """// AUTO-GENERATED FROM contracts/openapi.yaml — DO NOT EDIT.
// 由 `clients/gradlew generateClientContract` 生成；接口变更请修改契约后重新生成，禁止手工编辑本文件。
package com.sylvie.shop.client.contract.model

import kotlinx.serialization.Serializable
"""

    private val KEYWORDS = setOf(
        "as", "break", "class", "continue", "do", "else", "false", "for", "fun", "if", "in",
        "interface", "is", "null", "object", "package", "return", "super", "this", "throw",
        "true", "try", "typealias", "typeof", "val", "var", "when", "while", "by", "catch",
        "constructor", "delegate", "dynamic", "field", "file", "finally", "get", "import", "init",
        "param", "property", "receiver", "set", "setparam", "where", "actual", "abstract",
        "annotation", "companion", "const", "crossinline", "data", "enum", "expect", "external",
        "final", "infix", "inline", "inner", "internal", "lateinit", "noinline", "open",
        "operator", "out", "override", "private", "protected", "public", "reified", "sealed",
        "suspend", "tailrec", "vararg",
    )

    fun generate(openApiFile: File): String {
        require(openApiFile.isFile) { "OpenAPI contract not found: ${openApiFile.absolutePath}" }
        val root = Yaml().load<Map<*, *>>(openApiFile.readText(Charsets.UTF_8))
            ?: error("OpenAPI contract is empty: ${openApiFile.absolutePath}")

        val schemas = (root["components"] as? Map<*, *>)?.get("schemas") as? Map<*, *>
            ?: error("OpenAPI contract has no components.schemas")

        val referenced = collectPortalRefs(root, schemas.keys.map { it.toString() }.toSet())
        val orderedNames = referenced.sorted()

        val out = StringBuilder(HEADER)
        out.append('\n')
        var classCount = 0
        for (name in orderedNames) {
            val schema = schemas[name] as? Map<*, *> ?: continue
            val schemaType = schema["type"] as? String
            if (schemaType != null && schemaType != "object") continue
            val properties = schema["properties"] as? Map<*, *> ?: continue
            val required = (schema["required"] as? List<*>)?.map { it.toString() }?.toSet().orEmpty()
            if (properties.isEmpty()) continue

            out.append("@Serializable\n")
            out.append("data class ").append(name).append("(\n")
            val declarations = properties.entries.map { (rawName, rawProp) ->
                val fieldName = rawName.toString()
                @Suppress("UNCHECKED_CAST")
                val prop = rawProp as Map<*, *>
                val type = kotlinType(prop)
                val nullable = prop["nullable"] == true || fieldName !in required
                val typeText = if (nullable) "$type? = null" else type
                "    val ${escape(fieldName)}: $typeText,"
            }
            declarations.forEach { out.append(it).append('\n') }
            out.append(")\n\n")
            classCount++
        }
        if (classCount == 0) error("No Portal schemas generated from ${openApiFile.absolutePath}")
        return out.toString().trimEnd() + "\n"
    }

    private fun collectPortalRefs(root: Map<*, *>, allSchemaNames: Set<String>): Set<String> {
        val paths = root["paths"] as? Map<*, *> ?: return emptySet()
        val refs = LinkedHashSet<String>()

        fun walk(node: Any?) {
            when (node) {
                is Map<*, *> -> {
                    val ref = node["\$ref"] as? String
                    if (ref != null && ref.startsWith("#/components/schemas/")) {
                        val name = ref.substringAfterLast('/')
                        if (name in allSchemaNames) refs += name
                    }
                    node.values.forEach(::walk)
                }
                is List<*> -> node.forEach(::walk)
            }
        }

        paths.forEach { (rawPath, operations) ->
            val path = rawPath.toString()
            if (path.startsWith("/api/portal")) walk(operations)
        }

        val schemas = (root["components"] as? Map<*, *>)?.get("schemas") as? Map<*, *>
        val queue = ArrayDeque(refs)
        while (queue.isNotEmpty()) {
            val name = queue.removeFirst()
            val schema = schemas?.get(name) ?: continue
            val before = refs.size
            walk(schema)
            if (refs.size > before) {
                refs.drop(before).forEach(queue::addLast)
            }
        }
        return refs
    }

    private fun kotlinType(prop: Map<*, *>): String {
        val ref = prop["\$ref"] as? String
        if (ref != null) return ref.substringAfterLast('/')

        val allOf = prop["allOf"] as? List<*>
        if (!allOf.isNullOrEmpty()) {
            val first = allOf.firstOrNull() as? Map<*, *>
            val innerRef = first?.get("\$ref") as? String
            if (innerRef != null) return innerRef.substringAfterLast('/')
            if (first != null) return kotlinType(first)
        }

        return when (val type = prop["type"]) {
            "string" -> "String"
            "integer" -> if (prop["format"] == "int64") "Long" else "Int"
            "number" -> "Double"
            "boolean" -> "Boolean"
            "array" -> {
                val items = prop["items"] as? Map<*, *>
                "List<${items?.let(::kotlinType) ?: "String"}>"
            }
            "object" -> {
                val additional = prop["additionalProperties"]
                val valueType = if (additional is Map<*, *>) kotlinType(additional) else "String"
                "Map<String, $valueType>"
            }
            null -> {
                val enum = prop["enum"] as? List<*>
                when (enum?.firstOrNull()) {
                    is Int -> "Int"
                    is Long -> "Long"
                    else -> "String"
                }
            }
            else -> error("Unsupported OpenAPI type '$type' in property $prop")
        }
    }

    private fun escape(name: String): String {
        val needsEscape = name in KEYWORDS ||
            name.isEmpty() ||
            name.first().isDigit() ||
            !name.all { it.isLetterOrDigit() || it == '_' }
        return if (needsEscape) "`$name`" else name
    }
}
