"""Load config.yaml, fill defaults, and resolve paths relative to the project root."""

from __future__ import annotations

import copy
import os
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

import yaml

from .upload_switch import method_for

PROJECT_ROOT = Path(__file__).resolve().parent.parent

DEFAULTS: dict[str, Any] = {
    "paths": {
        "inbox": "inbox",
        "work": "work",
        "logs": "logs",
        "browser_profile": "browser-profile",
    },
    "timezone": "UTC",
    "upload_method": "browser",  # browser: the Studio robot; api: the YouTube Data API (youtube_api.py)
    "api": {
        "secrets_dir": "~/hermes-run/secrets",  # youtube-client.json and youtube-token-<channel>.json (mode 600)
        "login_port": 8765,  # `ytauto api-login` waits here; approve through `ssh -L 8765:localhost:8765`
        # name -> {channel_id, category_id, policy_hold, upload_method (overrides the line above)}
        "channels": {},
    },
    "publish": {
        "mode": "youtube_schedule",
        "slots": ["18:00"],
        "days": ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
        "min_lead_minutes": 60,
        "upload_ahead_hours": 48,
        "visibility": "public",
        "made_for_kids": False,
        "require_approval": False,
    },
    "transcription": {
        "enabled": True,
        "model": "small",
        "language": None,
        "device": "cpu",
        "compute_type": "int8",
    },
    "metadata": {
        "claude_path": None,
        "model": "sonnet",
        "max_budget_usd": 0.5,
        "language": "English",
        "channel": "",
        "style": "",
        "default_tags": [],
        "footer": "",
    },
    "uploader": {
        "studio_url": "https://www.youtube.com/upload",
        "browser_channel": "chrome",
        "headless": False,
        "slow_mo_ms": 120,
        "step_timeout_seconds": 90,
        "upload_timeout_minutes": 90,
        "confirm_timeout_seconds": 120,
        "checks_timeout_seconds": 600,
        # The channel every write must go to (empty = no check). See uploader.ensure_channel.
        "channel_id": "",
        "channel_handle": "",
    },
    "verify": {
        "list_timeout_seconds": 40,  # how long Studio's Content list may take to show its rows
        "max_pages": 40,
        "max_fix_attempts": 3,  # tries to finish one Draft before only reporting it
        "time_tolerance_minutes": 1,  # a Scheduled row may differ from the job's slot by this much
        "slot_grace_minutes": 15,  # a row still Scheduled this long after its slot is a problem
        "recheck_after_slot_minutes": 10,  # this long after its slot, a right Scheduled one is checked on the public oEmbed
        "max_minutes": 20,  # time budget of one run (it holds the tick's lock meanwhile)
    },
    "retry": {"max_attempts": 3, "backoff_minutes": [10, 60, 240], "wrong_channel_minutes": 10},
    "notify": {"hermes_target": None},
    "instagram": {
        "username": None,
        "base_url": "https://www.instagram.com/",
        "ai_label": True,
        "post_timeout_minutes": 15,
    },
}

VALID_MODES = {"youtube_schedule", "at_slot"}
VALID_VISIBILITY = {"public", "unlisted", "private"}
VIDEO_EXTENSIONS = {".mp4", ".mov", ".mkv", ".webm", ".avi", ".m4v", ".wmv", ".flv", ".mpeg", ".mpg"}


def _merge(base: dict, override: dict) -> dict:
    out = copy.deepcopy(base)
    for key, value in (override or {}).items():
        if isinstance(value, dict) and isinstance(out.get(key), dict):
            out[key] = _merge(out[key], value)
        else:
            out[key] = value
    return out


@dataclass
class Config:
    raw: dict[str, Any]
    root: Path

    @property
    def tz(self) -> ZoneInfo:
        return ZoneInfo(self.raw["timezone"])

    def path(self, name: str) -> Path:
        p = Path(self.raw["paths"][name])
        return p if p.is_absolute() else (self.root / p)

    @property
    def db_path(self) -> Path:
        return self.root / "state.db"

    @property
    def publish(self) -> dict[str, Any]:
        return self.raw["publish"]

    @property
    def transcription(self) -> dict[str, Any]:
        return self.raw["transcription"]

    @property
    def metadata(self) -> dict[str, Any]:
        return self.raw["metadata"]

    @property
    def uploader(self) -> dict[str, Any]:
        return self.raw["uploader"]

    @property
    def retry(self) -> dict[str, Any]:
        return self.raw["retry"]

    @property
    def notify(self) -> dict[str, Any]:
        return self.raw["notify"]

    @property
    def instagram(self) -> dict[str, Any]:
        return self.raw["instagram"]

    def ensure_dirs(self) -> None:
        for name in ("inbox", "work", "logs", "browser_profile"):
            self.path(name).mkdir(parents=True, exist_ok=True)


def load_config(path: str | os.PathLike | None = None) -> Config:
    cfg_path = Path(path or os.environ.get("YTAUTO_CONFIG") or PROJECT_ROOT / "config.yaml").resolve()
    user = {}
    if cfg_path.exists():
        user = yaml.safe_load(cfg_path.read_text(encoding="utf-8")) or {}
    raw = _merge(DEFAULTS, user)

    mode = raw["publish"]["mode"]
    if mode not in VALID_MODES:
        raise ValueError(f"publish.mode must be one of {sorted(VALID_MODES)}, got {mode!r}")
    if raw["publish"]["visibility"] not in VALID_VISIBILITY:
        raise ValueError(f"publish.visibility must be one of {sorted(VALID_VISIBILITY)}")
    for name in (raw["api"].get("channels") or {}) or [""]:
        method_for(raw, name)  # fails on a typo in upload_method
    ZoneInfo(raw["timezone"])  # fail fast on a bad zone name
    return Config(raw=raw, root=cfg_path.parent)
