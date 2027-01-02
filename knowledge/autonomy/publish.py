#!/usr/bin/env python3
"""Publish the factories' code and knowledge to the public repo, fast-forward only.

usage: publish.py [--dry-run]

Code: what changed on the VM's `daily` branch since the last publish.
Knowledge: a fixed list of files from the live folders, copied under knowledge/.
Nothing is pushed if a gate finds a secret, an address, media or a private file.
"""
import fcntl
import glob
import json
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

HOME = Path.home()
PUB = HOME / "publish"
CLONE = PUB / "Hermes"
SOURCE = HOME / "hermes-run" / "Hermes"  # read only
STATE = PUB / "state.json"
MASK = PUB / "mask.txt"  # private strings (server address...), never published
PRIVATE_NOTES = PUB / "drop-private.txt"  # regexes for notes that stay off the public repo
AUTHOR = ["-c", "user.name=Atharv Shukla", "-c", "user.email=201610522+snowjug@users.noreply.github.com"]
TRAILER = "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"

KNOWLEDGE = [  # (source glob under $HOME, folder in the repo)
    ("foreman/kb/*.md", "knowledge"),
    ("legacystoria-run/factory/LEARNINGS.md", "knowledge/legacy-storia"),
    ("legacystoria-run/factory/GROWTH.md", "knowledge/legacy-storia"),
    ("legacystoria-run/factory/CALENDAR.md", "knowledge/legacy-storia"),
    ("legacystoria-run/factory/REVIEW.md", "knowledge/legacy-storia"),
    ("legacystoria-run/factory/STATS.md", "knowledge/legacy-storia"),
    ("legacystoria-run/factory/LICENSES.md", "knowledge/legacy-storia"),
    ("legacystoria-run/factory/STORIES-ADDENDUM-1.md", "knowledge/legacy-storia"),
    ("legacystoria-run/factory/reviews/*.md", "knowledge/legacy-storia/reviews"),
    ("legacystoria-run/factory/reviews/history.csv", "knowledge/legacy-storia/reviews"),
    ("legacystoria-run/voice-lab/REPORT.md", "knowledge/voice"),
    ("legacystoria-run/voice-lab/FINDINGS.md", "knowledge/voice"),
    ("hermes-run/daily/ANALYTICS.md", "knowledge/tool-man"),
    ("hermes-run/daily/NEW-FORMAT.md", "knowledge/tool-man"),
    ("mytho/SERIES-katha.md", "knowledge/mytho"),
    ("research/PLAYBOOK.md", "knowledge/research"),
    ("research/REPORT.md", "knowledge/research"),
    ("research/top.json", "knowledge/research"),
    ("research/scan.py", "knowledge/research"),
    ("research/AUDIENCE.md", "knowledge/research"),
    ("research/IDEAS.md", "knowledge/research"),
    ("epics/kb/*.md", "knowledge/epics"),
    ("study/STUDY.md", "knowledge/study"),
    ("study/REPORT.md", "knowledge/study"),
    ("study/ADOPT-legacy.md", "knowledge/study"),
    ("study/ADOPT-toolman.md", "knowledge/study"),
    ("story/PLAYBOOK.md", "knowledge/storytelling"),
    ("story/QUALITY.md", "knowledge/storytelling"),
    ("story/RESOURCES.md", "knowledge/storytelling"),
    ("story/LESSONS-*.md", "knowledge/storytelling"),
    ("story/LOG.md", "knowledge/storytelling"),
    ("story/NEW-RULES.md", "knowledge/storytelling"),
    ("story/SOUND-PICKS.md", "knowledge/storytelling"),
    ("story/RISHI-VOICE.md", "knowledge/storytelling"),
    ("growth/SEO.md", "knowledge/growth"),
    ("horror/SERIES-horror.md", "knowledge/horror"),
    ("audit/video_qa.sh", "knowledge/quality"),
    ("audit/smooth_check.py", "knowledge/quality"),
    ("growth/DECISIONS.md", "knowledge/growth"),
    ("growth/EXPERIMENTS.md", "knowledge/growth"),
    ("growth/PROACTIVE.md", "knowledge/growth"),
    ("growth/QUESTIONS.md", "knowledge/growth"),
    ("growth/MONTH-TEST.md", "knowledge/growth"),
    ("growth/DILEMMA-TEST.md", "knowledge/growth"),
    ("narrator/RECIPE.md", "knowledge/voice"),
    ("narrator/samples/README.md", "knowledge/voice/narrator-samples"),
    (".copilot/skills/yt-*/SKILL.md", "knowledge/skills/*"),
    ("publish/skills-LICENSE", "knowledge/skills/LICENSE"),
    ("publish/skills-NOTICE.md", "knowledge/skills/NOTICE.md"),
    (".copilot/agents/youtube-strategist.agent.md", "knowledge/agents"),
    ("foreman/FOREMAN-BRIEF.md", "knowledge/autonomy"),
    ("foreman/run.sh", "knowledge/autonomy"),
    ("foreman/shift.sh", "knowledge/autonomy"),
    ("publish/publish.py", "knowledge/autonomy"),
]
TEXT = {".md", ".csv", ".txt", ".json", ".py", ".sh", ".ts", ".tsx", ".js", ".mjs", ".yaml", ".yml", ".toml", ".svg", ".css", ".html"}
PROSE = {".md", ".csv", ".txt"}
DROP = re.compile(r"OAuth token|Copilot token|printed into a session|treat it as exposed|rotate it when|Audience:|\d+% male|aged \d\d-\d\d|\bwtf\b|fuck|\bfck|\bshit\b", re.I)
MEDIA = re.compile(r"\.(mp4|mov|webm|mkv|mp3|wav|m4a|ogg|flac|gguf|onnx|pt|bin|safetensors|zip|gz)$", re.I)
PRIVATE = re.compile(r"(^|/)(OWNER-TODO[^/]*|MORNING-REPORT[^/]*|NEEDS-OWNER[^/]*|state\.db|\.env)$|\.(key|pem)$|cookies|secrets/|browser-profile/", re.I)
SECRET = re.compile(r"ghp_[A-Za-z0-9]{20}|gho_[A-Za-z0-9]{20}|ghs_[A-Za-z0-9]{20}|github_pat_\w{20}|\bsk-[A-Za-z0-9_-]{20}|\bsk_[A-Za-z0-9]{32}|AIza[0-9A-Za-z_-]{30}|xox[baprs]-\w{10}"
                    r"|BEGIN [A-Z ]*PRIVATE KEY|Bearer [A-Za-z0-9._-]{24,}|(api[_-]?key|token|secret|password)[\"' ]*[=:][\"' ]*[A-Za-z0-9_-]{20,}", re.I)
