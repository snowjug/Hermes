"""shared paths for the capture scripts of 2026-12-30-freewebsites (the rework of 29 Dec).  New recordings go to this run's
folder; the recordings of the first run (r20261229-2150-1/work/cap) are reused by storyboard.py, not re-recorded."""
import pathlib
import sys

EP = pathlib.Path(__file__).resolve().parents[1]
KIT = EP.parents[1]
sys.path.insert(0, str(KIT / "longform"))

RUN = pathlib.Path.home() / "hermes-run/daily/runs/r20261230-1107-1"
OUT = RUN / "work/cap"
DL = RUN / "work/downloads"
OUT.mkdir(parents=True, exist_ok=True)
DL.mkdir(parents=True, exist_ok=True)

from capture import Recorder  # noqa: E402


def recorder(name, **kw):
    return Recorder(OUT, name, **kw)


def save_download(download, name):
    path = DL / name
    download.save_as(str(path))
    print("downloaded", path.name, path.stat().st_size)
    return path
