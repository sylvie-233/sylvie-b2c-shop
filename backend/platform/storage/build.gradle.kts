plugins { id("sylvie.kotlin-lib") }
dependencies {
    api(project(":platform:common"))
    api(project(":platform:logger"))
    implementation(libs.aws.s3)
    testImplementation(libs.junit.jupiter)
    testRuntimeOnly(libs.junit.platform.launcher)
}
