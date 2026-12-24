# Adopt: Legacy Storia (from the 23 Dec 2026 study, for the legacy:agent owner)

Apply from the next episodes you build (heroes and stories). Your own look stays; no new style. Why: ~/study/STUDY.md.

## 1. Loop chain
- Next to each episode write `episodes/<id>/loops.txt`, one beat per line (a beat may hold several script lines):
  `closes=a,b~ | opens=c | Hinglish text` (`q~` = part of an answer, `next` = the next-episode teaser, `cta` = the viewer).
- Gate before the voice step: `python3 ~/hermes-run/Hermes/Motion_as_kit/analysis/loopcheck.py episodes/<id>/loops.txt`
  prints PASS (read-only use of that file). Rules: beat 1 opens the main question; every middle beat answers something and
  opens the next; side questions wait at most 3 beats; the main question is answered after 60 % of the words; everything
  raised is answered. Never open a question the sources cannot answer; a legend stays labelled.
- Worked examples that pass: ~/study/examples/legacy-jaswant.txt and legacy-birbal.txt.
- Story series: your running gag and countdown can stay; they just sit inside a beat.

## 2. Hook check: advisory, not a gate
- Write 5 frame-0 hooks in Hinglish with an English gloss each; score the glosses:
  `python3 ~/.copilot/skills/yt-script/hookscore.py glosses.txt` (it is English-only: Devanagari and Hinglish score low for
  no reason). Use its "weakest" hint to improve your own options (a number or a date, "you"/"aap" early, what is at stake).
- No pass mark: the scorer cannot judge these hooks yet, so truth and your hook rules decide. Keep your rule: the hero's
  name within about 5 s.
- Today's "stayed to watch" (first 12-15 h): Batra 53.5 %, Jaswant 56.8 % (70 % is good): the opening is the thing to fix.

## 3. Record
- In `factory/runs/<id>/STATUS.md` note the hook chosen, its score and the loopcheck result, so the daily review can compare
  "stayed to watch" for loop-chain episodes with the earlier ones (HYPOTHESIS until 3 of each).

## 4. From today's audit (~/study/audits/legacy.md), your call
- Frame 0 shows the hero in action, no series or name card in the first 10 s (name tag by 1 s).
- Reach the war by about 8 s; home town and school after the first action, one line at most.
- Story series: the first line names the strange thing of this riddle (8 words or fewer), not "aaj ki paheli".
