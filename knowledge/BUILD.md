# Build it from scratch: two YouTube channels run by AI agents on one machine

This describes the factories behind **Tool Man** (free and open-source tools, English) and **Legacy Storia** (animated
Hindi Shorts, and since 25 December long-form Ramayana episodes) as they ran on 24-30 December 2026. It is written for
someone who wants to build their own. The channels are days old, so every number here is early evidence.

## 1. What it produces

| | Tool Man (@tooladay) | Legacy Storia (@legacystoria) |
|---|---|---|
| Output until 26 December | 2 videos (about 90 s) and 2 Shorts (about 30 s) a day | 3 Shorts a day |
| Output since | one Short a day; a video with its own Short every third day (from 2 January: see below) | two Shorts a day and a long video every third day, with a teaser (one Short a day until 31 December) |
| Subjects | Trending or searched-for free tools | Param Vir Chakra and other real heroes; Vikram Betaal, Akbar Birbal, Tenali Rama tales; mythology (Katha) and fictional horror |
| Slots now (IST) | video 20:00, Short 22:00; long-video days also a Short at 18:30 | Shorts 18:00 and 22:00, long video 19:00, its teaser 20:00 the next day |
| Code | `factory/`, `Motion_as_kit/`, `yt-automation/` | `legacystoria/` (part) |

The pace was cut on 26 December, after a policy warning on one channel (section 15). What was already scheduled stayed
as booked, and nothing is now built more than 3 days ahead (a long video: 5). On 31 December Legacy's Shorts went back
up to two a day, in rotating series pairs (section 5), and both channels started a one-month test with pass marks for
views, subscribers and the share of viewers who stay to watch.

**Tool Man's format changed on 29 December** because its videos were not performing: the topics were niche and full of
jargon, the "long" videos ran 80-125 s, and thumbnails were crowded. From 2 January: 8.5-11 minute videos on Tuesdays
and Fridays (Sunday when a build finishes a day early; mid-roll ads start at 8 minutes) and one Short a day, two on
long-video days. Topics must be understood and wanted by someone who is not a developer; pictures are real screen
recordings and screenshots; a thumbnail has one real object, at most five words and a bright background. A weak piece
is skipped, not shipped to fill a date. No viewer data for the new format yet.

Two smaller lines were added on 24 December: an 8-12 minute Hindi Ramayana episode (1920x1080) for Legacy Storia, built
by its own agent (section 7), and Instagram Reels cut from the Legacy Shorts (section 9). Their code is not in this
repository yet.

## 2. How the parts fit

```text
cron ─► supervisors (plain Python, no AI) ─► builder agents (Copilot CLI, one tmux window each)
                                                   │ facts → script → voice → pictures → sound → render
                                                   ▼
                       quality gates and critic agents ─► uploader (YouTube Data API) ─► YouTube (scheduled)
                                                                                   │
        playbooks and learnings ◄── daily review ◄── analytics ◄───────────────────┤
cron ─► collector (every 15 min) ─► growth agent (twice a day) ─► DECISIONS.md ◄───┘  (builders read it)
cron ─► foreman (every 6 h: health, published, disk, learn, publish)   cron ─► publisher (code and notes to GitHub)
```

Two ideas hold it together:

1. **The scheduler is not an AI.** Cron and small Python supervisors decide what to start, restart or stop. Agents only
   build and judge content.
2. **Files are the memory.** Every agent writes a status file, so a crash, a reboot or a new session resumes from disk.

## 3. The machine and software

- One Linux VM: Ubuntu 24.04, 128 GB disk, no GPU. It was built on 16 vCPU and 64 GB of RAM. Since 27 December it has
  4 vCPU (2 physical cores), 16 GB and 12 GB of compressed (zram) swap: run one heavy step at a time (section 15). It
  is shared with other projects, so heavy steps run with `nice`, thread limits and one-at-a-time locks. Size thread and
  worker counts from `nproc`, not from fixed numbers.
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
| every 15 min | growth collector: both channels' numbers from the official API, read-only, under `flock` |
| 02:00 | storytelling study (section 10): message its session, or start it |
| 00:40, 06:40, 12:40, 18:40, and after a reboot | foreman shift |
| 03:50, 09:50, 15:50, 21:50, and after each shift | publisher |

tmux sessions: `hermes` (Tool Man: main agent, one `pair-<run>` window per builder, render queue, live dashboard),
`legacy` (lead agent, one `ep-<id>` window per builder, review, series and Instagram windows), `research`, `foreman`,
`growth` (section 10; its 09:00 and 21:00 IST passes are prompts scheduled inside the session, not cron lines),
`storylab` (section 10), and short-lived project agents such as `epics` (long-form) and `voice2` (voice rebuild).
Sessions may die at any time;
cron recreates the factories' windows. A project agent that cron does not watch is checked by the foreman. A one-off
agent (a private style pilot, say) is closed once its work is handed over, by typing `/exit` into it: the foreman is
denied `tmux kill-session`, and the conversation can still be resumed later.

**A resume brings back the conversation, not the running work.** After a reboot on 27 December the tmux sessions were
back within two minutes, each agent resumed (`copilot --resume=<session id>`), and cron ran the supervisors and a
foreman shift. The long-form agent's status line still showed its 4 scheduled prompts. The voice agent's background
commands were gone: it sat idle at its prompt in the middle of a job. So after a reboot, read every agent's screen,
check that files written at that moment are whole, and send each interrupted agent one message.

**Check that a promised action is really scheduled.** An upload that waits on an agent's timed prompt fails silently if
the prompt is gone. Without interrupting the agent, replay the `session.schedule_created` and
`session.schedule_cancelled` events in its session log (`~/.copilot/session-state/<id>/events.jsonl`): what is left has
the time, the zone and the whole prompt. Then check that the files the prompt names exist.

## 5. The supervisors

**Tool Man** (`factory/bin/daily_supervisor.py`), on every pass:

- keeps the render queue, the dashboard and the upload cron lines alive;
- builds only near slots (Shorts 3 days ahead, long videos 5), with at most one long-video builder and one Short builder
  at a time (since 29 December; one builder from 27 December, and 6 pairs ahead with 2 builders before that). A slot
  taken by a trending tool is one of the planned slots, so a trend never adds an upload;
- restarts a builder that died (up to 3 attempts), nudges one that has written nothing for 3 h while no render is
  queued, and enforces a time box (48 h for a long video, 30 h for a pair or a breaking trend, 20 h for a Short alone,
  longer once rendering);
- stops launching after 2 failed runs in 24 h and writes `ALERT.md`; needs 4 GB free memory and 10-12 GB free disk;
- cleans its own leftovers in tiers as free disk drops below 25, 15 and 12 GB;
- scans for trends every 3 h, reads analytics once a day, asks the main agent for a review, writes a weekly report, and
  pins a prepared comment and sets the Short's "Related video" once a piece is public;
- obeys kill switches: a `PAUSE`, `STOP` or `NO-...` file.

**Legacy Storia** (`supervisor.py`, not in this repository):

- a queue of stories and two Short slots a day (18:00 and 22:00). A small `slots.json` names which series owns each
  slot (a three-day rotation of pairs, plus dated days), and a test file checks the rotation. A hero's anniversary takes
  18:00 on its day. Another series may take a slot only so that it does not stay empty: within 36 h when the owning
  series is not ready or has no story left, otherwise within 8 h; horror goes only at night;
