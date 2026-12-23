# Kinetic: a Short style built from a study of explainer reels

One continuous stage instead of scene cuts, a small actor who does what each sentence says, a fixed anchor, captions that
build word by word, and cards that push each other off. The character, layout and code are our own; nothing is copied from
the reel that prompted it (no mascot, fonts, UI, wording or sounds).

- Module: [`app/src/scenes/_kinetic.ts`](app/src/scenes/_kinetic.ts) (pure functions of time)
- Sample: [`episodes/0000-kinetic-sample-short/`](episodes/0000-kinetic-sample-short/) (LocalSend, 27 s, not uploaded; the
  `0000-` prefix keeps it out of "newest episode" and "recent looks")
- Script check: [`analysis/loopcheck.py`](analysis/loopcheck.py) (every line answers something and opens the next question)

## The stage (1080x1920)

| zone | y | what |
|---|---|---|
| captions | baseline 388 | one row of at most 4 words; one marker keyword per phrase |
| hero card | 516 to 1236 | one card per spoken line, 880 x 720, centred on x = 500 |
| actor | stands on 1396 | **Nut**, an amber hex nut whose bore holds its face |
| workbench | 1396 to 1512 | types a teaser, then the tool's name when the voice says it, plus the licence |

Captions sit at the top here (RUNBOOK section 7 puts them near the bottom): the actor and bench need the lower third, and
y = 388 is inside the Shorts safe area. Note this in LOG.md when you use the style.

## Rules
1. **One card per line, one verb per line.** The card shows the noun, Nut does the verb (carries, points, hops, cheers,
   frowns). If Nut has nothing to do in a line, rewrite the line.
2. **Swaps** use `pushed()` (0.36 s, ease in-out, about 145 px per frame). Start each in the pause before its line, so that
   it stays inside one whole second (see `inOnePart` in the sample).
3. **Loop:** the last card pushes the first one back in, Nut returns to the frame-0 pose and the bench resets
   (`bench({ reset })`), so the end frame is the first frame.
4. **Numbers roll ease-out** (`roll()`), so the final value lands on the stressed word.
5. **Sound:** one cue per visible event (a card push, a stamp, an arrival, a lock), never per word or per item; a burst of
   five tiles is one slap. Plan about 12 hits for a 27 s Short: the sparse profile keeps 70 % of the 40/min limit.
6. **A new theme per piece** (`add_theme.py`), as always: the module takes its colours from the theme slots. Nut stays
   amber; that is the character. `workbench` belongs to the sample.

## API
`backdrop` (dot grid and light), `card`, `pushed` + `at` (carousel), `popAt`, `dropAt`, `stamp`, `burst`, `pill`,
`label`, `bench`, `nut` (pose: position, squash, tilt, arms, look, mood idle/happy/wow/serious), `hop`, `bounce`, `roll`,
`phrases` + `drawPhrases` (captions from the word timings).

Builders do not edit `_kinetic.ts` (it is shared kit code): copy it into the episode folder to change it.

## Render
```sh
python3 ~/hermes-run/bin/rq add <episode> --samples 4 --part-sec 0.5 --samples-map "3.27-3.59:16,5.64-5.96:16,..."   # the swaps
```
A swap moves about 145 px per frame, so its half-seconds need 16 samples (6 shows stepped copies). Calm frames at 4 samples
took about 7 s each on this VM under load (software WebGL).
