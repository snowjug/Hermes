# DAILY-SPEC: the Tool Man daily factory
Owner order, Sat 19 Dec 2026 ~23:00 IST. THE OWNER IS GOING TO SLEEP: nobody answers questions until morning. Decide, record the decision in
~/hermes-run/PROGRESS.md, keep going. Never type a password, never complete a Google verification, never `git push`.

## 1. The order (owner's own words)
- "Make sure it runs everyday and takes misc topic for video and automatically posts vids and shorts or schedules it everyday."
- "i want two vids 2 shorts per day"
- "run in tmux vm this session i am going to sleep"  => everything runs on THIS VM inside tmux + cron. Nothing may depend on the owner's laptop.
- Earlier standing orders: credits are unlimited; videos must be of outstanding level; agents on this VM run in autopilot with claude-sonnet-5.6 (owner, 22 Dec),
  max reasoning effort, long_context (1M) (same flags as ~/hermes-run/bin/start-agent2.sh).

## 2. Cadence and slots (IST = Asia/Kolkata, the ytauto config time zone)
NEW FORMAT AND PACE (owner, 29 Dec; daily/NEW-FORMAT.md, overrides everything below that conflicts): long videos of 8.5-11 min on Tue and Fri at 20:00 (the first on Sat 2 Jan), each with a Short cut from it at
22:00; one Short a day of its own at 22:00, and on long-video days one at 16:00 too; Sunday becomes a long-video day only while daily/SUNDAY-LONG exists (the daily review creates it when the last two long
videos were finished at least a day before their slot, and removes it otherwise). Developer tools are out; quality over volume. The calendar lives in bin/next_pair_slots.py; long videos are built 5 days ahead,
Shorts 3; one long-video builder and at most one Short builder at a time (RUNBOOK sections 20 and 21).
(History: from Wed 30 Dec one Short a day and a video every 3rd day, lead 26 Dec; before that 2 videos + 2 Shorts a day.)
Every day, forever (until the owner pauses it): 2 videos + 2 Shorts about 2 DIFFERENT "misc" topics (section 5), each topic = one PAIR (video + its Short).
  Pair A: VIDEO 14:00, SHORT 16:00        Pair B: VIDEO 20:00, SHORT 22:00        (Short = video + 120 min; the video always goes first.)
