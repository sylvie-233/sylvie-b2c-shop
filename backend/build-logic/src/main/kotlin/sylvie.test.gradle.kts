// 测试约定：统一 JUnit 5；集成测试按需添加 Testcontainers
plugins {
    id("sylvie.kotlin-lib")
}

dependencies {
    add("testImplementation", "org.junit.jupiter:junit-jupiter:5.13.4")
    add("testRuntimeOnly", "org.junit.platform:junit-platform-launcher")
}
