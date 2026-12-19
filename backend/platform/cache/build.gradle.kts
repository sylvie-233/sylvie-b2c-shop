plugins { id("sylvie.kotlin-lib") }
dependencies {
    api(project(":platform:common"))
    api(project(":platform:logger"))
    implementation(libs.lettuce)
    implementation(libs.redisson)
    testImplementation(libs.junit.jupiter)
    testRuntimeOnly(libs.junit.platform.launcher)
}