Rules kept from the batch (batch/schedule.md): video first (its URL goes into the Short's "Full breakdown:" line), no slot closer than 60 min to another,
never queue a slot less than 60 min away; the robot uploads early and YouTube publishes at the slot (the VM and the laptop need not be on at the slot).
Queue as of Sat 22:48 IST (all verified in Studio as Scheduled, job records updated; do NOT touch these 9 jobs):
  Sat 19  DeskDive video 20:00 + Short 22:00 (PUBLIC)         Sun 20  Liquid Glass video 14:00 + Short 16:00 | Argus video 20:00 + Short 22:00
  Mon 21  FREE 14:00/16:00 | Cloud Lab video 20:00 + Short 22:00      Tue 22 onward: everything FREE.
(I moved Liquid Glass and Cloud Lab earlier with ~/hermes-run/bin/studio_reschedule.py <job> "YYYY-MM-DD HH:MM" [--dry-run]; it changes Studio AND the job record
and clears the verifier marker. Use it only if a slot must move later.)

## 2b. Runway and throughput logic (supervisor)
- A pair is "taken" when a ytauto job (status not failed/cancelled) has publish_at == that pair's VIDEO slot, or an unexpired reservation exists.
- TARGET_PAIRS_AHEAD = 6 (3 days). MAX_PARALLEL_BUILDERS = 2. Launch a new builder when  taken_pairs_ahead + running_builders < TARGET  and
  running_builders < MAX_PARALLEL and no PAUSE file and resource guards pass (MemAvailable >= 6 GB, disk free >= 10 GB).
- Right now taken_pairs_ahead = 3 (Sun A, Sun B, Mon B)  => launch 2 builders immediately. The first finished pair takes the earliest free pair slot at ITS upload time
  (Mon 21 Dec 14:00/16:00 if it is uploaded before ~11:30 Mon (min lead 150 min), else Tue 14:00/16:00 ...). A gap on a day is acceptable; a low-quality or untrue piece is NOT.

## 3. Components to build (all on this VM). Keep them small, boring, tested.
Environment facts: the VM clock and cron run in UTC; use zoneinfo("Asia/Kolkata") for every slot calculation (DB publish_at is UTC ISO). Cron has a minimal PATH: use absolute paths
(/usr/bin/python3, /usr/bin/tmux, /usr/bin/flock, ~/.local/bin for copilot). tmux from cron works with the default socket of user tgdev.
1. ~/hermes-run/bin/next_pair_slots.py  [--claim RUNID] [--min-lead-min 150] [--now "YYYY-MM-DD HH:MM"] [--runway]
   Reads yt-automation/state.db (jobs: publish_at UTC; ignore status failed/cancelled) + ~/hermes-run/daily/slot_reservations.json (flock ~/hermes-run/daily/.slots.lock;
   a reservation expires after 4 h). Prints one JSON line {"day":"2026-12-21","pair":"A","video_at":"2026-12-21 14:00","short_at":"2026-12-21 16:00"} = the earliest free pair whose
   video slot is >= now + min-lead. A slot is taken if any job's publish_at is within 59 min of the video slot or the Short slot. --claim writes the reservation atomically.
   --runway prints {"taken_pairs_ahead":N,"first_free":{...}}.
2. ~/hermes-run/bin/topic_claim.py  claim|release|publish|list   (state: ~/hermes-run/daily/topics.jsonl, flock)
   claim --run RUNID --name "X" --repo owner/name --category "C": exit 0 and append, or exit 2 with the reason when: same repo or normalised name already used (SEED it from ALL episodes in
   Motion_as_kit/episodes (23 older + the 9 of Dec 2026), batch/PLAN.md, the DB titles, plus the channel's older Shorts); same category as any of the last 4 claims; or a 2nd AI/LLM-agent topic
   within 24 h. release = a failed run frees its topic. publish = records video/short URLs and slots.
3. ~/hermes-run/daily/RUNBOOK.md   the PAIR-BUILDER runbook (section 6). You write it, you know the production best: distil batch/builders/COMMON.md + SHORT.md, BRIEF2.md section 1 and both
   addenda, BATCH-HANDOFF.md "what I would improve", the lessons in PROGRESS.md / README into ONE self-contained procedure with exact commands. The builder is now a TOP-LEVEL session: it owns its
   git commits (through a flock wrapper you provide, e.g. bin/gitlock git ...; never push), runs its own critic sub-agents, uploads and verifies.
4. ~/hermes-run/bin/start-pair.sh RUNID   launches ONE builder in the current terminal: cd ~/hermes-run/Hermes; same flags and deny rules as start-agent2.sh but
   --max-autopilot-continues 1000000, --log-dir ~/hermes-run/copilot-logs, and a prompt that says: "You are pair builder RUNID for the Tool Man channel. Read ~/hermes-run/daily/DAILY-SPEC.md
   and ~/hermes-run/daily/RUNBOOK.md and follow the runbook. Your run folder is ~/hermes-run/daily/runs/RUNID. Continue from whatever is on disk. Never ask questions."
5. ~/hermes-run/bin/daily_supervisor.py  (deterministic, no LLM; python3 stdlib only). Run from cron  */10 * * * *  and  @reboot (after sleep 90), always under
   flock -n ~/hermes-run/daily/.supervisor.lock. Each run, in this order, never raising (catch everything, log it):
   a. PAUSE file (~/hermes-run/daily/PAUSE) => launch nothing new, still monitor. STOP file => also stop builders (tmux kill-window of its own pair-* windows only).
   b. Services: tmux session `hermes` exists (create it if missing); render-queue daemon alive (`python3 ~/hermes-run/bin/rq daemon` in tmux window `rq`; start it if not); the crontab still has the
      ytauto tick and verify lines (re-add them if missing; NEVER remove other lines, never `crontab -r`; Beekeeper's @reboot line must survive).
   c. Guards: MemAvailable, disk free, load; yt-automation NEEDS_LOGIN marker => write ALERT.md ("owner must run ytauto login") and launch nothing new; Tailgate/Beekeeper windows are never touched.
   d. Builders = tmux windows named pair-<RUNID> in session hermes, each with run folder ~/hermes-run/daily/runs/<RUNID>/ { meta.json, STATUS.json (written by the builder: stage, updated, piece info),
      LOG.md, and finally DONE or FAILED (+REASON.txt) }. A builder whose copilot process is gone and has no DONE/FAILED is restarted in a NEW window (attempt+1, max 3); the run folder is reused.
      Stuck: process alive but no write in the run folder for 3 h and no job for it in the render queue => send a nudge line with tmux send-keys; 60 min later still nothing => kill that
      window and restart (attempt+1). Hard time-box: 20 h from first launch => mark FAILED (REASON.txt), release its topic claim, close the window.
   e. DONE/FAILED handling: close the finished window (frees ~2.5 GB RAM); on FAILED count it; after 2 FAILED runs in 24 h stop launching and write ALERT.md.
   f. Launch decision (section 2b). New run id r<YYYYMMDD>-<HHMM>-<n>. Window: tmux new-window -d -t hermes: -n pair-<RUNID> "bash ~/hermes-run/bin/start-pair.sh <RUNID>; echo '[builder exited]'; exec bash".
      If a folder-trust prompt ever appears in a new window, send Enter once (the repo folder is already trusted, so normally none appears).
   g. Housekeeping: for episodes whose job is done and whose slot is > 36 h in the past, delete only out/picture_parts, out/final_v*.mp4 fallbacks and frames/ caches (keep final.mp4,
      publish/, scripts, qa_sheet.jpg); delete yt-automation/work/<job> copies > 7 days old only if the job is done and verified Public. Print what it would free; --dry-run supported.
   h. Writes ~/hermes-run/daily/heartbeat.json and ~/hermes-run/daily/STATUS.md (human readable: runway, builders with stage/age, last 10 events, MemAvailable, disk, alerts) EVERY run,
      and appends one JSON line per decision to ~/hermes-run/daily/supervisor.log.
   Flags: --dry-run (print decisions, change nothing), --once.
6. ~/hermes-run/daily/README.md   one screen for the owner: what runs, how to pause (touch daily/PAUSE), stop (touch daily/STOP), force a run, read STATUS.md, where logs are.

## 4. Quality bar (unchanged) and the time-box (new)
Same gates as BRIEF2 + BRIEF2-ADDENDUM-quality + BRIEF2-ADDENDUM-deadline: truthfulness with a FACTS table and primary-source URLs, ILLUSTRATION tags, subscribe card, captions, honest catch, loudness
-14 LUFS (+-0.7), true peak <= -1 dBFS after AAC, voice >= 10 dB over music (median), Whisper match >= 0.95, no frozen/black frames, lint_publish, descriptions <= 4,900 bytes, independent critics on the
RENDERED mp4 with no open P1/P2, scores >= 8 (documented 7s allowed as P3). Never post below the gates: if a piece cannot pass inside the time-box, FAIL the run (the supervisor retries with another topic)
instead of uploading junk. Time-box per builder: ~16 h to DONE (render is the bottleneck; use scope cuts from the deadline addendum, never gate cuts). Max 2 critic rounds per piece + partial redos for P1/P2 only.
Every new pair must LOOK and SOUND different from the last 8 pieces (new look/theme, different voice, different music mood), and titles must be search-intent friendly (69% of the channel's views come
from YouTube search; never start a title with "POV:"). Vary formats and thumbnails (YouTube down-ranks mass-produced repetitive channels): each pair has to teach something true and specific.

## 5. "Misc" topic policy (the owner wants variety)
A topic = a FREE / open-source tool, library, app, dataset or learning resource from ANY domain that has a real, working, visually or tangibly demonstrable core. Rotate categories: terminal/CLI; local
AI and ML; creative (design, 3D, video, audio, fonts, art); productivity and desktop utilities; privacy and security (defensive only); web/UI components and CSS; data visualisation and science;
education and learning; hardware, embedded and maker; games and fun; self-hosted / homelab; system tools (monitoring, files, backup); accessibility; maps and geo; personal finance tools (open source).
Two topics of the same day must be in different categories. Sources: GitHub search API (stars, pushed recently, topics) and trending page, Hacker News (Algolia "Show HN"), Lobsters, r/opensource,
"awesome" lists, Product Hunt. Criteria: >= 300 stars (or a clearly noteworthy newcomer), pushed within 60 days, an OSI licence or an explicit free licence (record the SPDX id and the real licence in FACTS),
README with demos/screenshots to recreate faithfully, a claim you can verify from primary sources. Refuse: crypto/trading bots, paywall bypass, cheats, malware/offensive tooling, adult content, unclear
licence, impersonation of paid products, anything dangerous. Claim the topic with topic_claim.py BEFORE research. Re-fetch perishable facts (stars, latest release, open issues) right before upload.

## 6. The pair builder (RUNBOOK.md must cover, in this order)
topic claim -> FACTS.md with sources -> script (video 80-95 s, Short 28-36 s) -> look/voice/music choice -> plates -> stills sheets -> voice (Kokoro) + music + SFX -> render via the central queue (rq) ->
mux -> final_gate -> independent critic sub-agents on the rendered mp4 (art, motion, sound, facts) -> fixes -> metadata + thumbnail(s) + pinned-comment text -> upload the VIDEO first with
`ytauto add ... --at <video_at from next_pair_slots.py --claim RUNID>`, then the SHORT with the video URL -> verify in Studio (studio_schedule.py --expect, studio_read.py --episode) -> commit to the local
branch `daily` (create from batch/2026-12; serialise git with the flock wrapper; never push) -> topic_claim.py publish -> STATUS.json "done" + DONE file. Update STATUS.json at every stage.
Each builder writes only to its own episode folders, batch/<tool>/ (or daily/runs/RUNID/) and the shared files through the agreed wrappers; shared kit changes only when needed and announced in LOG.md.

## 7. YOUR TASKS, IN ORDER (you = the idle agent in tmux hermes:agent; the owner's laptop session will only review)
1. Read this spec; create ~/hermes-run/daily/{runs,reservations}/ and seed topics.jsonl.
2. Write + unit-test next_pair_slots.py and topic_claim.py. Acceptance: with --now "2026-12-20 10:00" next_pair_slots.py returns Mon 21 Dec 14:00/16:00; with --now "2026-12-21 13:00" it
   returns Tue 22 Dec 14:00/16:00; topic_claim.py rejects "Argus", "Cloud Lab", a repeated category and an AI-agent topic within 24 h.
3. Write RUNBOOK.md, start-pair.sh, the git flock wrapper.
4. Write daily_supervisor.py + README.md; add the cron lines (keep the existing ones; keep a backup of the crontab in ~/hermes-run/daily/crontab.before).
5. Test: --dry-run prints "launch 2 builders" for the current queue; PAUSE blocks launching; then run for real ONCE and watch both pair-<RUNID> windows start (copilot alive, topic claimed, STATUS.json
   moving within 20 min). Fix whatever breaks. Do not leave test builders running that were started with fake data.
6. Overnight duty until the first NEW pair is uploaded and verified in Studio (and at least until Sun 12:00 IST): every ~30 min check STATUS.md, the builders' stages, the render queue (rq list), MemAvailable,
   disk, that Tailgate (:5173, :8000) and Beekeeper are up, and the crontab. Fix supervisor bugs, steer a builder (tmux send-keys) only when it is stuck. Keep PROGRESS.md current.
7. Write ~/hermes-run/daily/MORNING-REPORT.md (plain English, <= 40 lines): what runs, slots now taken, what each builder is on, problems and what you did, what the owner must do (if anything).
Hard rules stay: never touch ~/Tailgate, ~/Beekeeper, ~/.tailgate, ~/.ssh; never delete channel videos; never change the 9 existing jobs; no git push; no passwords.
