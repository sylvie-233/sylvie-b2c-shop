package com.sylvie.client.buildlogic

import org.gradle.api.GradleException
import org.gradle.api.Plugin
import org.gradle.api.Project
import org.gradle.api.artifacts.ProjectDependency
import org.gradle.kotlin.dsl.named
import org.gradle.kotlin.dsl.register
import java.io.File

/**
 * 客户端根工程约定插件（对应 backend 的 verifyModuleDependencies + 契约代码生成）：
 * 1. 契约：从 contracts/openapi.yaml 生成 platform:contract DTO，并校验代码未漂移；
 * 2. 依赖规范：platform / modules(api+impl) / apps 的目录、白名单、角色、无环、源码 import 边界与 API 纯度校验。
 */
class ClientRootPlugin : Plugin<Project> {
    override fun apply(project: Project) {
        project.pluginManager.apply("base")

        project.tasks.register("generateClientContract") {
            group = "contract"
            description = "从 contracts/openapi.yaml 生成客户端 Kotlin DTO（platform:contract）"
            doLast {
                val openApi = resolveOpenApi(project)
                val output = contractOutput(project)
                val text = ContractGenerator.generate(openApi)
                output.parentFile.mkdirs()
                output.writeText(text, Charsets.UTF_8)
                project.logger.lifecycle("已生成 ${output.relativeTo(project.projectDir)}（来源 ${openApi.relativeTo(project.rootProject.projectDir.parentFile)}）")
            }
        }

        val verifyContract = project.tasks.register("verifyClientContract") {
            group = "verification"
            description = "校验 platform:contract 生成代码与 contracts/openapi.yaml 一致"
            doLast {
                val openApi = resolveOpenApi(project)
                val output = contractOutput(project)
                val expected = ContractGenerator.generate(openApi)
                if (!output.isFile) {
                    throw GradleException(
                        "缺少契约生成文件 ${output.relativeTo(project.projectDir)}；请先执行 ./gradlew generateClientContract",
                    )
                }
                val actual = output.readText(Charsets.UTF_8)
                if (actual != expected) {
                    val expectedLines = expected.lines()
                    val actualLines = actual.lines()
                    val index = expectedLines.indices.firstOrNull { i ->
                        i >= actualLines.size || expectedLines[i] != actualLines[i]
                    } ?: minOf(expectedLines.size, actualLines.size)
                    val detail = buildString {
                        append("契约生成代码已过期：${output.relativeTo(project.projectDir)}\n")
                        append("  期望第 ${index + 1} 行: ${expectedLines.getOrNull(index).orEmpty()}\n")
                        append("  实际第 ${index + 1} 行: ${actualLines.getOrNull(index).orEmpty()}\n")
                        append("  请执行 ./gradlew generateClientContract 后提交")
                    }
                    throw GradleException(detail)
                }
                project.logger.lifecycle("verifyClientContract 通过：${expected.lines().size} 行 DTO 与契约一致")
            }
        }

        val verifyDependencies = project.tasks.register("verifyClientDependencies") {
            group = "verification"
            description = "校验 clients 多模块目录、依赖白名单、角色、无环与源码边界规范"
            doLast {
                val problems = verifyClients(project)
                if (problems.isNotEmpty()) {
                    throw GradleException(
                        "客户端模块规范校验失败（${problems.size} 项）：\n" +
                            problems.joinToString("\n") { "  - $it" },
                    )
                }
            }
        }

        project.tasks.named("check").configure {
            dependsOn(verifyContract, verifyDependencies)
        }
    }

    private fun resolveOpenApi(project: Project): File {
        val override = project.findProperty("sylvie.openapi")?.toString()
        if (!override.isNullOrBlank()) return project.file(override)
        return project.rootProject.projectDir.parentFile.resolve("contracts/openapi.yaml")
    }

    private fun contractOutput(project: Project): File =
        project.rootProject.projectDir.resolve(
            "platform/contract/src/commonMain/kotlin/com/sylvie/shop/client/contract/model/GeneratedModels.kt",
        )

