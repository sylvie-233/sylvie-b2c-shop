/**
 * 业务模块契约子项目约定（`:modules:<name>-api`）：
 * - 纯 commonMain 契约：跨模块端口、共享模型、常量/规则；
 * - 禁止 Compose/Ktor/Koin/平台实现依赖，只允许 platform:core 与 platform:contract（由 verifyClientDependencies 校验）。
 */
plugins {
    id("sylvie.kmp-library")
}

kotlin {
    sourceSets {
        val commonMain by getting {
            dependencies {
                api(project(":platform:core"))
                api(project(":platform:contract"))
            }
        }
    }
}
