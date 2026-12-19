<#
.SYNOPSIS
    Sylvie B2C 商城本地 / 单机环境运维脚本。
    MySQL 8.0 + Redis 7.4 + RustFS + API（Kotlin/Ktor）+ Web（Next.js）+ Admin（React/Nginx）。

.DESCRIPTION
    封装 deploy/docker-compose.yml 的常用操作：启动、停止、重启、重置、构建、日志、
    状态、进入 MySQL 客户端、重建数据库（Flyway 迁移 + 种子数据）与拉取镜像。

    另外提供 dev 模式：仅用容器运行 MySQL / Redis / RustFS，再在本机启动后端（8081）、
    Web（3000）与 Admin（5173）开发服务（新窗口运行，热更新）。

    数据卷与 deploy/docker-compose.dev.yml 共用（compose 项目名 sylvie-shop），
    本脚本针对 deploy/docker-compose.yml（全栈镜像编排）。

.PARAMETER Action
    要执行的操作，默认 status：
      up        启动目标服务并等待健康检查（目标包含 api / web / admin 时会先重新构建镜像）
      down      停止并移除全部容器（保留数据卷）
      restart   重启目标服务并等待健康检查
      reset     删除数据卷后重新启动目标服务（会清空数据库、缓存与对象存储，需确认）
      build     重新构建 API / Web / Admin 镜像
      logs      查看目标服务日志
      cli       进入 MySQL 命令行
      status    查看容器状态与访问地址
      init      删除业务库并清空 Redis，重启 API 由 Flyway 重新建表并写入种子数据（需确认）
      pull      拉取 MySQL / Redis / RustFS 镜像，并以最新基础镜像重建应用
      dev       启动 MySQL / Redis / RustFS 容器后，在本机新窗口运行后端与前端开发服务

.PARAMETER Target
    操作目标，默认 all（dev 忽略）：
      mysql   仅 MySQL
      redis   仅 Redis 缓存
      rustfs  仅 RustFS 对象存储
      api     仅 API（自动启动依赖的 MySQL / Redis / RustFS）
      web     仅 Web（自动启动依赖的 API / MySQL / Redis / RustFS）
      admin   仅 Admin（自动启动依赖的 API / MySQL / Redis / RustFS）
      all     MySQL + Redis + RustFS + API + Web + Admin

.PARAMETER Force
    reset / init 跳过二次确认；build / pull 时禁用 Docker 构建缓存（build）或强制拉取基础镜像。

.PARAMETER Follow
    logs 操作是否持续跟踪输出。

.PARAMETER Tail
    logs 显示的最后行数，默认 200。

.PARAMETER TimeoutSeconds
    up / restart / reset 等待健康检查的超时秒数，默认 180。

.PARAMETER NoWait
    up / restart / reset 启动后不等待健康检查。

.EXAMPLE
    pwsh ./manage.ps1 up

.EXAMPLE
    pwsh ./manage.ps1 up -Target api

.EXAMPLE
    pwsh ./manage.ps1 build -Target web

.EXAMPLE
    pwsh ./manage.ps1 logs -Target api -Follow -Tail 500

.EXAMPLE
    pwsh ./manage.ps1 status

.EXAMPLE
    pwsh ./manage.ps1 restart -Target web

.EXAMPLE
    pwsh ./manage.ps1 init

.EXAMPLE
    pwsh ./manage.ps1 reset -Force

.EXAMPLE
    pwsh ./manage.ps1 dev
