# Vikram Betaal series (owner, 23 Dec; stories brief + addendum 1)

Read this with factory/RUNBOOK.md ("Story series"). Reference episode: `episodes/betaal-01/` (all files) - copy its shape,
never its scenes' text. Queue ids betaal-02.. ; each gets the next tale in the list below.

## Shape (addendum 1). 60-110 s; 2.1-2.6 words/s; about 200 words; a cut every 3-4 s
Write every line in your own words: never the reference reel's lines (its "raja, raasta lamba hai..." opening, its
"sahi jawab... to main chala" ending). Opening (owner's study order, RUNBOOK 3b and 10): the first line names this
riddle's strange thing in 8 words or fewer (ep 02: "Raja! Is haddi ko mat chhoona!"), never "aaj ki paheli" (ep 01 did;
do not copy it). Before the first voice step run the loop-chain gate and the 5-hook check of RUNBOOK 3b. Ep 01 ends
"Waah Raja, kya nyay! Par teri zubaan khuli... aur main aazaad!".
1. 0-5 s: Betaal's face fills frame 0 and speaks that first line, 2-3 quick cuts inside this scene (face, Vikram walking
   with Betaal, face closer). Then the hook line (the riddle's people).
2. 5-30 s: setup in the bright story world.
3. 30-65 s: three beats of about 12 s, each with a payoff (a test, proof or turn).
4. About 6 s of running gag (the parrot squawks; a new gag per episode is welcome).
5. About 14 s: the question to Vikram with three choices and stakes (in your own words, e.g. ep 01: "jawab jaankar bhi
   chup raha, to tera sir phat jaayega"), then "Aur aap? Vikram se pehle jawab dijiye!" with `pause_after` 3.9 and a
   3-2-1 countdown.
6. About 8 s: Vikram's answer with ONE clean reason; the right card glows (the music drop: `drop_hit` cue). Before
   it, no line may give the answer away (the claims must not state the winning reason).
7. About 8 s: Betaal is pleased, the king has spoken, so he flies back to the tree; end on the teaser for the next tale.

## Look
- Frame story: night, deep blue, big moon, gnarled sheesham (śiṃśapā) tree, small fires, fireflies (sets.js
  `cremationGround`). Vikram: maroon angarkha, golden turban with peacock feather, moustache (`People.vikram`).
  Betaal: moon-lavender head, white and teal smoke-locks, glowing green slit eyes, small fangs (spirits.js
  `betaalHead`, `betaalBody`).
- Story world: bright storybook (Ujjayini, courtyard, forest, sky) with `People.*` figures (long kohl eyes).
- Riddle: three jharokha-arch cards in indigo and gold flip from "?" (cards.js `riddleCard`, `countdown`, `ICONS`;
  draw new icons for new choices). Keep them in one even row in the order the choices are spoken, left to right: a card
  that stands out before the answer gives it away.
- Art files: kit/render/stories/{ink,folk,spirits,sets,cards}.js. Put new art in the episode's scenes.js (or add a new
  function to those files without changing existing ones). Scenes use `tale({id, from, part, amb, capY, trans, draw,
  over, cues})`; `s.w(line, word)` gives a word's time; `talkAt(line, T)` moves mouths. Keep words above y=1536 and
  left of x=950 between y=864 and 1536; captions place themselves lower-middle (RUNBOOK "Voice, mix and captions"): keep
  faces above y=1150.
- Frame 0 must already show the eyes open (no blink at T=0).

## Voice (owner 23 Dec; RUNBOOK "Voice, mix and captions"; "voice": {"engine": "zonos"})
- Betaal's Zonos voice is slow (~1.6 w/s): set "voice": {"engine": "zonos", "speed": {"betaal": 1.23, "vikram": 1.15,
  "bhai3": 1.2}, "max_pause": 0.25} (voice-lab; reshapes takes, no re-recording). Ep 02: 107 s at 2.47 w/s.
- Speakers per line: `betaal` (narrator: sly, teasing), `vikram` (calm, deep), story people `bhai1`-`bhai4`, `raja`,
  `naari`, `budha`, `tota`, `rakshas`. Deliveries: hook `teasing`; setup `tell`; before a reveal `suspense` or `hushed`
  (with `pause_before` 0.4); the payoff `excited` / `surprise`; Betaal's question `teasing`, the threat `menace`;
  Vikram's answer `calm`; Betaal's last laugh `chuckle`.
