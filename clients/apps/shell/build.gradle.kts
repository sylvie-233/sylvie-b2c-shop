plugins {
    id("sylvie.kmp-compose")
}

val libs = extensions.getByType<org.gradle.api.artifacts.VersionCatalogsExtension>().named("libs")

kotlin {
    sourceSets {
        val commonMain by getting {
            dependencies {
                listOf("core", "contract", "runtime", "storage", "session", "network", "navigation", "ui").forEach { platformModule ->
                    implementation(project(":platform:$platformModule"))
                }
                listOf("account", "catalog", "cart", "checkout", "order", "marketing", "content").forEach { feature ->
                    implementation(project(":modules:$feature-impl"))
                }
            }
        }
        val desktopMain by getting {
            dependencies {
                implementation(libs.findLibrary("batik-transcoder").get())
                implementation(libs.findLibrary("batik-codec").get())
            }
        }
        val desktopTest by getting {
            dependencies {
                implementation(libs.findLibrary("koin-test").get())
            }
        }
    }
}
