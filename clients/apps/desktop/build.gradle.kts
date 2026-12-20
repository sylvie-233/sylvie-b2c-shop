import org.jetbrains.compose.desktop.application.dsl.TargetFormat
import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    // 版本由 build-logic（根插件 sylvie.client-root）统一提供并写入 classpath，此处不再声明版本
    id("org.jetbrains.kotlin.jvm")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.compose")
}

kotlin {
    compilerOptions {
        jvmTarget.set(JvmTarget.JVM_17)
    }
}

java {
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
}

dependencies {
    implementation(project(":apps:shell"))
    implementation(project(":platform:runtime"))
    implementation(project(":platform:core"))
    implementation(project(":platform:navigation"))
    implementation(project(":platform:storage"))
    implementation(compose.desktop.currentOs)
    implementation(libs.kotlinx.coroutines.swing)
    implementation(libs.koin.core)
}

compose.desktop {
    application {
        mainClass = "com.sylvie.shop.client.desktop.MainKt"

        nativeDistributions {
            // 默认产出便携 app-image（build/compose/binaries/main/app/SylvieShop/SylvieShop.exe）；
            // 如需 MSI/EXE 安装包，请安装 WiX Toolset v3 后在 targetFormats 增加 TargetFormat.Msi / Exe
            targetFormats(TargetFormat.AppImage)
            packageName = "SylvieShop"
            packageVersion = "1.0.0"
            description = "Sylvie 商城桌面端（Windows）"
            vendor = "Sylvie"
            copyright = "© 2026 Sylvie"

            modules(
                "java.desktop",
                "java.logging",
                "java.naming",
                "java.sql",
                "jdk.unsupported",
                "java.net.http",
                "jdk.crypto.ec",
            )

            windows {
                menuGroup = "Sylvie"
                shortcut = true
                dirChooser = true
                perUserInstall = true
                upgradeUuid = "6f0e5c8e-2f6b-4b7f-9c6d-0a5e2c7b9a11"
                iconFile.set(project.file("src/main/resources/icon.ico"))
            }
        }
    }
}

// AGP 9 / Compose 1.9 的 jpackage 任务在 Windows 上会查询 wixToolsetDir；默认仅构建 app-image 时
// 提供空目录约定即可跳过 WiX 下载。需要 MSI/EXE 安装包时安装 WiX v3 并设置 WIX_PATH 环境变量即可覆盖。
val ensureWixToolsetDir = tasks.register("ensureWixToolsetDir") {
    val dir = layout.buildDirectory.dir("wix311")
    outputs.dir(dir)
    doLast { dir.get().asFile.mkdirs() }
}
tasks.withType<org.jetbrains.compose.desktop.application.tasks.AbstractJPackageTask>().configureEach {
    wixToolsetDir.convention(layout.buildDirectory.dir("wix311"))
    dependsOn(ensureWixToolsetDir)
}
