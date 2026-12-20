plugins {
    `kotlin-dsl`
}

group = "com.sylvie.shop.client.buildlogic"

dependencies {
    implementation("org.jetbrains.kotlin:kotlin-gradle-plugin:2.2.21")
    implementation("org.jetbrains.kotlin:kotlin-serialization:2.2.21")
    implementation("org.jetbrains.kotlin:compose-compiler-gradle-plugin:2.2.21")
    implementation("org.jetbrains.compose:compose-gradle-plugin:1.9.3")
    implementation("com.android.tools.build:gradle:9.4.1")
    implementation("org.yaml:snakeyaml:2.5")
}

gradlePlugin {
    plugins {
        create("clientRoot") {
            id = "sylvie.client-root"
            implementationClass = "com.sylvie.client.buildlogic.ClientRootPlugin"
        }
    }
}
