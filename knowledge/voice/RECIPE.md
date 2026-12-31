# Narration recipe: mythology Shorts (narrator lab, 29-30 Dec)

**Narrator:** Chatterbox Multilingual V3 Hindi (the engine you already run), one reference for every mood: **`h9062`**
(IIT Madras Indic TTS, Hindi male, CC BY 4.0, already in the Legacy kit's refs), with its pitch range widened 1.2x
(Praat PSOLA, `kit/widen.py`; at 1.25 and above, a भूल started to sound like भोल). Mood comes from exaggeration, pace
and level, not from switching clips: switching is why the old narrator jumped between 116 and 214 Hz. Sentences connect,
pauses come only before twists, and a brighter EQ brings the tone close to Rudra's balance. No one's voice is cloned or
imitated.

## 0. One small engine change (opt-in per voice)

```bash
cp ~/narrator/kit/widen.py ~/mytho/engine/
cd ~/mytho && patch -p1 < ~/narrator/recipe/widen.patch      # 4 lines in engine/build.py voice_line
```
Only voices (or lines) with `"range"` are touched. It runs without a model, keeps timing (captions stay in sync) and
median pitch. `parselmouth` is already in your venv.

## 1. Build Short 1 beside the current one (start now)

```bash
cp ~/narrator/recipe/s1n.json ~/mytho/stories/      # id "s1n" (work/s1n, shorts/1n), story "s1" (scenes from s1.js)
cd ~/mytho; P=~/legacystoria-run/.venv/bin/python
for step in takes check retake voice; do engine/voice.sh $P engine/build.py s1n $step; done
$P engine/finish.py s1n --parts 2     # -> shorts/1n/   (the publisher only reads shorts/1, 2, 3)
```
About 40 lines at about 1 min per take: allow 2 h or so with the other jobs. Voice steps run one at a time under
`~/.voice.lock` (`engine/voice.sh` does this).

## 2. Replace `shorts/1` only if the new one is clearly better, checked by 30 Dec 20:00 IST

1. **Words.** After `check`: `$P ~/narrator/kit/strict_check.py s1n`. It lists every line with a wrong word and the
   cleanest take. The current Short 1 lists 22 of 39. A garbled word disqualifies a take: retake it
   (`build.py s1n retake --lines ID`), or set `"pick"`; if it fails twice, reword the line. Spelling variants (गये/गए)
   are not errors. h9062 often comes out as "जाम मंद" for जामवंत (other voices say it cleanly): listen before keeping
   such a take.
2. **Words as voiced** (the widening happens after `check`):
   `engine/voice.sh $P ~/narrator/kit/check_voiced.py s1n`. It lists lines that got worse in voicing: set
   `"range": 1.0` on such a line in `stories/s1n.json` and rerun `voice`.
3. **Numbers:** `engine/voice.sh $P voice_meter.py work/s1n/vo.wav`. Aim for 110-140 Hz, 13-16 st, 2.6-2.9 words/s,
   about 10 pauses/min (the current Short 1: 152 Hz, 14 st, 2.04 words/s, 21 pauses/min). If above 2.9 words/s,
   multiply the narrator tempos in `stories/s1n.json` by 0.96 (below 2.6: by 1.04), then rerun only `voice` and
   `finish.py` (tempo is not part of the take key, so no new takes).
4. **Listen:** one narrator from start to end, sentences that flow, a hush before the twists (h2, i2, y6, e1). If the
   narrator sounds buzzy or sing-song, set `"range": 1.1` and rerun `voice`.
5. If better, keep the old one and copy the new files over it (READY stays in place, so the publisher always finds a
   ready Short):
   ```bash
   mkdir -p ~/mytho/shorts/1-old && cp ~/mytho/shorts/1/{final.mp4,meta.json,captions.srt} ~/mytho/shorts/1-old/
   cp ~/mytho/shorts/1n/{final.mp4,meta.json,captions.srt} ~/mytho/shorts/1/
   ```
   Otherwise leave `shorts/1` as it is. Never leave Short 1 without a READY version.

## Settings (already inside `recipe/s1n.json`)

| mood | exaggeration | cfg | tempo | level | span_min (raw take) |
|---|---|---|---|---|---|
| warm | 0.65 | 0.40 | 0.92 | 0 | 8.3 |
| wonder | 0.75 | 0.35 | 0.92 | 0 | 9.2 |
| thrill (rises) | 0.85 | 0.35 | 0.92 | 0 | 9.2 |
| hush (before reveals) | 0.50 | 0.30 | 0.883 | -1.5 dB | 5.8 |
| solemn | 0.55 | 0.35 | 0.892 | -1 dB | 6.7 |
| fierce | 0.80 | 0.35 | 0.92 | +0.5 dB | 8.3 |

- **Narrator temperature 0.6** (all moods). On 12 of your Short 1 lines, seed 1: 10 slipped words against 13 at the
  engine's 0.8, same pitch range. A small test, so still run the word checks. If a Short was already recorded at 0.8,
  keep its clean lines and set `"temp": 0.6` only on the lines that still have a wrong word, then retake those. If 0.6
  does not fix a line, remove its `"temp"` again (the 0.8 takes are kept): on e1, 0.6 garbled "एक" on both seeds.
- Narrator: `range` 1.2, EQ `equalizer=f=350:t=q:w=1:g=-2`, `highshelf=f=2500:g=7`, `highshelf=f=5500:g=3`.
- Characters keep their references, with `highshelf=f=2500:g=5`, `highshelf=f=5500:g=2` to match and no `pitch`
  shifts (rubberband costs naturalness). Jambavan's j3 has cfg 0.45: its "कूद गए" tends to come out "कूट गए".
- Old per-line `pick`, `ex` and `tempo` are removed: they were tuned for the Rasa clips.

## 3. Shorts 2, 3 and Ep 3

```bash
$P ~/narrator/recipe/apply_voice.py ~/mytho/stories/s2.json ~/mytho/stories/s2n.json     # s3, ep3 alike
```
This sets the narrator (Ep 3's `sutradhar`) and the character EQ and updates the credit; then build `s2n` as above.
Tighten the lines by hand first or after (same rules as Short 1):
- **Connected sentences.** Join short exclamations with a comma ("रुकिए, जानते थे..."). No commas between adjectives or
  before "और". No "..." except right before a twist or reveal.
- **Per line:** `"max_gap": 0.18` (0.35-0.45 only on a line with a twist "...").
- **Gaps between lines:** 0.12-0.2 s within a thought, 0.25-0.3 s between beats, 0.4-0.65 s only around a big reveal.
- Keep every word a `W('id', word)` or sfx cue needs: rerun `apply_voice.py s2n.json s2n.json` after editing; it
  lists missing cue words (`check_cues.py s2n` finds no `s2n.js` and checks nothing).

## Credits (description)

Already in `recipe/s1n.json` (and set by `apply_voice.py`): Chatterbox Multilingual (ResembleAI, MIT) with CC BY 4.0
reference recordings from the IIT Madras Indic TTS database (© 2016 TTS Consortium, TDIL, MeitY; IIT Madras) and IISc
SYSPIN (SPIRE Lab, Bengaluru). Keep the AI-voice note. Rasa is no longer used. Chatterbox output carries an inaudible
watermark; do not try to remove it.

Licences, samples and the other models tried: `samples/README.md`.

## Owner's settings (30 Dec, after listening; they replace the voice and pause settings above)

The owner liked F (h9062 without H's processing) and asked for natural pauses and every word right
(`~/mytho/OWNER-VOICE-30DEC.md`). Settings used for the builds:

- **Voice:** narrator `h9062`, `range` 1.0 (no widening), EQ `equalizer=f=350:t=q:w=1:g=-1.5`,
  `highshelf=f=2500:g=3.5`, `highshelf=f=5500:g=1.5`; tempo 1.0-1.04 (hush ×0.96, solemn ×0.97). Short 1 kept 1.0:
  takes picked at 1.0 slipped a word at 1.04, and at 1.06 more. Pick the takes at the tempo you will ship.
- **Pauses:** `max_gap` 0.35 (0.5 on a "..." twist line). Gaps between lines 0.3 inside a thought, 0.45 between beats,
  0.8 around reveals, plus `pre` 0.2-0.3 before a twist. The voice step now also cuts any silence over 0.2 s between
  words that no punctuation separates (`build.tighten_phrases`): the TTS pauses inside phrases on its own.
- **Words:** temperature 0.8, or 0.6 where 0.8 slipped a word, whichever is cleaner (`engine/pick_takes.py`). Then
  `engine/pick_voiced.py` picks each take by what is heard after voicing (each clip transcribed twice, as is and with
  0.6 s of quiet round it: wrong only if both are), and `engine/check_heard.py` checks the finished track.
  `engine/owner_voice.py <story>` applies the voice and pause settings; `engine/narrate2.sh <story>` runs it all.
- **Reword rather than retake when a word keeps slipping.** Seen on this voice: झपट→जपट (use लपक), छ→च and घ→ग
  (उछलते, घमंड → इतराते), ढूँढते/खोजते→ढूंते/खोज दे (की खोज में), लौट→लोट (वापस), शक्ति शरारती→सत्ती सरार्ती
  (ताक़त, नटखट), ऋषियों→रिश्यू (मुनियों), सूर्य→सूर (सूर्यदेव), शिखर→शिखल (drop it), तभी→तबी (तब),
  जामवंत→जाम मंद (spell it जाम्वंत for the voice), हनुमान→हनमान (here: बालक, before the naming).
  Short 3 and Ep 3 (31 Dec): character voices lose a final थ (रथ→रत; a follow-on word such as "रथ जैसा" keeps it),
  turn घ at a sentence end into ख (घोड़े→खोड़े; move it inward), say तुम्हारे→तुमारे, गायें/गाएं and ज्ञ/ग्य are only
  spelling differences, and जाग्रत comes out "जागरत" (a normal short vowel inside ग्र).
- **Shared machine:** run every model step through `engine/retry.sh engine/voice.sh …` (one lock turn per step, retry
  after earlyoom); a model job without `~/.voice.lock` can get another agent's job killed.
