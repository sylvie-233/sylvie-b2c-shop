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
    implementation(project(":modules:system"))
    implementation(project(":modules:member"))
    implementation(project(":modules:product"))
    implementation(project(":modules:inventory"))
    implementation(project(":modules:cart"))
    implementation(project(":modules:order"))
    implementation(project(":modules:payment"))
    implementation(project(":modules:aftersale"))
    implementation(project(":modules:marketing"))
    implementation(project(":modules:content"))
    implementation(project(":modules:report"))
    implementation(project(":modules:csc"))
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