#>
#Requires -Version 7.0
[CmdletBinding()]
param(
    [Parameter(Position = 0)]
    [ValidateSet('up', 'down', 'restart', 'reset', 'build', 'logs', 'cli', 'status', 'init', 'pull', 'dev')]
    [string]$Action = 'status',

    [ValidateSet('mysql', 'redis', 'rustfs', 'api', 'web', 'admin', 'all')]
    [string]$Target = 'all',

    [switch]$Force,
    [switch]$Follow,

    [ValidateRange(1, 10000)]
    [int]$Tail = 200,

    [ValidateRange(5, 600)]
    [int]$TimeoutSeconds = 180,

    [switch]$NoWait
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

# 统一 UTF-8 输出，避免中文在重定向/管道中乱码
$OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$ScriptRoot = $PSScriptRoot
$ComposeFile = Join-Path $ScriptRoot 'deploy/docker-compose.yml'
$EnvFile = Join-Path $ScriptRoot 'deploy/.env'
$BackendRoot = Join-Path $ScriptRoot 'backend'
$FrontendRoot = Join-Path $ScriptRoot 'frontend'
$DefaultDatabaseName = 'sylvie_shop_dev'

# 容器名与 deploy/docker-compose.yml 保持一致
$ContainerNames = @{
    mysql  = 'shop-mysql'
    redis  = 'shop-redis'
    rustfs = 'shop-rustfs'
    api    = 'shop-api'
    web    = 'shop-web'
    admin  = 'shop-admin'
}

$AppServices = @('api', 'web', 'admin')
$MiddlewareServices = @('mysql', 'redis', 'rustfs')
$AllServices = @('mysql', 'redis', 'rustfs', 'api', 'web', 'admin')

function Assert-Prerequisites {
    if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
        throw '未找到 docker 命令，请先安装并启动 Docker Desktop。'
    }

    if (-not (Test-Path -LiteralPath $ComposeFile)) {
        throw "未找到 compose 文件：$ComposeFile"
    }

    & docker compose version *> $null
    if ($LASTEXITCODE -ne 0) {
        throw '当前 docker 不支持 compose v2，请升级 Docker Desktop。'
    }
}

function Assert-NodePrerequisites {
    if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) {
        throw '未找到 pnpm 命令，请先安装 Node.js 22+，并执行 corepack enable（或 npm install -g pnpm@10）。'
    }

    if (-not (Test-Path -LiteralPath (Join-Path $FrontendRoot 'package.json'))) {
        throw "未找到前端目录：$FrontendRoot"
    }
}

function Assert-JavaPrerequisites {
    $hasJavaHome = $env:JAVA_HOME -and (Test-Path -LiteralPath (Join-Path $env:JAVA_HOME 'bin/java.exe') -ErrorAction SilentlyContinue)
    $hasJavaOnPath = [bool](Get-Command java -ErrorAction SilentlyContinue)
    if (-not ($hasJavaHome -or $hasJavaOnPath)) {
        throw '未找到 JDK 21，请安装并设置 JAVA_HOME（后端 Gradle 构建需要）。'
    }
    if (-not (Test-Path -LiteralPath (Join-Path $BackendRoot 'gradlew.bat'))) {
        throw "未找到后端 Gradle Wrapper：$BackendRoot"
    }
}

function Invoke-Compose {
    param(
        [Parameter(Mandatory)]
        [string[]]$ComposeArgs
    )

    Set-DefaultComposeStorageEnv
    & docker compose --file $ComposeFile @ComposeArgs
    if ($LASTEXITCODE -ne 0) {
        throw "docker compose $($ComposeArgs -join ' ') 执行失败（退出码 $LASTEXITCODE）。"
    }
}

function Get-TargetServices {
    switch ($Target) {
        'mysql' { return @('mysql') }
        'redis' { return @('redis') }
        'rustfs' { return @('rustfs') }
        'api' { return @('api') }
        'web' { return @('web') }
        'admin' { return @('admin') }
        default { return $AllServices }
    }
}

# 等待就绪时连同 compose 依赖自动启动的上游服务一起检查
function Get-WaitServices {
    $services = Get-TargetServices
    $needsApp = [bool]($services | Where-Object { $AppServices -contains $_ })
    $result = @()

    if ($needsApp -or $services -contains 'mysql') {
        $result += 'mysql'
    }
    if ($needsApp -or $services -contains 'redis') {
        $result += 'redis'
    }
    if ($needsApp -or $services -contains 'rustfs') {
        $result += 'rustfs'
    }
    if ($needsApp) {
        $result += 'api'
    }
    if ($services -contains 'web') {
        $result += 'web'
    }
    if ($services -contains 'admin') {
        $result += 'admin'
    }

    return @($result | Select-Object -Unique)
}

