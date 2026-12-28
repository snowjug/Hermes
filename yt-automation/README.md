# ytauto

Copy a video into `inbox\` and ytauto transcribes it, writes the title, description and tags with Claude Code, and uploads it to YouTube at the time you chose, through a real Chrome window on your PC. A Short can also go out on Instagram as a Reel at the same time.

## How the pieces fit

Hermes Agent runs the schedule, ytauto does the work, and Claude Code writes the text.

```text
 ┌──────────── Hermes Agent (gateway task, starts at logon) ────────────┐
 │ cron "ytauto-tick", every 10m, no LLM                                │
 │   └─► scripts\ytauto_tick.py (shim: starts ytauto, returns at once)  │
 │ hermes send ◄── upload notices (Telegram/Discord, optional)          │
 │ skill youtube-automation (chat: "post this video Friday 6pm")        │
 └───────────────────────────────┬──────────────────────────────────────┘
                                 ▼
 inbox\video.mp4 ─► ytauto tick  (one at a time; state in state.db)
 (+ video.yaml)      ├─ 1 ingest     move to work\job_id\, pick a slot
                     ├─ 2 transcribe faster-whisper, local
                     │               ─► transcript.json, captions.srt
                     ├─ 3 describe   claude -p, tools off, JSON schema
                     │               ─► metadata.json
                     └─ 4 upload     Playwright + your installed Chrome
                                     + a signed-in automation profile
                                     ─► YouTube Studio

 Claude Code: skill youtube-automation, MCP server "hermes"
