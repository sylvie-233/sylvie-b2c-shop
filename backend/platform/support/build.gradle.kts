plugins { id("sylvie.kotlin-lib") }
dependencies {
    api(project(":platform:common"))
    api(project(":platform:logger"))
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.kotlinx.coroutines.core)
    implementation(libs.kotlin.logging)
    testImplementation(libs.junit.jupiter)
    testRuntimeOnly(libs.junit.platform.launcher)
}