- Write it as talk, not a list: "अरे राजा!", "हम्म...", "सुनो!", a chuckle, questions back to Vikram.
- The betaal voice speaks slowly (about 1.8 words/s plain). Set `"voice": {"engine": "zonos", "speed": {"betaal": 1.23,
  "vikram": 1.15}, "max_pause": 0.25}` to reach 2.1-2.6 words/s: recorded takes are reshaped, nothing is re-recorded.
- voice.py re-records lost words by itself; a line still "words lost" in check.json: simpler words or `--redo`.
- Line rules: `say` has the same words as `text` (punctuation may differ); `cap` has one Hinglish word per `text` word,
  with "/" where a caption page may break; `hi` lists the highlighted cap words.

## Music and sound
- kit/stories/story_music.py: original tanpura, bansuri, santoor, tabla, dholak, ghungroo; follows each scene's `part`:
  hook, tale, danger, mystery, reveal, build, battle, riddle, drop, pride, night, tease, finale. `"music":
  {"style": "betaal", "seed": <episode number>}` (the seed rotates the flute phrases).
- kit/stories/story_sfx.py cues: spook, owl, bells, sparkle, chariot, arrow, chime, dhol, thunder, poof, om, growl, roar,
  lion, twang, creak, clang, squawk, tick, flip, ghost, crowd, drum, plus kit/sfx.py's (whoosh, whoosh_long, riser,
  impact_soft, drop_hit, medal, shimmer, heartbeat, wind, flag, steps). About one every 2-2.5 s, each matching the
  picture (40-55). Ambience per scene: crickets, town, forest, wind, none.

## Build, check, review, upload
- `.venv/bin/python kit/stories/story_build.py <id> [--from render]` (not kit/build.py). Stills:
  `.venv/bin/python kit/stories/story_render.py <id> --sheet 0.4,2,...` or `--still 12.5` (not while a build runs).
- work/<id>/check.json must be ok (story limits, levels, frozen picture). Story limits: scenes 1.7-5 s (7 s for parts
  riddle and drop), 3-4.2 s on average, 20-60 effects. If a scene is too long, cut it where the picture changes anyway.
  Sheets of final.mp4: `kit/sheets.py ... --ui`, look at every one, then the critic (RUNBOOK section 7).
- FACTS.md: the tale's Wikisource chapter (link), claim by claim, what is ours, what was left out. Say "lok-katha" for
  folk tales; Betaal tales cite Somadeva's Kathasaritsagara, tr. C. H. Tawney (public domain).
- publish.json: title "<curiosity hook, Hinglish + a Devanagari word> | Vikram Betaal #<n> #Shorts"; description:
  Hinglish hook + "Vikram se pehle jawab do!", Hindi and English search words, the story in short (never the answer or a
  seekh that gives it away), "Sawaal:", "Vikram Betaal series, kahani <n>", "Source:" link, "AI आवाज़" note,
  #Shorts #VikramBetaal #HindiKahani;
  `"thumbnail": false, "playlist": "Vikram Betaal"`. Keep the tags at about 18 (under 380 characters): the channel's
  default tags are added on upload and the total must stay under 500. Then `xvfb-run -a .venv/bin/python kit/publish.py <id>` (it
  claims or keeps the slot; exit 4 = daily upload limit: wait for the time it prints, never retry around it).
- "Made for kids": No (designed for teens and adults: suspense, a spirit, a demon; no gore).

## Tales (Tawney's chapter on Wikisource: https://en.wikisource.org/wiki/The_Katha_Sarit_Sagara/Chapter_<n>)
| Episode | Chapter | Tale | Care |
|---|---|---|---|
| 01 (done: https://youtube.com/shorts/xxoUA67tjOg) | 79 | Somaprabha and her three suitors | |
| 02 | 96 | Four brothers make a lion from one bone (teased at the end of 01) | the lion's kill off screen |
| 03 | 76 | Three young men and the maiden brought back to life | symbolic, no corpse |
| 04 | 83 | Anangarati and her four suitors | |
| 05 | 85 | King Dharmadhvaja's three delicate queens | |
| 06 | 92 | The Brahman's son who failed to win the magic power | |
| 07 | 90 | Jimutavahana's sacrifice | dignified |
| 08 | 86 | King Yashahketu and his faithful minister | |
| 09 | 91 | Unmadini and the king who would not take her | |
| 10 | 97 | The hermit who wept and then danced | |
| 11 | 81 | Sattvashila, who dived into the sea | |
| 12 | 93 | The thief's son | |
Skip: 77, 80, 82 (the reference reel's tale), 84, 87-89, 95, 98 (violence or adult themes).