- long-video teasers go at 20:00 the day after, as an extra (12:00 until 1 January: the audience comes mostly in the
  evening and at night, so nothing goes out at midday);
- builds at most 3 days ahead, with 1 builder at a time (2 until 27 December, on the larger VM), taking whatever airs
  soonest: a dated piece never jumps an empty slot that comes before its own date;
- starts no builder after 8 uploads in 24 h (the channel's limit is about 10);
- nudges after 90 minutes without a file change and closes after 180, except while the builder's voice job holds or
  waits for the shared voice lock; 36 h time box (20 h until 1 January, then 30), 3 attempts (60, 100 and 8 h until 27
  December);
- needs 3 GB free memory (5 until 1 January, 4 until 2 January: a build's first hours are light, and its voice and
  quality steps wait for their own memory) and 10 GB free disk; starts a daily review after 10:00 IST;
- obeys `PAUSE`, `STOP` and `NEEDS-OWNER` files. `PAUSE` stops new builds and also the daily review, which caught us
  once: check what a pause file really covers;
- the uploader honours an upload-order file while slots are reserved for urgent pieces: other uploads wait until a
  release file appears or a set time passes, so a hold can never last for ever.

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
  the result afterwards. Do not edit its files under it. Type the text, wait a second, then send `Enter`, and check
  that the line left the input box: sent at once, the `Enter` can stay part of the pasted text. On 31 December a
  supervisor logged "line sent" and its daily review sat unsent for over 3 hours.
- Model: `claude-sonnet-5.5` until 21 December, then `claude-sonnet-5.6`, both at maximum reasoning effort.

## 7. How a piece is made

Facts first (a table of claims with primary sources), then script, voice, pictures, sound, render, checks, critics,
upload, read-back.

**Voice.** Everything runs on the CPU, and faster-whisper listens to every take and compares it with the script. Tool
Man started with Kokoro-82M and a per-piece bake-off by numbers. From the evening of 25 December new episodes use
Chatterbox (MIT licence, its default voice), chosen by ear by the channel's owner, with Kokoro still the fallback; no
viewer data yet. Legacy Storia's history (`legacystoria/voice-lab/FINDINGS.md`):

- ZONOS3-Mini (23 Dec) moved far more between lines than the first voice (pitch spread 0.23 to 2.7 semitones), but its
  slow takes, stretched to 1.23x, left gaps between words that a listener called choppy.
- Maya 2 Native (Apache-2.0, from 24 Dec) replaced it, chosen from public blind human votes for Hindi (voicearena.com:
  1075, against 1114 for the best paid voice, whose free plan bars commercial use). Each character gets one of the
  model's built-in voices, with its own pace and room sound; nobody's voice is cloned.

A flow gate now counts gaps inside phrases: narration fails above 1.0 per 10 s or two in one line (human narrators
measured 0.0-0.3, the choppy Short on air 1.8). Whisper checks every line for lost words. Good human Hindi storytellers
talk at 2.5-2.8 words a second and hardly pause; the scripts now do the same.

A listener still found the long episode's voices synthetic. A naturalness model (1 to 5; the real artists in the
datasets below score 3.4-4.4) found our own processing to blame:

- Pitch and formant shifting to make characters (a god 4 semitones down, boys made from a woman's voice): the finished
  episode scored 1.85, against 3.5-3.9 for untouched takes.
- Changing speed with ffmpeg's `rubberband` filter took speech from 3.9 to about 2.5; `atempo` keeps 3.9. This had hit
  every video, Shorts included.

The long episode moves to Chatterbox Multilingual V3 Hindi (MIT): each character follows a short, openly licensed
recording of a real voice artist (IIT Madras Indic TTS and IISc SYSPIN, both CC BY 4.0, credited in the description),
with no pitch shifting. The new storyteller scores 3.7 and speaks at 2.7 words a second. Two traps: never give the model
its own output as the reference (2.69, and words garbled), and have speech-to-text hear each take on its own, because in
a batch it fills in the words it expects. Whether viewers notice is not known yet. Plan the disk for voice models: the
two Chatterbox downloads and their Python environment took about 8 GB in an afternoon, and one worker runs from another
voice's environment, so check what is in use before deleting a model folder. The Shorts keep their voices with the
speed fix, except Betaal's two voices and, since 26 December, the calm narrator of the Akbar Birbal and Tenali Rama
tales: these use Chatterbox too (about a minute a line here), and the uploader refuses such a Short if the credit line
is missing. These voices are modelled on real speakers who recorded for openly licensed speech datasets. If your own
rule against imitating real voices covers that, stay with the models' built-in voices.

**Long-form (16:9).** One folder per episode: a JSON script (scenes, spoken lines with speaker, delivery and pause,
chapters) checked against the source text, narration through the same voice kit (Sanskrit verses are recorded four times
and the take heard closest wins), then JavaScript canvas drawings in a miniature-painting style rendered by headless
Chrome with four workers that pipe frames straight into ffmpeg, so no frame files pile up. Timing comes from the recorded
narration (estimated from the word count until then), and contact sheets let a critic review it before the full render.
Notes: `knowledge/epics/`.

The first cut passed every automatic gate, yet a human viewer found the animation dull and the narration too flat. The
rebuild (25 December) uses a deep storyteller voice, a separately shaped voice for each character, a new shot every 4-8 s
with a camera move in each, characters that act and lip-sync, and a moving background. A 30 s proof of the opening was
rendered first and compared with the old cut by measurement: still frames fell from 35 % (longest 5.4 s) to none. The
full 10-minute picture then rendered in 15 minutes (18,146 frames, 4 workers, on a busy machine). Whether viewers stay
longer is not known yet.

Vertical Shorts are then cut from the same paintings and narration (three at first, one per episode at the slower pace).
Each ends with a spoken and on-screen pointer to the full episode and starts its description with the link, which is not
clickable on a channel without "advanced features". A clean cut between two lines is not enough: a
Short has to open on the question or the twist. Two of our first three cuts opened on the sentence that sets the scene,
and were cut again before upload. Start on the first content word too: a leading "and" or a form of address wastes the
first second. The renderer now writes each file under another name and renames it when it is complete, so a waiting
upload loop cannot pick up half a video.

**Cadence.** From 30 December one episode goes out every third day at 19:00 IST (the first plan, on 25 December, was every
second day; never weekly), the next one is kept built a day ahead, and each is uploaded the evening before. Its Short
went in the next day's 18:00 slot; since 31 December it is an extra teaser (at 12:00, and since 1 January at 20:00), and from 11 January long videos
rotate between other scripture stories, researched topics and the Ramayana, each standing alone with no episode number
in its title. The subtitles come in three tracks (Hindi, English, and Hinglish in Latin script) and the Hinglish captions are also burned
into the picture, on their own band below the painting so that they never cover a face. An end screen (subscribe and the
series playlist) is added in Studio.

**Pictures.** Tool Man scenes are TypeScript functions of time (Canvas2D and three.js), rendered frame by frame in
headless Chrome with motion blur and joined with ffmpeg. One render runs at a time through `factory/bin/rq`, which has
priorities and can resume. Legacy scenes are JavaScript canvas drawings on a shared kit, 1080x1920, at most 4 render
workers; a Short renders in 5-10 minutes on a quiet machine.

**Sound.** Tool Man music is synthesised by code. Since 30 December it has no percussion at all (no kick, snare, hat,
clap or rim), stays at least 22 dB under the voice while it speaks and does not lift in the pauses, and effects are a few
soft ones tied to something on screen: at most 3 a minute in a video and 8 in a Short (until then 30 and 40, 12 dB under
the voice). Gates (`drum-free`, `voice>music`, `sfx_density`) enforce it, so it does not rest on an agent remembering.
On 31 December Shorts were loosened after a reference reel: soft pops on numbers and contrasts may bring the rate to 13 a
minute (at most 8 in any 30 s, at least 0.9 s apart), and there may be one silence of 0.3-0.7 s just before the result.
Long videos are unchanged. No Short built this way has been published yet.
Legacy uses its own composed score or YouTube Audio Library tracks, kept well under the narration. Target loudness is
-14 LUFS with true peak at or below -1 dB.

**What a human ear changed (30 December).** The gates passed all of these; the owner did not.

- The first 9-minute Tool Man video had a kick-and-snare bed (over 300 of each), one delivery for every line and a dull
  thumbnail. Fixes: the sound rules above; delivery set line by line (livelier on the hook and reveals, calm on steps),
  0.35-0.5 s between lines and a beat before a reveal; each listed item written as its own small story (problem,
  question, head fake, result, hook into the next); and one bold idea on the thumbnail, set through the API without
  re-uploading.
- Hindi narration: the voices judged natural had pauses. Target about 18-24 a minute, at phrase and sentence ends only,
  2.6-2.8 words a second, no pitch widening and a gentle EQ. Use one reference clip for every mood and vary pace, level
  and exaggeration: switching clips by mood made the narrator's pitch jump between 116 and 214 Hz.
- A horror sample: moving a cut-out person across a still room reads as paper cut-out. Every movement needs its own
  drawn frame, and every sound a source in the room.

**A side series.** A new line (since 28 December, mythology Shorts in a "felt puppet" style; none published yet when
this was written) gets its own agent, folder and engine, so it cannot break the daily factory. The agent never uploads:
it writes `final.mp4`, `meta.json`, `captions.srt` and, after looking at the render, a `READY` file. A small uploader
in the channel's kit takes only files inside that folder, and only if the title hook is readable (English or
Hinglish), the voice is credited, the video is a 9:16 Short of at most 180 s, loudness is between -20 and -10 LUFS and
the captions fit the video. It checks the evening before, records each upload before reading it back (so nothing goes
up twice), and a late Short takes the next free morning. Its slot is extra, so the daily queue is untouched.

