import org.gradle.api.artifacts.ProjectDependency

plugins {
    base
}

allprojects {
    group = "com.sylvie.shop"
    version = "1.0.0-SNAPSHOT"
}

/**
 * 架构约束校验（对应《技术栈规划》2.3 / 2.5）：
 * 1. 读取 gradle/module-rules.txt 中声明的模块依赖白名单，校验 Gradle project 依赖；
 * 2. 扫描 modules 目录源码 import，禁止业务模块直接依赖其他模块的 domain/application/infrastructure/web；
 * 3. platform 各模块禁止依赖任何业务模块或 app。
 */
tasks.register("verifyModuleDependencies") {
    group = "verification"
    description = "校验 Gradle 模块依赖白名单与跨模块 import 边界"

    doLast {
        val rulesFile = layout.projectDirectory.file("gradle/module-rules.txt").asFile
        val rules = rulesFile.readLines()
            .map { it.trim() }
            .filter { it.isNotEmpty() && !it.startsWith("#") }
            .associate { line ->
                val (k, v) = line.split("=", limit = 2)
                k.trim() to v.split(",").map { it.trim() }.filter { it.isNotEmpty() }.toSet()
            }

        val problems = mutableListOf<String>()
        val platformModules = setOf("common", "logger", "persistence", "cache", "jobs", "mq", "storage", "security", "web", "support")

        // 1) Gradle project 依赖检查
        subprojects.forEach { sub ->
            val pathParts = sub.path.split(":").filter { it.isNotEmpty() }
            val deps = sub.configurations
                .flatMap { cfg ->
                    runCatching {
                        cfg.dependencies.filterIsInstance<ProjectDependency>().map { dep ->
                            val target = rootProject.project(dep.path)
                            target.path
                        }
                    }.getOrDefault(emptyList())
                }
                .distinct()

            when {
                pathParts.firstOrNull() == "platform" -> {
                    val self = pathParts.getOrNull(1) ?: ""
                    val allowedPlatform = rules["platform:$self"]?.toSet() ?: emptySet()
                    deps.forEach { dep ->
                        val parts = dep.split(":").filter { it.isNotEmpty() }
                        if (parts.firstOrNull() == "modules" || parts.firstOrNull() == "app") {
                            problems += "platform/${self} 禁止依赖业务模块或 app: $dep"
                        } else if (parts.firstOrNull() == "platform") {
                            val target = parts.getOrNull(1) ?: ""
                            if (target != self && target !in allowedPlatform) {
                                problems += "platform/${self} 未授权依赖 platform/$target（白名单: $allowedPlatform）"
                            }
                        }
                    }
                }
                pathParts.firstOrNull() == "modules" -> {
                    val self = pathParts.getOrNull(1) ?: ""
                    val allowedModules = rules[self]?.toSet() ?: emptySet()
                    deps.forEach { dep ->
                        val parts = dep.split(":").filter { it.isNotEmpty() }
                        if (parts.firstOrNull() == "modules") {
                            val target = parts.getOrNull(1) ?: ""
                            if (target != self && target !in allowedModules) {
                                problems += "modules/${self} 未授权依赖 modules/$target（白名单: $allowedModules）"
                            }
                        } else if (parts.firstOrNull() == "app") {
                            problems += "modules/${self} 禁止依赖 app"
                        }
                    }
                }
            }
        }

        // 2) 源码 import 边界检查
        val modulesDir = layout.projectDirectory.dir("modules").asFile
        val importRegex = Regex("""^\s*import\s+(?:static\s+)?com\.sylvie\.shop\.([a-zA-Z0-9_]+)(?:\.([a-zA-Z0-9_]+))?""")
        modulesDir.listFiles()?.filter { it.isDirectory }?.forEach { modDir ->
            val self = modDir.name
            val allowed = rules[self] ?: emptySet()
            modDir.walkTopDown()
                .filter { it.isFile && (it.extension == "kt" || it.extension == "kts") }
                .forEach { file ->
                    file.readLines().forEachIndexed { idx, line ->
                        val match = importRegex.find(line) ?: return@forEachIndexed
                        val rootPkg = match.groupValues[1]
                        val subPkg = match.groupValues[2]
                        if (rootPkg == "platform" || rootPkg == "app" || rootPkg == self) return@forEachIndexed
                        if (rootPkg !in allowed) {
                            problems += "${file.relativeTo(rootProject.projectDir)}:${idx + 1} 未授权跨模块 import com.sylvie.shop.$rootPkg（$self 白名单: $allowed）"
                        } else if (subPkg.isNotEmpty() && subPkg != "api") {
                            problems += "${file.relativeTo(rootProject.projectDir)}:${idx + 1} 只允许依赖 $rootPkg.api，禁止 import $rootPkg.$subPkg"
                        }
                    }
                }
        }

        // 3) platform 源码禁止依赖业务模块包
        layout.projectDirectory.dir("platform").asFile.listFiles()?.filter { it.isDirectory }?.forEach { platDir ->
            val self = platDir.name
            platDir.walkTopDown()
                .filter { it.isFile && it.extension == "kt" }
                .forEach { file ->
                    file.readLines().forEachIndexed { idx, line ->
                        val match = importRegex.find(line) ?: return@forEachIndexed
                        val rootPkg = match.groupValues[1]
                        if (rootPkg != "platform" && rootPkg != "app") {
                            val isBusiness = rootPkg in setOf("system", "member", "product", "inventory", "cart", "order", "payment", "aftersale", "marketing", "content", "report")
                            if (isBusiness) {
                                problems += "${file.relativeTo(rootProject.projectDir)}:${idx + 1} platform/$self 禁止 import 业务模块 com.sylvie.shop.$rootPkg"
                            }
                        }
                    }
                }
        }

        if (problems.isNotEmpty()) {
            throw GradleException("模块依赖约束校验失败：\n" + problems.joinToString("\n") { " - $it" })
        }
        logger.lifecycle("verifyModuleDependencies: OK（白名单 ${rules.size} 条）")
    }
}

gradle.projectsEvaluated {
    subprojects {
        tasks.matching { it.name == "check" }.configureEach {
            dependsOn(rootProject.tasks.named("verifyModuleDependencies"))
        }
    }
}