function Get-ContainerHealth {
    param(
        [Parameter(Mandatory)]
        [string]$ContainerName
    )

    $result = & docker inspect --format '{{.State.Status}}|{{if .State.Health}}{{.State.Health.Status}}{{end}}' $ContainerName 2>$null
    if ($LASTEXITCODE -ne 0 -or -not $result) {
        return $null
    }

    $raw = (($result | Select-Object -First 1) -as [string])
    if (-not $raw) {
        return $null
    }
    $raw = $raw.Trim()
    $parts = $raw -split '\|', 2
    $state = $parts[0]
    $health = if ($parts.Count -gt 1) { $parts[1] } else { '' }

    if ($health -and $health -ne '<no value>') {
        return $health
    }
    return $state
}

function Get-DisplayName {
    param([string]$Service)
    switch ($Service) {
        'mysql' { 'MySQL' }
        'redis' { 'Redis' }
        'rustfs' { 'RustFS' }
        'api' { 'API' }
        'web' { 'Web' }
        'admin' { 'Admin' }
        default { $Service }
    }
}

function Get-HealthColor {
    param([string]$Status)
    if ($Status -in @('healthy', 'running')) { return 'Green' }
    if ($Status -in @('unhealthy', 'exited', 'dead')) { return 'Red' }
    return 'Yellow'
}

function Wait-ContainerHealthy {
    param(
        [Parameter(Mandatory)]
        [string]$Service
    )

    $containerName = $ContainerNames[$Service]
    $displayName = Get-DisplayName -Service $Service

    if ($NoWait) {
        Write-Host '已跳过健康检查等待。' -ForegroundColor DarkGray
        return
    }

    Write-Host "等待 $displayName 就绪（最长 ${TimeoutSeconds}s）..." -ForegroundColor Cyan
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)

    while ((Get-Date) -lt $deadline) {
        $status = Get-ContainerHealth -ContainerName $containerName

        switch ($status) {
            'healthy' {
                Write-Host "$displayName 已就绪。" -ForegroundColor Green
                return
            }
            'running' {
                # 未配置 healthcheck 的服务，容器运行即视为就绪
                Write-Host "$displayName 已启动。" -ForegroundColor Green
                return
            }
            'unhealthy' {
                throw "$displayName 健康检查失败，请执行：pwsh ./manage.ps1 logs -Target $Service -Tail 200"
            }
            'exited' {
                throw "$displayName 容器已退出，请执行：pwsh ./manage.ps1 logs -Target $Service -Tail 200"
            }
            'dead' {
                throw "$displayName 容器状态为 dead，请执行：pwsh ./manage.ps1 logs -Target $Service -Tail 200"
            }
            default {
                Start-Sleep -Seconds 2
            }
        }
    }

    throw "等待 $displayName 就绪超时（${TimeoutSeconds}s），请执行：pwsh ./manage.ps1 logs -Target $Service -Tail 200"
}

function Wait-TargetHealthy {
    foreach ($service in (Get-WaitServices)) {
        Wait-ContainerHealthy -Service $service
    }
}

function Confirm-Destructive {
    param(
        [Parameter(Mandatory)]
        [string]$Message
    )

    if ($Force) {
        return
    }

    $answer = Read-Host "$Message 输入 YES 继续"
    if ($answer -ne 'YES') {
        Write-Host '已取消。' -ForegroundColor Yellow
        exit 0
    }
}

function Assert-TargetIncludes {
    param(
        [Parameter(Mandatory)]
        [string]$Service,
        [Parameter(Mandatory)]
        [string]$ActionName
    )

    $services = Get-TargetServices
    if ($services -notcontains $Service) {
        throw "$ActionName 需要目标包含 $Service，请使用 -Target $Service 或 -Target all。"
    }
}

function Assert-ContainerReady {
    param(
        [Parameter(Mandatory)]
        [string]$Service,
        [Parameter(Mandatory)]
        [string]$ActionName
    )

    $status = Get-ContainerHealth -ContainerName $ContainerNames[$Service]
    if ($null -eq $status) {
        throw "$ActionName 需要 $Service 容器已启动，请先执行：pwsh ./manage.ps1 up -Target $Service"
    }
    if ($status -notin @('healthy', 'running')) {
        throw "$Service 容器当前状态为 $status，请先执行：pwsh ./manage.ps1 up -Target $Service"
    }
}