The first cuts of this series failed on sound and script, not art (29 December). The music bed, set near the studied
channel's level (about 11 dB under the voice), was too loud: it now sits about 21 dB under while speaking and 12 dB in
pauses, with effects only between words. Hooks that listed facts were weak: line 1 is now a claim that snaps back
("X could not fly... wait"), then the stakes, then a question answered at the end. One flat narrator voice was
replaced by a set of emotion reference clips, one per mood (AI4Bharat Rasa, CC BY 4.0, credited; the original download
asks you to accept its terms), and flat takes are retaken. When the agent replaces a finished file it removes `READY`
first, so the uploader never takes a half-written one; the older cut stays as the fallback until then.

A horror-style pilot (never uploaded) was not scary for a measurable reason: it sat at -10 to -11 LUFS almost
throughout, so no moment could be louder than the rest. The viral shorts studied stay quiet (momentary -25 to -50 LUFS),
go near silent just before a scare, then hit 30-40 dB louder. A later version meant to get its moving shots from a free
anonymous GPU quota (Hugging Face ZeroGPU): the quota ran out after one still, and hours of retries returned only quota
errors, so all its motion is our own compositing. Do not plan a piece around a free GPU quota.

## 8. Safety gates

**Before upload** nothing goes out unless these pass:

- File and text: size, resolution, duration, title rules (tool name in the first 4 words, no "POV:", 70 characters),
  description under 4,900 bytes, chapters, tags, AI disclosure, source links.
- Legacy titles and descriptions must be readable without the local script: the uploader refuses Devanagari before the
  first `|` of a title and on a description's first line. Titles drop series numbers ("#3"), because standalone surprising
  facts did far better than numbered serials on the niche's leading channel (public counts, a hint only).
- Sound: loudness, true peak, no long silence, Whisper match of 95 % or more, effect density and level.
- Picture: no black or frozen stretches; Shorts must move in the first 2 s and change at least every 3.5 s.
- Legacy check file: length, words per second, caption placement (never over a face), music level under speech.
- Critics: fresh sub-agents look at contact sheets and re-check facts. A serious finding holds the release.

Tool Man: `factory/bin/final_gate.sh`. Legacy: `legacystoria/kit/build.py` and `kit/stories/story_build.py`.

**Quality gate (since 1 January).** The checks above are mostly mechanical, so every upload now also goes through one
script (`video_qa.sh`, not in this repository). It cuts contact sheets and the very first frame, measures loudness and
true peak, transcribes the sound with Whisper `large-v3-turbo` (under its own lock, after waiting for 4 GB of free
memory) and hands all of it to a fresh vision critic that may only view files. The critic scores the first-second hook,
picture, consistency, captions and story tension out of 10, lists words the voice got wrong and anything YouTube could
restrict, names the three biggest fixes and ends with SHIP or FIX. The aim is 8 or more, with up to three fix rounds. A
short never-ship list (a wrong word, drums, voice buried under music, small captions or captions over faces, nothing
happening in the first second, broken frames) holds at any deadline: the best version without those faults ships, or
another finished piece takes the slot. Legacy's uploader refuses a `final.mp4` without a verdict newer than itself. On
the first day it sent back two pieces that had passed the mechanical checks: an animated episode (hook 3/10) and a
horror Short (hook 4/10, consistency 4/10). It is not free: the runbooks allow 5-20 minutes, and with renders running
on the 4-core VM one speech check was still going after 55 minutes.

Since the evening of 1 January the gate also looks for stepped movement, which reads as fake: people, objects and the
camera must move on every frame. A small script compares consecutive frames at low resolution, block by block, and
flags a block that holds and then jumps at a regular pace, with the title and caption bands left out and whole-picture
cuts ignored. It cannot tell a puppet from a blink, so it saves 12-frame strips and the critic decides.

A gate must not be able to pass on a leftover. Until 2 January the script deleted its old picture sheets but not the
old transcript, which Whisper writes only if it finishes: had the out-of-memory killer stopped it, the critic would have
judged the last build's words. It now deletes the transcript (and a verdict older than the video) first, and stops with
a message when no new transcript appears. We found this by reading the script, not through a bad upload.

The speech check listens to the final mix and can mishear: on 1 January two "wrong word" findings on a long video were
not real when a second recognition model listened, and that factory added the second model to its gate. Check the dry
take before recording a line again.

**Replacing a piece** is the exception. A policy-hold file makes the uploader refuse every replacement; when the owner
asks for one, an allow-list file names only the job being replaced, and any other is still refused. The new upload is
read back as Scheduled before the old one goes Private (never deleted), and the owner gets a 720p preview and some hours
to say no.

**After upload** the uploader reads the video back (state, date, time, title, audience setting, AI use): through the
API, or in YouTube Studio when the robot is in use. A verifier repeats this twice an hour until a video has verified
(and, for the robot, finishes drafts). Once the publish time has passed it asks the
public oEmbed address instead (200 = public) and never opens Studio for that; anything else is flagged for the one
daily read (since 27 December; until then it reopened Studio after every slot). A replaced video is set to Private,
never deleted.

