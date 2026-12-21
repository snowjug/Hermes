# DAILY-ADDENDUM-learning: owner orders of Mon 21 Dec 2026 ~14:30 IST
READ COMPLETELY. It extends DAILY-SPEC.md, RUNBOOK.md and DAILY-ADDENDUM-trend-formats.md; where they conflict THIS FILE WINS.
Hard rules unchanged: never touch ~/Tailgate*, ~/Beekeeper*, ~/beekeeper-run, ~/.tailgate, ~/.ssh; no `git push`; never type a password or complete a verification; scheduled jobs are touched only through the existing tools; the quality gates never get cut; never print ~/.copilot/config.json (it holds the owner's token).

## 0. The order (owner, Mon 14:23 IST)
"You know the task: every day 2 videos + 2 Shorts, scheduled every day, making sure it gets viral and learning from mistakes. If you want you can use vidIQ (I will open it in my browser and log in myself)... make sure everything is running and fine."
Meaning: (1) the daily cadence never stops; (2) every piece is measured and the factory gets better from the numbers; (3) every mistake becomes a guard that makes it impossible to repeat; (4) the owner's vidIQ research flows into topic and title choice; (5) the owner's manual chores shrink. Remotion is NOT used: our own kit already does that job.

## 1. What the first data says (Studio Reach tab, read Mon 13:10 IST; small samples, treat as hints until section 3 says otherwise)
- DeskDive video: 8.9K impressions, CTR 4.9 %, 1.3K views, 85 % of views from YouTube search, top search term = the tool's own name.
- Argus video: 248 impressions, CTR 2.4 %, 43 views. Liquid Glass video: 110 impressions, CTR 0.9 %, 4 views (YouTube hardly showed it: an evergreen tool nobody was searching that day).
- Shorts: 97 to 470 views each, 68 to 84 % from the Shorts feed whatever the topic.
- Rattle (the first breaking-lane piece) is the test: its video went public Mon 14:00, its Short 16:00. Read both at 24 h and 48 h and write the first real retro on them.

## 2. Milestones in this order. Do not start the next before the previous is tested and swapped in.
- L1 (now): daily/MISTAKES.md (seeded), daily/PLAYBOOK.md v1, and the title lint. Section 3 and 4.
- L2: bin/retro.py, the daily review trigger and daily/WEEKLY.md. Section 3.
- L3: the vidIQ intake folder and its use by the topic stage. Section 5.
- L4: bin/studio_chores.py (pinned comment, Related video) with dry-run first. Section 6a.
- L5: Instagram readiness note. Section 6b. Then tests, README, STATUS lines, PROGRESS.md, commit to branch `daily`.
Edit working copies, swap atomically (cron runs the live supervisor every 10 minutes), keep the whole suite green, add tests for every new rule.

## 3. Learn from numbers: retro, playbook, review
- bin/retro.py (stdlib): for each piece of a DONE run that has a reading in daily/ANALYTICS.md (24-48 h) it writes daily/retros/<piece-id>.md; add a SECOND reading at 7 days (d7) in stats_digest.py (same tool, one more read per piece).
  Classification against the channel's OWN baseline = median of the last 8 pieces of the same type (video or Short): HIT = views >= 1.5x median (videos also CTR >= median), MISS = views <= 0.5x median, else OK; print n, never claim significance.
  Each retro lists the piece's FEATURES (lane, format, category, trend score and HN points at claim time, title and whether it starts with the tool's name, title length, thumbnail text, look/theme, voice, music mood, duration, hook type such as typed headline / moving number / question / cold open, slot and weekday), the metrics (impressions, CTR, views, search share, top search term, average view duration, engaged views), and 2-3 labelled HYPOTHESES with what would confirm each.
