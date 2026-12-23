# Akbar Birbal series (owner, 23 Dec; stories brief + addendum 1)

Read this with factory/RUNBOOK.md ("Story series"). Reference episode: `episodes/birbal-01/` (all files): copy its shape,
never its scenes' text. Queue ids birbal-02.. ; the queue entry names each tale.

## Shape. 60-110 s; 2.1-2.6 words/s; about 200 words; a cut every 3-4 s; a payoff about every 12 s
Opening: the first line names the strange thing in 8 words or fewer. Before the first voice step run the loop-chain
gate and the 5-hook check of RUNBOOK 3b.
1. 0-2 s: a face filling frame 0 (usually Akbar) shouting the puzzle, then the absurd picture (the hanging pot).
2. Setup (to ~30 s): the wager, the problem or the accusation, told with pictures that change every 3-4 s.
3. Twist/injustice (to ~45 s), then Birbal's odd plan, which builds curiosity (to ~65 s).
4. The reveal of the odd thing, then "Rukiye! Aap Birbal hote, to kya kehte?" (or "karte?") with `pause_after` 3.9, a
   3-2-1 countdown and "Comment mein jawab do!" on screen.
5. Birbal's one reason (music drop: `drop_hit`), the king sees it, justice is done.
6. "Seekh: ..." (a clear life lesson), then a teaser that matches the NEXT queue entry, with a pill
   "Agli kahani: Akbar Birbal #<n+1>".

## Look (kit/render/stories/mughal.js; do not change existing functions)
- `darbarHall` (red sandstone, jali, pillars, carpet), `throne`, `seated()` (in ep 01), `jharokha` (sets.js),
  `palaceFar` (domes; `diya: [x, y]` a lit window), `tankBack` + `water`, `breath`, `coins`, `angan` (Birbal's
  courtyard; `dusk`, `night`), `handiPot`, `flame`; `diyaLamp` and `bubbleBox`, `bigQ`, `redStamp` in ep 01's scenes.js.
- People: `akbar` (ivory pagri with plume, green jama), `birbal` (saffron pagri, white jama, tilak), `garib`, `wazir`,
  `sevak`, `bachcha` (`headScale` makes children). Keep arms off faces: check elbows on stills (flip the sign).

## Voice (owner 23 Dec; RUNBOOK "Voice, mix and captions"; "voice": {"engine": "zonos"})
- Speakers per line: `kahani` (narrator), `akbar` (booming), `birbal` (quick, clever), `wazir` (courtiers), `raja`,
  `naari`, `budha`. Deliveries: the setup `tell`, Akbar's orders `proud`, the problem `worried` or `sad`, before
  Birbal's trick `suspense`, his answer `chuckle` or `teasing`, the question to the viewer `ask`, the seekh `calm`.
- Write it as talk ("अरे!", "पता है क्या हुआ?", "हुज़ूर..."), short turns, never a list read aloud.
- voice.py re-records lost words; still wrong: simpler or commoner words ("jalankhor" was unclear: "jalne waala"),
  watch gender slips ("maan gaye" heard as "maan gayi": say "baat maan li").
- Line rules: `say` has the same words as `text`; `cap` one Hinglish word per word, "/" where a page may break.

## Music, sound, build, upload
- `"music": {"style": "birbal", "seed": <n>}` (story_music.py: sitar, tanpura, santoor, tabla; Yaman/Khamaj).
- Cues: story_sfx.py (fanfare, coins, splash, shiver, stamp, knock, sparkle, flip, tick, om, drum, chime...) plus kit/sfx.py.
- `.venv/bin/python kit/stories/story_build.py <id>` (never kit/build.py); stills `kit/stories/story_render.py <id>
  --sheet t1,t2`; check.json ok; sheets `kit/sheets.py work/<id>/final.mp4 --ui`, then the critic (RUNBOOK section 7).
- publish.json: title "Birbal ...: <question> | Akbar Birbal #<n> #Shorts"; description: the question first ("Aap Birbal
  hote to kya kehte?"), Hindi and English search words, the story in short (never the answer), "Seekh:", "Sawaal:",
  "Akbar Birbal series, kahani <n>", "Source:" (lok-katha, or a public-domain collection that has the tale), "AI आवाज़",
  #Shorts #AkbarBirbal #HindiKahani; tags under 380 characters; `"thumbnail": false, "playlist": "Akbar Birbal"`.
  Then `xvfb-run -a .venv/bin/python kit/publish.py <id>` (exit 4 = daily limit: wait for the time it prints).
- "Made for kids": No. No mockery of any caste, community, religion or disability.

## Sources and tales used
Tales used: 01 Birbal ki khichdi (lok-katha): https://youtube.com/shorts/Z9-eEFH2YCg
The anecdotes are folklore: say "lok-katha". Public-domain collections that print some of them:
- John Bateman, "Tales of Wit and Wisdom" (Madras, 1929; scan: https://artifacts.keraladigitalarchive.org/public/1938-tales-of-wit-and-wisdom/1938-tales-of-wit-and-wisdom.pdf):
  the line made shorter (birbal-02), wife's wit (bullock's milk), the "unlucky face", the guards paid in shoe blows,
  the centre of the earth, Birbal as a baby.
- S. W. Fallon, "A Dictionary of Hindustani Proverbs" (1886, archive.org): several anecdotes under proverbs.
Cite a book only if it actually contains the tale you tell.
