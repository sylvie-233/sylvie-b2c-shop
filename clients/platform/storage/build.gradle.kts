plugins {
    id("sylvie.kmp-library")
}

val libs = extensions.getByType<org.gradle.api.artifacts.VersionCatalogsExtension>().named("libs")

kotlin {
    sourceSets {
        val commonMain by getting {
            dependencies {
                api(project(":platform:core"))
                implementation(project(":platform:runtime"))
            }
        }
        val desktopMain by getting {
            dependencies {
                implementation(libs.findLibrary("jna-platform").get())
            }
        }
    }
}
