import org.gradle.api.artifacts.VersionCatalogsExtension

/**
 * 客户端 KMP Compose 库约定：
 * - 在 kmp-library 基础上启用 Compose 编译器与 Compose Multiplatform（Android 侧即 Jetpack Compose）；
 * - 统一注入 Compose、Lifecycle/ViewModel、Koin Compose、Coil 3（含 SVG/网络）依赖。
 */
plugins {
    id("sylvie.kmp-library")
    id("org.jetbrains.compose")
    id("org.jetbrains.kotlin.plugin.compose")
}

val catalog = extensions.getByType<VersionCatalogsExtension>().named("libs")
fun lib(alias: String) = catalog.findLibrary(alias).get()

kotlin {
    sourceSets {
        val commonMain by getting {
            dependencies {
                implementation(lib("compose-runtime"))
                implementation(lib("compose-foundation"))
                implementation(lib("compose-ui"))
                implementation(lib("compose-material3"))
                implementation(lib("compose-material-icons-core"))
                implementation(lib("lifecycle-viewmodel-compose"))
                implementation(lib("lifecycle-runtime-compose"))
                implementation(lib("navigation-compose"))
                implementation(lib("koin-core"))
                implementation(lib("koin-compose"))
                implementation(lib("koin-compose-viewmodel"))
                implementation(lib("coil-compose"))
                implementation(lib("coil-network-ktor3"))
                implementation(lib("coil-svg"))
            }
        }
        val desktopMain by getting {
            dependencies {
                // Compose Desktop 的 ViewModel/Main 调度器依赖 Swing 分发的 Dispatchers.Main
                implementation(lib("kotlinx-coroutines-swing"))
            }
        }
    }
}
