pluginManagement {
    includeBuild("build-logic")
    repositories {
        maven("https://maven.aliyun.com/repository/gradle-plugin")
        maven("https://maven.aliyun.com/repository/public")
        gradlePluginPortal()               // 兜底，镜像未同步时仍能取到
    }
}

dependencyResolutionManagement {
    // 统一在 settings 声明仓库，子模块禁止各自声明，避免源不一致
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        maven("https://maven.aliyun.com/repository/public")
        maven("https://maven.aliyun.com/repository/central")
        maven("https://mirrors.cloud.tencent.com/nexus/repository/maven-public/")
        mavenCentral()                     // 最后兜底
    }
}

rootProject.name = "sylvie-b2c-shop-backend"

include(":app")

// platform：技术底座，零业务语义
include(":platform:common")
include(":platform:logger")
include(":platform:persistence")
include(":platform:cache")
include(":platform:jobs")
include(":platform:mq")
include(":platform:storage")
include(":platform:security")
include(":platform:web")
include(":platform:support")

// modules：业务功能模块，一个模块 = 一个领域
include(":modules:system")
include(":modules:member")
include(":modules:product")
include(":modules:inventory")
include(":modules:cart")
include(":modules:order")
include(":modules:payment")
include(":modules:aftersale")
include(":modules:marketing")
include(":modules:content")
include(":modules:report")
include(":modules:csc")
