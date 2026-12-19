plugins {
    id("sylvie.kotlin-lib")
    application
}

tasks.withType<JavaExec>().configureEach {
    systemProperty("user.timezone", "Asia/Shanghai")
    systemProperty("file.encoding", "UTF-8")
}
