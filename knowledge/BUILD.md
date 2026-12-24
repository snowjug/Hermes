# Build it from scratch: two YouTube channels run by AI agents on one machine

This describes the factories behind **Tool Man** (free and open-source tools, English) and **Legacy Storia** (animated
Hindi Shorts) as they ran on 24 December 2026. It is written for someone who wants to build their own. The channels are
days old, so every number here is early evidence.

## 1. What it produces

| | Tool Man (@tooladay) | Legacy Storia (@legacystoria) |
|---|---|---|
| Output a day | 2 videos (about 90 s) and 2 Shorts (about 30 s) | 3 Shorts |
| Subjects | Trending or searched-for free tools | Param Vir Chakra heroes; Vikram Betaal, Akbar Birbal, Tenali Rama tales |
| Slots (IST) | 14:00 and 16:00, 20:00 and 22:00 | 12:00, 18:00, 21:00 |
| Code | `factory/`, `Motion_as_kit/`, `yt-automation/` | `legacystoria/` (part) |

## 2. How the parts fit

```text
cron ─► supervisors (plain Python, no AI) ─► builder agents (Copilot CLI, one tmux window each)
                                                   │ facts → script → voice → pictures → sound → render
                                                   ▼
                              quality gates and critic agents ─► upload robot ─► YouTube Studio (scheduled)
                                                                                   │
        playbooks and learnings ◄── daily review ◄── Studio analytics ◄────────────┘
cron ─► foreman (every 6 h: health, published, disk, learn, publish)   cron ─► publisher (code and notes to GitHub)
```

Two ideas hold it together:

1. **The scheduler is not an AI.** Cron and small Python supervisors decide what to start, restart or stop. Agents only
   build and judge content.
2. **Files are the memory.** Every agent writes a status file, so a crash, a reboot or a new session resumes from disk.

## 3. The machine and software

- One Linux VM: Ubuntu 24.04, 16 vCPU, 64 GB RAM, 128 GB disk, no GPU, no swap. It is shared with other projects and
  a load of 40-100 is common, so heavy steps run with `nice`, thread limits and one-at-a-time locks.
- GitHub Copilot CLI 1.0, tmux, Python 3.12, Node 22, ffmpeg 6, Google Chrome, Xvfb (a virtual screen).
- x11vnc and noVNC, only for the one-time sign-in. The `gh` CLI for the publisher.
- No paid APIs beyond the Copilot subscription (vidIQ is on its free plan). Voices, speech-to-text and music run
  locally.

## 4. Schedule and tmux sessions

| Cron (server time, UTC) | Job |
|---|---|
| every 10 min, and after a reboot | Tool Man supervisor and Legacy supervisor, each under `flock` |
| every 10 min | upload tick (`ytauto tick`) |
| minutes 7 and 32 | upload verifier (`ytauto verify`) |
| 00:40, 06:40, 12:40, 18:40, and after a reboot | foreman shift |
| 03:50, 09:50, 15:50, 21:50, and after each shift | publisher |

tmux sessions: `hermes` (Tool Man: main agent, one `pair-<run>` window per builder, render queue, live dashboard),
`legacy` (lead agent, one `ep-<id>` window per builder, review and series agents), `research`, `foreman`. Sessions may
die at any time; cron recreates what is needed.

## 5. The supervisors

**Tool Man** (`factory/bin/daily_supervisor.py`), on every pass:

- keeps the render queue, the dashboard and the upload cron lines alive;
- keeps 6 pairs (a pair is a video and its Short, so 3 days) scheduled ahead, with at most 2 builders at once;
- restarts a builder that died (up to 3 attempts), nudges one that has written nothing for 3 h while no render is
  queued, and enforces a time box (20 h, or 14 h for a breaking trend, longer once rendering);
- stops launching after 2 failed runs in 24 h and writes `ALERT.md`; needs 6 GB free memory and 10-12 GB free disk;
- cleans its own leftovers in tiers as free disk drops below 25, 15 and 12 GB;
- scans for trends every 3 h, reads analytics once a day, asks the main agent for a review, writes a weekly report, and
  pins a prepared comment and sets the Short's "Related video" once a piece is public;