# 读取 deploy/.env 中某项的原始值（不存在或为空返回 $null）
function Get-DotEnvValue {
    param([Parameter(Mandatory)][string]$Name)

    if (-not (Test-Path -LiteralPath $EnvFile)) {
        return $null
    }

    $line = Get-Content -LiteralPath $EnvFile |
        Where-Object { $_ -match "^\s*$([regex]::Escape($Name))\s*=" } |
        Select-Object -Last 1
    if (-not $line) {
        return $null
    }

    $value = ($line -split '=', 2)[1].Trim()
    if ($value -match '^"(.*)"$' -or $value -match "^'(.*)'$") {
        $value = $Matches[1]
    }
    if ($value.Length -gt 0) {
        return $value
    }
    return $null
}

# 与 docker compose 的优先级保持一致：进程环境变量 > deploy/.env > 默认值
function Get-EnvValue {
    param(
        [Parameter(Mandatory)]
        [string]$Name,
        [Parameter(Mandatory)]
        [string]$Default
    )

    $processValue = [Environment]::GetEnvironmentVariable($Name)
    if ($null -ne $processValue -and $processValue.Trim().Length -gt 0) {
        return $processValue.Trim()
    }

    $fileValue = Get-DotEnvValue -Name $Name
    if ($null -ne $fileValue) {
        return $fileValue
    }

    return $Default
}

function Test-EnvDefined {
    param([Parameter(Mandatory)][string]$Name)

    $processValue = [Environment]::GetEnvironmentVariable($Name)
    if ($null -ne $processValue -and $processValue.Trim().Length -gt 0) {
        return $true
    }
    return ($null -ne (Get-DotEnvValue -Name $Name))
}

# 为 compose 推导浏览器可达的对象存储地址：未显式配置时随 RUSTFS_PORT 与 STORAGE_BUCKET 变化
function Set-DefaultComposeStorageEnv {
    $rustfsPort = Get-EnvValue -Name 'RUSTFS_PORT' -Default '9000'
    $bucket = Get-EnvValue -Name 'STORAGE_BUCKET' -Default 'sylvie-shop-dev'

    if (-not (Test-EnvDefined -Name 'STORAGE_PUBLIC_ENDPOINT')) {
        $env:STORAGE_PUBLIC_ENDPOINT = "http://127.0.0.1:$rustfsPort"
    }
    $publicEndpoint = Get-EnvValue -Name 'STORAGE_PUBLIC_ENDPOINT' -Default "http://127.0.0.1:$rustfsPort"
    if (-not (Test-EnvDefined -Name 'STORAGE_PUBLIC_BASE_URL')) {
        $env:STORAGE_PUBLIC_BASE_URL = "$($publicEndpoint.TrimEnd('/'))/$bucket"
    }
}

function Get-DatabaseName {
    $databaseName = Get-EnvValue -Name 'MYSQL_DATABASE' -Default $DefaultDatabaseName
    if ($databaseName -notmatch '^[A-Za-z0-9_]+$') {
        throw "MYSQL_DATABASE 仅允许字母、数字与下划线：$databaseName"
    }
    return $databaseName
}

function Write-AccessUrls {
    $apiPort = Get-EnvValue -Name 'API_PORT' -Default '8081'
    $webPort = Get-EnvValue -Name 'WEB_PORT' -Default '3000'
    $adminPort = Get-EnvValue -Name 'ADMIN_PORT' -Default '5173'
    $rustfsConsolePort = Get-EnvValue -Name 'RUSTFS_CONSOLE_PORT' -Default '9001'
    $mysqlPort = Get-EnvValue -Name 'MYSQL_PORT' -Default '3306'
    $redisPort = Get-EnvValue -Name 'REDIS_PORT' -Default '6379'
    $rustfsPort = Get-EnvValue -Name 'RUSTFS_PORT' -Default '9000'
    $databaseName = Get-DatabaseName
    $adminPassword = Get-EnvValue -Name 'ADMIN_DEFAULT_PASSWORD' -Default 'Admin@123456'

    Write-Host ''
    Write-Host '访问地址（以 deploy/.env 为准）：' -ForegroundColor Cyan
    if ($Target -in @('web', 'all')) {
        Write-Host "  前台 Web       http://localhost:$webPort"
    }
    if ($Target -in @('admin', 'all')) {
        Write-Host "  管理后台       http://localhost:$adminPort"
    }
    if ($Target -in @('api', 'web', 'admin', 'all')) {
        Write-Host "  API 健康检查   http://localhost:$apiPort/health/ready"
    }
    if ($Target -in @('rustfs', 'all')) {
        Write-Host "  RustFS API     http://localhost:$rustfsPort"
        Write-Host "  RustFS 控制台  http://localhost:$rustfsConsolePort"
    }
    if ($Target -in @('mysql', 'all')) {
        Write-Host "  MySQL          localhost:$mysqlPort（库 $databaseName）"
    }
    if ($Target -in @('redis', 'all')) {
        Write-Host "  Redis          localhost:$redisPort"
    }
    Write-Host "  演示账号       管理后台 admin / $adminPassword；前台 13800138000 / 123456"
}