- daily/MISTAKES.md: one row per mistake: date | piece or area | what happened | root cause | fix | GUARD (a test, a lint, a supervisor rule or a RUNBOOK line). A row without a guard shows as OPEN in STATUS.md until a guard exists or a written reason why none is possible.
  SEED it now from LESSONS.md, PROGRESS.md and these known incidents: (a) the robot said "done" while Studio held a DRAFT (Fast Anything Short; fixed by waiting for the draft row + the verifier); (b) the DeskDive video description was cut at 4,900 bytes (lint); (c) "POV:" titles got 12-181 views (rule); (d) the Liquid Glass video got 110 impressions in 24 h (an evergreen tool nobody searched: trend lane, tool name first, PLAYBOOK); (e) one builder's palette edit aborted another run's render (kit hash fix); (f) the breaking-lane box would have failed a night of rendering (late extra); (g) a render queue starving a run near its box (box_guard); (h) the owner's Copilot token printed into a transcript (never print ~/.copilot/config.json); (i) disk growth 0.9 GB/h (disk-pressure tiers); (j) the supervisor judged live builders dead because its own flags matched (fixed + tests).
  Builders append their own rows at the end of a run (RUNBOOK line); the review adds rows for what the numbers reveal.
- daily/PLAYBOOK.md: sections TOPICS, TITLES, THUMBNAILS, HOOKS AND RETENTION, SHORTS, TIMING, PROCESS. Each rule = id, rule, evidence (piece ids + numbers), n, confidence: HYPOTHESIS (n < 3), SUPPORTED (n >= 3, same direction), RETIRED (contradicted twice), date. Start with section 1 above, the POV rule, "trend this week beats evergreen", "the tool's exact name first in the title" and the existing format rules. With a channel this small never overfit: one piece is an anecdote.
  The topic, title and thumbnail stages of every builder read PLAYBOOK.md first (RUNBOOK line + the start-pair.sh prompt); deviating from a SUPPORTED rule needs a reason in LOG.md.
- Review cadence: the supervisor, once a day at 15:00 IST when at least one new reading or retro exists since the last review, writes daily/REVIEW-DUE and sends ONE line to tmux window hermes:agent (the main agent, never a builder): "REVIEW DUE: read daily/ANALYTICS.md, daily/retros/, daily/MISTAKES.md and daily/vidiq/LATEST.md, update daily/PLAYBOOK.md, then delete daily/REVIEW-DUE; no reply needed." The review also writes daily/WEEKLY.md every Monday 09:00 IST (plain English, 25 lines: what worked, what did not, what changed in the playbook, what the owner must do).
- STATUS.md and bin/factory_view.sh get one line each: hit rate of the last 8 pieces (HIT/OK/MISS), MISTAKES rows without a guard, age of PLAYBOOK.md, age of vidiq/LATEST.md.

## 4. Guards that are deterministic (do in L1)
- lint_publish: a video or Short title must contain the tool's name (the claim's name or an --aka) within its first 4 words, must not start with "POV:", videos <= 70 characters; keep the existing bytes limit and the Short -> video link rule. A failing lint blocks `ytauto add`.
- RUNBOOK hard-rules line: never print or cat ~/.copilot/config.json or any token file.

## 5. vidIQ intake (L3)
- The owner uses vidIQ in HIS OWN logged-in browser. The owner assistant files what he sends into ~/hermes-run/daily/vidiq/<YYYY-MM-DD>-<name>.md and keeps daily/vidiq/LATEST.md = a copy of the newest research report. Create the folder and a short README now.
- The topic stage reads LATEST.md when it is less than 7 days old (keyword volume, competition, score, vidIQ ideas, title suggestions) as ONE more signal next to trend_scan and ANALYTICS; trend_scan may add a small bonus to candidates that appear there with a high score. vidIQ numbers are hints, never facts for a video (facts come from primary sources).
- Never automate vidIQ or log in to it: the factory only READS files the owner drops. STATUS.md shows the age of LATEST.md.

## 6. Viral levers beyond the render (after L1-L3)
a) bin/studio_chores.py <video-id>...: for a PUBLIC piece of a DONE run, post the prepared publish/pinned_comment.txt as the channel and pin it (videos and Shorts), and for a Short set "Related video" to its video. Requirements: robot lock; idempotent (read the comments first: if a comment by the channel with the same first 60 characters exists, only pin it); read-back of every change (comment exists, pinned, related video set) with a screenshot in logs/; `--dry-run` opens the UI and fills the form but does not submit; kill switch daily/NO-CHORES; at most one comment per video; never reply to, delete or like other people's comments; only videos that the DB lists as done. Tests with fakes. Then the supervisor calls it 10-20 minutes after a slot passes (verifier says Public), logs chores_done or chores_failed; whatever fails stays on OWNER-TODO.md.
   First real use: the Rattle video (public since 14:00) and its Short (16:00), ONLY after a dry-run on the Rattle video succeeds. Studio's UI is the risk: after 3 failed attempts stop, keep the chore on OWNER-TODO and record the reason in MISTAKES.md.