EMAIL = re.compile(r"[A-Za-z0-9._%-]{2,}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.(com|net|org|io|in|dev|ai|edu|gov|co)\b")
IPV4 = re.compile(r"(?<![\d.])((?:\d{1,3}\.){3}\d{1,3})(?![\d.])")
OWNER_QUOTE = re.compile(r'(\bowner\b(?!/)[^"`\n]{0,60}?(?:[:,]|\bsaid))\s*"[^"]{8,600}"'
                         r'(?:\s*(?:[,;&+]|and)\s*"[^"]{8,600}")*', re.I)  # their words stay private


def git(*args, cwd=CLONE, check=True, binary=False):
    p = subprocess.run(["git", *args], cwd=cwd, capture_output=True)
    if check and p.returncode:
        raise RuntimeError(f"git {args[0]} failed: {p.stderr.decode(errors='replace')[:400]}")
    out = p.stdout if binary else p.stdout.decode(errors="replace").strip()
    return out if check else (p.returncode, out)


def mask_terms():
    return [t.strip() for t in MASK.read_text().splitlines() if t.strip()] if MASK.exists() else []


def secret_values():
    values = []
    for f in glob.glob(str(HOME / "hermes-run" / "secrets" / "*")):
        try:
            values += [s.strip() for s in Path(f).read_text(errors="ignore").splitlines() if len(s.strip()) >= 16]
        except OSError:
            pass
    return values


