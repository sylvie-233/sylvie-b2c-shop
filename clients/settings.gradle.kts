pluginManagement {
    repositories {
        // 国内镜像优先；官方源兜底。顺序即优先级。
        maven("https://maven.aliyun.com/repository/google")
        maven("https://maven.aliyun.com/repository/gradle-plugin")
        maven("https://maven.aliyun.com/repository/public")
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    // 仓库只在 settings 统一声明，子模块禁止自建仓库，避免镜像策略漂移
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        maven("https://maven.aliyun.com/repository/google")
        maven("https://maven.aliyun.com/repository/public")
        maven("https://maven.aliyun.com/repository/central")
        maven("https://mirrors.cloud.tencent.com/nexus/repository/maven-public/")
        maven("https://repo.huaweicloud.com/repository/maven/")
        google()          // 兜底
        mavenCentral()    // 兜底
    }
}

rootProject.name = "sylvie-b2c-shop-clients"

includeBuild("build-logic")

// platform：技术底座，零业务语义，不允许依赖 modules / apps
include(":platform:core")
include(":platform:contract")
include(":platform:runtime")
include(":platform:storage")
include(":platform:session")
include(":platform:network")
include(":platform:navigation")
include(":platform:ui")

// modules：业务功能模块，统一拆分为 api（跨模块契约）与 impl（数据/领域/UI 实现）
val businessModules = listOf("account", "catalog", "cart", "checkout", "order", "marketing", "content")
businessModules.forEach { module ->
    include(":modules:$module-api")
    project(":modules:$module-api").projectDir = file("modules/$module/api")
    include(":modules:$module-impl")
    project(":modules:$module-impl").projectDir = file("modules/$module/impl")
}

// apps：组合根与平台应用壳（shell 为双端共享的装配与根 UI；android / desktop 为薄壳）
include(":apps:shell")
project(":apps:shell").projectDir = file("apps/shell")
include(":apps:android")
project(":apps:android").projectDir = file("apps/android")
include(":apps:desktop")
project(":apps:desktop").projectDir = file("apps/desktop")