b) Instagram Reels: ytauto already has `instagram` (config instagram: username tooladay). It needs the owner's one-time `ytauto ig-login` in his own browser session. Do nothing now except check `ytauto instagram --help` works and write the exact steps for the owner once into OWNER-TODO.md (the VM login helper is bin/yt-login.sh for YouTube; say what is needed for Instagram). Once a login exists, cross-posting every Short at its slot is a one-line change: do not enable it before the owner says so.

## 7. Reporting
PROGRESS.md at every milestone with the IST time; STATUS.md lines as in section 3; the owner reads daily/WEEKLY.md on Mondays. Do not message the owner.

## 5b. vidIQ through the OFFICIAL MCP server: this REPLACES the browser-prompt idea (owner, Mon 14:50 IST: "you don't need vidIQ?" => yes, use it directly)
- bin/vidiq.py is installed and tested (daily/tests/test_vidiq.py, 17 tests against a fake server): a budget-guarded, READ-ONLY client for https://mcp.vidiq.com/mcp. Commands: `status` | `tools [--refresh]` | `call TOOL --args JSON [--max-credits N]` | `budget`. Exit 3 = no key yet: everything else in the factory must keep working without it.
- The owner stores his vidIQ API key himself with Set-VidiqKey.ps1 (hidden prompt, straight to ~/hermes-run/secrets/vidiq.key, mode 600). NEVER open, print, copy, log or commit that file or the key; builders only call bin/vidiq.py.
- Limits (vidIQ help center): Free plan 150 credits a month, Boost 2,000; most research calls cost 5 credits; the balance is shared with the owner's own AI Coach. The wrapper enforces a daily budget = min(15, 80 % of the balance spread over the days to the reset), measures the real cost (balance before and after; the balance check is free), never retries a paid call, and refuses tools that publish, edit, reply, connect accounts or generate media. Never work around it. Never spend credits on anything outside the list below.
- DO NOT build anything on vidIQ until `python3 ~/hermes-run/bin/vidiq.py status` prints "key": "accepted" (check it at the start of every supervisor-launched review and in the daily 06:30 job; the owner will store the key shortly). Then: run `vidiq.py tools --refresh`, read ~/hermes-run/daily/vidiq/tools.json (real tool names and input schemas), and build bin/vidiq_digest.py, run by the supervisor once a day at 06:30 IST, silent when there is no key or the budget is 0:
  (1) keyword research for the top 3 unclaimed candidates of TRENDS.md and the last 3 tools the channel published (what does search demand look like for the names we cover?);
  (2) ONE outliers or trending query for the niche "free open-source developer tools and AI tools";
  (3) Mondays only: best time to post / subscriber insights if the plan has them, and the channel audit.
  Output: daily/vidiq/LATEST.md (+ a dated copy; vidIQ's own labels for volume, competition and score; the ideas it returned) and daily/vidiq/usage.json is kept by the wrapper.
  Use it: trend_scan adds a small bonus (+10) to candidates with a high search-volume label and a penalty (-5) to ones vidIQ shows no demand for; the topic stage reads LATEST.md; the title stage scores at most 3 title candidates per piece with vidIQ's title scorer (5 credits each, only if budget_today allows) and records the winner and its score in LOG.md; retro.py adds vidIQ's labels to a piece's features. vidIQ numbers are hints, never facts for a video (facts come from primary sources).
- start-pair.sh (new launches): add --deny-tool='read(~/hermes-run/secrets/**)' and --deny-tool='shell(cat ~/hermes-run/secrets/*)'; add a RUNBOOK hard-rule line: "never open ~/hermes-run/secrets/; call bin/vidiq.py only".
- The file-drop intake of section 5 stays as a low-priority extra channel. The factory already reads Studio itself (studio_stats.py, studio_schedule.py, studio_read.py), so the owner does NOT need to run browser prompts.
- vidIQ's terms allow programmatic use of its MCP server as documented and forbid bots on the website: never automate vidiq.com in a browser.