- obeys kill switches: a `PAUSE`, `STOP` or `NO-...` file.

**Legacy Storia** (`supervisor.py`, not in this repository):

- a queue of heroes and tales and a schedule of slots: 12:00 heroes, 18:00 Birbal or Tenali, 21:00 Betaal;
- builds until 9 Shorts are scheduled in the next 3 days, 2 builders at once, anniversaries on their own day;
- starts no builder after 8 uploads in 24 h (the channel's limit is about 10);
- nudges after 60 minutes without a file change, closes after 100, 8 h time box, 3 attempts;
- needs 6 GB free memory and 12 GB free disk; starts a daily review after 10:00 IST;
- obeys `PAUSE`, `STOP` and `NEEDS-OWNER` files.

## 6. Builder agents

One agent per piece. It reads a runbook, keeps a status file and ends by writing `DONE` or `FAILED`. Every builder is
started with the same kind of command:

```bash
copilot --autopilot --yolo --no-ask-user \
  --model claude-sonnet-5.6 --reasoning-effort max --context long_context \
  --max-autopilot-continues 1000000 --log-dir "$HOME/PROJECT/copilot-logs" \
  --deny-tool='shell(pkill:*)' --deny-tool='shell(killall:*)' \
  --deny-tool='shell(tmux kill-server:*)' --deny-tool='shell(tmux kill-session:*)' \
  --deny-tool='shell(reboot:*)' --deny-tool='shell(shutdown:*)' --deny-tool='shell(systemctl:*)' \
  --deny-tool='shell(git push:*)' --deny-tool='shell(crontab:*)' \
  --deny-tool='write(~/OTHER-PROJECT/**)' --deny-tool='read(~/.ssh/**)' \
  --deny-tool='read(~/.copilot/config.json)' --deny-tool='read(~/.config/gh/**)' \
  -i "You build episode ID. Read factory/RUNBOOK.md completely and follow it. Never ask questions."
```

What we learned about running them:

- Deny builders write access to whatever judges them: the supervisor, the queue, the gates, the uploader.
- An agent that may not run `crontab` can still check the schedule: its launcher saves a copy before each shift.
- Several builders sharing one git tree commit only through a lock (`factory/bin/gitlock`), which cannot push.
- Never let a launcher flag contain the text the supervisor searches for to find builders. It did once, and the
  supervisor restarted two builders that were alive.
- To change something an agent owns, send it one short message (`tmux send-keys`), leave the choice to it and check
  the result afterwards. Do not edit its files under it.
- Model: `claude-sonnet-5.5` until 21 December, then `claude-sonnet-5.6`, both at maximum reasoning effort.

## 7. How a piece is made

Facts first (a table of claims with primary sources), then script, voice, pictures, sound, render, checks, critics,
upload, read-back.

**Voice.** Tool Man uses Kokoro-82M on the CPU; faster-whisper listens to every take and compares it with the script,
and a bake-off picks the voice for each piece by numbers. Legacy Storia uses ZONOS3-Mini with voices designed from text
descriptions (never a real person), per-line emotion and pauses, Whisper checking, and Kokoro as the fallback
(`legacystoria/voice-lab/FINDINGS.md`). Against the old voice, the new one moves far more between lines (pitch spread
0.23 to 2.7 semitones) but is a little less clear to speech-to-text (word error 0.16 against 0.08 on a finished Short).

**Pictures.** Tool Man scenes are TypeScript functions of time (Canvas2D and three.js), rendered frame by frame in
headless Chrome with motion blur and joined with ffmpeg. One render runs at a time through `factory/bin/rq`, which has
priorities and can resume. Legacy scenes are JavaScript canvas drawings on a shared kit, 1080x1920, at most 4 render
workers; a Short renders in 5-10 minutes on a quiet machine.

**Sound.** Tool Man music is synthesised by code; effects are capped at 30 a minute in videos and 40 in Shorts, 12 dB
under the voice. Legacy uses its own composed score or YouTube Audio Library tracks, kept well under the narration.
Target loudness is -14 LUFS with true peak at or below -1 dB.

## 8. Safety gates

**Before upload** nothing goes out unless these pass:

- File and text: size, resolution, duration, title rules (tool name in the first 4 words, no "POV:", 70 characters),
  description under 4,900 bytes, chapters, tags, AI disclosure, source links.
- Sound: loudness, true peak, no long silence, Whisper match of 95 % or more, effect density and level.
- Picture: no black or frozen stretches; Shorts must move in the first 2 s and change at least every 3.5 s.
- Legacy check file: length, words per second, caption placement (never over a face), music level under speech.
- Critics: fresh sub-agents look at contact sheets and re-check facts. A serious finding holds the release.

Tool Man: `factory/bin/final_gate.sh`. Legacy: `legacystoria/kit/build.py` and `kit/stories/story_build.py`.

**After upload** the robot reads YouTube Studio back (state, date, time, title, audience setting, AI use). A verifier
repeats this twice an hour and finishes drafts. A replaced video is set to Private, never deleted.

**Content rules:** facts from official sources; legends labelled as legend; no copyrighted music, footage, scripts or
thumbnails; no imitation of a real person's voice; no gore; no comment bait; synthetic content declared.

**Account and machine rules:** agents never type a password, pass a verification or work around a limit; they stop and
ask. They never push to git themselves, never touch other projects and never read credential files.

## 9. The upload robot

`yt-automation/` (`ytauto`) drives a real Chrome with a signed-in profile under a virtual screen. Jobs live in SQLite:
it uploads early, uses Studio's Schedule option, never uploads the same job twice and stops if Google asks for a
sign-in. Two channels share one browser profile, so there is one lock and a channel check before every write. An
unverified channel accepts about 10 uploads in 24 h and re-uploads count. A title or description can be changed in
Studio (`ytauto update-details`), so only a new picture or sound needs a new upload.

## 10. Learning loops

- **Tool Man:** Studio numbers are read at 24-48 h and again at 7-12 days (`daily/ANALYTICS.md`). Reviews turn them into
  `PLAYBOOK.md` rules marked HYPOTHESIS (under 3 pieces), SUPPORTED or RETIRED. Every mistake gets a row in
  `MISTAKES.md` and a guard: a test, a lint or a runbook line.
- **Legacy Storia:** a daily 10:00 review records stayed-to-watch, views and traffic in `reviews/`, and writes
  `LEARNINGS.md`, which every builder reads.
- **Research:** an agent studies winning videos in both niches from public page data and preview images, writes a niche
  playbook, and leaves a refresh script that the daily review runs every second day.
- **Trends and demand:** Hacker News, GitHub trending and lobste.rs; vidIQ lookups within a small budget.
- **Foreman:** every 6 h one agent checks health, confirms that past slots are really public, watches disk, tries to
  turn one finding into a change, and publishes. Its brief is in `autonomy/`.

## 11. The publisher

`autonomy/publish.py` copies the factory's committed code and a fixed list of notes into this repository, fast-forward
only. It refuses to push if it finds a key, an e-mail address, a public IP address, a media or model file, a private
file name or a file over 1.5 MB, and it drops private lines from the notes.

## 12. Set it up, step by step

1. Create the Google account and the channel yourself.
2. Rent a VM of about the size in section 3. Install and sign in to the Copilot CLI; install tmux, Python, Node 22,
   ffmpeg, Xvfb and `gh`.
3. Clone this repository to `~/hermes-run/Hermes`; copy `factory/bin` to `~/hermes-run/bin`, `factory/daily` to
   `~/hermes-run/daily` and `factory/critics` to `~/hermes-run/batch/critics`. The scripts expect these places.
4. Read, then run `~/hermes-run/bin/vm_setup.sh` (it uses `sudo`): Chrome, noVNC, Node modules, Python environments,
   voice and alignment models.
5. Edit `yt-automation/config.yaml`: your channel ID, time zone and slots.
6. Sign in once with `~/hermes-run/bin/yt-login.sh` through an SSH tunnel; the script explains how.
7. Rewrite `daily/DAILY-SPEC.md` and `daily/RUNBOOK.md` for your subject and style. Search the scripts for the channel
   names and replace them.
8. Test: `python3 -m unittest discover -s ~/hermes-run/daily/tests`, then
   `python3 ~/hermes-run/bin/daily_supervisor.py --once --dry-run`.
9. Start the render queue and one builder by hand. Watch one whole piece, and check the upload in Studio yourself.
10. Only then add the cron line for the supervisor (every 10 minutes and at reboot); it adds the upload lines itself.
11. Add the learning loop, then the foreman and the publisher.

## 13. What it costs (18-24 December 2026)

| Item | Measured |
|---|---|
| Copilot AI credits, total | about 397,000: Tool Man 353,000 (of which the long-running producer session 134,000), Legacy Storia 42,000, research and study 2,000 |
| One Tool Man pair | 21,000-29,000 credits and 7-27 h elapsed (19-21 Dec); 4,000-9,000 and 4-14 h (22-24 Dec) |
| One Legacy Storia Short | about 1,000-4,000 credits, 1-11 h elapsed |
| Machine | one VM, always on; the price depends on your provider |
| Other | vidIQ free plan (about 150 credits a month); voices, speech-to-text and music are free and local |

## 14. What worked

- Reading Studio back after every upload. The robot once reported "scheduled" while Studio held a draft.
- Choosing tools people already search and putting the name first: DeskDive got 1.3K views, 85 % from search. Titles
  starting with "POV:" got 12-181 views.
- A fast lane for trending tools: of the first six breaking-lane pieces, 4 got at least twice the median views of the
  pieces before them, 1 got 0.7 times and 1 got 0.4 times. The best Short got 943 views.
- Shorts carry names nobody searches yet: one got 533 views while its video got 29.
- Critics on the finished render: they caught covered faces, wrong facts from a newspaper, unreadable props.
- Fewer sound effects: from 150-770 a minute down to about 21-28.
- A supervisor that restarts and time-boxes builders, so a dead session loses little.

## 15. What failed or is not solved

- **Retention is the main problem.** Legacy Shorts hold 54-66 % of viewers at the start ("stayed to watch"), Tool Man
  Shorts 37-54 %, against a target of 70 %. In early curves viewers leave fastest between seconds 4 and 12, where hero
  scripts turn to biography. A test of that is running.
- The first Hindi voice was flat and in pauses the music was 4 dB louder than the voice in the speech band.
- Speaking faster did not buy watch time in the first comparison (4 Shorts, too few to be sure).
- A description over 4,900 bytes was cut silently by the upload tool.
- Disk fell from 32 GB free to 18 GB in 15 hours with 3 builders. Other users of the same disk can still fill it:
  on 24 December it reached 6 GB, and the factory's own cleanup freed very little.
- The 11th upload of a day was refused: queue the most important first.
- Shared CPU: at load 40-60 a 3 s part of a heavy 1080p scene took 15-36 minutes to render.
- Video downloads are refused from this machine, so research uses public page data and preview images only.
- After about 2,000 page requests in one research run, YouTube began asking the machine to sign in on video pages. Keep
  research to listing pages and go slowly. (The oEmbed address still showed whether a video was public.)
- Nobody can listen to the audio on a server; speech-to-text and level meters only catch part of it.

## 16. What still needs a human

- Creating accounts and channels, the first sign-in, and any verification or captcha.
- YouTube's one-time phone verification. Without it Legacy Storia cannot pin comments or link one Short to the next,
  custom thumbnails are off and the daily upload limit stays low.
- Paying for Copilot; signing in `gh`; optional vidIQ and Instagram sign-ins.
- Licence conditions that ask for an e-mail (for example a trademark notice).
- Listening to the pieces, and policy choices: what not to cover, what may be public, what to spend.

## 17. When something is blocked

| Blocked | Use instead |
|---|---|
| vidIQ out of credits | YouTube autocomplete, view counts from search results (`yt-dlp`), your own analytics |
| Video downloads refused | Page data and preview images; do not work around the block |
| Daily upload limit | Queue for the next window, most important first; retitle in Studio instead of re-uploading |
| A new voice or model fails | The previous working one, so the slot is still filled |
| AI credits run low | Fewer and smaller agent runs; cron keeps publishing what is ready |
| Disk short | Delete only files that can be rebuilt, for pieces already uploaded |