def clean(path, data):
    """The public version of one file's bytes (None stays None)."""
    if data is None or Path(path).suffix.lower() not in TEXT:
        return data
    text = data.decode("utf-8", errors="surrogateescape")
    for term in mask_terms():
        text = text.replace("tgdev@" + term, "USER@VM-ADDRESS").replace(term, "VM-ADDRESS")
    if Path(path).suffix.lower() in PROSE:
        text = "".join(line for line in text.splitlines(keepends=True) if not DROP.search(line))
        text = drop_private_blocks(text)
        text = OWNER_QUOTE.sub(r'\1 "…"', text)
    return text.encode("utf-8", errors="surrogateescape")


def drop_private_blocks(text):
    """Leave out whole paragraphs, list items or table rows that match a pattern in drop-private.txt."""
    patterns = [p.strip() for p in PRIVATE_NOTES.read_text().splitlines() if p.strip()] if PRIVATE_NOTES.exists() else []
    if not patterns:
        return text
    blocks = [[]]
    for line in text.splitlines(keepends=True):
        if blocks[-1] and (not line.strip() or re.match(r"\s*([-*#|>]|\d+\.\s)", line)):
            blocks.append([])
        blocks[-1].append(line)
    private = re.compile("|".join(patterns), re.I)
    return "".join("".join(b) for b in blocks if not private.search(" ".join(line.strip() for line in b)))


def blob(rev, path):
    code, out = git("cat-file", "blob", f"{rev}:{path}", check=False, binary=True)
    return out if code == 0 else None


def merge3(ours, base, theirs):
    with tempfile.TemporaryDirectory() as d:
        files = []
        for name, data in (("ours", ours), ("base", base), ("theirs", theirs)):
            Path(d, name).write_bytes(data or b"")
            files.append(str(Path(d, name)))
        p = subprocess.run(["git", "merge-file", "-p", *files], capture_output=True)
    return p.stdout if p.returncode == 0 else None


def write(path, data):
    target = CLONE / path
    if data is None:
        if target.exists():
            target.unlink()
        return
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)


def sync_code(state):
    """Bring the VM's new work onto the public tree, file by file. Returns (new commit, subjects, skipped)."""
    base = state["vm_commit"]
    git("fetch", "-q", str(SOURCE), "daily")
    new = git("rev-parse", "FETCH_HEAD")
    if new == base:
        return base, [], []
    if git("merge-base", "--is-ancestor", base, new, check=False)[0]:
        return base, [], [f"daily no longer contains {base[:9]}: code not synced"]
    skipped = []
    for path in git("diff", "--name-only", "--no-renames", "-z", base, new, binary=True).decode().split("\0"):
        if not path or PRIVATE.search(path) or MEDIA.search(path):
            continue
        old, latest = clean(path, blob(base, path)), clean(path, blob(new, path))
        public = (CLONE / path).read_bytes() if (CLONE / path).is_file() else None
        if public == latest:
            continue
        if public == old or clean(path, public) == old:
            write(path, latest)
            continue
        merged = merge3(public, old, latest) if public is not None and latest is not None else None
        if merged is None:
            skipped.append(f"{path}: changed on GitHub and on the VM, kept the GitHub version")
        else:
            write(path, merged)
    subjects = git("log", "--format=- %s", f"{base}..{new}").splitlines()
    return new, subjects, skipped


def sync_knowledge():
    shutil.rmtree(CLONE / "knowledge", ignore_errors=True)
    for pattern, dest in KNOWLEDGE:
        for src in sorted(glob.glob(str(HOME / pattern))):
            src = Path(src)
            if dest.endswith("/*"):
                path = f"{dest[:-2]}/{src.parent.name}/{src.name}"
            elif Path(dest).name in ("LICENSE", "NOTICE.md"):
                path = dest
            else:
                path = f"{dest}/{src.name}"
            data = clean(path if Path(path).suffix else path + ".txt", src.read_bytes())
            data = data.replace(str(HOME).encode(), b"~")
            write(path, data)


def sweep_private_notes():
    """Re-apply drop_private_blocks to prose that an earlier run already published."""
    for path in git("ls-files", "-z", binary=True).decode().split("\0"):
        target = CLONE / path
        if path and target.suffix.lower() in PROSE and target.is_file():
            data = target.read_bytes()
            swept = drop_private_blocks(data.decode("utf-8", errors="surrogateescape")).encode("utf-8", errors="surrogateescape")
            if swept != data:
                target.write_bytes(swept)