    private fun verifyClients(rootProject: Project): List<String> {
        val clientsDir = rootProject.projectDir
        val problems = mutableListOf<String>()

        val moduleDirs = File(clientsDir, "modules").listFiles()
            ?.filter { it.isDirectory }
            ?.map { it.name }
            ?.sorted()
            .orEmpty()

        val rulesFile = File(clientsDir, "gradle/module-rules.txt")
        val rolesFile = File(clientsDir, "gradle/module-roles.txt")
        if (!rulesFile.isFile) problems += "缺少 gradle/module-rules.txt"
        if (!rolesFile.isFile) problems += "缺少 gradle/module-roles.txt"
        val rules = parseKv(rulesFile)
        val roles = parseRoles(rolesFile)

        if (rules.keys.toSet() != moduleDirs.toSet()) {
            problems += "module-rules.txt 的模块集合 ${rules.keys} 与 modules/ 目录 ${moduleDirs} 不一致"
        }
        if (roles.keys.toSet() != moduleDirs.toSet()) {
            problems += "module-roles.txt 的模块集合 ${roles.keys} 与 modules/ 目录 ${moduleDirs} 不一致"
        }

        val moduleProjects = moduleDirs.associateWith { name ->
            val apiPath = ":modules:$name-api"
            val implPath = ":modules:$name-impl"
            if (rootProject.findProject(apiPath) == null) problems += "$name 缺少 Gradle 子项目 $apiPath"
            if (rootProject.findProject(implPath) == null) problems += "$name 缺少 Gradle 子项目 $implPath"
            if (!File(clientsDir, "modules/$name/api").isDirectory) problems += "$name 缺少目录 modules/$name/api"
            if (!File(clientsDir, "modules/$name/impl").isDirectory) problems += "$name 缺少目录 modules/$name/impl"
            apiPath to implPath
        }

        rules.forEach { (module, deps) ->
            deps.forEach { dep ->
                if (dep !in moduleDirs) problems += "module-rules.txt: $module 依赖了未知模块 $dep"
                if (dep == module) problems += "module-rules.txt: $module 不能依赖自身"
            }
        }

        // 白名单无环
        detectCycle(rules)?.let { cycle ->
            problems += "module-rules.txt 存在循环依赖：${cycle.joinToString(" -> ")}"
        }

        // 角色校验：leaf 无出边；sink 无入边
        moduleDirs.forEach { module ->
            when (roles[module]) {
                "leaf" -> if (!rules[module].isNullOrEmpty()) {
                    problems += "角色约束：leaf 模块 $module 不应依赖其它业务模块 ${rules[module]}"
                }
                "sink" -> rules.filterValues { module in it }.keys.forEach { dependent ->
                    problems += "角色约束：sink 模块 $module 不应被业务模块 $dependent 依赖"
                }
                "mid" -> Unit
                else -> problems += "module-roles.txt: $module 角色必须为 leaf / mid / sink，当前为 ${roles[module]}"
            }
        }

        // 真实 Gradle 依赖
        val depsByProject = rootProject.subprojects.associate { sub ->
            val targets = sub.configurations.flatMap { configuration ->
                configuration.dependencies.filterIsInstance<ProjectDependency>()
                    .map { it.path }
                    .filter { it != sub.path } // AGP 内部可能产生自引用配置，忽略自身
            }.toSet()
            sub.path to targets
        }

        val allowedPlatformPaths = listOf(
            ":platform:core",
            ":platform:contract",
            ":platform:runtime",
            ":platform:storage",
            ":platform:session",
            ":platform:network",
            ":platform:navigation",
            ":platform:ui",
        ).toSet()

        moduleProjects.forEach { (module, paths) ->
            val apiPath = paths.first
            val implPath = paths.second
            val allowedCross = rules[module].orEmpty().map { ":modules:$it-api" }.toSet()

            val apiDeps = depsByProject[apiPath].orEmpty()
            val allowedApiDeps = allowedCross + setOf(":platform:core", ":platform:contract")
            apiDeps.filterNot { it in allowedApiDeps }.forEach { dep ->
                problems += "$apiPath 不允许依赖 $dep（契约子项目只允许 platform:core / platform:contract 及白名单模块 api）"
            }

            val implDeps = depsByProject[implPath].orEmpty()
            val allowedImplDeps = allowedCross + allowedPlatformPaths + setOf(":modules:$module-api")
            implDeps.filterNot { it in allowedImplDeps }.forEach { dep ->
                problems += "$implPath 不允许依赖 $dep（禁止跨模块 impl、app 或未登记的平台模块）"
            }
            if (":modules:$module-api" !in implDeps) {
                problems += "$implPath 必须依赖自身契约子项目 :modules:$module-api"
            }
            allowedCross.filterNot { it in implDeps }.forEach { missing ->
                problems += "$implPath 缺少白名单登记的依赖 $missing"
            }

            // api 源码纯度
            val apiSourceDir = File(clientsDir, "modules/$module/api/src")
            val allowedApiImportPrefixes = listOf(
                "kotlin.",
                "kotlinx.",
                "com.sylvie.shop.client.core.",
                "com.sylvie.shop.client.contract.",
                "com.sylvie.shop.client.$module.api.",
            ) + rules[module].orEmpty().map { "com.sylvie.shop.client.$it.api." }
            scanKotlinFiles(apiSourceDir).forEach { file ->
                val relative = file.relativeTo(clientsDir).path
                importsOf(file).forEach { import ->
                    if (allowedApiImportPrefixes.none { import.startsWith(it) }) {
                        problems += "$relative: api 子项目不允许 import $import"
                    }
                }
                val implPattern = Regex("""\b(class|object|interface)\s+\w*Impl\b""")
                if (implPattern.containsMatchIn(file.readText(Charsets.UTF_8))) {
                    problems += "$relative: api 子项目禁止声明 *Impl 实现类型"
                }
            }

            // impl 源码边界
            val implSourceDir = File(clientsDir, "modules/$module/impl/src")
            val allowedClientPrefixes = listOf(
                "com.sylvie.shop.client.$module.",
                "com.sylvie.shop.client.core.",
                "com.sylvie.shop.client.contract.",
                "com.sylvie.shop.client.runtime.",
                "com.sylvie.shop.client.storage.",
                "com.sylvie.shop.client.session.",
                "com.sylvie.shop.client.network.",
                "com.sylvie.shop.client.navigation.",
                "com.sylvie.shop.client.ui.",
            ) + rules[module].orEmpty().map { "com.sylvie.shop.client.$it.api." }
            scanKotlinFiles(implSourceDir).forEach { file ->
                val relative = file.relativeTo(clientsDir).path
                importsOf(file).forEach { import ->
                    if (import.startsWith("com.sylvie.shop.client.") &&
                        allowedClientPrefixes.none { import.startsWith(it) }
                    ) {
                        problems += "$relative: 跨模块 import 只能落在白名单模块的 api 包（$import）"
                    }
                    if (import.startsWith("io.ktor.") || import.startsWith("io.coil.") || import.startsWith("coil3.")) {
                        problems += "$relative: 业务模块禁止直接依赖 Ktor/Coil 传输实现（请经 platform:network / platform:ui 抽象）"
                    }
                    if (file.relativeTo(implSourceDir).path.replace('\\', '/').startsWith("commonMain/") &&
                        import.startsWith("android.")
                    ) {
                        problems += "$relative: commonMain 禁止平台专属 import（$import）"
                    }
                }
            }
        }

        // 实际跨模块依赖图无环
        val actualModuleGraph = moduleProjects.mapValues { (module, paths) ->
            depsByProject[paths.second].orEmpty()
                .mapNotNull { dep ->
                    if (!dep.startsWith(":modules:") || !dep.endsWith("-api")) return@mapNotNull null
                    dep.removePrefix(":modules:").removeSuffix("-api")
                }
                .filter { it != module }
                .toSet()
        }
        detectCycle(actualModuleGraph)?.let { cycle ->
            problems += "实际 Gradle 依赖存在循环：${cycle.joinToString(" -> ")}"
        }

        // platform 依赖方向与源码边界
        val platformAllowedDeps = mapOf(
            "core" to emptySet(),
            "contract" to emptySet(),
            "runtime" to setOf(":platform:core"),
            "storage" to setOf(":platform:core", ":platform:runtime"),
            "session" to setOf(":platform:core", ":platform:contract", ":platform:storage"),
            "network" to setOf(":platform:core", ":platform:contract", ":platform:session", ":platform:storage", ":platform:runtime"),
            "navigation" to setOf(":platform:core", ":platform:session", ":platform:runtime"),
            "ui" to setOf(":platform:core", ":platform:runtime", ":platform:navigation"),
        )
        val platformDirs = File(clientsDir, "platform").listFiles()
            ?.filter { it.isDirectory }
            ?.map { it.name }
            ?.sorted()
            .orEmpty()
        if (platformDirs.toSet() != platformAllowedDeps.keys) {
            problems += "platform/ 目录 ${platformDirs} 与规范登记 ${platformAllowedDeps.keys} 不一致"
        }
        platformAllowedDeps.forEach { (name, allowed) ->
            val path = ":platform:$name"
            if (rootProject.findProject(path) == null) {
                problems += "缺少平台子项目 $path"
                return@forEach
            }
            depsByProject[path].orEmpty().filter { it.startsWith(":platform:") }.filterNot { it in allowed }.forEach { dep ->
                problems += "$path 不允许依赖 $dep（平台依赖方向见 ARCHITECTURE.md）"
            }
            depsByProject[path].orEmpty().filter { it.startsWith(":modules:") || it.startsWith(":apps:") }.forEach { dep ->
                problems += "$path 禁止依赖业务模块或应用壳 $dep"
            }
            scanKotlinFiles(File(clientsDir, "platform/$name/src")).forEach { file ->
                val relative = file.relativeTo(clientsDir).path
                val inCommonMain = file.relativeTo(File(clientsDir, "platform/$name/src")).path.replace('\\', '/').startsWith("commonMain/")
                importsOf(file).forEach { import ->
                    if (import.startsWith("com.sylvie.shop.client.modules.") || import.startsWith("com.sylvie.shop.client.apps.") ||
                        import.startsWith("com.sylvie.shop.client.android.") || import.startsWith("com.sylvie.shop.client.desktop.")
                    ) {
                        problems += "$relative: 平台模块禁止依赖业务模块或应用壳（$import）"
                    }
                    if (name != "network" && import.startsWith("io.ktor.")) {
                        problems += "$relative: 仅 platform:network 可直接依赖 Ktor 实现（$import）"
                    }
                    if (name != "ui" && (import.startsWith("io.coil.") || import.startsWith("coil3."))) {
                        problems += "$relative: 仅 platform:ui 可依赖 Coil 图片实现（$import）"
                    }
                    if (inCommonMain && (import.startsWith("android.") || import.startsWith("java.") || import.startsWith("javax."))) {
                        problems += "$relative: commonMain 禁止平台专属 import（$import）"
                    }
                }
            }
        }

        // apps 边界
        val appProjects = rootProject.subprojects.filter { it.path.startsWith(":apps:") }
        if (appProjects.map { it.path }.toSet() != setOf(":apps:shell", ":apps:android", ":apps:desktop")) {
            problems += "apps/ 子项目应固定为 :apps:shell / :apps:android / :apps:desktop，当前为 ${appProjects.map { it.path }}"
        }
        appProjects.forEach { app ->
            val deps = depsByProject[app.path].orEmpty()
            val allowed = when (app.path) {
                ":apps:shell" -> platformAllowedDeps.keys.map { ":platform:$it" }.toSet() +
                    moduleDirs.flatMap { listOf(":modules:$it-impl", ":modules:$it-api") }.toSet()
                ":apps:android" -> setOf(":apps:shell", ":platform:runtime", ":platform:core")
                ":apps:desktop" -> setOf(":apps:shell", ":platform:runtime", ":platform:core", ":platform:navigation", ":platform:storage")
                else -> emptySet()
            }
            deps.filterNot { it in allowed }.forEach { dep ->
                problems += "${app.path} 不允许依赖 $dep"
            }
        }
        // 任何非 app 子项目不得依赖 app
        depsByProject.filterKeys { !it.startsWith(":apps:") }.forEach { (path, deps) ->
            deps.filter { it.startsWith(":apps:") }.forEach { dep ->
                problems += "$path 禁止依赖应用壳 $dep"
            }
        }

        if (problems.isEmpty()) {
            rootProject.logger.lifecycle(
                "verifyClientDependencies 通过：${moduleDirs.size} 个业务模块（api/impl）、${platformDirs.size} 个平台模块、3 个应用子项目",
            )
        }
        return problems
    }

