#!/usr/bin/env python3
"""The fake Studio and fake tools of daily/tests/test_sound_replace.py: one script, four roles (upload, schedule, retire, ytauto), state in $FAKE_DIR.

  fake upload <episode> --at SLOT --replace-of OLDJOB [--video-url URL]   like bin/upload_piece.py: adds a new job to the DB, schedules it in the fake Studio, prints the JSON summary
  fake schedule --expect SLOT -- ID                                       like bin/studio_schedule.py: the Visibility card of the fake Studio
  fake retire --journal PATH -- ID                                        like bin/studio_retire.py: refuses unless the journal allows it, then the video is Private
  fake ytauto cancel JOB                                                  marks the job cancelled in the DB
$FAKE_DIR/config.json: {"fail_upload": [episode...], "fail_retire": [video id...], "busy_schedule": n, "busy_retire": n}  ($FAKE_DIR/calls.log records every call)
"""
import json, os, sqlite3, sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

FAKE = Path(os.environ["FAKE_DIR"])
YT = Path(os.environ["REPLACE_YT"])
CFG = json.loads((FAKE / "config.json").read_text()) if (FAKE / "config.json").exists() else {}
STUDIO = FAKE / "studio.json"


def studio():
    return json.loads(STUDIO.read_text()) if STUDIO.exists() else {}


def save_studio(d):
    STUDIO.write_text(json.dumps(d))


def call(tool, argv):
    with open(FAKE / "calls.log", "a") as f:
        f.write(json.dumps({"tool": tool, "argv": argv}) + "\n")


def count(name):
    f = FAKE / f"{name}.count"
    n = int(f.read_text()) if f.exists() else 0
    f.write_text(str(n + 1))
    return n


def opt(argv, name):
    return argv[argv.index(name) + 1] if name in argv else None


def upload(argv):
    call("upload", argv)
    ep, slot, old = argv[0], opt(argv, "--at"), opt(argv, "--replace-of")
    if ep.endswith("-short") and opt(argv, "--video-url"):  # like upload_piece.py: a Short's upload metadata is written before the add, whatever happens next
        f = Path(os.environ["REPLACE_KIT"]) / "episodes" / ep / "publish/metadata.upload.json"
        f.write_text(json.dumps({"title": "t", "description": f"Full breakdown: {opt(argv, '--video-url')}"}))
    if ep in CFG.get("fail_upload", []):
        print("upload_piece: the Studio check failed (fake)")
        return 1
    con = sqlite3.connect(str(YT / "state.db"))
    row = con.execute("select publish_at from jobs where id=?", (old,)).fetchone()
    title = json.loads((YT / "work" / old / "metadata.json").read_text())["title"]
    n = len([1 for _ in con.execute("select id from jobs where id like '20261222-%'")]) + 1
    job = f"20261222-{n:06x}"
    short = ep.endswith("-short")
    vid = f"{'NEWSHT' if short else 'NEWVID'}{n:05d}"
    url = f"https://youtube.com/shorts/{vid}" if short else f"https://youtu.be/{vid}"
    if short and not opt(argv, "--video-url"):
        print("upload_piece: the description has {{VIDEO_URL}}: pass --video-url")
        return 1
    if ep in CFG.get("no_url", []):  # the robot was busy: the job is added but not uploaded (status pending, no url), upload_piece exits 2
        con.execute("insert into jobs (id, source_name, video_path, status, publish_at, hints_json, approved, attempts, video_url, created_at, updated_at) values (?,?,?,?,?,?,?,?,?,?,?)",
                    (job, "final.mp4", "x", "pending", row[0], "{}", 1, 0, None, "now", "now"))
        con.commit()
        (YT / "work" / job).mkdir(parents=True, exist_ok=True)
        (YT / "work" / job / "metadata.json").write_text(json.dumps({"title": title}))
        pend = json.loads((FAKE / "pending.json").read_text()) if (FAKE / "pending.json").exists() else {}
        pend[job] = {"url": url, "vid": vid, "slot": slot}
        (FAKE / "pending.json").write_text(json.dumps(pend))
        print(json.dumps({"job": job, "url": "", "status": "pending", "episode": ep, "at": slot}))
        return 2
    con.execute("insert into jobs (id, source_name, video_path, status, publish_at, hints_json, approved, attempts, video_url, created_at, updated_at) values (?,?,?,?,?,?,?,?,?,?,?)",
                (job, "final.mp4", "x", "done", row[0], json.dumps({"_verify": {"state": "Scheduled"}}), 1, 0, url, "now", "now"))
    con.commit()
    (YT / "work" / job).mkdir(parents=True, exist_ok=True)
    (YT / "work" / job / "metadata.json").write_text(json.dumps({"title": title, "description": f"link {opt(argv, '--video-url')}"}))
    st = studio()
    d, t = datetime.strptime(slot, "%Y-%m-%d %H:%M"), None
    st[vid] = {"state": "Scheduled", "slot": slot}
    save_studio(st)
    print(json.dumps({"job": job, "url": url, "status": "done", "episode": ep, "at": slot, "studio_schedule": {"ok": True}}))
    return 0


