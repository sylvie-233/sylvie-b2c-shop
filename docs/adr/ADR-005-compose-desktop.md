# ADR-005：Windows 桌面端使用 Compose Multiplatform 而非 Electron

- 状态：已采纳（阶段延后至 P3）
- 背景：桌面端主要承担打单、客服工作台等运营辅助能力，与 Android 共享业务逻辑。
- 决策：KMP 共享层 + Compose Multiplatform（JVM）实现桌面端；`jpackage` 生成 MSI 并内置 JRE；平台能力通过 `expect/actual` 抽象。
- 理由：与 Android 共用 Kotlin 业务层和 UI 范式，内存与启动性能优于 Electron；无需维护 JS 运行时与两套代码。