def gate():
    """Problems in what is about to be committed. Names files and rules, never the matched text."""
    problems = set()
    secrets = secret_values() + mask_terms()
    changed = git("diff", "--cached", "--name-only", "--diff-filter=AMR", "-z", binary=True).decode().split("\0")
    for path in filter(None, changed):
        if PRIVATE.search(path):
            problems.add(f"{path}: private file")
        if MEDIA.search(path):
            problems.add(f"{path}: media or model file")
        if (CLONE / path).stat().st_size > 1_500_000:
            problems.add(f"{path}: over 1.5 MB")
        added = git("diff", "--cached", "-U0", "--no-color", "--text", "--", path, binary=True).decode(errors="replace")
        lines = "\n".join(l[1:] for l in added.splitlines() if l.startswith("+") and not l.startswith("+++"))
        if Path(path).suffix.lower() not in TEXT:
            lines = ""
        if SECRET.search(lines):
            problems.add(f"{path}: looks like a key or token")
        if any(s in lines for s in secrets):
            problems.add(f"{path}: contains a private value")
        if any(not m.group(0).startswith(("git@", "noreply@")) and "users.noreply" not in m.group(0) for m in EMAIL.finditer(lines)):
            problems.add(f"{path}: e-mail address")
        for ip in IPV4.findall(lines):
            a, b = (int(x) for x in ip.split(".")[:2])
            private = a in (0, 10, 127) or (a, b) in ((192, 168), (169, 254)) or (a == 172 and 16 <= b <= 31)
            if not private and not ip.endswith(".0.0") and all(int(x) < 256 for x in ip.split(".")):
                problems.add(f"{path}: public IP address")
    return sorted(problems)


def note(text):
    (PUB / "LAST.md").write_text(f"# Last publish: {time.strftime('%Y-%m-%d %H:%M UTC', time.gmtime())}\n\n{text}\n")
    print(text)


def publish(dry_run):
    state = json.loads(STATE.read_text())
    for attempt in (1, 2):
        git("fetch", "-q", "origin")
        git("checkout", "-q", "-B", "main", "origin/main")
        git("reset", "-q", "--hard", "origin/main")
        git("clean", "-qfdx")
        new, subjects, skipped = sync_code(state)
        sync_knowledge()
        sweep_private_notes()
        git("add", "-A")
        problems = gate()
        if problems:
            git("reset", "-q", "--hard", "origin/main")
            note("BLOCKED, nothing pushed:\n" + "\n".join(f"- {p}" for p in problems))
            return 2
        files = git("diff", "--cached", "--name-only").splitlines()
        report = "\n".join([f"{len(files)} files changed"] + [f"- skipped {s}" for s in skipped])
        if dry_run:
            note("DRY RUN, nothing pushed: " + report + "\n" + "\n".join(files[:80]))
            return 0
        if files:
            title = f"Factory sync {time.strftime('%d %b %H:%M UTC', time.gmtime())}: " + (f"{len(subjects)} VM commits and knowledge" if subjects else "knowledge update")
            body = clean("message.md", "\n".join(subjects).encode()).decode(errors="replace")
            git(*AUTHOR, "commit", "-q", "-m", title, "-m", f"{body}\n\n{TRAILER}".strip())
            code, _ = git("push", "-q", "origin", "HEAD:main", check=False)
            if code:
                if attempt == 1:
                    continue
                note("Push rejected twice; will retry next run.")
                return 1
        STATE.write_text(json.dumps({"vm_commit": new, "public_commit": git("rev-parse", "HEAD")}) + "\n")
        note(f"OK, public main is {git('rev-parse', '--short', 'HEAD')}: {report}")
        return 0


def main():
    PUB.mkdir(exist_ok=True)
    with open(PUB / ".lock", "w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        try:
            return publish("--dry-run" in sys.argv[1:])
        except Exception as e:
            note(f"FAILED: {type(e).__name__}: {e}")
            return 1


if __name__ == "__main__":
    sys.exit(main())