    private fun parseKv(file: File): LinkedHashMap<String, List<String>> {
        val result = LinkedHashMap<String, List<String>>()
        if (!file.isFile) return result
        file.readLines(Charsets.UTF_8).forEach { raw ->
            val line = raw.substringBefore('#').trim()
            if (line.isEmpty()) return@forEach
            val key = line.substringBefore('=').trim()
            val value = line.substringAfter('=', "").trim()
            result[key] = value.split(',').map { it.trim() }.filter { it.isNotEmpty() }
        }
        return result
    }

    private fun parseRoles(file: File): Map<String, String> {
        val result = LinkedHashMap<String, String>()
        if (!file.isFile) return result
        file.readLines(Charsets.UTF_8).forEach { raw ->
            val line = raw.substringBefore('#').trim()
            if (line.isEmpty()) return@forEach
            result[line.substringBefore('=').trim()] = line.substringAfter('=').trim()
        }
        return result
    }

    private fun detectCycle(graph: Map<String, Collection<String>>): List<String>? {
        val visiting = LinkedHashSet<String>()
        val visited = mutableSetOf<String>()
        val stack = mutableListOf<String>()

        fun dfs(node: String): List<String>? {
            if (node in visiting) {
                val start = stack.indexOf(node)
                return stack.subList(start, stack.size) + node
            }
            if (node in visited) return null
            visiting += node
            stack += node
            for (next in graph[node].orEmpty()) {
                val cycle = dfs(next)
                if (cycle != null) return cycle
            }
            stack.removeAt(stack.lastIndex)
            visiting -= node
            visited += node
            return null
        }

        for (node in graph.keys) {
            val cycle = dfs(node)
            if (cycle != null) return cycle
        }
        return null
    }

    private fun scanKotlinFiles(dir: File): List<File> {
        if (!dir.isDirectory) return emptyList()
        return dir.walkTopDown().filter { it.isFile && it.extension == "kt" }.toList()
    }

    private fun importsOf(file: File): List<String> {
        val regex = Regex("""^\s*import\s+([A-Za-z0-9_.*]+)""")
        return file.readLines(Charsets.UTF_8).mapNotNull { regex.find(it)?.groupValues?.get(1) }
    }
}
