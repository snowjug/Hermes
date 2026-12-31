# 9 Chrome tricks (quiet profile): a soft click where a click or key press happens on screen, a soft ding or pop on
# the result, about two a minute. Times come from the shot list (<run>/work/shots.json, storyboard.py) and the voice.
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items()})
g = lambda n, d=0.0: _cat[n]["gain_db"] + d
RUN = Path.home() / "hermes-run/daily/runs/r20261231-0250-1"
SPEC = json.loads((RUN / "work/shots.json").read_text(encoding="utf-8"))
if SPEC.get("estimate"):
    raise SystemExit("shots.json is on estimated times: run storyboard.py after the voice")
POS = {l["id"]: k for k, l in enumerate(json.loads((Path(EP) / "script.json").read_text(encoding="utf-8"))["lines"])}
_TAGS = {}


def fold(s):
    return "".join(ch for ch in s.lower() if ch.isalnum())


def W(n, word):
    """start of a word of the script line named n"""
    found = [w for w in LY[POS[n]]["words"] if fold(w["w"]) == fold(word)]
    if not found:
        raise SystemExit(f"line {n} has no word {word!r}")
    return found[0]["start"]


def tags(src):
    if src not in _TAGS:
        _TAGS[src] = [e["tag"] for e in json.loads(Path(SPEC["sources"][src]).read_text())["events"] if "offset" in e]
    return _TAGS[src]


def shown(src, tag):
    """when a frame with this tag is first on screen"""
    for sh in SPEC["shots"]:
        if sh.get("source") != src or sh.get("kind") != "screen":
            continue
        for u, i, *_ in sh.get("frames", []):
            if tags(src)[i] == tag:
                return sh["t0"] + u * (sh["t1"] - sh["t0"])
    raise SystemExit(f"{src}: {tag!r} is never on screen")


def key(label):
    """when the keycaps are pressed down on screen"""
    for sh in SPEC["shots"]:
        for k in sh.get("keys", []):
            if "+".join(k["labels"]) == label:
                return sh["t0"] + k["in"] * (sh["t1"] - sh["t0"]) + (k.get("press") or 0.0)
    raise SystemExit(f"no keycaps {label!r}")


hit = lambda t, name, d=0.0: S.hit(t, name, g(name, d))

hit(W("h4", "Three"), "ui_pop", 2.0)
hit(key("Ctrl+Shift+T"), "key_enter", 1.0)
hit(W("a5", "There"), "success_ding", 1.0)
hit(shown("reading", "read:menu:after"), "mouse_click")
hit(shown("toast", "alert"), "ui_pop", 2.0)          # the website alert slides in
hit(W("b7", "Look"), "success_ding", 1.0)
hit(shown("alerts", "notif:blocked"), "mouse_click")
hit(W("c11", "Done"), "ui_confirm")
hit(shown("link", "copy:after"), "mouse_click")
hit(W("d9", "jumps"), "success_ding", 1.0)
hit(W("e5", "473"), "ui_pop", 2.0)
hit(shown("split", "split:pick:after"), "mouse_click")
hit(W("f7", "there"), "success_ding", 1.0)
hit(key("Ctrl+Shift+A"), "key_enter", 1.0)
hit(W("g6", "there"), "ui_confirm")
hit(shown("saver", "saver:balanced"), "mouse_click")
hit(W("i7", "circle"), "ui_pop", 2.0)
hit(shown("lens", "copy:after"), "mouse_click")
hit(shown("lens", "note:pasted"), "success_ding", 1.0)
for o in SPEC["overlays"]:  # the subscribe card's own click
    if o.get("kind") == "subscribe":
        hit(o["t0"] + 0.93, "mouse_click", -2.0)
