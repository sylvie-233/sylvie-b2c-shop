import org.gradle.api.artifacts.VersionCatalogsExtension
import org.jetbrains.kotlin.gradle.dsl.JvmTarget

/**
 * 客户端 KMP 库约定：
 * - 目标固定为 Android（Jetpack Compose 运行时）+ Desktop JVM（Windows，Compose Multiplatform）；
 * - 统一 JVM 17 字节码、compileSdk/minSdk 与基础依赖（协程/序列化/时间/日志）；
 * - Android namespace 由 Gradle 路径推导，业务模块无需重复配置。
 */
plugins {
    id("org.jetbrains.kotlin.multiplatform")
    id("com.android.kotlin.multiplatform.library")
    id("org.jetbrains.kotlin.plugin.serialization")
}

val catalog = extensions.getByType<VersionCatalogsExtension>().named("libs")
fun lib(alias: String) = catalog.findLibrary(alias).get()
fun ver(alias: String) = catalog.findVersion(alias).get().requiredVersion

val jvmTargetVersion = JvmTarget.valueOf("JVM_" + ver("jvmTarget"))
val compileSdkVersion = ver("androidCompileSdk").toInt()
val compileSdkMinorVersion = ver("androidCompileSdkMinor").toInt()

kotlin {
    // AGP 9 新 KMP Android 插件会自动注册名为 android 的目标与扩展，无需再调用 androidTarget()
    jvm("desktop") {
        compilerOptions {
            jvmTarget.set(jvmTargetVersion)
        }
    }

    sourceSets {
        val commonMain by getting {
            dependencies {
                implementation(lib("kotlinx-coroutines-core"))
                implementation(lib("kotlinx-serialization-json"))
                implementation(lib("kotlinx-datetime"))
                implementation(lib("kermit"))
            }
        }
        val commonTest by getting {
            dependencies {
                implementation(lib("kotlin-test"))
                implementation(lib("kotlinx-coroutines-test"))
            }
        }
        val androidMain by getting {
            dependencies {
                implementation(lib("kotlinx-coroutines-android"))
            }
        }
        val desktopMain by getting
        val desktopTest by getting {
            dependencies {
                implementation(lib("junit-jupiter"))
                implementation(lib("junit-platform-launcher"))
            }
        }
    }
}

val androidKmpExtension = extensions.getByType<org.jetbrains.kotlin.gradle.dsl.KotlinMultiplatformExtension>()
    .extensions.getByName("android") as com.android.build.api.dsl.KotlinMultiplatformAndroidLibraryTarget
androidKmpExtension.namespace = "com.sylvie.shop.client." + path.substring(1).replace(":", ".").replace("-", "_")
androidKmpExtension.compileSdk {
    version = release(compileSdkVersion) {
        minorApiLevel = compileSdkMinorVersion
    }
}
androidKmpExtension.minSdk = ver("androidMinSdk").toInt()

tasks.withType<Test>().configureEach {
    useJUnitPlatform()
    systemProperty("user.timezone", "Asia/Shanghai")
    testLogging {
        events("passed", "skipped", "failed")
    }
}