Match a read-back by video id, not by title. Ours finds a video by its exact title, so after the growth loop retitled
some videos an on-demand report (`ytauto verify --dry-run`) called them `NotFound` or `Ambiguous`. Their own links
were public: check the id before acting on such a line.

**Content rules:** facts from official sources; legends labelled as legend; no copyrighted music, footage, scripts or
thumbnails; no imitation of a real person's voice (see the note on licensed voice recordings in section 7); no gore; no
comment bait; synthetic content declared.


**The owner's off switch.** For a release the owner may want to stop while away, the episode carries a hold phrase. If
the owner writes it at the top of the notes file, the uploader refuses to upload, replace or publish. The matcher ignores
a sentence that merely quotes the phrase (our own instructions to the owner contain it); test that case.

**Account and machine rules:** agents never type a password, pass a verification or work around a limit; they stop and
ask. They never push to git themselves, never touch other projects and never read credential files.

## 9. Uploading: the official API, and the robot before it

**Since 28 December both channels upload through the YouTube Data API.** One module
(`yt-automation/ytauto/youtube_api.py`) serves all three pipelines (Tool Man's queue, Legacy's uploader, the long-form
uploader), and `upload_method: browser | api` in `config.yaml` switches each channel; the robot below stays as the
fallback.

- An upload is a resumable `videos.insert`: private with a publish time, category, "made for kids", the altered-content
  flag (`containsSyntheticMedia`) and no paid promotion; then the thumbnail, captions and playlist; then a read-back
  with `videos.list`. The read-back never returns that flag, so the insert response is the only proof: our uploader
  warns when it does not confirm it, and sends the flag again with every later status change, since leaving it out
  resets it.
- Retitling, rescheduling, retiring (set to Private) and the daily stats read use the APIs too. `videos.list` lags a
  few seconds behind an update, so a change counts only once the read-back shows it.
- Set up once: a Google Cloud project with the YouTube Data API v3, YouTube Analytics API and YouTube Reporting API
  enabled; an OAuth consent screen published **In production** (in "Testing", tokens expire after 7 days); an OAuth
  client of type Desktop app; then `ytauto api-login --channel <name>` through an SSH tunnel, once per channel. Tokens
  stay outside the repository, mode 600.
- We switched after one private test upload per channel, each read back and then deleted.
- The API has no end screens. It did accept a custom thumbnail on a channel where our robot had been told that
  thumbnails were not available.
- Numbers: views at once; retention, traffic sources and search terms from the Analytics API about 3 days late;
  thumbnail impressions and click-through from the Reporting API's daily reach reports (create the job once; ours sent
  the first days within a day and they matched Studio, with 30 days of history filling in after). Shorts'
  "stayed to watch" is close to Shorts-feed engaged views divided by views (0-4 points from Studio on 8 of 9 Shorts,
  9 on one).

**The robot (until 28 December).** `yt-automation/` (`ytauto`) drives a real Chrome with a signed-in profile under a
virtual screen. Jobs live in SQLite: it uploads early, uses Studio's Schedule option, never uploads the same job twice
and stops if Google asks for a sign-in. Two channels share one browser profile, so there is one lock and a channel
check before every write.

**Both ways:** a new channel without YouTube's "advanced features" accepts about 10 uploads a day and re-uploads count.
A title or description can be changed after upload (`ytauto update-details`), so only a new picture or sound needs a
new upload. A better version is uploaded and read back first, and only then is the old one set to Private.

