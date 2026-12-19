import org.gradle.api.artifacts.ProjectDependency
import java.io.File

plugins {
    base
}

allprojects {
    group = "com.sylvie.shop"
    version = "1.0.0-SNAPSHOT"
}

/**
 * 后端模块拆分规范 v1 校验（ADR-009）：
 * 1. 所有业务模块统一为 :modules:<name>-api（契约） + :modules:<name>-impl（实现）；
 * 2. 白名单与真实 Gradle 依赖一致，且均为 api 子模块依赖，禁止跨模块 impl 依赖与反向依赖 app；
 * 3. 业务模块 import 只能落在对方 api 包；api 子模块只放纯契约，禁止实现/框架依赖；
 * 4. 白名单/实际依赖图均无环；leaf / sink 角色约束；
 * 5. port-rules.txt 登记的 consumer-side SPI 与 platform SPI 声明/实现/绑定齐全；
 * 6. 生产装配中跨模块 *Port 禁止 getOrNull 静默降级。
 */
tasks.register("verifyModuleDependencies") {
    group = "verification"
    description = "校验 api/impl 模块拆分规范、依赖白名单、端口归属与无环约束"

    doLast {
        val rootDir = layout.projectDirectory.asFile
        val modulesDir = File(rootDir, "modules")
        val platformDir = File(rootDir, "platform")
        val problems = mutableListOf<String>()
        fun problem(msg: String) { problems += msg }

        fun parseMap(file: File): Map<String, Set<String>> {
            if (!file.exists()) return emptyMap()
            return file.readLines()
                .map { it.trim() }
                .filter { it.isNotEmpty() && !it.startsWith("#") && it.contains("=") }
                .associate { line ->
                    val (k, v) = line.split("=", limit = 2)
                    k.trim() to v.split(",").map { it.trim() }.filter { it.isNotEmpty() }.toSet()
                }
        }

        fun walkKt(base: File): List<File> {
            if (!base.exists()) return emptyList()
            return base.walkTopDown()
                .onEnter { it.name != "build" && it.name != ".gradle" && it.name != "node_modules" }
                .filter { it.isFile && it.extension == "kt" }
                .toList()
        }

        fun findCycles(graph: Map<String, Set<String>>): List<List<String>> {
            val cycles = mutableListOf<List<String>>()
            val state = mutableMapOf<String, Int>()
            val stack = mutableListOf<String>()
            fun dfs(node: String) {
                state[node] = 1
                stack.add(node)
                for (nxt in graph[node].orEmpty()) {
                    if (state[nxt] == 1) {
                        val idx = stack.indexOf(nxt)
                        cycles.add(stack.subList(idx, stack.size).toList() + nxt)
                    } else if (state[nxt] == null) {
                        dfs(nxt)
                    }
                }
                stack.removeAt(stack.size - 1)
                state[node] = 2
            }
            graph.keys.forEach { if (state[it] == null) dfs(it) }
            return cycles
        }

        fun validateRuleDuplicates(file: File, label: String) {
            if (!file.exists()) return
            val keys = file.readLines().map { it.trim() }
                .filter { it.isNotEmpty() && !it.startsWith("#") && it.contains("=") }
                .map { it.substringBefore("=").trim() }
            val dup = keys.groupBy { it }.filter { it.value.size > 1 }.keys
            dup.forEach { problem("$label 存在重复规则键: $it") }
        }
        validateRuleDuplicates(File(rootDir, "gradle/module-rules.txt"), "module-rules.txt")
        validateRuleDuplicates(File(rootDir, "gradle/port-rules.txt"), "port-rules.txt")
        validateRuleDuplicates(File(rootDir, "gradle/module-roles.txt"), "module-roles.txt")

        val allRules = parseMap(File(rootDir, "gradle/module-rules.txt"))
        val platformRules = allRules.filterKeys { it.startsWith("platform:") }
        val businessRules = allRules.filterKeys { !it.startsWith("platform:") }
        val roles = parseMap(File(rootDir, "gradle/module-roles.txt"))
        val leafModules = roles["leaf"].orEmpty()
        val sinkModules = roles["sink"].orEmpty()

        val businessModules = modulesDir.listFiles()
            ?.filter { it.isDirectory }
            ?.map { it.name }
            ?.toSet()
            ?: emptySet()
        val platformModules = platformDir.listFiles()
            ?.filter { it.isDirectory }
            ?.map { it.name }
            ?.toSet()
            ?: emptySet()

        // settings 与目录/项目映射闭环
        val settingsText = File(rootDir, "settings.gradle.kts").readText()
        businessModules.forEach { m ->
            if (Regex("""include\(":modules:$m"\)""").containsMatchIn(settingsText)) {
                problem("settings.gradle.kts 仍包含旧单模块坐标 :modules:$m，应改为 :modules:$m-api / :modules:$m-impl")
            }
            listOf("api" to "api", "impl" to "impl").forEach { (kind, dir) ->
                val coord = ":modules:$m-$kind"
                if (!settingsText.contains("include(\"$coord\")")) {
                    problem("settings.gradle.kts 缺少 include(\"$coord\")")
                }
                val mapping = "project(\"$coord\").projectDir = file(\"modules/$m/$dir\")"
                if (!settingsText.contains(mapping)) {
                    problem("settings.gradle.kts 缺少目录映射: $mapping")
                }
            }
        }

        // 0) 规则键与目录闭环
        businessRules.keys.forEach { if (it !in businessModules) problem("module-rules.txt 存在未知业务模块规则: $it") }
        businessModules.forEach { if (it !in businessRules.keys) problem("module-rules.txt 缺少业务模块规则: $it") }
        platformRules.keys.forEach {
            val name = it.removePrefix("platform:")
            if (name !in platformModules) problem("module-rules.txt 存在未知 platform 规则: $it")
        }
        platformModules.forEach { if ("platform:$it" !in platformRules.keys) problem("module-rules.txt 缺少 platform 规则: platform:$it") }

        // 1) 每个业务模块必须只有 api / impl 两个子项目
        businessModules.forEach { m ->
            val mdir = File(modulesDir, m)
            val children = mdir.listFiles()?.filter { it.isDirectory }?.map { it.name }?.toSet().orEmpty()
            val expected = setOf("api", "impl")
            val extra = children - expected - setOf("build")
            if (extra.isNotEmpty()) problem("modules/$m 存在未拆分的目录/文件: $extra（规范要求只保留 api/ 与 impl/）")
            expected.forEach { kind ->
                if (!File(mdir, "$kind/build.gradle.kts").exists()) problem("modules/$m 缺少 $kind 子项目（build.gradle.kts）")
            }
        }

        // 2) 角色约束
        leafModules.forEach { m ->
            if (m !in businessModules) problem("module-roles.txt leaf 含未知模块: $m")
            if (businessRules[m]?.isNotEmpty() == true) {
                problem("leaf 模块 $m 不允许依赖任何业务模块，当前白名单: ${businessRules[m]}")
            }
        }
        sinkModules.forEach { sink ->
            if (sink !in businessModules) problem("module-roles.txt sink 含未知模块: $sink")
            businessRules.forEach { (m, deps) ->
                if (sink in deps) problem("sink 模块 $sink 禁止被业务模块 $m 依赖")
            }
        }

        // 3) 白名单环检测
        findCycles(businessRules).forEach { cycle ->
            problem("module-rules.txt 业务依赖白名单存在环: ${cycle.joinToString(" -> ")}")
        }
        val platformGraph = platformRules.mapKeys { it.key.removePrefix("platform:") }
        findCycles(platformGraph).forEach { cycle ->
            problem("module-rules.txt platform 依赖白名单存在环: ${cycle.joinToString(" -> ")}")
        }

        // 4) Gradle 实际 project 依赖检查
        val actualBusinessGraph = mutableMapOf<String, MutableSet<String>>()
        businessModules.forEach { actualBusinessGraph[it] = mutableSetOf() }

        subprojects.forEach { sub ->
            val path = sub.path
            val parts = path.split(":").filter { it.isNotEmpty() }
            val depsWithConfigs = mutableMapOf<String, MutableSet<String>>()
            sub.configurations.forEach { cfg ->
                runCatching {
                    cfg.dependencies.filterIsInstance<ProjectDependency>().forEach { dep ->
                        val targetPath = runCatching { rootProject.project(dep.path).path }.getOrDefault(dep.path)
                        depsWithConfigs.getOrPut(targetPath) { mutableSetOf() }.add(cfg.name)
                    }
                }
            }
            val deps = depsWithConfigs.keys.toList()

            when (parts.firstOrNull()) {
                "platform" -> {
                    val self = parts.getOrNull(1) ?: ""
                    val allowedPlatform = platformRules["platform:$self"].orEmpty()
                    deps.forEach { dep ->
                        val dp = dep.split(":").filter { it.isNotEmpty() }
                        if (dp.firstOrNull() == "modules" || dp.firstOrNull() == "app") {
                            problem("platform/$self 禁止依赖业务模块或 app: $dep")
                        } else if (dp.firstOrNull() == "platform") {
                            val target = dp.getOrNull(1) ?: ""
                            if (target != self && target !in allowedPlatform) {
                                problem("platform/$self 未授权依赖 platform/$target（白名单: $allowedPlatform）")
                            }
                        }
                    }
                }
                "modules" -> {
                    if (parts.size < 2) {
                        // 容器项目 :modules
                    } else if (parts.size != 2) {
                        problem("未按规范命名的模块子项目: $path")
                    } else {
                        val full = parts[1]
                        val kind = when {
                            full.endsWith("-api") -> "api"
                            full.endsWith("-impl") -> "impl"
                            else -> ""
                        }
                        val m = if (kind.isEmpty()) "" else full.removeSuffix("-$kind")
                        if (kind.isEmpty() || m !in businessModules) {
                            problem("未按规范命名的模块子项目: $path（应为 :modules:<module>-api 或 -impl）")
                        } else {
                            val allowed = businessRules[m].orEmpty()
                            deps.forEach { dep ->
                                val dp = dep.split(":").filter { it.isNotEmpty() }
                                val configs = depsWithConfigs[dep].orEmpty()
                                when (dp.firstOrNull()) {
                                    "app" -> problem("$path 禁止依赖 app: $dep")
                                    "platform" -> {
                                        val target = dp.getOrNull(1) ?: ""
                                        if (dp.size != 2 || target !in platformModules) problem("$path 依赖未知 platform 模块: $dep")
                                        if (kind == "api" && target != "common") {
                                            problem("$path（api 契约模块）只允许依赖 platform:common，禁止: $dep")
                                        }
                                        if (kind == "api" && "api" !in configs) {
                                            problem("$path（api 契约模块）依赖必须使用 api(...) 配置: $dep（当前: $configs）")
                                        }
                                    }
                                    "modules" -> {
                                        if (dp.size != 2 || !dp[1].endsWith("-api")) {
                                            problem("$path 只允许依赖对方 api 子项目，禁止: $dep")
                                            return@forEach
                                        }
                                        val targetM = dp[1].removeSuffix("-api")
                                        if (kind == "api" && "api" !in configs) {
                                            problem("$path（api 契约模块）跨模块依赖必须使用 api(project(...)): $dep（当前: $configs）")
                                        }
                                        if (targetM == m) {
                                            if (kind != "impl") problem("$path 不得依赖自身: $dep")
                                            if (kind == "impl" && "api" !in configs) {
                                                problem("$path 依赖自身契约必须使用 api(project(\":modules:$m-api\")): $dep（当前: $configs）")
                                            }
                                        } else {
                                            if (targetM !in businessModules) problem("$path 依赖未知业务模块: $dep")
                                            if (targetM !in allowed) {
                                                problem("modules/$m 未授权依赖 modules/$targetM（白名单: $allowed）")
                                            }
                                            if (targetM in businessModules) {
                                                actualBusinessGraph[m]?.add(targetM)
                                            }
                                        }
                                    }
                                    else -> problem("$path 存在未识别的 project 依赖: $dep")
                                }
                            }
                        }
                    }
                }
                "app" -> { /* 组合根允许依赖所有 impl / api / platform */ }
                else -> { /* root 或其它 */ }
            }
        }
        findCycles(actualBusinessGraph.mapValues { it.value.toSet() }).forEach { cycle ->
            problem("Gradle 实际业务依赖存在环: ${cycle.joinToString(" -> ")}")
        }

        // 5) 源码 import / API 纯度 / platform 反向依赖检查
        val importRegex = Regex("""^\s*import\s+(?:static\s+)?com\.sylvie\.shop\.([a-zA-Z0-9_]+)(?:\.([a-zA-Z0-9_]+))?""")
        val forbiddenApiPrefixes = listOf(
            "io.ktor.", "org.jetbrains.exposed.", "com.zaxxer.",
            "org.springframework.", "java.sql.", "javax.sql.",
            "com.sylvie.shop.platform.logger.", "com.sylvie.shop.platform.persistence.",
            "com.sylvie.shop.platform.cache.", "com.sylvie.shop.platform.security.",
            "com.sylvie.shop.platform.web.", "com.sylvie.shop.platform.jobs.",
            "com.sylvie.shop.platform.mq.", "com.sylvie.shop.platform.storage.",
            "com.sylvie.shop.platform.support.",
        )
        businessModules.forEach { m ->
            val allowed = businessRules[m].orEmpty()
            listOf("api", "impl").forEach { kind ->
                val srcRoot = File(modulesDir, "$m/$kind/src")
                walkKt(srcRoot).forEach { file ->
                    val rel = file.relativeTo(rootDir).path
                    val lines = file.readLines()
                    lines.forEachIndexed { idx, line ->
                        val match = importRegex.find(line)
                        if (match != null) {
                            val rootPkg = match.groupValues[1]
                            val subPkg = match.groupValues[2]
                            when {
                                rootPkg == "app" -> problem("$rel:${idx + 1} 业务模块禁止依赖 app: $rootPkg")
                                rootPkg == "platform" -> {
                                    if (kind == "api" && subPkg != "common") {
                                        problem("$rel:${idx + 1} api 契约模块只允许 import platform.common，禁止 platform.$subPkg")
                                    }
                                }
                                rootPkg == m -> {
                                    if (kind == "api" && subPkg.isNotEmpty() && subPkg != "api") {
                                        problem("$rel:${idx + 1} api 契约模块禁止 import 自身实现包 $m.$subPkg")
                                    }
                                }
                                rootPkg in businessModules -> {
                                    if (rootPkg !in allowed) {
                                        problem("$rel:${idx + 1} 未授权跨模块 import $rootPkg（$m 白名单: $allowed）")
                                    } else if (subPkg != "api") {
                                        problem("$rel:${idx + 1} 只允许依赖 $rootPkg.api，禁止 import $rootPkg.$subPkg")
                                    }
                                }
                                else -> problem("$rel:${idx + 1} 无法识别的跨模块 import: $rootPkg")
                            }
                        }
                        if (kind == "api") {
                            val trimmed = line.trim()
                            if (trimmed.startsWith("import ")) {
                                forbiddenApiPrefixes.forEach { prefix ->
                                    if (trimmed.contains("import $prefix")) {
                                        problem("$rel:${idx + 1} api 契约模块禁止依赖实现框架: $prefix")
                                    }
                                }
                            }
                            if (!trimmed.startsWith("//") && !trimmed.startsWith("*")) {
                                val implImport = Regex("""com\.sylvie\.shop\.$m\.(application|infrastructure|web|domain)\.""")
                                if (implImport.containsMatchIn(line)) {
                                    problem("$rel:${idx + 1} api 契约模块禁止引用自身实现包")
                                }
                            }
                        }
                    }
                    if (kind == "api") {
                        val text = lines.joinToString("\n")
                        val implDecl = Regex("""\b(class|object)\s+\w*Impl\b""")
                        if (implDecl.containsMatchIn(text)) {
                            problem("$rel api 契约模块禁止定义 *Impl 实现类（应移至 impl 子模块）")
                        }
                    }
                    // 去除注释后扫描全限定名跨模块引用（防止不使用 import 绕过边界）
                    val codeNoComments = lines.joinToString("\n")
                        .replace(Regex("""(?s)/\*.*?\*/"""), "")
                        .replace(Regex("""(?m)//.*$"""), "")
                    Regex("""\bcom\.sylvie\.shop\.([a-z]+)\.([a-z]+)""").findAll(codeNoComments).forEach { qm ->
                        val qRoot = qm.groupValues[1]
                        val qSub = qm.groupValues[2]
                        when {
                            qRoot == "app" -> problem("$rel 业务模块源码禁止引用 app 包")
                            qRoot == "platform" -> if (kind == "api" && qSub != "common") {
                                problem("$rel api 契约模块只允许引用 platform.common，禁止 platform.$qSub")
                            }
                            qRoot == m -> if (kind == "api" && qSub in setOf("application", "infrastructure", "web", "domain")) {
                                problem("$rel api 契约模块禁止引用自身实现包 $m.$qSub")
                            }
                            qRoot in businessModules -> {
                                if (qRoot !in allowed) problem("$rel 源码未授权引用跨模块全限定名 $qRoot（白名单: $allowed）")
                                else if (qSub != "api") problem("$rel 源码只允许引用跨模块 api 包，禁止 $qRoot.$qSub")
                            }
                        }
                    }
                    // Kotlin 源码 package 必须与代码根目录相对路径一致（防止迁移产生 application/application 嵌套）
                    val codeRoot = File(modulesDir, "$m/$kind/src/main/kotlin")
                    val expectedPkg = file.relativeTo(codeRoot).path
                        .replace('\\', '/')
                        .substringBeforeLast('/')
                        .replace('/', '.')
                    val actualPkg = lines.firstOrNull { it.trim().startsWith("package ") }
                        ?.trim()
                        ?.removePrefix("package ")
                        ?.substringBefore(" ")
                        ?.trim()
                    if (actualPkg != expectedPkg) {
                        problem("$rel:${1} package 声明 $actualPkg 与目录路径不一致（期望 $expectedPkg）")
                    }
                }
            }
        }

        // platform 反向依赖业务模块
        walkKt(File(rootDir, "platform")).forEach { file ->
            val rel = file.relativeTo(rootDir).path
            file.readLines().forEachIndexed { idx, line ->
                val match = importRegex.find(line) ?: return@forEachIndexed
                val rootPkg = match.groupValues[1]
                if (rootPkg in businessModules || rootPkg == "app") {
                    problem("$rel:${idx + 1} platform 禁止 import 业务模块或 app: $rootPkg")
                }
            }
        }

        // 6) 端口归属登记表校验
        val portFile = File(rootDir, "gradle/port-rules.txt")
        var registeredPorts: List<String> = emptyList()
        if (!portFile.exists()) {
            problem("缺少 gradle/port-rules.txt 端口登记表")
        } else {
            val entries = portFile.readLines()
                .map { it.trim() }
                .filter { it.isNotEmpty() && !it.startsWith("#") }
            registeredPorts = entries.map { it.split("=", limit = 2)[0].trim() }
            entries.forEach { line ->
                val eq = line.split("=", limit = 2)
                if (eq.size != 2) { problem("port-rules.txt 格式错误: $line"); return@forEach }
                val fqn = eq[0].trim()
                val rhs = eq[1].split("|")
                if (rhs.size != 2) { problem("port-rules.txt 缺少 kind: $line"); return@forEach }
                val implModule = rhs[0].trim()
                val kind = rhs[1].trim()
                val name = fqn.substringAfterLast('.')
                val segs = fqn.split(".")
                val isPlatform = segs.size > 4 && segs.getOrNull(3) == "platform"
                val declaringModule = if (isPlatform) null else segs.getOrNull(3)
                val declaringPlatform = if (isPlatform) segs.getOrNull(4) else null

                val interfaceRoot: File = when {
                    isPlatform -> File(platformDir, "${declaringPlatform}/src/main/kotlin")
                    declaringModule != null -> File(modulesDir, "$declaringModule/api/src/main/kotlin")
                    else -> File(rootDir, ".")
                }
                val interfaceFound = walkKt(interfaceRoot).any { file ->
                    Regex("""\binterface\s+$name\b""").containsMatchIn(file.readText())
                }
                if (!interfaceFound) {
                    problem("端口 $name 未在声明模块源码中找到接口定义: $fqn")
                }

                val implRoot = if (implModule == "app") File(rootDir, "app/src") else File(modulesDir, "$implModule/impl/src")
                if (!implRoot.exists()) {
                    problem("端口 $name 的实现模块不存在: $implModule")
                } else {
                    val implFiles = walkKt(implRoot)
                    val classImplFound = implFiles.any { file ->
                        Regex(""":\s*[^{}\n]*\b$name\b""").containsMatchIn(file.readText())
                    }
                    if (!classImplFound) {
                        problem("端口 $name 的实现类未在模块 $implModule 中找到（需以 `: $name` 声明实现）")
                    }
                    val bindingFound = implFiles.any { file ->
                        Regex("""single\s*<\s*(?:[A-Za-z0-9_.]+\.)?$name\s*>""").containsMatchIn(file.readText())
                    }
                    if (!bindingFound) {
                        problem("端口 $name 缺少生产 Koin 绑定（single<...$name>）: $implModule")
                    }
                }

                when (kind) {
                    "consumer" -> {
                        if (declaringModule == null) {
                            problem("consumer 端口必须声明在模块 api 包: $fqn")
                        } else {
                            if (!fqn.startsWith("com.sylvie.shop.$declaringModule.api.spi.")) {
                                problem("consumer 端口必须位于 com.sylvie.shop.$declaringModule.api.spi 包: $fqn")
                            }
                            if (declaringModule == implModule) {
                                problem("consumer 端口 ${declaringModule} 不得登记为自身实现")
                            }
                            if (businessRules[declaringModule]?.contains(implModule) == true) {
                                problem("consumer 端口 $name 的声明方 $declaringModule 白名单不得包含实现方 $implModule（避免编译期反向依赖）")
                            }
                        }
                    }
                    "platform" -> {
                        if (!isPlatform) problem("platform SPI 必须声明在 platform/* 包: $fqn")
                        if (implModule !in businessModules) problem("platform SPI $name 的实现方应为业务模块: $implModule")
                    }
                    else -> problem("端口 $name 的 kind 不合法: $kind（仅允许 consumer/platform）")
                }
            }
        }

        // api.spi 下所有接口必须登记为 consumer 端口（反向完整性）
        val registeredSet = registeredPorts.toSet()
        businessModules.forEach { m ->
            val spiRoot = File(modulesDir, "$m/api/src/main/kotlin/com/sylvie/shop/$m/api/spi")
            walkKt(spiRoot).forEach { file ->
                Regex("""\binterface\s+(\w+)""").findAll(file.readText()).forEach { match ->
                    val fqn = "com.sylvie.shop.$m.api.spi.${match.groupValues[1]}"
                    if (fqn !in registeredSet) {
                        problem("api.spi 接口 $fqn 未登记到 gradle/port-rules.txt")
                    }
                }
            }
        }

        // 生产装配 fail-fast：跨模块 *Port 与业务 API 禁止 getOrNull；Koin 装配文件中只允许显式白名单的可选平台能力
        val optionalPlatformBindings = setOf("CacheClient", "LockExecutor")
        val prodRoots = listOf(File(rootDir, "modules"), File(rootDir, "app/src"))
        prodRoots.forEach { base ->
            walkKt(base).forEach { file ->
                val rel = file.relativeTo(rootDir).path
                val lines = file.readLines()
                val isKoinFile = file.name.endsWith("KoinModule.kt") || rel.endsWith("Application.kt")
                lines.forEachIndexed { idx, line ->
                    val portMatch = Regex("""getOrNull\s*<\s*(?:[A-Za-z0-9_.]+\.)?(\w+Port)\s*>""").find(line)
                    if (portMatch != null) {
                        problem("$rel:${idx + 1} 禁止对跨模块端口 ${portMatch.groupValues[1]} 使用 getOrNull 静默降级（全量装配应 fail-fast，测试用显式 fake）")
                    }
                    if (isKoinFile) {
                        if (Regex("""getOrNull\s*\(\s*\)""").containsMatchIn(line)) {
                            problem("$rel:${idx + 1} 禁止使用无类型 getOrNull() 静默降级（必须显式类型，跨模块依赖一律 fail-fast）")
                        }
                        val match = Regex("""getOrNull\s*<\s*(?:[A-Za-z0-9_.]+\.)?(\w+)\s*>""").find(line)
                        if (match != null && match.groupValues[1] !in optionalPlatformBindings && !match.groupValues[1].endsWith("Port")) {
                            problem("$rel:${idx + 1} Koin 装配中禁止对 ${match.groupValues[1]} 使用 getOrNull（仅允许可选平台能力: $optionalPlatformBindings）")
                        }
                    }
                }
            }
        }

        if (problems.isNotEmpty()) {
            throw GradleException("模块依赖规范校验失败（共 ${problems.size} 项）：\n" + problems.joinToString("\n") { " - $it" })
        }
        logger.lifecycle(
            "verifyModuleDependencies: OK（业务模块 ${businessModules.size} 个，api/impl 子项目 ${businessModules.size * 2} 个，白名单 ${allRules.size} 条，登记端口 ${registeredPorts.size} 个）"
        )
    }
}

gradle.projectsEvaluated {
    subprojects {
        tasks.matching { it.name == "check" }.configureEach {
            dependsOn(rootProject.tasks.named("verifyModuleDependencies"))
        }
    }
}