```

The design follows these rules:

- **One command, any trigger**: `ytauto tick` does whatever is due and exits. Hermes cron calls it, but Windows Task Scheduler or you can call it too. A skipped or crashed tick loses nothing.
- **Upload early, let YouTube publish**: in `youtube_schedule` mode a video uploads up to 48 hours before its slot and uses Studio's Schedule option, so your PC can sleep at publish time. In `at_slot` mode it uploads at the slot and publishes at once.
- **A state machine in SQLite**: jobs move `queued → transcribed → ready → uploading → done`. Each stage retries with backoff and becomes `failed` after `retry.max_attempts`. Every change goes into a per-job event log.
- **No duplicate uploads**: if a tick dies mid-upload, or Studio never confirms the final click, the job turns `failed` with a note to check Studio for a leftover draft (`ytauto verify` does that). It never uploads again on its own.
- **Studio has the last word**: the robot's own "done" proved nothing once (see Lessons). After the final click ytauto waits for Studio's confirmation, and `ytauto verify` reads Studio's Content list every 25 minutes to check that each uploaded video is Scheduled, Public or whatever its job intended, and finishes a Draft it finds.
- **Missed slots move**: if your PC was off and a slot passed more than 3 hours ago, the job takes the next free slot instead of publishing late.
- **You own the login**: you sign in to the browser profile yourself with `ytauto login`. If Google signs it out or asks for verification, uploads pause, a `NEEDS_LOGIN` file appears, and you get a message.
- **Editable until upload**: ytauto reads `work\job_id\metadata.json` again at upload time. Edit it, or turn on `publish.require_approval` and approve each video.

Claude Code writes the metadata with your existing Claude Code login, so there's no separate API key. The test run used $0.017 of usage for a 44-second video with Sonnet. Longer transcripts cost more, and `metadata.max_budget_usd` caps each call.

## Finish the setup

This PC already has the virtual environment, the Hermes cron job `ytauto-tick`, the Hermes gateway logon task, the `youtube-automation` skill for Hermes and Claude Code, and `.mcp.json`. Three steps are left:

1. Sign in to YouTube in the automation profile. A Chrome window opens; sign in, wait for Studio to show your channel, then close the window. Set your Studio language to English (US), because ytauto types dates and times in that format.

   ```bash
   yt-automation\.venv\Scripts\ytauto.exe login
   ```

2. Edit `config.yaml`: describe your channel in `channel`, set `style`, `footer`, `slots`, `days` and `timezone`.
3. Upload a private test draft. The first command prints the job id; pass it to the second.

   ```bash
   yt-automation\.venv\Scripts\ytauto.exe add "D:\videos\test.mp4" --notes "test upload"
   ```

   ```bash
   yt-automation\.venv\Scripts\ytauto.exe upload job_id --draft
   ```

To get notices on your phone, run `hermes gateway setup` to connect Telegram, then set `notify.hermes_target: telegram`.

To set up another PC from scratch, run `scripts\setup.ps1`.

## Queue and manage videos

Copy finished videos into `inbox\`. To set details for one video, put a `.yaml` file with the same name next to it:

```yaml
publish_at: "2026-10-05 18:00"
notes: "Review of the new mic; compare with last year's model"
tags: [microphone, review]
visibility: public
```

| Command | What it does |
|---|---|
| `ytauto status` | Lists the queue with publish times and errors |
| `ytauto show job_id` | Shows title, description, tags and history |
| `ytauto reschedule job_id "2026-10-06 18:00"` | Moves the job to a new slot |
| `ytauto describe job_id` | Writes the metadata again |
| `ytauto approve job_id` | Releases a held video |
| `ytauto retry job_id` | Resets a failed job |
| `ytauto cancel job_id` | Drops a job and keeps its files |
| `ytauto upload job_id [--draft]` | Uploads now |
| `ytauto upload job_id --resume-draft` | Finishes the job's existing Studio draft (Edit draft, Review and publish) instead of uploading the file again |
| `ytauto verify [--job job_id] [--dry-run] [--all]` | Checks in Studio that uploaded videos are as intended and finishes a Draft (see Verify uploads) |
| `ytauto publish job_id` | Makes an uploaded video public now |
| `ytauto update-details job_id` | Pushes an edited `metadata.json` title and description to an uploaded video (API mode: a public video keeps its title unless `--set-title`, as it may have been retitled on YouTube) |
| `ytauto set-thumbnail job_id [--image file]` | Uploads a custom thumbnail to an uploaded video |

Custom thumbnails need a phone-verified channel (done on 2026-09-27). If verification ever lapses, uploads still succeed, YouTube picks a frame, and the job history records a warning.

You can also ask Claude Code or Hermes in plain words; both load the `youtube-automation` skill.

## Post Shorts to Instagram as Reels

Every Short is also posted to Instagram (`instagram.username` in `config.yaml`, @tooladay) as a Reel. Instagram's
web composer has no scheduling, so the first tick after the publish time posts it through instagram.com, in the
same Chrome profile as the YouTube uploads. The PC has to be on then; a Reel that misses its time posts at the
next tick.

Sign in once. A window opens on Instagram; log in, then close it:

```bash
yt-automation\.venv\Scripts\ytauto.exe ig-login
```

| Command | What it does |
|---|---|
| `ytauto add short.mp4 … --instagram` | Queues the Short for YouTube and Instagram |
| `ytauto instagram job_id [--caption file.txt]` | Adds a Reel to a queued or uploaded job, posted at its publish time |
| `ytauto instagram job_id --dry-run` | Goes through Instagram's composer and stops before Share (screenshot `ig-dry-run.png`) |
| `ytauto instagram job_id --now` | Posts the Reel right away |

The caption is saved as `work\job_id\instagram_caption.txt`, so you can edit it before the Reel posts. Without a
caption file, ytauto builds one from the YouTube description:
- links are dropped, since Instagram doesn't make them clickable;
- #Shorts becomes #reels;
- at most five hashtags are kept, which is Instagram's limit.

Jobs added with `--altered-content` also get Instagram's AI label. A signed-out Instagram pauses Reels only (a
`NEEDS_IG_LOGIN` file appears), never YouTube uploads.

## Only your channel

One browser profile can hold several channels of one Google account, and the one last picked in YouTube's channel switcher gets the upload. With `uploader.channel_id` (and `channel_handle`, its entry in the switcher) set in `config.yaml`, every upload and every other Studio write first checks the channel: `youtube.com/upload`, where uploads start, must lead to that channel's Studio page. Studio's front page is no answer, it opens the account's primary channel whatever YouTube is switched to. If it leads elsewhere, ytauto picks your channel in `youtube.com/channel_switcher` and looks again, and the Studio page about to be written must name your channel too (`ytcfg.CHANNEL_ID`). If that fails, nothing is written: the job stays `ready` and the tick tries again 10 minutes later without using up an attempt. Anything else that switches channels in this profile must hold `.ytauto.lock` while it does.

## Verify uploads

A click is not an upload. The first real upload was logged "scheduled" while Studio kept it as a draft, so two checks now stand between the robot and "done":

1. **Confirmation.** After the final Publish, Schedule or Save click, ytauto waits up to `uploader.confirm_timeout_seconds` (60) for Studio to confirm it: the "Video published" or "Video scheduled" dialog, the wizard closing, or the "still processing" dialog. It saves two screenshots, one just after the click and one after the wait (`final-1-after-click-*.png`, `final-2-after-wait-*.png` in the job folder). Without a confirmation it also saves a page dump (`final-evidence-*.txt`) and raises `UploadUnconfirmed`. The job turns `failed`, flagged as possibly in Studio, and nothing uploads it again on its own.
2. **`ytauto verify`.** It reads Studio's Content list and compares each uploaded video with its job.

```bash
ytauto verify              # every uploaded job that has not verified fine yet
ytauto verify --job id     # one job, whatever it did before
ytauto verify --dry-run    # report only, on every uploaded job: never finish a draft, never write to the job database
ytauto verify --all        # look again at jobs that already verified fine
```

It checks every `done` job, plus `failed` or interrupted jobs that may already be in Studio. A job finds its row by the **exact** title in `metadata.json` (apart from white space), on both the Shorts and the Videos tab and on every page of each.

| Row | What verify does |
|---|---|
| Public, Unlisted or Private | OK when that is what the job wants (a private test upload counts as private) |
| Scheduled | OK when the date and time are the job's slot, in the configured time zone. Studio's list may show only the date; then only the date is compared. A wrong time is reported, never changed |
| Draft | Finishes it: Edit draft, Review and publish, Next three times, then Schedule (slot at least 20 minutes away) or Public, or Save for a private or unlisted job. Then it reads the list again to see that it took. It tries three times, then only reports |
| No row, an unreadable row, or two rows with the same title | Reported and left alone. Duplicates are never guessed between; delete or rename the extra one in Studio |

A failed job whose draft verify may finish is one whose final click was made but not confirmed. A draft left by an interrupted upload is only reported, because its details may be incomplete; a Public or correctly Scheduled row marks such a job `done`. A job that verified fine is not looked at in Studio again, so most runs open no browser. 10 minutes after a Scheduled one's slot, verify asks YouTube's public oEmbed endpoint instead (200 = public), never Studio; any other answer is reported as a problem for the daily look (`ytauto status` shows it with `!`) and asked again on later runs. If you deleted a video on purpose, `ytauto cancel job_id` stops verify from looking for it.

Exit code: 0 when every row is as intended (or there is nothing to check, or a tick holds the lock), 1 when something needs a person, 2 when the profile is signed out (the same `NEEDS_LOGIN` file as for uploads, and nothing is created). Each run writes `logs\verify_last.json`: how the run went (`exit_code`, `dry_run`, `checked`, `error`) and, for every job, the latest thing seen (title, `state` found, the date and time `seen`, the `action` taken, `checked_at`); a run that checks nothing keeps those entries. It adds a `verify` event to a job's history (`ytauto show job_id`) when the news changed, and logs to `logs\ytauto.log`. Verify takes the same `.ytauto.lock` as the tick, because two Chromes cannot share the profile, and it runs under `xvfb-run -a` on a headless machine.

Cron entry (every 25 minutes, offset from the tick's `*/10`; `~/hermes-run/bin/verify_uploads.sh` runs the same command by hand):

```cron
7,32 * * * * cd $HOME/hermes-run/Hermes/yt-automation && YTAUTO_LOCK_WAIT_S=900 PATH=$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin /usr/bin/xvfb-run -a .venv/bin/ytauto verify >> logs/cron.log 2>&1
```

A run that finds `.ytauto.lock` taken skips at once, unless `YTAUTO_LOCK_WAIT_S` says how many seconds to queue for it (Linux). Use it when something else holds the lock for long stretches, or try-and-skip runs can be starved for hours. The tick's cron line uses `YTAUTO_LOCK_WAIT_S=480`.

The Content list selectors (`SEL` and `ROW_JS` in `ytauto/uploader.py`):

| What | Selector |
|---|---|
| Lists | `https://studio.youtube.com/channel/<id>/videos/short` (Shorts), `.../videos/upload` (Videos) |
| Row | `ytcp-video-row`; its title is `a#video-title` (`href="/video/<id>/edit"`) |
| Visibility | `.tablecell-visibility` (the word is in `.label-span`: Draft, Private, Unlisted, Public, Scheduled) |
| Date | `.tablecell-date`; `.cell-description` under it says Published, or Scheduled. A draft has no date |
| Edit draft | `ytcp-button.edit-draft-button` (always visible on a draft's row) |
| Pager | `ytcp-table-footer`: `.page-description` ("1–14 of 14"), `#navigate-after` (`aria-disabled="true"` on the last page) |
| Draft page | `#review-and-publish` opens the wizard: `#next-button` three times, `tp-yt-paper-radio-button[name="PUBLIC"]`, then `#done-button` (labelled Publish, Schedule or Save) |
| Confirmation | `ytcp-video-share-dialog` ("Video published"), closed with its own `#close-button` |

## Upload through the YouTube Data API

`upload_method: api` in `config.yaml` (default `browser`) uploads through the official API instead of Studio, for Tool Man, Legacy Storia (`~/legacystoria-run/kit/publish.py`) and the Ramayan series (`~/epics/pipeline/studio.py`); `api.channels.<name>.upload_method` switches one channel only. All three use `ytauto/youtube_api.py`.

Set up once:

1. In a Google Cloud project, enable **YouTube Data API v3**, publish the OAuth consent screen **In production** (in "Testing", tokens expire after 7 days) and create an OAuth client of type **Desktop app**. Save its JSON as `~/hermes-run/secrets/youtube-client.json` (mode 600).
2. On your own computer run `ssh -L 8765:localhost:8765 <vm>`. On the VM run `.venv/bin/ytauto api-login --channel toolman` (then `--channel legacy`), open the printed link, choose that channel and allow every permission. The token is saved (`youtube-token-<channel>.json`, mode 600) only if the approved channel is `api.channels.<name>.channel_id`.
3. Set `upload_method: api`.

An API upload is `videos.insert` (resumable): private with `publishAt`, the altered-content and audience answers, no paid promotion, the channel's `category_id`; then the thumbnail, the captions (`ytauto add --captions captions.en.srt`) and the playlist (`playlist` in the metadata). `ytauto verify` and `bin/studio_schedule.py` read back with `videos.list`; it never returns the altered-content flag, so the upload's own response is checked for it. `ytauto api-check VIDEO_URL` shows a read-back.

The API has no end screens, and the comment and Related video chores still use Studio. With `upload_method: api` the factory's reschedule and retire tools use `videos.update` (`move_schedule`; `videos.list` lags a few seconds behind an update, so the read-back waits for it). Its daily statistics come from `ytauto/youtube_stats.py`: views, then retention, traffic sources and search terms from the **YouTube Analytics API** (about 3 days late), and thumbnail impressions and CTR from the **YouTube Reporting API**'s reach reports once that API is enabled in the Cloud project (until then from Studio's Reach tab). `create_playlists: false` on a channel adds uploads only to playlists it already has.

## Fix a broken upload step

YouTube Studio changes its page layout now and then. Every selector lives in `SEL` at the top of `ytauto/uploader.py`, with fallbacks. A failed step saves a screenshot named after the step, like `work\job_id\failed-title.png`. Set `YTAUTO_DEBUG_SHOTS=1` to save one after every step (`step-<time>-<name>.png`), then unset it. Fix the selector, then run `ytauto retry job_id`; if the job says it may already be in Studio, run `ytauto verify --job job_id` first, or finish the draft with `ytauto upload job_id --resume-draft`. Instagram's selectors live in `ytauto/instagram.py` (screenshots `failed-ig-*.png`); check a fix with `ytauto instagram job_id --dry-run`.

## Run the tests

```bash
yt-automation\.venv\Scripts\python.exe -m pytest yt-automation\tests
```

Set `YTAUTO_BROWSER_TESTS=1` to also drive the uploader, `ytauto verify` and the Reel poster in headless Chrome against `tests/fixtures/mock_studio.html` (the upload wizard), `tests/fixtures/mock_studio_content.html` (the Content list, a draft's page with Review and publish, and the wizard behind it) and `tests/fixtures/mock_instagram.html`. These stand-in pages use the sites' element names; the Instagram one also opens hashtag suggestions that Enter would pick, as the real site does. The Content list mock is served under `https://studio.youtube.com` through Playwright's request routing (`tests/studio_mock.py`), so the real URLs are exercised and no request leaves the machine. Everything that clicks Publish, Schedule or Review and publish is tested only there; against the real Studio, `ytauto verify --dry-run` only reads.

## Limits and risks

- **Terms of Service**: YouTube's terms restrict automated access. Many creators automate their own channel this way, but Google can still challenge or flag the account. The sanctioned route is the YouTube Data API (`upload_method: api`, above); since 2 November 2026 its uploads from unverified projects are no longer locked private.
- **Subtitles**: ytauto saves `captions.srt` for every video, but Studio uploads don't add it. YouTube makes its own captions; upload the SRT in Studio when you want exact ones, or use API uploads with `--captions`.
- **Visible browser**: uploads run in a Chrome window on your desktop. Don't close it mid-upload.
- **Instagram**: Instagram's terms also restrict automated access, and it may ask the account for a security check, which pauses Reels until you complete it in `ytauto ig-login`. The sanctioned route is the Instagram API, which needs a professional account linked through a Meta app. One Reel a day from your own signed-in browser is low volume, but the risk is not zero.
- **Verify is a second session**: `ytauto verify` opens the Content list in the same signed-in profile, but only when a job has not verified fine yet, so most cron runs open no browser at all. The look after a video's slot uses the public oEmbed, not Studio.

## Lessons

- **Studio's front page is not the active channel.** After a switch on youtube.com, studio.youtube.com still opened the primary channel while youtube.com/upload led to the switched one; a check against the front page would have passed and uploaded to the wrong channel. Ask the address the upload starts at, and check the Studio page's `ytcfg.CHANNEL_ID` before writing.
- **Check which Content tab you are reading.** Now and then Studio loads `/videos/upload` and jumps back to the tab used last, so the Videos scan read the Shorts list again: every Short seemed to be there twice, and every long video was missing. The scan checks the address, clicks the tab header if Studio left, and reports a gap rather than judge another tab's rows.
- **A click is not an upload.** The first real upload ended as a draft in Studio although ytauto logged "done, scheduled for 18:55": the robot clicked Schedule, waited 20 seconds for a dialog that never came, swallowed that, and reported success. A step that can fail silently must end by proving its result. ytauto now needs Studio's own confirmation after the final click, keeps screenshots from just after the click and after the wait, and raises `UploadUnconfirmed` otherwise. The root cause of that first miss is still unknown, because no evidence was kept; the screenshots and `final-evidence-*.txt` exist for the next time.
- **Don't trust a robot's "done"; read the result.** `ytauto verify` looks at Studio's Content list for every uploaded job. That list holds surprises: this channel's Shorts tab has a Draft that shares its title with a Public video. So rows match by exact title, and two rows with one title are reported, never guessed between.
- **A failure after the final click must not be retried.** The video may already exist, so an unconfirmed job turns `failed` and waits for `ytauto verify` instead of going back to `ready` with a backoff, which would upload it twice. The same goes for a click that raises: it may have gone through.
- **A draft is not a dialog any more.** "Edit draft" opens a full page with a Review and publish button, and the wizard opens on top of it. The page keeps its own title and description boxes behind the wizard, so every wizard step is scoped to the dialog, and a Review and publish button behind an open wizard is never clicked.
- **Never click a bare `#close-button`.** The upload wizard's own X has that id too. The old save step fell back to it, so it could close the wizard right after the click instead of confirming anything; only the confirmation dialogs' own close buttons are clicked now.
- **A button's label can contradict the plan.** If a typed date did not stick, the final button would say Publish instead of Schedule and put the video live early. ytauto refuses to click a label that disagrees with what it asked for (Publish where Schedule was meant, and the other way round).
- **Studio's list tells the state in its cells, not in its text.** A description or title can say "public" or "Nov 27". Verify reads the Visibility and Date cells (`.tablecell-visibility`, `.tablecell-date`) and ignores the rest of the row, which also starts with the video's length (0:34, not a time).
- **Chrome 110 and later prints a narrow no-break space before AM and PM** (`6:55 PM` is `6:55\u202fPM`). The date parser folds every kind of white space first, and accepts the other formats Studio might print, with or without a time.
- **Playwright's `route.fulfill` of a 302 left `page.goto` waiting.** The Studio mock sends its redirects from inside the page (like Studio itself) instead of as HTTP redirects.
