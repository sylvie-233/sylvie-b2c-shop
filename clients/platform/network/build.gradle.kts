plugins {
    id("sylvie.kmp-library")
}

val libs = extensions.getByType<org.gradle.api.artifacts.VersionCatalogsExtension>().named("libs")

kotlin {
    sourceSets {
        val commonMain by getting {
            dependencies {
                api(project(":platform:core"))
                api(project(":platform:contract"))
                api(project(":platform:session"))
                implementation(project(":platform:storage"))
                implementation(project(":platform:runtime"))
                implementation(libs.findLibrary("ktor-client-core").get())
                implementation(libs.findLibrary("ktor-client-content-negotiation").get())
                implementation(libs.findLibrary("ktor-serialization-kotlinx-json").get())
                implementation(libs.findLibrary("ktor-client-logging").get())
            }
        }
        val androidMain by getting {
            dependencies {
                implementation(libs.findLibrary("ktor-client-okhttp").get())
            }
        }
        val desktopMain by getting {
            dependencies {
                implementation(libs.findLibrary("ktor-client-cio").get())
            }
        }
        val desktopTest by getting {
            dependencies {
                implementation(libs.findLibrary("ktor-client-mock").get())
            }
        }
    }
}
