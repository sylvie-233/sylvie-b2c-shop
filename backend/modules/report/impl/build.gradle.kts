plugins { id("sylvie.feature-module") }

dependencies {
    implementation(project(":platform:common"))
    implementation(project(":platform:logger"))
    implementation(project(":platform:persistence"))
    implementation(project(":platform:security"))
    implementation(project(":platform:web"))
    implementation(libs.ktor.server.core)
    implementation(libs.ktor.server.content.negotiation)
    implementation(libs.ktor.serialization.kotlinx.json)
    implementation(libs.koin.core)
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.kotlinx.coroutines.core)
    implementation(libs.kotlin.logging)
    api(project(":modules:report-api"))
    implementation(project(":modules:product-api"))
    implementation(project(":modules:inventory-api"))
    implementation(project(":modules:order-api"))
    implementation(project(":modules:payment-api"))
    implementation(project(":modules:marketing-api"))
    testImplementation(libs.junit.jupiter)
    testRuntimeOnly(libs.junit.platform.launcher)
}
