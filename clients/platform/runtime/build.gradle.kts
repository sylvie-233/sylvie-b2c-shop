plugins {
    id("sylvie.kmp-library")
}

kotlin {
    sourceSets {
        val commonMain by getting {
            dependencies {
                api(project(":platform:core"))
            }
        }
    }
}
