# ADR-001：后端 Web 框架选择 Ktor 而非 Spring Boot

- 状态：已采纳（2026-12-19）
- 背景：项目为中小规模自营 B2C，需要低启动开销、协程原生、与 Kotlin 类型系统一致的 Web 栈；团队要求模块边界清晰、避免反射与双生命周期。
- 决策：使用 Ktor 3（Netty）+ Koin + Exposed，自建薄封装层的统一错误映射、校验、鉴权与路由助手。
- 理由：启动快、协程原生、无 Spring 容器开销；插件机制简单，错误/鉴权行为完全可控；与 kotlinx.serialization、Koin 集成自然。
- 代价与对策：生态较 Spring 小，网络/错误处理/参数校验等自建并配套测试；只依赖官方插件与成熟库（Koin、Exposed、java-jwt、BouncyCastle）。