**Read this before you copy the robot.** YouTube's Terms of Service do not allow access by automated means (robots)
without its written permission ([Permissions and Restrictions](https://www.youtube.com/t/terms)), and a robot driving
Studio is that. The official route is the YouTube Data API: free, 100 uploads a day on the default quota, and Google's
current documentation says uploads from unaudited projects can be public
([quota and audits](https://developers.google.com/youtube/v3/guides/quota_and_compliance_audits); older guides say they
stay private). We built the robot before looking hard at this and switched later. Start with the API.

Do not trust a guess about when the limit resets; we got it wrong twice. Our log is not a rolling 24 hours (14 uploads
went through inside one 24-hour span), and it did not reset at midnight Pacific time either (refused 3 minutes after it,
accepted 55 minutes later). Four days of logs fit 10 uploads in a 24-hour window that opens with its first upload, so
each window opens a few minutes later than the one before; a midnight reset that arrives late would fit too. Let the
uploader try both times. When a piece is ready and no place is free, a small script in its own tmux session
publishes it: it retries every 15 minutes while the uploader reports the limit and stops on anything that needs a human.
The uploader looks for the title on the channel before it uploads, so a retry does not make a second copy (and a
replacement needs a title the old video does not have), and the builder marks its work done so that its time box cannot
fail a finished piece. In the refusal we checked, Studio had not yet made a video link: nothing was left behind to clean
up.

**Instagram Reels.** The Legacy supervisor makes a copy of each Short with our own score and effects (YouTube Audio
Library tracks are licensed for YouTube only) and posts it at or after the YouTube time, with the AI label, from a
separate browser profile that a human signed in once. A sign-in page or security check stops all posting and raises a
flag. Instagram's terms forbid this kind of browser posting; Meta's official publishing API needs a one-time setup by a
human. Until 2 January it posted at most 3 a day. From 3 January the plan is 5: the day's Shorts plus an Instagram-only
series (long episodes cut into 9:16 parts, and short mythology facts with sources) that two agents leave in one folder
with a `manifest.json`. The poster gives these the free places (16:00, then 12:30 and 20:00), never in a Short's place,
and nothing from that folder goes to YouTube. No viewer data yet.

On 1 January a Reel went out square because the composer's crop had stayed at Instagram's default. Now the poster checks
the file, the composer's preview and the posted Reel for 9:16: it will not share a preview of another shape, and a posted
Reel that reads back wrong pauses posting. Swapping a broken Reel needs the owner's yes and runs from a small state file:
a dry run that passes every check, then delete that one Reel, then post again. A run that dies after the dry run carries
on from where it stopped; a dry run that fails, or crashes, leaves the old Reel up and is not retried. The first swap, on
2 January, went through.

**The official Instagram API, in practice** (set up by a human on 2 January). Uploading the file itself to Meta worked for
clips of 5-30 s, but 1080p files of 60 s or more failed with `ProcessingFailedError` after about 35 s and their
containers stayed "in progress"; sending in pieces did not help. At 720x1280, 30 fps and a few Mbit/s, 101 s finished (in
6 minutes on a loaded VM) and 134 s did not. The documented alternative, a `video_url` that Meta downloads itself, needs
public hosting, and we open no ports or tunnels. So Reels up to 20 s go through the API and longer ones through the
browser at full 1080p; the API takes a 720p copy only when the browser has failed twice or when a series Reel gets
licensed music. That music comes from the official Audio API, which lists trending library tracks and attaches one at
publish time (`audio_configuration`; tried on unpublished containers only, so far). Use it on a render without your own
music bed. YouTube has no API for licensed songs.

## 10. Learning loops

- **One agent owns growth** (since 28 December). Its code (`~/growth/` on the machine) is not in this repository yet:
  - `collect.py`, from cron every 15 minutes, read-only: subscribers, and every video's views, likes and comments, into
    SQLite, plus a one-page `NOW.md`. A Short under 0.15 times the usual views at 6 h or later ("stalled"), or a video
    with 500 views and 2.5 times the usual ("spike"), sends the agent one line in its tmux session, at most twice a day.
  - `deep.py`, at each pass: per video, from the Analytics API, watch share, subscribers, shares, traffic sources,
    search terms and the retention curve, with each drop placed next to the line spoken at that second.
  - At 09:00 and 21:00 IST the agent writes `DECISIONS.md` (60 lines at most: rules in force and one running experiment
    per channel, each with its metric and judge date) and `EXPERIMENTS.md` (the log with verdicts). Builders read
    `DECISIONS.md` before every build. It may retitle a weak public video once (after 48 h, logged, never misleading)
    and keeps the playlists. It may not change how many videos go out, delete or re-upload, or answer comments.
  - First findings (early): Tool Man's subscribers came from long videos (median 5.8 per 1,000 engaged views over 18,
    Shorts 0.0 over 22), and its Shorts had sent 1 view to the long videos through the Shorts link.
  - First experiments: Tool Man Shorts keep the hook's result moving on screen from second 3 to 10, with no product
    introduction in the voice before 0:10 (viewers at 0:10 over viewers at 0:03: median 0.52 over 13; win at 0.62 over
    the next 6; judged 12 January). Legacy hero hooks are a "how" or "why" question and then what happens next (win: 2
    of the next 3 reach 0.65; judged 14 January).
  - Since 29 December `DECISIONS.md` also has a script checklist for both channels: a first line that turns (and the
    turn is true), stakes in the first two lines, one open loop after another with the main answer late and a new turn
    by the middle, plain words; on screen something moves every 1-3 s, with a progress object that hides later steps;
    no "comment for X" ending. It changes scripts while both experiments run, so a win cannot be credited to an
    experiment alone. The log says so.
- **Tool Man:** numbers are read at 24-48 h and again at 7-12 days (`daily/ANALYTICS.md`), since 28 December from the
  API. Reviews turn them into `PLAYBOOK.md` rules marked HYPOTHESIS (under 3 pieces), SUPPORTED or RETIRED. Every
  mistake gets a row in `MISTAKES.md` and a guard: a test, a lint or a runbook line.
- **Legacy Storia:** a daily 10:00 review records views, traffic and retention in `reviews/`, and writes
  `LEARNINGS.md`, which every builder reads. Since 29 December it uses only the official API, which has no "stayed to
  watch"; the pending tests were restated on the API's feed engaged-view share. Do not compare the two. First finding
  (6 hero Shorts): viewers leave when the second line stops the hook's moment to set the scene (date, place, unit, who
  said it). Heroes kept 32-62 % of their 0:04 viewers at 0:12; folk tales, whose second line stays in the scene, kept
  66-77 %. Rule: line 2 is what happens next; the date and place go on screen.
- **Look at frame 0 next to the numbers.** A sheet of our own first frames, sorted by "stayed to watch", showed that
  Shorts opening on a large face or eyes looking out kept 65-75 % (mostly folk tales), heroes opening on a small figure
  or no face 53-59 %, and two in between 66 %. The research rule "open on a close-up face" had been written down, but
  no hero build followed it closely. It now has a size: the face at least a third of the frame width at 0.00 s. Under
  test (six heroes is a hint, and series, date and voice differ too).
  The tool Shorts have no faces; there the sheet split on something else. Those whose frame 0 already held a whole claim
  (a complete sentence, or a number with its label) kept 42-59 % (median 53 %, four Shorts); those that opened on a
  headline still typing, half a sentence or small print kept 37-49 % (median 46 %, three). One counter-example, and the
  topics differ.
- **Test on what is already scheduled.** For that rule we wrote a prediction for 8 queued or just-published Shorts
  before reading their numbers. It costs no render and no upload, and a rule found by looking back can fail forward.
- **A Short cut from a long video starts on whatever the long video showed.** The second episode's teaser opened on a
  bare fire under a headline about a queen: it took the episode's own first picture, and she appears much later. Look
  at frame 0 of every cut-down as if it were a separate piece, and give it its own opening picture. Listen to its first
  five seconds too: the same teaser had its question on screen at 0:00 and spoke it only at about 12 s, after the setup
  lines it shares with the episode. A cut that may start and end on single words can open on the question's own line.
- **Watch reach between reviews without Studio.** Before the API, one request to `youtube.com/@handle/shorts` gave the
  public view count of every Short (in each tile's accessibility text, rounded above 999) with no sign-in; the foreman
  logged it each shift. Since 28 December the growth collector reads exact counts from the official API every 15
  minutes. Either way, compare pieces at the same age.
- **Keep a Studio session short** (before the API). One page per Short took about 20 s, and the review ran 13 minutes
  against a 10-minute limit. The channel's comparison table (Advanced mode, broken down by content) loads views, average
  viewed, likes, shares and subscribers for every Short at once; open single pages only for what it lacks.
- **Check that builders read the whole rules file.** Ours is now 50 KB and newest-last, and an agent's file viewer cuts
  long files. The session logs show builders paging through it in line ranges (four reads), so nothing is lost yet.
- **Give every format a reader.** That review read only Shorts, so no job was due to read the long episodes' retention.
  Since 26 December it also reads one long episode a day (`REVIEW.md`, section 9) and passes findings to the episode
  builder before the next render.
- **Research:** an agent studies winning videos in both niches from public page data and preview images, writes a niche
  playbook, and leaves a refresh script that the daily review runs every second day. A second pass on 25 December studied
  who watches and why the strongest channel in the story niche wins (`knowledge/research/AUDIENCE.md`): one surprising
  concrete fact per title, standalone Shorts over numbered serials, one look of its own, and a voice that is not flat
  (it need not be human). Keep your own Studio audience numbers out of anything public.
- **Trends and demand:** Hacker News, GitHub trending and lobste.rs; vidIQ lookups within a small budget.
- **Check the words people type before an upload.** YouTube autocomplete
  (`suggestqueries.google.com`, `client=firefox`, `ds=yt`) suggested nothing for the Sanskrit name ऋष्यशृंग, which our
  second episode used, and many queries for the popular Hindi form श्रृंगी ऋषि. Put the popular name beside the correct
  one in the description and tags. It also shows the spelling people type: for a Birbal tale it completes "dadhi", not
  the "daadhi" our queue had, and offers the idiom's meaning (मुहावरे का अर्थ), which students search for. Both went
  into the builders' notes as a title test before that Short was built.
- **A storytelling study** (since 30 December): one agent keeps a two-page playbook (not in this repository) in which
  every rule is checkable and says its evidence (a reference reel, our data, or untested), and studies up to two strong
  videos per niche a day. Its script critic is a fresh sub-agent told to swipe fast: it fails a script with no stakes by
  0:03, no open question by 0:05 or a sign-off over 2.5 s. First counts from our own Shorts (small): a sign-off line
  loses a median 26 % of those still watching per 1.5 s, against 4 % just before, so end on the payoff; Tool Man Shorts
  with an "it's X, a free app" line between 0:03 and 0:10 kept 0.50 of their 0:03 viewers at 0:10 (13 Shorts), those
  without 0.64 (6).
- **Ears for agents:** a small local listening tool prints a timeline of loudness, events and level over the music bed,
  so an agent can check a mix it cannot hear. It needs about 2 GB of memory and has its own lock. Trust its numbers, treat
  its tags as hints.
- **Foreman:** every 6 h one agent checks health, confirms that past slots are really public, watches disk, checks that
  the factories follow the growth agent's decisions (it runs no experiment of its own), and publishes. Its brief is in
  `autonomy/`.

## 11. The publisher

`autonomy/publish.py` copies the factory's committed code and a fixed list of notes into this repository, fast-forward
only. It refuses to push if it finds a key, an e-mail address, a public IP address, a media or model file, a private
file name or a file over 1.5 MB, and it drops private lines from the notes.

The address rule does not know a placeholder from a real address: one `example.com` string, typed into a demo form by
an episode's capture script, stopped every publish until the script was changed. Tell builders up front: no
address-shaped text in committed scripts, and no large generated data (audio envelopes) in git.

It follows one branch of the factory's repository and remembers the last commit it took. **Never amend or rebase a
commit the publisher has already taken.** An agent did (to reword a note), and every later run said "code not synced"
while the notes kept publishing, so it was easy to miss. The repair kept history: a merge with `-s ours` that records
the old commit as a parent without changing any file. Read the publisher's result file, not only its exit code.

**Agents quote their owner.** Rule files and briefs pick up the owner's chat messages word for word, and those files
publish. The gate cannot know a quote from a rule, so tell agents to paraphrase, read the added lines of a dry run,
and keep a private list of patterns beside the publisher that drops a matching paragraph or list item.

**Keep a ref to what you fetched.** The publisher runs `git fetch <factory repository> daily`, which leaves only
`FETCH_HEAD`, so git cannot say what it already has and downloads the whole branch again on every run. Eight days made
39 packs and 453 MB in its clone for 37 MB of distinct objects, on a disk that was at its floor. Fetch into a ref
(`+daily:refs/factory/daily`), or save one after each run (`git update-ref refs/factory/daily <last synced commit>`);
it is never pushed, because the push names `HEAD:main`. `git gc` then took the clone from 461 MB to 36 MB, and the
next fetch brought 180 KB.

## 12. Set it up, step by step

1. Create the Google account and the channel yourself.
2. Rent a VM of about the size in section 3. Install and sign in to the Copilot CLI; install tmux, Python, Node 22,
   ffmpeg, Xvfb and `gh`.
3. Clone this repository to `~/hermes-run/Hermes`; copy `factory/bin` to `~/hermes-run/bin`, `factory/daily` to
   `~/hermes-run/daily` and `factory/critics` to `~/hermes-run/batch/critics`. The scripts expect these places.
4. Read, then run `~/hermes-run/bin/vm_setup.sh` (it uses `sudo`): Chrome, noVNC, Node modules, Python environments,
   voice and alignment models.
5. Edit `yt-automation/config.yaml`: your channel ID, time zone and slots.
6. Set up the official API (section 9) and put `upload_method: api` on each channel. Only if you keep the robot: sign
   in once with `~/hermes-run/bin/yt-login.sh` through an SSH tunnel; the script explains how.
7. Rewrite `daily/DAILY-SPEC.md` and `daily/RUNBOOK.md` for your subject and style. Search the scripts for the channel
   names and replace them.
8. Test: `python3 -m unittest discover -s ~/hermes-run/daily/tests`, then
   `python3 ~/hermes-run/bin/daily_supervisor.py --once --dry-run`.
9. Start the render queue and one builder by hand. Watch one whole piece, and check the upload in Studio yourself.
10. Only then add the cron line for the supervisor (every 10 minutes and at reboot); it adds the upload lines itself.
11. Add the learning loops (section 10), then the foreman and the publisher.

## 13. What it costs (18-25 December 2026)

| Item | Measured |
|---|---|
| Copilot AI credits, total for these factories | about 458,000: Tool Man 386,000 (of which the long-running producer session about 136,000), Legacy Storia 56,000, long-form 12,000, research, study and foreman 5,000 |
| A normal day once built (24 and 25 December) | 31,000-37,000 credits for both channels, of which Tool Man 17,000-20,000, Legacy Storia 6,000-9,000, long-form 3,000-8,000, research and foreman 1,000-2,000 |
| One Tool Man pair | 21,000-29,000 credits and 7-27 h elapsed (19-21 Dec); 4,000-9,000 and 4-14 h (22-24 Dec) |
| One Legacy Storia Short | about 1,000-4,000 credits, 1-11 h elapsed |
| One 9-minute long-form episode (the first) | about 3,400 credits by that agent's own counter, about 6 h from the reference study to a scheduled upload |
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
- A calendar tool that accepts a pretend date (`next_pair_slots.py --runway --now ...`): before the first Short-only day
  we saw which day it would open, and ran that path's tests, without launching anything.
- A script gate for open loops (every beat answers something and opens the next question; the main one is answered
  late): the 5 Shorts that passed it kept 66-75 % of viewers ("stayed to watch"), the 6 older ones 53-66 %. Voice and
  captions changed at the same time, so the gate's own share is unknown.

## 15. What failed or is not solved

- **Reach after a restriction is hard to read.** The three Shorts published in the day after it stopped at 100-275
  views after 15-24 hours, where the Shorts before them had 1,200-1,700 at 13 hours or more. The next day's first Short
  had 946 views after 1.6 hours, so the drop did not last; the three stayed low. Restriction, weekend, re-uploaded
  versions and a new voice cannot be told apart with three pieces, so no hook or style was changed over it.
- **Retention is the main problem.** Legacy Storia Shorts hold 53-75 % of viewers ("stayed to watch": heroes 53-66 %,
  folk tales 65-75 %, eleven Shorts), Tool Man Shorts 37-59 %, against a target of 70 %. Curves fall fastest from second
  4, even while the hook is still running, so the turn to biography is not the only cause. A test of a biography-free
  second 4-12 is running; its first follower fell hardest of all, which led to the second-line rule above.
- The first Hindi voice was flat and in pauses the music was 4 dB louder than the voice in the speech band. The second
  sounded choppy (see section 7). Automatic naturalness scores passed a voice a human listener rejected: pick by ear.
- A chapter list with one chapter under 10 s shows no chapters at all. A 6 s title chapter was caught before upload.
- A pause file meant to stop new builds also stopped the daily review; the foreman found it by reading the supervisor.
- Speaking faster did not buy watch time in the first comparison (4 Shorts, too few to be sure).
- A description over 4,900 bytes was cut silently by the upload tool.
- Disk fell from 32 GB free to 18 GB in 15 hours with 3 builders. Other users of the same disk can still fill it:
  on 24 December it reached 6 GB, and the factory's own cleanup freed very little.
- **One `pip install` nearly filled the disk.** On 30 December a `pip install torch` into a new tool environment pulled
  PyPI's default CUDA build on a machine with no GPU, and free space fell to 1.3 GB while factories were building. On a
  CPU-only box reuse an environment that already has torch (a `.pth` file is enough) or install from the CPU index, and
  write that rule into every new agent's brief.
- The 11th upload of a day was refused: queue the most important first.
- Shared CPU: at load 40-60 a 3 s part of a heavy 1080p scene took 15-36 minutes to render. Voice takes for a later
  episode now run with `nice`, so the piece due first gets the cores.
- Video downloads are refused from this machine, so research uses public page data and preview images only.
- After about 2,000 page requests in one research run, YouTube began asking the machine to sign in on video pages. Keep
  research to listing pages and go slowly. (The oEmbed address still showed whether a video was public.)
- **The VM shrank under the factory.** On 27 December it came back from a reboot with 4 vCPU and 16 GB instead of 16
  and 64. What read `nproc` adjusted by itself. Fixed numbers did not: Legacy's 8 h build limit (a late build is marked
  failed with no retry), its 8-thread voice worker, Tool Man's memory floors and time boxes, and the machine size
  written into the builders' runbook. The two lead agents changed them the same day: one builder in every lane, longer
  time boxes, 2 render workers, threads that follow the cores, voice jobs that wait for memory. A five-frame test
  suggests a video now renders in 3-6 h and a Short in 1-2 h. No build had finished on the smaller machine when this
  was written.
- **Agent history fills the disk too.** By 31 December the Copilot CLI session folders of this user held 13 GB, 5.5 GB
  of it from these factories, and the event log of the long-running Tool Man lead alone was 1.7 GB. It cannot be
  rebuilt, so no cleanup touches it: budget disk for it from the start.
- **A disk cleanup can delete the only copy.** On 31 December a factory lead, short of disk, removed the renders of 14
  Shorts because they were already published. If a channel is removed, those renders are the only copies. The sources
  were kept, but a rebuild records new voice takes. Write "never delete a final render" into every runbook's disk step.
- **Your renders may not be what fills the disk.** On 2 January free space fell from 17 to 13 GB in six hours, 1 GB
  above our floor. New files of ours explained about 2 GB (series parts, API test scratch, voice WAVs); the rest was not
  traced. The agents' own session logs held 15 GB, one lead's event log alone 1.8 GB. They are the agents' history,
  not a cache, so decide early whether old ones may go, and look at sizes before deleting renders.
- **The upload queue stores every video twice.** Where the queue's copy was byte-identical to the render's `final.mp4`,
  a hard link kept both paths and stored the file once (672 MiB back from seven videos). Do this only where nothing
  rewrites either file in place, or a re-render changes both. Other copies are worth finding too: on 3 January, hashing
  every file over 8 MB returned another 1.2 GB (Instagram cuts copied unchanged from their source, an episode staged
  into a second project's folder, a preview identical to a draft). Compare bytes first, link under a temporary name and
  rename it over the copy, so the path never disappears. Make a linked final render read-only: a tool that would
  overwrite it in place then fails loudly, while one that writes a new file and renames it still works.
- **A tool downloaded for one shot can take all the headroom.** On 3 January a builder unpacked Blender (1.1 GB) into
  its run folder for one comparison, with the disk already at its floor. Tell builders to extract only what they need,
  and to delete a downloaded tool as soon as its footage is checked.
- **Compressed swap is not spare memory.** The first evening on the smaller VM, a Short's voice step (about 6 GB) ran
  beside a second voice job with its Chatterbox worker (about 6 GB). The 12 GB of zram filled to 10.4 GB, and because
  model data compresses badly (10.2 GB into 6.3 GB, 1.6 to 1) the swap itself took 6 GB of RAM. Nothing was killed,
  but it was close. A memory gate checked only when a build starts does not see a heavy job that begins a minute later:
  have the lower-priority job wait while the other one's voice script is running. It happened again the next day with a
  different script: two voice jobs, each loading its own model worker of about 3 GB. A written rule only covers the
  scripts it names, so put the limit in the shared worker. Since 28 December `kit/cb_worker.py` loads one model at a
  time, under a file lock, and only when 5 GB of memory is available (after 45 minutes it loads anyway). It lets go of
  the lock once loaded: one pipeline keeps its model while it waits for another voice job, so a lock held for the
  worker's whole life would have deadlocked the two.
- **One agent's gate does not see another agent's scripts.** On 29 December, with several agents recording voice (two
  factories, a side series, research labs), the out-of-memory killer (`earlyoom`) stopped three jobs in one evening. The
  fix is one lock file that every agent's voice job takes (`flock ~/.voice.lock <command>`), so one model is in memory at
  a time. After a kill, check that the job was run again (the killer logs the process id; the owner's session log or
  status file shows what it was). A lock has no priority: a lab queued several jobs ahead of a factory's voice step.
  Where slots are days away that is harmless; otherwise have lab jobs yield.
- **Long turns on a shared lock make urgent work wait.** A narration run records, checks and retakes, so it can hold the
  lock for hours: on 30 December one had held it for over three, with the other factory's narration waiting behind it.
  Voicing a long script in slices that release the lock between them (10-30 minutes; takes are cached) only helps if
  the other jobs are sliced too: a sliced job next to unsliced ones gets 10 minutes and then waits hours again, and a
  lock wait with a time limit rejoins at the back when it expires. What worked that evening was a plain request from
  the lead to the other agent to stand aside until the urgent narration had finished. Letting a running step pick up an
  urgent job file inside its own turn serves that agent's deadline, but makes the others wait longer. Say which job the
  other agent is waiting for: one that stood aside by watching for the voice script's name to disappear went on waiting
  through the next, unhurried run of the same script, until told to queue. Waiting on the lock itself avoids that.
- **A shared lock only works if every pipeline takes it.** One factory kept its older lock, held only while its model
  loaded, and its builders did not know the shared one. On 30 December its narration ran beside the other factory's,
  and `earlyoom` stopped its voice worker 6 times in 45 minutes (cached takes and a retry loop saved the slot). Write
  the lock into every runbook, on the command lines builders copy. Wrap the outermost command only: a script that runs
  `flock` on the same file again inside it waits for itself.
- **Make the heavy step the first to be killed, and retry it.** On a shared box `earlyoom` may pick another agent's
  render. One side series runs each heavy command through a small wrapper that waits for free memory, raises that
  command's `oom_score_adj` to 900 and runs it again after a kill (exit 137 or 143); while a job only waits for the
  voice lock its score stays 0, because killing an idle waiter frees nothing. On 1 January its packaging step was
  killed this way and passed on the retry, about 90 s later, with nobody acting.
- **The mark outweighs the size.** The kernel's kill score is about (1000 + `oom_score_adj` + the process's share of
  memory and swap in thousandths) × 2/3. On our VM the agents' command shells run at 300, and another project marks its
  builds 600: its 3 MB wrapper shells (score 1066) were killed before our 3.7 GB voice worker (964), which frees next to
  nothing and spends kills. Mark the heavy process if you want it to go first, and check `/proc/<pid>/oom_score_adj`
  before blaming size. The agents themselves survive because `earlyoom --avoid` names their process.
- **A time box tuned for fast builds fails a healthy one when queues grow.** On 1 January a Legacy builder had spent 13
  of its 20 hours, much of it waiting for the voice lock, with a voice retake still queued; the supervisor would have marked
  it failed and freed its slot that evening. The lead raised the box to 30 h and stopped closing a builder as idle while
  its voice job is queued. Count queue time apart from work time.
- **A memory wait inside the lock stalls the queue.** One wrapper took the voice lock and then waited for free memory.
  While renders held the memory, no voice job ran and the ones behind it waited too: on 1 January one side series held
  the lock for about 7 hours this way. It now checks memory before queuing, runs one model job per turn and hands the
  lock back if the memory is gone. Do that in every voice wrapper.
- **A waiting job can be set aside without losing it.** `kill -STOP` on a `flock` command that is still waiting takes
  it out of the queue (`/proc/locks` drops it, and others can take the lock); `kill -CONT` queues it again. One agent
  paused its own future-dated takes this way so that a factory's due job went first. Leave yourself a reminder, or it
  stays stopped.
- **Idle agents still hold memory.** Finished helper agents sit at their prompt for days; after a reboot ours were
  resumed and did nothing for five days. On 2 January, closing two of them and one finished builder (sessions stay
  resumable) freed about 3 GB of swap and 1 GB of RAM, and with the launch gate lowered to 3 GB the waiting build
  started on the next pass. Check for child processes and live schedules before closing one.
- **Count the live agents.** On 2 January twelve of our agents held about 8.5 GB (resident plus swapped) on the 15 GB
  machine, 0.3-1.3 GB each. A builder six hours old already held 0.8 GB and one nine hours old 0.7 GB, so restarting the
  old ones would save little (and lose their timed prompts). What saves memory is having fewer alive.
- **Have the background voice job step aside for the urgent one.** One driver script checks whether the urgent piece's
  voice command is waiting or running before it queues a new synthesis turn, and again once it holds the lock, and gives
  the lock back if so. A turn already running is left to finish. Match the urgent job by something that stays the same,
  such as the piece's id or a marker file it writes, not by the script it happens to run: on 3 January a builder's next
  step ran a new script that the pattern did not know, so side jobs would not have stood aside for it.
- **Stop the least urgent builder with a handoff.** On 1 January memory ran short with due pieces waiting, and the lead
  told a side series to write ten lines (state and exact next commands) and stop. Its voice jobs, renders and agent
  left memory, and a fresh session can continue from the note. Record who restarts it, and by when.
- **Finding who holds a lock can mislead.** A script that locks its own file handle (`flock -w … 9`) leaves
  `/proc/locks` and `lslocks` naming the short `flock` command that took the lock and has since exited, so searching
  `lslocks` by file path can show only the job that is waiting. On 31 December that looked like two voice jobs running at
  once. Look for processes whose `/proc/<pid>/fdinfo/*` has a `lock:` line with the file's inode and no `->`.
- **Not only voice models run out of memory.** On 30 December the music bed of a 9-minute video (about 14 MB of memory
  per second, so about 7.7 GB) was killed twice while another agent's voice model was loaded. The first kill went
  unnoticed for a minute because the command was piped into `tail`, which hid the exit code. The builder now renders
  long beds in 200 s parts spliced on bar lines (`longform/make_bed.py`; 3.4 GB at the peak). Render long audio in
  pieces, and check the exit code of the step itself (`set -o pipefail`).
- **The feed can stop offering a good Short.** One folk tale got 26 views with 81 % stayed to watch, shown about 21
  times in the feed, where its neighbours got 1,300-1,700. Studio showed no restriction or warning, and the cause is
  unknown. Another tale had stalled at 170 views with 71 % stayed. Do not change a build over one such case. On 30-31
  December a long video showed 0 views 16 hours after going public while its Short had 165: public and processed, with no
  rejection, age rating or region block in the Data API (read `statistics` and `contentDetails` to rule those out).
- **A restored file can block a later step.** A builder tried a new voice take, then copied the old one back. The bytes
  were the same, the timestamp was not, and the Instagram step, which treats an input newer than the video as a rebuild
  in progress, would have skipped that Short's reel 12 h after its slot. Only its status file said so. Keep times when
  restoring (`cp -p`), or record a hash of each input at build time and compare content instead.
- **A new rule does not reach pieces already built.** A Short still waiting to upload was re-cut to drop its spoken
  "follow" line, and still spoke its closing question, which the outro rule, recorded half an hour later, also puts on
  screen only. Its captions file showed it. When a rule is added, check what is built but not yet uploaded against what
  is actually narrated, not against the builder's summary.
- **Look at the picture, enlarged.** A finished long-video thumbnail, three days old and not yet uploaded, had a glow
  painted over one hand and loose fingers above a bowl. Nothing had flagged it; a 2x crop of hands and faces shows such
  faults at once.
- Nobody can listen to the audio on a server; speech-to-text and level meters only catch part of it.

## 16. What still needs a human

- Creating accounts and channels, the first sign-in, and any verification or captcha.
- YouTube's channel verification. Phone verification turns on custom thumbnails; pinning comments and linking one Short
  to the next need "advanced features". Ours was refused after a video check (section 15); only a human may appeal, and
  until then the daily upload limit stays low.
- A Google Cloud project for the official API (section 9): enabling the APIs, publishing the OAuth app and approving it
  once per channel (and again if a token is refused).
- Paying for Copilot; signing in `gh`; optional vidIQ and Instagram sign-ins.
- Licence conditions that ask for an e-mail (for example a trademark notice).
- Listening to the pieces, and policy choices: what not to cover, what may be public, what to spend. Make that cheap:
  one folder of 720p previews that the owner's computer can list and fetch.

## 17. When something is blocked

| Blocked | Use instead |
|---|---|
| vidIQ out of credits | YouTube autocomplete (`suggestqueries.google.com`, `client=firefox`, `ds=yt`), view counts from search results (`yt-dlp`), your own analytics |
| An urgent long piece needs an upload slot | A hold file that makes other uploads wait, with a release file and a time it lapses |
| Video downloads refused | Page data and preview images; do not work around the block |
| Daily upload limit | Queue for the next window, most important first (a retry script in its own tmux session); retitle instead of re-uploading |
| An API token is refused | The owner signs in again (`ytauto api-login`); `upload_method: browser` puts that channel back on the robot |
| A feature is removed or a policy warning arrives | Retry nothing and do not work around it; stop optional re-uploads and automatic comments; tell the owner |
| A long video must upload on a given evening | The uploader keeps one of the day's 10 places free until that video is logged (a small file says which evenings) |
| A new voice or model fails | The previous working one, so the slot is still filled |
| A slot is near and its piece will not be ready | Move an already uploaded video with a later date into it (change its publish time through the API), read it back, update the schedule file, and build the late piece for the freed day |
| Meta's API never finishes a longer Reel | The browser at 1080p; a 720p copy through the API as the fallback (section 9) |
| AI credits run low | Fewer and smaller agent runs; cron keeps publishing what is ready |
| Disk short | Delete only files that can be rebuilt, for pieces already uploaded: intermediate audio (music, effects, mix WAVs) is about 180 MB per 1-2 minute Short, and the silent render before muxing is as large as the video; both cost one command to remake. For one finished 9-minute video they came to 1.0 GB. An audio-analysis tool's folder of decoded audio is a cache too (0.5 GB). Check that the finished video is there first, and prove the upload: its `final.mp4` is byte-identical to the file of an uploaded job (one pass freed 920 MB this way). Keep what a later step reads (our Instagram cut needs the voice track and the timing files until it is made). Once a Short is confirmed public, its folder of voice takes is only a cache (keyed by text and settings; 0.9 GB across 13 Shorts). A long episode's voice recorder keeps every candidate it tried beside the chosen lines: once the episode is uploaded and will not be replaced, those candidates are the largest thing to reclaim (0.56 GB for two episodes; the chosen lines stay). Data that a script in the project can regenerate counts too (a 197 MB volume dump behind one scene of a published video), after checking the script is still there. Before deleting any take, search every project for code that reads it by path: our side series reuses two verse takes from a long episode. The same goes for captures of a retired piece: the redone 2 January videos build from the screen recordings of the run they replaced (124 MB that looked like leftovers). Package caches next, and downloaded model weights of a finished side project when a script fetches them again (2.5 GB here). Finished videos, takes of anything not yet public and models in use stay |
