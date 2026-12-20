/**
 * 业务模块实现子项目约定（`:modules:<name>-impl`）：
 * - 固定分层：di / data / domain / ui（见 clients/docs/ARCHITECTURE.md）；
 * - 只依赖自身 api 与 platform:* 技术底座；跨模块能力必须经对方 api 并在 gradle/module-rules.txt 登记；
 * - 禁止依赖 app、其他模块 impl，也禁止直接依赖 Ktor/Coil 等传输实现（统一经 platform 抽象）。
 */
plugins {
    id("sylvie.kmp-compose")
}

val moduleName = path.removePrefix(":modules:").removeSuffix("-impl")

kotlin {
    sourceSets {
        val commonMain by getting {
            dependencies {
                api(project(":modules:$moduleName-api"))
                implementation(project(":platform:core"))
                implementation(project(":platform:contract"))
                implementation(project(":platform:runtime"))
                implementation(project(":platform:storage"))
                implementation(project(":platform:session"))
                implementation(project(":platform:network"))
                implementation(project(":platform:navigation"))
                implementation(project(":platform:ui"))
            }
        }
    }
}
