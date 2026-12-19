#!/usr/bin/env python3
"""校验后端 Kotlin 路由与 contracts/openapi.yaml 是否完全一致（双向比对）。

- 仅使用 Python 标准库（不依赖 PyYAML）。
- 从 backend/modules、backend/app 提取 ApiModule 子类的 basePath 与
  public/portal/admin 的 Get/Post/Put/Delete 路由调用，拼接为完整路径；
  同时提取平台健康检查 /health/live、/health/ready。
- 与 contracts/openapi.yaml 的 paths + methods 做双向比对；忽略静态资源 /media。
- 存在后端有而契约缺失、契约多出、或路径参数不一致时返回非 0。

用法：
    python scripts/verify_contract.py
"""

from __future__ import annotations

import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
CONTRACT = ROOT / "contracts" / "openapi.yaml"

ROUTE_CALL_RE = re.compile(
    r"\b(public|portal|admin)(Get|Post|Put|Delete)\s*\(\s*\"([^\"]*)\""
)
CLASS_RE = re.compile(
    r"^(?:(?:private|internal|public|open|abstract|sealed|data|enum|annotation|inner|value)\s+)*"
    r"class\s+([A-Za-z_]\w*)\b",
    re.M,
)
BASEPATH_RE = re.compile(r"override\s+val\s+basePath\s*:\s*String\s*=\s*\"([^\"]*)\"")
HEALTH_ROUTE_RE = re.compile(r"\b(get|post|put|delete)\s*\(\s*\"(/health/[^\"]*)\"")
HTTP_METHODS = ("get", "post", "put", "delete", "patch", "head", "options", "trace")


def join_path(base_path: str, path: str) -> str:
    """按即定规则拼接 basePath 与路由 path。"""
    base = base_path.strip()
    sub = path.strip()
    if sub in ("", "/"):
        full = base
    else:
        full = base.rstrip("/") + "/" + sub.lstrip("/")
    full = re.sub(r"/{2,}", "/", full)
    if not full.startswith("/"):
        full = "/" + full
    if len(full) > 1:
        full = full.rstrip("/")
    return full


def source_files() -> list[pathlib.Path]:
    files: list[pathlib.Path] = []
    for base in (BACKEND / "modules", BACKEND / "app", BACKEND / "platform" / "web"):
        if not base.exists():
            continue
        for p in base.rglob("*.kt"):
            posix = p.as_posix()
            if "/src/test/" in posix or "/build/" in posix:
                continue
            files.append(p)
    return sorted(files)


def extract_kotlin_routes() -> set[tuple[str, str]]:
    routes: set[tuple[str, str]] = set()

    for path in source_files():
        text = path.read_text(encoding="utf-8")
        lines = text.splitlines()

        if "ApiModule" in text:
            # 按顶层 class 声明切块，块内查找 basePath 与路由调用（含同类的辅助 registerXxx 方法）
            class_matches = list(CLASS_RE.finditer(text))
            for i, match in enumerate(class_matches):
                start = match.start()
                end = class_matches[i + 1].start() if i + 1 < len(class_matches) else len(text)
                block = text[start:end]
                bp_match = BASEPATH_RE.search(block)
                if not bp_match:
                    continue
                base_path = bp_match.group(1)
                for rm in ROUTE_CALL_RE.finditer(block):
                    # 跳过整行被注释掉的路由
                    line_no = text.count("\n", 0, start + rm.start()) + 1
                    raw_line = lines[line_no - 1] if 0 < line_no <= len(lines) else ""
                    if raw_line.lstrip().startswith("//"):
                        continue
                    method = rm.group(2).upper()
                    full = join_path(base_path, rm.group(3))
                    if full.startswith("/media"):
                        continue
                    routes.add((method, full))

        # 健康检查：platform/web 中的 Route.healthRoutes
        if "fun Route.healthRoutes" in text:
            for hm in HEALTH_ROUTE_RE.finditer(text):
                line_no = text.count("\n", 0, hm.start()) + 1
                raw_line = lines[line_no - 1] if 0 < line_no <= len(lines) else ""
                if raw_line.lstrip().startswith("//"):
                    continue
                routes.add((hm.group(1).upper(), hm.group(2)))

    return routes


