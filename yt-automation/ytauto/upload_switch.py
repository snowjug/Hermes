"""Which way videos go up: `upload_method: browser | api` in config.yaml (default browser), overridable per channel
under `api.channels.<name>.upload_method`.

Stdlib and PyYAML only, so the Legacy Storia and Ramayan pipelines can read the switch from their own venv without
loading anything else of ytauto.
"""

from __future__ import annotations

from pathlib import Path

import yaml

METHODS = ("browser", "api")


def method_for(raw: dict, channel: str) -> str:
    per_channel = ((raw.get("api") or {}).get("channels") or {}).get(channel) or {}
    value = str(per_channel.get("upload_method") or raw.get("upload_method") or "browser").strip().lower()
    if value not in METHODS:
        raise ValueError(f"upload_method must be browser or api, got {value!r} (channel {channel})")
    return value


def read(config: Path, channel: str) -> str:
    raw = (yaml.safe_load(config.read_text(encoding="utf-8")) or {}) if config.exists() else {}
    return method_for(raw, channel)
