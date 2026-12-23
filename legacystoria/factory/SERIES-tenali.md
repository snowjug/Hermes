# Tenali Rama series (owner, 23 Dec; stories brief + addendum 1)

Read this with factory/RUNBOOK.md ("Story series"). Reference episode: `episodes/tenali-01/` (all files): copy its shape,
never its scenes' text. Queue ids tenali-02.. ; the queue entry names each tale.

## Shape. 60-110 s; 2.1-2.6 words/s; about 180-200 words; a cut every 3-4 s; a payoff about every 12 s
Opening: the first line names the strange thing in 8 words or fewer. Before the first voice step run the loop-chain
gate and the 5-hook check of RUNBOOK 3b.
1. 0-4 s: the danger or puzzle in one picture (eyes in the dark bushes), then a face.
2. Setup (to ~17 s): Vijayanagara, the trouble.
3. "Ab bataiye, aap Tenali hote, to kya karte?" with `pause_after` ~3.7 (the riddle scene must stay under 7 s), a 3-2-1
   countdown and "Comment mein jawab do!" or "Aapka jawab?" on screen.
4. Tenali's trick (~25-55 s), each step a new picture; the music drop (`drop_hit`) on the punchline.
5. The payoff with a laugh (Tenali thanks the thieves), then "Seekh: ...", then a teaser for the NEXT queue entry with a
   pill "Agli kahani: Tenali Rama #<n+1>".

## Look (kit/render/stories/vijaya.js; do not change existing functions)
- `vijayaSky` (`night`, `dawn`: Hampi boulders, gopuram, palms), `house`, `well` (pulley and bucket), `garden`
  (k 0 wilted to 1 in flower), `channel` (flowing water), `bush` (watching eyes), `chest` (`open`: stones), `stone`.
  In ep 01's scenes.js: `yard`, `peek`, `cot`, `zzz`, `bubbleBox`, `bigQ`.
- People: `tenali` (shikha, namam, mustache, orange sash), `biwi`, `chor`, `chor2`; add others with `make` in vijaya.js.

## Voice (owner 23 Dec; RUNBOOK "Voice, mix and captions"; "voice": {"engine": "zonos"})
- Speakers per line: `kahani` (narrator), `tenali` (playful), `chor` (thieves), `raja` (the king), `wazir` (officials),
  `naari` (his wife), `budha`. Deliveries: the hook `hushed` or `surprise`, the setup `tell`, Tenali's plan
  `teasing`, the thieves `excited` or `hushed`, the reveal `surprise`, the question `ask`, the seekh `calm`.
- Write it as talk, with a chuckle and questions, never a list read aloud.
- voice.py re-records lost words; still wrong: commoner words (ep 01: "आख़िरकार" -> "अंत में", "झाड़ियों" -> "पौधों के
  पीछे").
- Line rules: `say` has the same words as `text`; `cap` one Hinglish word per word, "/" where a page may break.

## Music, sound, build, upload
- `"music": {"style": "tenali", "seed": <n>}` (story_music.py: veena, tanpura, mridangam, ghatam; Mohanam).
- Cues: story_sfx.py (spook, poof, creak, splash, coins, chime, sparkle, rooster, owl, bells, neigh, meow, drum, tick...)
  plus kit/sfx.py (whoosh, riser, drop_hit, steps, impact_soft).
- `.venv/bin/python kit/stories/story_build.py <id>` (never kit/build.py); stills `kit/stories/story_render.py <id>
  --sheet t1,t2`; check.json ok; sheets `kit/sheets.py work/<id>/final.mp4 --ui`, then the critic (RUNBOOK section 7).
- publish.json: title "<hook with a Devanagari word> | Tenali Rama #<n> #Shorts"; description: the question first,
  Hindi and English search words, the story in short (not the trick), "Seekh:", "Sawaal:", "Tenali Rama series,
  kahani <n>", "Source:", "AI आवाज़", #Shorts #TenaliRama #HindiKahani; tags under 380 characters;
  `"thumbnail": false, "playlist": "Tenali Rama"`. Then `xvfb-run -a .venv/bin/python kit/publish.py <id>`.
- "Made for kids": No.

## Sources and tales used
Tales used: 01 the thieves water the garden (Sastri, "Profiting by the labour of thieves"):
https://youtube.com/shorts/CSXX8jFkYkQ . Never title or describe
the trick itself: titles ask, they do not answer. tenali-02 ("Rearing a colt"): the book makes a Muslim man the butt
of the joke; change that character (no mockery of any caste, community, religion or disability).
Say "lok-katha" for tales without a public-domain print. S. M. Natesa Sastri, "Tales of Tennalirama" (Madras: G. A.
Natesan, 1900; scan https://archive.org/details/rmrl_12719_1900; its OCR text is unusable, read the page images) has
"Profiting by the labour of thieves" (ep 01), "Rearing a colt" (tenali-02) and "Rearing a kitten" (tenali-04).