def schedule(argv):
    call("schedule", argv)
    if count("busy_schedule") < CFG.get("busy_schedule", 0):
        print("the robot (tick or verifier) is running: try again in a minute")
        return 1
    if count("wrong_channel") < CFG.get("wrong_channel", 0):
        print("the browser is on channel UCother, not UCours, and could not be switched back; nothing was written; try again in a minute")
        return 1
    vid, slot = argv[-1], opt(argv, "--expect")
    s = studio().get(vid)
    if not s:
        print(json.dumps({"video": vid, "state": None, "ok": False}))
        return 1
    ok = s["state"] in ("Scheduled", "Public") and (slot is None or s["slot"] == slot)  # like bin/studio_schedule.py: it is happy with a Public video too, the caller must not be
    print(json.dumps({"video": vid, "state": s["state"], "date": s["slot"][:10], "time": s["slot"][11:], "ok": ok}))
    return 0 if ok else 1


def retire(argv):
    call("retire", argv)
    if count("busy_retire") < CFG.get("busy_retire", 0):
        return 75
    vid, journal = argv[-1], json.loads(Path(opt(argv, "--journal")).read_text())
    which = None
    for p in journal["pieces"].values():
        if p["old"]["video_id"] == vid and p["state"] in ("scheduled_new", "retired_old"):
            which = "old"
        if p["new"].get("video_id") == vid and p["state"] == "rollback":
            which = "new"
    if not which:
        print(json.dumps({"ok": False, "refused": "not in the journal in a state that allows it", "video": vid}))
        return 2
    if vid in CFG.get("fail_retire", []):
        print(json.dumps({"ok": False, "video": vid, "note": "the dialog did not save (fake)"}))
        return 1
    st = studio()
    if st.get(vid, {}).get("state") == "Public":
        print(json.dumps({"ok": False, "refused": "public"}))
        return 2
    st.setdefault(vid, {})["state"] = "Private"
    save_studio(st)
    print(json.dumps({"ok": True, "video": vid, "mode": "real", "which": which, "after": {"state": "Private"}}))
    return 0


def reschedule(argv):
    """like bin/studio_reschedule.py JOB SLOT --restore: a cancelled job whose video is Private is scheduled again and becomes done"""
    call("reschedule", argv)
    job, slot = argv[0], argv[1]
    con = sqlite3.connect(str(YT / "state.db"))
    status, url = con.execute("select status, video_url from jobs where id=?", (job,)).fetchone()
    vid = url.rstrip("/").split("/")[-1]
    st = studio()
    if "--restore" not in argv or status != "cancelled" or st.get(vid, {}).get("state") != "Private":
        print(json.dumps({"ok": False, "error": f"job is {status}, video {st.get(vid)}"}))
        return 2
    st[vid] = {"state": "Scheduled", "slot": slot}
    save_studio(st)
    con.execute("update jobs set status='done', hints_json=? where id=?", (json.dumps({"_verify": {"state": "Scheduled"}}), job))
    con.commit()
    print(json.dumps({"ok": True, "job": job}))
    return 0


def ytauto(argv):
    call("ytauto", argv)
    con = sqlite3.connect(str(YT / "state.db"))
    pending = FAKE / "pending.json"
    if argv[0] == "cancel":
        con.execute("update jobs set status='cancelled' where id=?", (argv[1],))
        con.commit()
        print(f"{argv[1]} cancelled")
        return 0
    if argv[0] == "upload":
        if count("busy_upload") < CFG.get("busy_upload", 0):
            print("a tick is running; try again in a minute")
            return 1
        info = json.loads(pending.read_text())[argv[1]]
        con.execute("update jobs set status='done', video_url=? where id=?", (info["url"], argv[1]))
        con.commit()
        st = studio()
        st[info["vid"]] = {"state": "Scheduled", "slot": info["slot"]}
        save_studio(st)
        print(f"{argv[1]}: done {info['url']}")
        return 0
    if argv[0] == "verify":
        print("verify: ok")
        return 0
    if argv[0] == "show":
        row = con.execute("select status, video_url from jobs where id=?", (argv[1],)).fetchone()
        print(f"id:        {argv[1]}\nstatus:    {row[0]}\nurl:       {row[1] or '-'}")
        return 0
    return 9


if __name__ == "__main__":
    role = sys.argv[1]
    sys.exit({"upload": upload, "schedule": schedule, "retire": retire, "reschedule": reschedule, "ytauto": ytauto}[role](sys.argv[2:]))
