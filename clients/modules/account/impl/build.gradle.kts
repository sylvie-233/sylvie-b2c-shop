plugins {
    id("sylvie.feature-impl")
}

dependencies {
    add("commonMainImplementation", project(":modules:order-api"))
}

dependencies {
    add("commonMainImplementation", project(":modules:cart-api"))
}
