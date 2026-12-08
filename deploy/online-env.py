"""Prepare and validate the Studio production Compose environment."""

import os
import re
import secrets
import stat
import sys
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent
TARGET = ROOT / "deploy" / ".env.production"
EXAMPLE = ROOT / "deploy" / ".env.production.example"
GENERATED = {
    "POSTGRES_PASSWORD": lambda: secrets.token_hex(32),
    "AI_SETTINGS_ENCRYPTION_KEY": lambda: secrets.token_hex(32),
    "LUMATE_STUDIO_CLIENT_SECRET": lambda: secrets.token_urlsafe(48),
    "INTEGRATION_WEBHOOK_SECRET": lambda: secrets.token_urlsafe(48),
}


def read_values(source: str) -> dict[str, str]:
    values: dict[str, str] = {}
    for line in source.splitlines():
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        values[key] = value
    return values


def prepare() -> None:
    if TARGET.is_symlink():
        raise ValueError("生产配置不能是符号链接")
    if TARGET.exists():
        source = TARGET.read_text()
    else:
        source = EXAMPLE.read_text()
    values = read_values(source)
    lines = []
    for line in source.splitlines():
        if "=" in line and not line.startswith("#"):
            key, _ = line.split("=", 1)
            if key in GENERATED and not values.get(key):
                line = f"{key}={GENERATED[key]()}"
        lines.append(line)
    TARGET.write_text("\n".join(lines) + "\n")
    os.chmod(TARGET, 0o600)
    print("已准备 deploy/.env.production；请填写 HTTPS 地址，再执行部署检查。密钥已生成且不会打印。")


def https(value: str, origin_only: bool = False) -> str:
    url = urlsplit(value)
    if url.scheme != "https" or not url.netloc or url.username or url.password or url.fragment:
        raise ValueError(f"需要完整 HTTPS 地址：{value}")
    if url.hostname is None or url.hostname.endswith("example.com"):
        raise ValueError(f"仍是示例地址：{value}")
    if origin_only and (url.path not in ("", "/") or url.query or value.endswith("/")):
        raise ValueError(f"页面来源只能填协议、域名和端口，不能带路径：{value}")
    return f"{url.scheme}://{url.netloc}"


def check() -> None:
    if not TARGET.is_file() or TARGET.is_symlink():
        raise ValueError("请先执行 sh linux.sh prepare")
    if stat.S_IMODE(TARGET.stat().st_mode) & 0o077:
        raise ValueError("deploy/.env.production 权限过宽，请执行 chmod 600 deploy/.env.production")
    values = read_values(TARGET.read_text())
    for key in GENERATED:
        if len(values.get(key, "")) < 32:
            raise ValueError(f"{key} 未设置或长度不足 32 字符")
    if not re.fullmatch(r"[0-9a-f]{64}", values["AI_SETTINGS_ENCRYPTION_KEY"]):
        raise ValueError("AI_SETTINGS_ENCRYPTION_KEY 必须是 64 位十六进制字符串")
    if not re.fullmatch(r"[0-9a-f]+", values["POSTGRES_PASSWORD"]):
        raise ValueError("POSTGRES_PASSWORD 请使用生成的十六进制密码，避免连接串转义错误")
    studio = https(values.get("STUDIO_PUBLIC_URL", ""), True)
    lumate = https(values.get("LUMATE_PAGE_ORIGIN", ""), True)
    https(values.get("LUMATE_API_BASE_URL", ""), True)
    if studio == lumate:
        raise ValueError("Studio 和 Lumate 需要不同的浏览器来源")
    if https(values.get("LUMATE_RETURN_URL", "")) != lumate:
        raise ValueError("LUMATE_RETURN_URL 必须属于 Lumate 页面来源")
    if urlsplit(values["LUMATE_RETURN_URL"]).path != "/studio-return":
        raise ValueError("LUMATE_RETURN_URL 必须指向 /studio-return")
    if urlsplit(values.get("LUMATE_WEBHOOK_URL", "")).path != "/api/integrations/studio/v1/learning-results":
        raise ValueError("LUMATE_WEBHOOK_URL 必须指向 Lumate 的学习结果接收接口")
    https(values["LUMATE_WEBHOOK_URL"])
    port = int(values.get("STUDIO_HOST_PORT", "4320"))
    if not 1024 <= port <= 65535:
        raise ValueError("STUDIO_HOST_PORT 必须在 1024–65535 之间")
    print("配置检查通过：Studio 生产部署已具备 HTTPS 地址和配对参数；客户端标识为 school-platform。")


if __name__ == "__main__":
    try:
        if len(sys.argv) != 2 or sys.argv[1] not in ("prepare", "check"):
            raise ValueError("用法：python3 deploy/online-env.py [prepare|check]")
        {"prepare": prepare, "check": check}[sys.argv[1]]()
    except (ValueError, OSError) as exc:
        print(f"部署配置错误：{exc}", file=sys.stderr)
        sys.exit(1)
