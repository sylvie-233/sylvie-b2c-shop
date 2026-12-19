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
    implementation(project(":platform:cache"))
    implementation(project(":platform:jobs"))
    api(project(":modules:marketing-api"))
    implementation(project(":modules:product-api"))
    implementation(project(":modules:member-api"))
    testImplementation(libs.junit.jupiter)
    testRuntimeOnly(libs.junit.platform.launcher)
}
