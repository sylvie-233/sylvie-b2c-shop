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

// modules：业务功能模块，统一拆分为 <module>-api（契约）与 <module>-impl（实现）
include(":modules:system-api")
project(":modules:system-api").projectDir = file("modules/system/api")
include(":modules:system-impl")
project(":modules:system-impl").projectDir = file("modules/system/impl")
include(":modules:member-api")
project(":modules:member-api").projectDir = file("modules/member/api")
include(":modules:member-impl")
project(":modules:member-impl").projectDir = file("modules/member/impl")
include(":modules:product-api")
project(":modules:product-api").projectDir = file("modules/product/api")
include(":modules:product-impl")
project(":modules:product-impl").projectDir = file("modules/product/impl")
include(":modules:inventory-api")
project(":modules:inventory-api").projectDir = file("modules/inventory/api")
include(":modules:inventory-impl")
project(":modules:inventory-impl").projectDir = file("modules/inventory/impl")
include(":modules:cart-api")
project(":modules:cart-api").projectDir = file("modules/cart/api")
include(":modules:cart-impl")
project(":modules:cart-impl").projectDir = file("modules/cart/impl")
include(":modules:order-api")
project(":modules:order-api").projectDir = file("modules/order/api")
include(":modules:order-impl")
project(":modules:order-impl").projectDir = file("modules/order/impl")
include(":modules:payment-api")
project(":modules:payment-api").projectDir = file("modules/payment/api")
include(":modules:payment-impl")
project(":modules:payment-impl").projectDir = file("modules/payment/impl")
include(":modules:aftersale-api")
project(":modules:aftersale-api").projectDir = file("modules/aftersale/api")
include(":modules:aftersale-impl")
project(":modules:aftersale-impl").projectDir = file("modules/aftersale/impl")
include(":modules:marketing-api")
project(":modules:marketing-api").projectDir = file("modules/marketing/api")
include(":modules:marketing-impl")
project(":modules:marketing-impl").projectDir = file("modules/marketing/impl")
include(":modules:content-api")
project(":modules:content-api").projectDir = file("modules/content/api")
include(":modules:content-impl")
project(":modules:content-impl").projectDir = file("modules/content/impl")
include(":modules:report-api")
project(":modules:report-api").projectDir = file("modules/report/api")
include(":modules:report-impl")
project(":modules:report-impl").projectDir = file("modules/report/impl")
include(":modules:csc-api")
project(":modules:csc-api").projectDir = file("modules/csc/api")
include(":modules:csc-impl")
project(":modules:csc-impl").projectDir = file("modules/csc/impl")
