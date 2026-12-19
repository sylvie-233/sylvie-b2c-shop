plugins { id("sylvie.ktor-app") }

application {
    mainClass.set("com.sylvie.shop.app.ApplicationKt")
}

dependencies {
    implementation(project(":platform:common"))
    implementation(project(":platform:logger"))
    implementation(project(":platform:persistence"))
    implementation(project(":platform:cache"))
    implementation(project(":platform:jobs"))
    implementation(project(":platform:mq"))
    implementation(project(":platform:storage"))
    implementation(project(":platform:security"))
    implementation(project(":platform:web"))
    implementation(project(":platform:support"))
    implementation(project(":modules:system-impl"))
    implementation(project(":modules:member-impl"))
    implementation(project(":modules:product-impl"))
    implementation(project(":modules:inventory-impl"))
    implementation(project(":modules:cart-impl"))
    implementation(project(":modules:order-impl"))
    implementation(project(":modules:payment-impl"))
    implementation(project(":modules:aftersale-impl"))
    implementation(project(":modules:marketing-impl"))
    implementation(project(":modules:content-impl"))
    implementation(project(":modules:report-impl"))
    implementation(project(":modules:csc-impl"))
    implementation(libs.ktor.server.core)
    implementation(libs.ktor.server.netty)
    implementation(libs.ktor.server.content.negotiation)
    implementation(libs.ktor.serialization.kotlinx.json)
    implementation(libs.koin.core)
    implementation(libs.logback.classic)
    implementation(libs.hikari)
    testImplementation(libs.junit.jupiter)
    testImplementation(libs.ktor.server.test.host)
    testImplementation(libs.ktor.client.content.negotiation)
    testImplementation(libs.testcontainers.junit)
    testImplementation(libs.testcontainers.mysql)
    testRuntimeOnly(libs.junit.platform.launcher)
}

tasks.processResources {
    // Flyway 脚本统一维护在 backend/db/migration，打包时复制到 classpath:db/migration
    from("../db/migration") {
        into("db/migration")
    }
}
