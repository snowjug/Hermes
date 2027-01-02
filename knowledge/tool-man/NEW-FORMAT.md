# Tool Man: new format (owner order, 29 Dec 2026). Overrides conflicting rules in DAILY-SPEC, PLAYBOOK and RUNBOOK.

Owner's review: videos are not performing; topics are ultra niche with jargon; long videos must be over 8 minutes,
2-3 a week; 1-2 Shorts a day; thumbnails are cluttered, full of small text and look AI-made. **Quality over volume.**

## Evidence (29 Dec)
- Our "long" videos are 1:20-2:05. Median 824 impressions, CTR 4.1%. Clear visual promises did well (Text to CAD 10.7%,
  DeskDive 9.7%, AI Diagrams 9.1%).
- YouTube allows mid-roll ads only from 8:00, and watch hours (needed for monetisation) come from long videos.
- Popular broad videos (300K-3.4M views, 9-20 min): "7 Most Useful Free Software...", "Every Free App You Actually Need",
  "Websites Smart People Use...", "Best Free Alternatives to Paid Apps", "10 Tips to Make Windows Faster", old-phone
  reuse; recent breakouts: "Stop Paying for TV", "Free Android TV apps", "Hidden iPhone features".
- Vision critique of our thumbnails: too much to read, unclear payoff ("17 MB", "One number"), dark and samey,
  drawn/mocked-up art. Winners: one large real object/face/screenshot, a plain benefit, bright background.

## Topic gate (all must pass)
1. A person with a phone or laptop who is not a developer understands the title and wants it.
2. No developer-only tools (languages, SDKs, CLIs, coding agents, firmware) and no niche hardware.
3. Good lanes: free apps replacing paid ones, useful websites, make your PC/phone faster, reuse an old phone, free
   photo/video/PDF tools, privacy, student tools, legal free TV.
4. Never piracy, money-making promises, unverified claims, or anything YouTube may treat as harmful.
5. Check real demand (YouTube autocomplete, search results, vidIQ within its budget).

## Long videos: 8.5-11 min, 2 a week (Tue and Fri 20:00 IST); add Sun only when builds finish with a day to spare
- Format: a numbered list (6-9 items) or one everyday problem solved end to end. Strongest item first, second-best last.
- First 3 s: the expensive or broken moment on screen, with the stakes; the best result within 5 s, then the promise.
  No logo intro, no channel talk.
- Visuals: **real screen recordings** of the actual tool (Playwright for websites and web apps), real photos or official
  screenshots (credit, licence checked) otherwise; zooms, highlights, cursor, big plain captions, numbered progress. No
  AI art, no abstract animation as filler. No dead air: something changes at least every 2 s. Chapters in the
  description.
- Words: everyday English, no jargon (say "free and open code", not "open-source repo, MIT licence"). Specs only if a
  viewer needs them. ~1600-1800 words, lively and clear, about 3-3.3 words a second.
- Pick a render path that fits this 4 vCPU VM (ffmpeg compositing of real captures rather than full animation).
- QA before upload: a fresh critic watches frames and script for jargon, boredom stretches and errors and answers "where
  would you click away?"; fix those places, or skip the slot. Never ship a weak video to fill a date.

## Sound, delivery and story (owner, 30 Dec: "…"; every video and Short)
- Music (owner, 1 Jan): a calm composed instrumental under CC0 or CC BY, never a generated loop, no percussion at all;
  `bin/music_pick.py <episode>` takes one from the vetted library (~/hermes-run/music-lib) and prints the credit line
  for the description. At least 22 dB under the voice while it speaks, no lift in the pauses (`sfx_mix.py` sets it);
  gates `drum-free`, `voice>music`, `licence` (episodes from 2 Jan) and lint's `music credit`.
- Superseded uploads (owner, 1 Jan): once a replacement reads back Scheduled or Public, delete the old private upload
  with `bin/delete_superseded.py` (RUNBOOK section 11); never a scheduled or public video; keep the local file.
