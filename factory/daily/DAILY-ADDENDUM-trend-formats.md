# DAILY-ADDENDUM-trend-formats: owner orders of Sun 20 Dec 2026 ~18:20 IST
READ COMPLETELY. It extends DAILY-SPEC.md and RUNBOOK.md; where they conflict THIS FILE WINS. The owner is awake and watches the factory dashboard (tmux window `factory`).
Hard rules unchanged: never touch ~/Tailgate*, ~/Beekeeper*, ~/beekeeper-run, ~/.tailgate, ~/.ssh; no `git push`; never type a password or complete a Google verification; do not interrupt the running Meshtastic and TableTop Beamer builders; the quality gates never get cut.

## 0. The owner's words and what they mean
1. "check this video out make sure few vids are like this also"  -> https://youtu.be/9ayq4Xw5MFs = episode 2026-10-16-diagramdesign, "AI Diagrams Are Ugly. This Free Skill Fixes Them" (2,333 views: the channel's 3rd best long video; its POV Short got 66).
2. "the video should be latest trend example for reference Rattle by anthropic is getting so viral."
3. "make sure the job runs everyday of putting 2 vid and 2 shorts everyday. run in tmux vm" and "So everything running in vm?" (yes, and it stays that way: nothing runs on the owner's laptop).
Meaning: (a) topics follow what is hot RIGHT NOW (hours to a few days old) and go out FAST; (b) a fixed share of the videos use the "same input, better output" transformation format of that reference; (c) the daily 2 videos + 2 Shorts cadence never stops.

## 1. Milestones, in this order. M1 is time-critical: a trend loses value by the hour.
- M1 (Rattle builder RUNNING within ~40 min of reading this): sections 2 and 3.
- M2 (~2 h): section 4. M3: section 5. M4: section 6. M5: section 8.
Keep PROGRESS.md current at each milestone (with the IST time). Do not message the owner: the dashboard and PROGRESS.md are enough.

## 2. PRIORITY-TOPICS.md and the BREAKING lane (M1)
- ~/hermes-run/daily/PRIORITY-TOPICS.md exists (entry P1 = Rattle, OPEN, with verified facts and content rules). Header format `## <ID> | <STATUS> | <Name>`; statuses OPEN, CLAIMED <runid>, DONE <runid>, SKIPPED <reason>. All edits under `flock ~/hermes-run/daily/.priority.lock` (supervisor and builders).
- Supervisor (deterministic, tested): when an entry is OPEN, no PAUSE/STOP file, no breaking run alive (meta.json lane "breaking" and not DONE/FAILED), MemAvailable >= 8 GB and disk >= 10 GB: launch ONE extra builder with lane=breaking that does NOT count against DAILY_MAX_PARALLEL (so up to 3 builders at once). Log `launch_breaking`. If that run FAILS before claiming, re-open the entry (at most 2 attempts, then SKIPPED).
- bin/start-pair.sh passes PAIR_LANE and PAIR_PRIORITY_ENTRY into the environment AND into the prompt: "LANE: breaking. Your topic is priority entry <ID> in ~/hermes-run/daily/PRIORITY-TOPICS.md: read it and ~/hermes-run/daily/DAILY-ADDENDUM-trend-formats.md (sections 5-7), claim it, build it."
- Breaking lane differs from the RUNBOOK only here: no topic shortlist (the entry IS the topic; still claim it with topic_claim.py --lane breaking, still apply every refusal rule: if it is unsafe, unverifiable or cannot be shown faithfully mark it `SKIPPED <reason>`, release the claim and fall back to a normal topic); render-queue priority 30-39 (ahead of all normal runs, which stay >= 40; renders are parts-based, a running part finishes first); time-box 14 h to uploaded AND verified; ONE critic round per piece + a partial redo for P1/P2 only; P3 findings never hold the release. All gates, truth rules, ILLUSTRATION tags, subscribe card, loudness and the rest stay.
- Memory: if MemAvailable falls below 5 GB, first stop idle helper windows and idle agents of FINISHED runs; never touch the owner's agents.
- On DONE the builder marks the entry `DONE <runid>` and writes both URLs under it.

## 3. topic_claim.py additions (M1)
- New category slug `dev-tools` = "developer tools: programming languages, compilers, build systems, editors, debuggers, libraries". Aliases: compiler, language, programming, devtools, developer, library, framework, formal verification. Rattle = dev-tools, ai=no (the repo mentions AI-assisted proofs and two agent skills but it is a language; make sure the AI word detection does not flag it).
- `claim` gets `--lane breaking|trend|evergreen` (default evergreen) and `--format transformation|race|walkthrough|other` (default other); both are stored in the claim and shown by `list`. Seed episodes keep their facts (diagramdesign = transformation).
- New `quota` command, JSON: {"today_ist":..., "claims_by_lane_last_24h":{...}, "last4_videos_by_format":{...}, "need_trend": bool, "need_transformation": bool}. need_trend = no trend or breaking claim among claims made in the last 24 h or still unpublished; need_transformation = fewer than 1 transformation among the last 4 claimed videos.
- Tests for the category, lane/format storage and quota. All existing tests stay green.

## 4. bin/trend_scan.py: what is hot right now (M2)
Stdlib only, no login, no keys, cache-friendly (every GitHub API call goes through bin/ghget.py; unauthenticated limits are 60 core/h and 10 search/min for ALL builders together; the VM can reach hn.algolia.com, github.com/trending and api.github.com: checked at 18:12 IST).
- Sources: (1) Hacker News via Algolia: stories of the last 72 h with >= 150 points whose URL is a GitHub repo, a project page or a Show HN; (2) github.com/trending?since=daily and ?since=weekly (HTML: repo, stars today or this week, language, description); (3) GitHub search for new risers: created in the last 7 days with >= 1000 stars (1 call), plus new repos (created <= 7 days, >= 300 stars) from watched orgs: anthropics, openai, google-deepmind, google, microsoft, facebookresearch, apple, nvidia, huggingface, mistralai, deepseek-ai, vercel, cloudflare, astral-sh, oven-sh (test whether several org: qualifiers in one query work, to save calls); (4) optional lobste.rs/hottest.json.
- Hard filters: a GitHub repo with an OSI-approved or explicit free licence (SPDX id, not NOASSERTION/none); not archived; not covered or claimed (topic_claim check by repo and name); not on the refuse list (crypto or trading bots, paywall bypass, cheats, malware or offensive tooling, adult content, impersonation of paid products, anything dangerous or that leaks private data); a README exists.
- Score 0-100 (your formula, documented in the script header): rising attention (HN points, stars per day since creation, stars today) x recency (half-life about 48 h) + demonstrability bonus (README images/GIFs/demo link) - penalties (old repo without news, no visuals).
- Outputs, atomic writes, never raises, < 60 s: ~/hermes-run/daily/trends.json and ~/hermes-run/daily/TRENDS.md (top 12: name, repo, SPDX, age, stars, HN points, why it is hot, covered?, flags).
- Supervisor: runs it every 3 h (first run right away, 90 s timeout). AUTO-PRIORITY: if the top candidate meets a BREAKING threshold (HN >= 400 points within 72 h, OR >= 5,000 stars within 5 days of creation, OR trending #1-3 today with >= 1,500 stars today) AND no breaking run was started in the last 24 h AND no entry is OPEN AND the file ~/hermes-run/daily/NO-TREND-AUTO does not exist, append an OPEN entry (auto: true, with the numbers) to PRIORITY-TOPICS.md. The builder still applies every refusal rule and may SKIP it.
- RUNBOOK section 3 gets step 0: `python3 bin/topic_claim.py quota`. If need_trend: choose from TRENDS.md (unclaimed, top scores) and claim with --lane trend; otherwise evergreen/misc as before. If nothing qualifies, take an evergreen topic and say so in LOG.md: never post junk to fill a quota.
- Tests: saved fixtures (an HN JSON sample, a trending HTML sample), the filters, score ordering, the auto-priority thresholds, the no-network failure path.

## 5. Formats with a quota (M3)
FORMAT T = TRANSFORMATION ("same input, better output"), the owner's reference https://youtu.be/9ayq4Xw5MFs. At least 1 of every 4 videos (and its Short) uses it whenever the tool allows a FAIR before/after.
Study the reference first (on this VM): Hermes/Motion_as_kit/episodes/2026-10-16-diagramdesign/{script.json, publish/metadata.json, publish/thumbnail.jpg, episode.json} and episodes/2026-10-16-diagramdesign-short/. Its beats:
1. Cold open, no intro: a relatable BEFORE the viewer has lived, in 2 sentences, the ugly result ON SCREEN by second 5 ("AI can write a whole app before your coffee cools. But ask it for one diagram, and you get this.").
2. The pivot at about 0:15-0:25: "Now watch the exact same <input> again." Identical content, transformed result.
3. Name the tool, one line on what it is, one legitimacy number (licence, stars) at about 0:20-0:30.
4. How it works in 3 steps (install, ask, get a file).
5. THE TRICK: one memorable principle that explains the transformation ("it is not what it adds, it is what it refuses to add") plus 3-4 concrete rules.
6. Breadth as three fast demos (the range of types, "bring your old stuff", "make it yours").
7. The honest catch AND when NOT to use it, naming the alternative the project's own README recommends.
8. A payoff line and the CTA "Subscribe for a new tool every day."
Title shape: "<pain statement>. This Free <thing> Fixes <it>". Shorts of this format: a 25-30 s looping before->after; NEVER a "POV:" title (every POV piece got 12-181 views).
Truth rules for any A/B: both panels come from the SAME input; the BEFORE is a fair baseline (what the default approach really produces; recreated = ILLUSTRATION; never disparage a named product beyond what its own docs say); the AFTER is reproducible from the tool's own docs, examples or gallery (credit them); no cherry-picked claims.
Other formats to rotate (each still gets its own look, voice and music): RACE/BENCHMARK against the tool people already use (only the project's own numbers, attributed), WALKTHROUGH (one real task end to end), EXPLODED VIEW (how it works inside), and for breaking trends "why is everyone talking about X" (what it is, what it is NOT, the honest catch).
RUNBOOK: add a `format` stage between topic and script (choose the format; copy the beat sheet above when T is chosen) and a lint so a T piece's description carries the before/after disclosure. If the tool has no fair before/after, use another format: never fake one.

## 6. Slot bump for breaking pairs (M4, only after M1-M3 work)
Slots are first-come at upload time, so a breaking pair finished on Monday morning would land on Tue/Wed behind evergreen pairs. A trend loses value daily, so a BREAKING pair may take the earliest pair slot it can make (>= 150 min away) even when a NOT-YET-PUBLIC EVERGREEN pair holds it.
- Never bump a trend or breaking pair, a public pair, or a pair whose video slot is less than 3 h away. At most ONE pair is displaced per bump; it goes to the first FREE pair slot after the last taken one (no cascade).
- Tool bin/bump_slot.py: `plan --run RUNID` prints JSON (target slot, displaced jobs [video, Short] with current and new slots, gain in hours; "no bump" when the gain is under 12 h); `apply --run RUNID` executes the plan after re-planning (the plan must equal what is executed).
- Order of moves, so a Short never precedes its video at any moment: moving LATER = Short first, then video; moving EARLIER = video first, then Short. Each move is `bin/studio_reschedule.py <job> "<slot>"` (it changes Studio AND the job record) followed by an independent `bin/studio_schedule.py <video-id> --expect "<slot>"`. On any failure: stop, move back what moved, record it in the run's LOG.md, and leave the displaced pair exactly where it was; the breaking pair then takes the first free slot normally.
- Kill switch: the file ~/hermes-run/daily/NO-BUMP. Every bump is written to supervisor.log, the run's LOG.md and daily/OWNER-TODO.md (one line: what moved where). Then the breaking builder reserves the freed slot (next_pair_slots.py --claim RUNID) and uploads with `ytauto add ... --at <slot>`.
- Tests with a fake DB and a fake studio_reschedule (environment override): plan correctness, ordering, rollback, kill switch, never bumping trend/public/near pairs.

## 7. Rules for every trend and breaking piece: truth beats speed
- Primary sources only (README, docs, release page, LICENSE, the project's own benchmark). Blogs and HN threads are leads, never the source of a claim in the video. Headline hype ("quietly", "killer", "revolutionary", "faster than X") is never repeated unless the project says it, and then it is attributed.
- Research previews, betas, "not maintained", "not audited" and every "do not use in production" warning go into the honest-catch line AND the description.
- Fast-moving facts (stars, forks, issues, latest commit or release, README changes) are re-fetched right before the upload; say "over 20,000" rather than an exact number that will be stale; put dated numbers in the description.
- Big-company projects: text-only mention of the company name, never logos or brand visuals; "Not affiliated with <company>"; read and obey any brand or trademark policy of the project (as done for Meshtastic).
- Never claim the channel tested or ran something it did not; recreated screens are ILLUSTRATION; constructed examples are labelled as such.
- A trend that cannot be shown faithfully, or whose facts cannot be verified inside the time-box, is SKIPPED, not faked.

## 8. M5: tests, docs, reporting
- Run the whole suite before and after (22 supervisor tests + topic + slot tests); every new rule gets a test.
- Update daily/README.md (lanes, quotas, PRIORITY-TOPICS, trend scan, bump, and the kill switches PAUSE, STOP, NO-BUMP, NO-TREND-AUTO), bin/factory_view.sh (open priority entries, the breaking run, need_trend and need_transformation, the top 3 of TRENDS.md), STATUS.md and MORNING-REPORT.md.
- Commit source to the local branch `daily` (never push).
- Do not touch the scheduled jobs except through bump_slot.py for a breaking run.

## 9. SHORT CRAFT upgrades from the owner's reference reel (added Sun 20 Dec 2026 ~19:05 IST)
Reference: https://www.instagram.com/reel/DgxiQ39hp06/ (a creator's 41 s reel "run big AI models on your normal PC", about the open-source tool Magnitude: 6,681 likes and 4,544 comments in 10 days). The owner asked "check how the video is". The owner's assistant downloaded it for ANALYSIS ONLY: never reuse or copy any of its footage, graphics, wording or structure beyond the generic patterns below. Measured values:
- 41.5 s, 720x1280, 30 fps. 14 hard cuts in 41 s = a new visual about every 2.9 s with motion inside each shot. No silence longer than 0.4 s. Loudness -14.3 LUFS, true peak -0.6 dB, LRA 1.9 (our gates stay stricter: true peak <= -1.0).
- Layout = SPLIT SCREEN. Top ~55% = ONE animated proof/explainer panel at a time. Bottom ~45% = big bold word-by-word captions (1-3 words) with the KEYWORD on a coloured pill (blue), over a presenter. We have no presenter: use the lower area for the caption block plus a small tool badge (name, licence, stars); never fake a person.
- Hook in the first 2 s = a concrete NUMBER THAT MOVES: the headline is typed on screen, a price ticker counts up to "$20,000+" and is then struck through with a "Not needed" tag while the voice says the same claim. Pattern: [typed headline] + [a counter that lands on a big number] + [strike-through of the cost/pain]. Use it whenever the tool removes a cost, a time, a size or a step.
- Proof beats in this order: (1) the free/open claim made visible (a FREE badge on each logo; for big-company marks use text and shapes only, see section 7); (2) the real terminal or UI doing the thing; (3) the project's GitHub page with the licence and the stars ringed; (4) ONE intuition animation of the mechanism (a grid where only a few squares light up per word: the idea in 3 s); (5) the app UI with numbers on screen; (6) setup on one screen; (7) CTA.
- CTA: a one-word comment prompt ("Comment LOCAL") drew 4,544 comments on 6,681 likes. YouTube has no DM automation and the robot cannot post comments, so: end a Short with a ONE-WORD comment prompt only when the pinned-comment text is prepared (publish/pinned_comment.txt) and listed in OWNER-TODO; otherwise end with a question. Never promise a DM or a link we do not deliver.
- Cover pattern: 3-5 word claim in big white type with the key phrase on a solid colour band, one focal image; ours stay text-only for big-company marks.
- Caution when judging such videos: the claims in it are the project's or the creator's, shown as animations, not measured on screen. Ours must be verified against primary sources (section 7).
RULE for every NEW Short (the Rattle Short included if its script is not locked yet; keep each piece's own look): a `short_craft` check in the RUNBOOK Short stage, recorded in publish/format.json: (a) the hook has a typed headline or a moving number within 2 s; (b) a visual change at least every 3.5 s (count the cuts in the rendered file); (c) no silence over 0.4 s; (d) one proof beat showing the licence and the stars; (e) one intuition animation; (f) captions with keyword pills; (g) the CTA rule above. Add the check to the lint or the final gate so a Short that fails (a)-(c) is not uploaded.
