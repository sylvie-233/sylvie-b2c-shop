// 业务模块契约子模块约定：只放对外 API（DTO / Query / Command / Event / Port），
// 通过 platform/common 传递 kotlinx.serialization 与 coroutines 依赖，禁止依赖任何实现细节。
plugins {
    id("sylvie.kotlin-lib")
}

dependencies {
    api(project(":platform:common"))
}
