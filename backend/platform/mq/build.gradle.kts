plugins { id("sylvie.kotlin-lib") }
dependencies {
    api(project(":platform:common"))
    api(project(":platform:logger"))
    api(project(":platform:persistence"))
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.kotlin.logging)
    testImplementation(libs.junit.jupiter)
    testRuntimeOnly(libs.junit.platform.launcher)
}
