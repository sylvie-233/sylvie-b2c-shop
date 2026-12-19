plugins { id("sylvie.kotlin-lib") }
dependencies {
    api(project(":platform:common"))
    api(project(":platform:logger"))
    api(project(":platform:security"))
    api(libs.ktor.server.core)
    api(libs.ktor.server.content.negotiation)
    api(libs.ktor.serialization.kotlinx.json)
    implementation(libs.ktor.server.status.pages)
    implementation(libs.ktor.server.call.logging)
    implementation(libs.ktor.server.cors)
    implementation(libs.ktor.server.compression)
    implementation(libs.ktor.server.default.headers)
    implementation(libs.ktor.server.call.id)
    implementation(libs.koin.core)
    implementation(libs.kotlin.logging)
    testImplementation(libs.junit.jupiter)
    testRuntimeOnly(libs.junit.platform.launcher)
}
