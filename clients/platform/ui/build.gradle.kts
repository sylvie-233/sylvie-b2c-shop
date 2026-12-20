plugins {
    id("sylvie.kmp-compose")
}

val libs = extensions.getByType<org.gradle.api.artifacts.VersionCatalogsExtension>().named("libs")

kotlin {
    sourceSets {
        val commonMain by getting {
            dependencies {
                api(project(":platform:core"))
                implementation(project(":platform:runtime"))
                implementation(project(":platform:navigation"))
            }
        }
        val androidMain by getting {
            dependencies {
                implementation(libs.findLibrary("androidx-activity-compose").get())
            }
        }
    }
}