def parse_contract_routes() -> dict[str, set[str]]:
    """解析 contracts/openapi.yaml 的 paths 段（按缩进识别 path 与 method）。

    契约由 PyYAML 以块格式生成：顶层 `paths:`、2 空格缩进的 path 键、4 空格缩进的方法键。
    """
    result: dict[str, set[str]] = {}
    in_paths = False
    current_path: str | None = None

    for raw in CONTRACT.read_text(encoding="utf-8").splitlines():
        stripped = raw.strip()
        if not stripped or stripped.startswith("#"):
            continue
        if not raw.startswith((" ", "\t")):
            if stripped == "paths:":
                in_paths = True
                current_path = None
                continue
            if in_paths:
                break  # 进入下一个顶层段（如 components:）
        if not in_paths:
            continue

        indent = len(raw) - len(raw.lstrip(" "))
        if indent == 2 and stripped.endswith(":"):
            key = stripped[:-1].strip()
            if len(key) >= 2 and key[0] == key[-1] and key[0] in ("'", '"'):
                key = key[1:-1]
            if not key.startswith("/"):
                continue
            current_path = key
            result.setdefault(key, set())
        elif indent == 4 and current_path is not None:
            m = re.match(r"^([a-z]+):", stripped)
            if m and m.group(1) in HTTP_METHODS:
                result[current_path].add(m.group(1).upper())

    return result


def main() -> int:
    if not CONTRACT.exists():
        print(f"ERROR: 契约文件不存在: {CONTRACT}", file=sys.stderr)
        return 2

    kotlin_routes = {
        (method, path) for method, path in extract_kotlin_routes() if not path.startswith("/media")
    }
    contract_paths = {
        path: methods for path, methods in parse_contract_routes().items() if not path.startswith("/media")
    }
    contract_routes = {
        (method, path) for path, methods in contract_paths.items() for method in methods
    }

    missing_in_contract = sorted(kotlin_routes - contract_routes)
    extra_in_contract = sorted(contract_routes - kotlin_routes)

    # 路径参数占位符一致性检查（同一路径两边都有的情况下）
    kotlin_by_path: dict[str, set[str]] = {}
    for method, path in kotlin_routes:
        kotlin_by_path.setdefault(path, set()).add(method)
    param_mismatches: list[str] = []
    for path in sorted(set(kotlin_by_path) | set(contract_paths)):
        if path in kotlin_by_path and path in contract_paths:
            kp = set(re.findall(r"\{([^}]+)\}", path))
            cp = set(re.findall(r"\{([^}]+)\}", path))
            if kp != cp:
                param_mismatches.append(f"{path}: kotlin={sorted(kp)} contract={sorted(cp)}")

    print(f"Backend Kotlin routes : {len(kotlin_routes)} (unique method+path)")
    print(f"Contract paths        : {len(contract_paths)}")
    print(f"Contract operations   : {len(contract_routes)}")
    print(f"Missing in contract   : {len(missing_in_contract)}")
    print(f"Extra in contract     : {len(extra_in_contract)}")
    print(f"Path param mismatches : {len(param_mismatches)}")

    if missing_in_contract:
        print("\n[缺失] 后端已注册但契约未声明：")
        for method, path in missing_in_contract:
            print(f"  - {method} {path}")
    if extra_in_contract:
        print("\n[多余] 契约已声明但后端未注册：")
        for method, path in extra_in_contract:
            print(f"  - {method} {path}")
    if param_mismatches:
        print("\n[参数不一致]：")
        for item in param_mismatches:
            print(f"  - {item}")

    if missing_in_contract or extra_in_contract or param_mismatches:
        print("\nFAILED: 后端路由与 contracts/openapi.yaml 不一致。")
        return 1

    print("\nOK: 后端路由与 contracts/openapi.yaml 双向完全一致。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
