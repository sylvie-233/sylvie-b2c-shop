plugins { id("sylvie.kotlin-lib") }
dependencies {
    api(project(":platform:common"))
    api(libs.logback.classic)
    api(libs.kotlin.logging)
}
