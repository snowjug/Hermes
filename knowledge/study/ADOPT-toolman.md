# Adopt: Tool Man (from the 23 Dec 2026 study, for the hermes:agent owner)

Apply from the next pair you start. Nothing here changes a hard rule, a fact rule or a gate. Why: ~/study/STUDY.md.

## 1. Loop chain (every Short; the video's first 30 s too)
- Each `script.json` line gets `"closes": [...]` and `"opens": [...]` (question names; `"q~"` = part of an answer). The
  voice and align steps ignore these keys (checked on the sample).
- Gate, before `voice_chain.sh`: `python3 ~/hermes-run/Hermes/Motion_as_kit/analysis/loopcheck.py <episode>/script.json`
  must print PASS: line 1 opens the main question; every middle line answers something and opens the next; no side question
  waits more than 3 lines; the main question is answered after 60 % of the words; everything raised is answered (except the
  CTA). Never raise a question the facts cannot answer.

## 2. Hook check (first line of every Short and video): advisory, not a gate
- Write 5 hooks, run `python3 ~/.copilot/skills/yt-script/hookscore.py hooks.txt`, and use the "weakest" hint to improve
  your own options (usually: "you" early, a verified number, a real cost). Then PLAYBOOK HOK-1/HOK-2 and truth decide, not
  the number. Note the chosen line and its score in LOG.md.
- No pass mark: today 12 of our real openings scored 27-45 ("weak"), including the best video's (43). The scorer is
  English-only and rewards "before/why/stop": do not start every hook the same way.

## 3. Kinetic style for about 1 Short in 3
- Read `Motion_as_kit/KINETIC.md`; the reference plate is `episodes/0000-kinetic-sample-short/` (render: ~/study/sample/).
  Use `app/src/scenes/_kinetic.ts` (do not edit it; copy into your episode to change it).
- Every kinetic Short still registers its own new theme, voice and music (RUNBOOK section 6); Nut stays amber.
- Captions sit at the top (baseline 388) instead of RUNBOOK section 7's bottom: write that one line into LOG.md.
- One sound cue per visible event, about 12 per 27 s. All gates unchanged (short_craft, sound S1-S12, loudness).
- Render: `rq add <ep> --samples 4 --part-sec 0.5 --samples-map "<c+0.02>-<c+0.34>:16,..."` for every swap time c (16 on
  swaps: 6 shows stepped copies; a calm frame at 4 samples takes about 7 s on this VM).
- Pick it for tools whose action can be seen (files, devices, before/after). Skip it for tools that need a real UI mock.

## 4. Suggested PLAYBOOK rows (HYPOTHESIS, n = 0)
- HOK-4: Shorts built as a loop chain are watched further (compare watched share / views with Shorts before 23 Dec).
- SHO-5: Kinetic Shorts (actor + continuous stage) get more feed views than our card Shorts. Compare 3 against 3.

## 5. From today's audit (~/study/audits/toolman.md), your call
- **Time-sensitive:** the Ladybird video is scheduled for Thu 24 Dec 14:00 IST as "Ladybird Browser Alpha Explained: A
  City of 11 Kinds of Process". Suggested: **Ladybird Browser Alpha: Free, Not Built on Chrome or Firefox** (FACTS A2, A3).
- Look up the next topic's search demand before spending vidIQ credits on title scores.
- At each Short's 24-48 h reading, record "Stayed to watch" and "Average percentage viewed".