- Effects: only a few soft ones tied to something on screen (a click on a real click), nothing drum-like; at most 3 a
  minute in a video, 8 in a Short, where soft pops on numbers and contrasts may bring it to 13 (gate `sfx_density`).
- Script: talk to "you", short lines; each item is one loop (problem, question, a fair and true head fake, the result,
  a re-hook into the next); every promise paid off on screen; a real reaction here and there; a quick recap; claims true.
  Story rules: `~/story/PLAYBOOK.md` (storylab; SL1-SL7, TL1-TL8, Shorts TS1-TS6; retention shapes, section 7). End on
  the payoff with no spoken outro if possible (CTA in the caption/description); a line that must stay ("full list on the
  channel") is 2.5 s or less; never "Subscribe for...". Checks: its section 5 critic (every loop with its
  times, reviews/loops.md) before voicing; `~/earshot/ears timeline` on a few 60 s windows of the final mix (section 6).
- Delivery: vary by line (`"delivery"` on script.json lines: hook and reveals livelier, steps calm), `line_gap`
  0.35-0.5 s, a beat before a reveal.

## Shorts: 1 a day, 2 on long-video days
- One useful thing per Short, result shown in the first second, plain words. On long-video days, one Short is cut from
  that video and says the full list is on the channel.
- From the 3 Jan Short (owner order, reel 3): the checklist TS1-TS6 in `~/story/PLAYBOOK.md` section 2, within the gates.
- Sound (owner likes reel 3's; Shorts only): soft pops on numbers and contrasts, about 10-13 a minute, and one
  0.3-0.7 s silence just before the result (how: RUNBOOK section 20). No drums. Long videos unchanged.

## Titles and thumbnails
- Title: the benefit or problem in plain words, under 60 characters; numbers for lists; no version numbers, no obscure
  product names first.
- Search (growth engine, 2 Jan, `~/growth/SEO.md`; uploads from now): the title starts with the words people type (check
  YouTube autocomplete), plus the device, plus a trust signal only if true (Free, No Sign-Up, No Watermark, No
  Subscription, No Root, Self-Hosted); a product name goes first only when people already search it; a Short's first words
  still carry the hook. Description line 1: that typed phrase and the result in one sentence; line 2: the tool's name,
  link and honest catch. Tags: at most 15, only spellings, names and variants people type. Write three searches the video
  should win; the title and first two description lines contain them. Topic picks: SEO.md's Tool Man queue first.
- Thumbnail rules: (1) one huge focal thing (a real screenshot or photo, 45%+ of the frame) that makes a stranger
  curious; (2) 2-4 giant words, one block, no other text; (3) cap height 12%+ of frame; (4) a benefit a stranger
  understands; (5) high contrast, at most 3 elements (hero, words, one arrow/logo/face); (6) passes at 320 px. No
  drawings, no fake UI, no AI art, no clutter.
- BLUR (owner, 2 Jan; ~/story/QUALITY.md rule 8; every thumbnail and Short cover): Big subject, seen first on a phone;
  Lit subject on a darker background; Uncluttered (cut any logo, arrow or text that doesn't tell the story); Readable in
  1 s, 3-4 bold words at most. Check at phone size (about 170 px wide) before upload.
- Render three variants; a fresh critic picks. Record which rule each follows.

## Schedule
- Tonight: redo the thumbnail and title of tomorrow's "Free My TV" (30 Dec 20:00) under these rules (`ytauto
  set-thumbnail` / `update-details`; no re-upload).
- First new-format long video: Fri 2 Jan 20:00 (replaces the planned 2 Jan pair; move or drop that topic if it fails the
  gate). Change the supervisor and slot code to this cadence, run its tests, update DAILY-SPEC/PLAYBOOK/RUNBOOK.
- When done, write `~/hermes-run/daily/NEW-FORMAT-DONE` with the next 7 days' slots.