function Invoke-MySqlInit {
    Assert-ContainerReady -Service 'mysql' -ActionName 'init'

    # 以运行中 MySQL 容器的实际库名为准，避免 .env 变更后误删/重建其它库
    $databaseName = $null
    try {
        $rawDb = & docker compose --file $ComposeFile exec -T mysql sh -c 'printf "%s" "$MYSQL_DATABASE"' 2>$null
        if ($LASTEXITCODE -eq 0 -and $rawDb) {
            $candidate = (($rawDb | Select-Object -First 1) -as [string]).Trim()
            if ($candidate) { $databaseName = $candidate }
        }
    }
    catch { /* 回退到 .env / 默认值 */ }
    if (-not $databaseName) {
        $databaseName = Get-DatabaseName
    }
    if ($databaseName -notmatch '^[A-Za-z0-9_]+$') {
        throw "业务库名仅允许字母、数字与下划线：$databaseName"
    }

    # 先处理 Redis：库存 key 无 TTL，清空失败必须中止，避免旧库存/幂等缓存残留
    $redisStatus = Get-ContainerHealth -ContainerName $ContainerNames['redis']
    if ($null -ne $redisStatus) {
        if ($redisStatus -notin @('healthy', 'running')) {
            throw "Redis 容器当前状态为 $redisStatus，请先执行：pwsh ./manage.ps1 up -Target redis 后再执行 init。"
        }
        Write-Host '清空 Redis 缓存、幂等键与库存预占...' -ForegroundColor Cyan
        Invoke-Compose -ComposeArgs @(
            'exec', '-T', 'redis', 'sh', '-c',
            'redis-cli -a "$REDIS_PASSWORD" --no-auth-warning FLUSHALL'
        )
    }
    else {
        Write-Host 'Redis 容器尚未创建，跳过清空缓存（如已独立运行 Redis 请手动清理）。' -ForegroundColor Yellow
    }

    Write-Host "重建业务库 $databaseName（删除后由 API 启动时的 Flyway 迁移重新建表并写入种子数据）..." -ForegroundColor Cyan

    Invoke-Compose -ComposeArgs @(
        'exec', '-T', 'mysql', 'sh', '-c',
        "MYSQL_PWD=`"`$MYSQL_ROOT_PASSWORD`" mysql -uroot -e `"DROP DATABASE IF EXISTS $databaseName; CREATE DATABASE $databaseName CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;`""
    )

    $apiStatus = Get-ContainerHealth -ContainerName $ContainerNames['api']
    if ($null -ne $apiStatus) {
        Write-Host '重启 API 以执行 Flyway 迁移与默认数据引导...' -ForegroundColor Cyan
        Invoke-Compose -ComposeArgs @('restart', 'api')
        Wait-ContainerHealthy -Service 'api'
    }
    else {
        Write-Host 'API 容器尚未创建，下次执行 up 时将自动执行 Flyway 迁移。' -ForegroundColor Yellow
    }

    Write-Host '初始化完成。' -ForegroundColor Green
}

function Invoke-DevMode {
    Assert-Prerequisites
    Assert-NodePrerequisites
    Assert-JavaPrerequisites

    Write-Host '停止容器化应用服务，释放 API / Web / Admin 端口...' -ForegroundColor DarkGray
    & docker compose --file $ComposeFile stop api web admin *> $null

    Invoke-Compose -ComposeArgs @('up', '-d', 'mysql', 'redis', 'rustfs')
    Write-Host '等待 MySQL / Redis / RustFS 就绪...' -ForegroundColor Cyan
    foreach ($service in $MiddlewareServices) {
        Wait-ContainerHealthy -Service $service
    }

    if (-not (Test-Path -LiteralPath (Join-Path $FrontendRoot 'node_modules'))) {
        Write-Host '未检测到 frontend/node_modules，先执行 pnpm install...' -ForegroundColor Yellow
        Push-Location $FrontendRoot
        try {
            & pnpm install
            if ($LASTEXITCODE -ne 0) {
                throw "pnpm install 失败（退出码 $LASTEXITCODE）。"
            }
        }
        finally {
            Pop-Location
        }
    }

    if (-not (Get-Command pwsh -ErrorAction SilentlyContinue)) {
        throw '未找到 pwsh，请使用 PowerShell 7 运行本脚本。'
    }

    # 与本脚本启动的中间件容器使用同一套 deploy/.env 配置，注入本地开发进程
    $apiPort = Get-EnvValue -Name 'API_PORT' -Default '8081'
    $mysqlPort = Get-EnvValue -Name 'MYSQL_PORT' -Default '3306'
    $mysqlDb = Get-EnvValue -Name 'MYSQL_DATABASE' -Default $DefaultDatabaseName
    $mysqlUser = Get-EnvValue -Name 'MYSQL_USER' -Default 'shop'
    $mysqlPassword = Get-EnvValue -Name 'MYSQL_PASSWORD' -Default 'shop123456'
    $redisPort = Get-EnvValue -Name 'REDIS_PORT' -Default '6379'
    $redisPassword = Get-EnvValue -Name 'REDIS_PASSWORD' -Default 'redis123456'
    $rustfsPort = Get-EnvValue -Name 'RUSTFS_PORT' -Default '9000'
    $rustfsAccessKey = Get-EnvValue -Name 'RUSTFS_ACCESS_KEY' -Default 'sylvieadmin'
    $rustfsSecretKey = Get-EnvValue -Name 'RUSTFS_SECRET_KEY' -Default 'sylvieadmin123'
    $bucket = Get-EnvValue -Name 'STORAGE_BUCKET' -Default 'sylvie-shop-dev'
    $localStorageEndpoint = "http://127.0.0.1:$rustfsPort"
    $publicEndpoint = Get-EnvValue -Name 'STORAGE_PUBLIC_ENDPOINT' -Default $localStorageEndpoint
    $publicBaseUrl = Get-EnvValue -Name 'STORAGE_PUBLIC_BASE_URL' -Default "$($publicEndpoint.TrimEnd('/'))/$bucket"
    $adminPassword = Get-EnvValue -Name 'ADMIN_DEFAULT_PASSWORD' -Default 'Admin@123456'
    $backendOrigin = "http://127.0.0.1:$apiPort"

    $devEnv = @{
        'TZ' = 'Asia/Shanghai'
        'APP_HOST' = '0.0.0.0'
        'APP_PORT' = $apiPort
        'DB_URL' = "jdbc:mysql://127.0.0.1:$mysqlPort/$mysqlDb?useUnicode=true&characterEncoding=utf8&serverTimezone=Asia/Shanghai&allowPublicKeyRetrieval=true&useSSL=false"
        'DB_USER' = $mysqlUser
        'DB_PASSWORD' = $mysqlPassword
        'DB_POOL_SIZE' = (Get-EnvValue -Name 'DB_POOL_SIZE' -Default '20')
        'REDIS_HOST' = '127.0.0.1'
        'REDIS_PORT' = $redisPort
        'REDIS_PASSWORD' = $redisPassword
        'REDIS_DATABASE' = (Get-EnvValue -Name 'REDIS_DATABASE' -Default '0')
        'JWT_SECRET' = (Get-EnvValue -Name 'JWT_SECRET' -Default 'sylvie-b2c-shop-dev-jwt-secret-change-me-please-2026')
        'JWT_ADMIN_SECRET' = (Get-EnvValue -Name 'JWT_ADMIN_SECRET' -Default 'sylvie-b2c-shop-dev-admin-jwt-secret-change-me-2026')
        'AES_KEY' = (Get-EnvValue -Name 'AES_KEY' -Default '0123456789abcdef0123456789abcdef')
        'STORAGE_ENDPOINT' = $localStorageEndpoint
        'STORAGE_PUBLIC_ENDPOINT' = $publicEndpoint
        'STORAGE_ACCESS_KEY' = $rustfsAccessKey
        'STORAGE_SECRET_KEY' = $rustfsSecretKey
        'STORAGE_BUCKET' = $bucket
        'STORAGE_PUBLIC_BASE_URL' = $publicBaseUrl
        'STORAGE_PUBLIC_READ' = (Get-EnvValue -Name 'STORAGE_PUBLIC_READ' -Default 'true')
        'STORAGE_CORS_ALLOWED_ORIGINS' = (Get-EnvValue -Name 'STORAGE_CORS_ALLOWED_ORIGINS' -Default '*')
        'APP_CORS_ALLOWED_ORIGINS' = (Get-EnvValue -Name 'APP_CORS_ALLOWED_ORIGINS' -Default '*')
        'ADMIN_DEFAULT_PASSWORD' = $adminPassword
        'PAY_PROVIDER' = (Get-EnvValue -Name 'PAY_PROVIDER' -Default 'mock')
        'SMS_PROVIDER' = (Get-EnvValue -Name 'SMS_PROVIDER' -Default 'mock')
        'LOGISTICS_PROVIDER' = (Get-EnvValue -Name 'LOGISTICS_PROVIDER' -Default 'mock')
        'JOBS_ENABLED' = (Get-EnvValue -Name 'JOBS_ENABLED' -Default 'true')
        'DEV_RETURN_SMS_CODE' = (Get-EnvValue -Name 'DEV_RETURN_SMS_CODE' -Default 'true')
        # 前端 dev：Next rewrites / RSC 与 Vite proxy 均指向本地后端实际端口
        'API_BASE_URL' = $backendOrigin
        'BACKEND_INTERNAL_URL' = $backendOrigin
    }

    $backendCommand = "Set-Location -LiteralPath '$BackendRoot'; .\gradlew.bat :app:run --console=plain"
    $frontendCommand = "Set-Location -LiteralPath '$FrontendRoot'; pnpm turbo run dev"

    $savedEnvironment = @{}
    foreach ($key in $devEnv.Keys) {
        $savedEnvironment[$key] = [Environment]::GetEnvironmentVariable($key)
        [Environment]::SetEnvironmentVariable($key, [string]$devEnv[$key])
    }
    try {
        Start-Process -FilePath 'pwsh' -ArgumentList @('-NoExit', '-Command', $backendCommand) | Out-Null
        Start-Process -FilePath 'pwsh' -ArgumentList @('-NoExit', '-Command', $frontendCommand) | Out-Null
    }
    finally {
        foreach ($key in $savedEnvironment.Keys) {
            [Environment]::SetEnvironmentVariable($key, $savedEnvironment[$key])
        }
    }

    Write-Host ''
    Write-Host '已在新 PowerShell 窗口启动本地开发服务（热更新，关闭对应窗口即可停止）：' -ForegroundColor Green
    Write-Host "  后端 API    http://localhost:$apiPort（.\gradlew.bat :app:run）"
    Write-Host '  前台 Web    http://localhost:3000（pnpm turbo run dev）'
    Write-Host '  管理后台    http://localhost:5173（pnpm turbo run dev）'
    Write-Host "  演示账号    管理后台 admin / $adminPassword；前台 13800138000 / 123456"
    Write-Host '中间件容器（MySQL / Redis / RustFS）保持运行；如需停止：pwsh ./manage.ps1 down' -ForegroundColor DarkGray
}

Assert-Prerequisites

switch ($Action) {
    'up' {
        $services = Get-TargetServices
        $upArgs = @('up', '-d')
        if ($services | Where-Object { $AppServices -contains $_ }) {
            # 容器化运行时确保使用最新源码构建应用镜像
            $upArgs += '--build'
        }
        $upArgs += $services
        Invoke-Compose -ComposeArgs $upArgs
        Wait-TargetHealthy
        Write-AccessUrls
    }

    'down' {
        # down 作用于整个 compose 项目，-Target 不参与；--remove-orphans 一并清理 dev compose 的 nginx 等孤儿容器
        Invoke-Compose -ComposeArgs @('down', '--remove-orphans')
        Write-Host '全部容器已停止并移除（数据卷保留）。' -ForegroundColor Green
    }

    'restart' {
        # 先校验目标与依赖容器均已创建，避免对不存在的容器空等到超时
        foreach ($service in (Get-WaitServices)) {
            if ($null -eq (Get-ContainerHealth -ContainerName $ContainerNames[$service])) {
                throw "$service 容器尚未创建，请先执行：pwsh ./manage.ps1 up -Target $Target"
            }
        }
        $restartArgs = @('restart') + (Get-TargetServices)
        Invoke-Compose -ComposeArgs $restartArgs
        Wait-TargetHealthy
        Write-AccessUrls
    }

    'reset' {
        Confirm-Destructive -Message '将删除 MySQL、Redis、RustFS 数据卷，数据库、缓存、上传文件都会丢失。'
        Invoke-Compose -ComposeArgs @('down', '-v', '--remove-orphans')

        $services = Get-TargetServices
        $upArgs = @('up', '-d')
        if ($services | Where-Object { $AppServices -contains $_ }) {
            $upArgs += '--build'
        }
        $upArgs += $services
        Invoke-Compose -ComposeArgs $upArgs
        Wait-TargetHealthy
        Write-AccessUrls
    }

    'build' {
        $buildServices = @((Get-TargetServices) | Where-Object { $AppServices -contains $_ })
        if ($buildServices.Count -eq 0) {
            throw 'build 需要目标包含 api / web / admin，请使用 -Target api、web、admin 或 all。'
        }
        $buildArgs = @('build')
        if ($Force) {
            $buildArgs += '--no-cache'
        }
        $buildArgs += $buildServices
        Invoke-Compose -ComposeArgs $buildArgs
        Write-Host '镜像构建完成。' -ForegroundColor Green
    }

    'logs' {
        $logArgs = @('logs', '--tail', "$Tail")
        if ($Follow) {
            $logArgs += '-f'
        }
        $logArgs += Get-TargetServices
        Invoke-Compose -ComposeArgs $logArgs
    }

    'cli' {
        Assert-TargetIncludes -Service 'mysql' -ActionName 'cli'
        Assert-ContainerReady -Service 'mysql' -ActionName 'cli'
        Invoke-Compose -ComposeArgs @(
            'exec', 'mysql', 'sh', '-c',
            'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot "$MYSQL_DATABASE"'
        )
    }

    'status' {
        Invoke-Compose -ComposeArgs @('ps')

        foreach ($service in (Get-TargetServices)) {
            $container = $ContainerNames[$service]
            $status = Get-ContainerHealth -ContainerName $container

            if ($null -eq $status) {
                Write-Host "$service（$container）尚未创建，执行 up 启动。" -ForegroundColor Yellow
                continue
            }

            Write-Host "$service（$container）状态：$status" -ForegroundColor (Get-HealthColor -Status $status)
        }

        Write-AccessUrls
    }

    'init' {
        Assert-TargetIncludes -Service 'mysql' -ActionName 'init'
        Confirm-Destructive -Message '将删除业务库、清空 Redis，并重启 API 重新执行 Flyway 迁移与种子数据，原有业务数据会丢失。'
        Invoke-MySqlInit
    }

    'pull' {
        $services = Get-TargetServices
        foreach ($service in $MiddlewareServices) {
            if ($services -contains $service) {
                Invoke-Compose -ComposeArgs @('pull', $service)
            }
        }
        foreach ($service in ($services | Where-Object { $AppServices -contains $_ })) {
            $pullBuildArgs = @('build', '--pull')
            if ($Force) {
                $pullBuildArgs += '--no-cache'
            }
            $pullBuildArgs += $service
            Invoke-Compose -ComposeArgs $pullBuildArgs
        }
        Write-Host '镜像拉取 / 重建完成。' -ForegroundColor Green
    }

    'dev' {
        Invoke-DevMode
    }
}
