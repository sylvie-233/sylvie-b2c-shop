plugins {
    id("sylvie.feature-impl")
}

dependencies {
    add("commonMainImplementation", project(":modules:cart-api"))
}
