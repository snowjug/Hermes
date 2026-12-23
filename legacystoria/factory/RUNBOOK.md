# Legacy Storia builder runbook

You build ONE episode: the hero with your id in `factory/queue.json`. The owner is asleep: decide, do not ask.
**If your id starts with betaal-, birbal- or tenali-, you build a story: follow "Story series" (section 10) and
`factory/SERIES-<series>.md`; the soldier style and limits below do not apply to you (the rules in section 0 do).**

## Voice, mix and captions (owner, 23 Dec night): every episode, replaces the older rules below where they differ
The owner's friend: the narration sounded AI-ish and monotonous, the music was louder than the voice, and the captions
at the top kept him from watching. The kit now does the following (never edit kit code; report problems in your STATUS.md).
- **Voice**: ZONOS3-Mini with designed voices (never a real person's). In episode.json set `"voice": {"engine": "zonos"}`
  and give **every line** a `speaker` and a `delivery` (kit/performance.py lists both). Speakers: `veer` (soldier
  narrator), `betaal`, `vikram`, `kahani` (Birbal/Tenali narrator), `birbal`, `tenali`, `akbar`, `raja`, `wazir`, `chor`,
  `naari`, `budha`, `bhai1`-`bhai4`, `tota`, `rakshas`. Deliveries: `tell`, `teasing`, `ask`, `excited`, `surprise`,
  `suspense`, `hushed`, `menace`, `urgent`, `angry`, `worried`, `sad`, `solemn`, `calm`, `proud`, `chuckle`.
  Optional per line: `pause_before` (a beat before a reveal), `pause_after` (after a question), `emphasis` / `whisper`
  (words of `say`), `pace` (-2 slower .. +2 faster), `seed` (another take). Kokoro's `pronounce`, `speed`, `pitch` and
  `room` are not used by the new voice.
- **Write it to be performed**, not read: short turns, natural spoken Hindi ("अरे", "हम्म", "सुनो", "पता है?"), questions,
  a chuckle where it fits; never a list read aloud. Vary the delivery: hook, question, suspense before the reveal,
  excited or hushed payoff, calm ending. Meaning and facts unchanged; update `text` and `cap` with any new word.
- **Check the words**: voice.py listens to every take with Whisper and records a line again (new seed, up to 4) if words
  are lost; its log and work/<id>/vo.json show what was heard. A line still wrong (the check says "words lost"):
  `.venv/bin/python kit/voice.py <id> --redo <line>` or reword it (simpler words; clusters like ब्य, दू or names can
  slur). Ideas: `kit/listen.py <id> --try "..." --speaker betaal --delivery hushed`.
- **Pace**: 2.5-2.95 words/s (soldiers), 2.1-2.6 (stories) over speech; adjust with `"pace"` (per line or top level).
  Without re-recording: `"voice": {"speed": 1.1}` or per voice `{"speed": {"betaal": 1.23}}`, per line `"speed"`
  (same pitch, 1.0-1.3), and `"voice": {"max_pause": 0.3}` shortens the silences inside lines.
- **Mix** (automatic): the melody is kept out of 1-4 kHz while anyone speaks; in 0.8-4 kHz the voice leads the music by
  18 dB (median) / 12 dB (p10); pauses stay 8 dB under the voice. `kit/music_level.py work/<id>` re-measures.
- **Captions** (automatic): lower-middle (62-72 % of the height), 56-64 px on a soft plate, one or two lines, 3-5 words
  held 1.2 s+. The kit places each page clear of faces; **keep faces and key action above y=1150** (lift your art) so it
  always can. A custom face you draw yourself (an animal, a new character): call `logFace(c, x, y, rx, ry)` around it.
  `capY` now only picks a height inside 1190-1382. No words of your own in y 1140-1450. After lifting, look at the
  contact sheet: tall art can run into the top-left stamp card (move the art, or the card: `stamp: {..., y: 40}`).
- **Build and check** as before (build.py / story_build.py; limits are in check.json). Voice and mix take 10-30 min.
- **Fallback** (only if VOICE-READY is missing 3 h before your slot, or the new voice cannot finish in time): keep
  `"voice": {"engine": "kokoro", ..., "fallback": true}` and publish that; say so in your STATUS.md.

Project: `~/legacystoria-run`. Channel: @legacystoria (UCyzb39Rocm-lAsRtm55f62A). Series: "Bharat ke Asli Heroes".
The owner loved episode 1. His reviews since: the first batch was "too fast, too many sound effects" (22 Dec), and the
calm rebuild of 02 was "boring: too slow, huge captions, no relevant effects or music" (23 Dec). The style now is **Style v3**
below (BRIEF-ADDENDUM-4.md): episode 1, only slightly calmer. It replaces every earlier pace, caption, effect and music rule.
Episode 03 (v3) is the reference: read `episodes/03-shaitan-singh/` (all four files) before you write anything.

## Style v3: "Batra, only slightly calmer". The build check fails when a limit is broken
- Narration **2.5-2.95 words/s** (spoken words / spoken seconds, performed, see "Voice, mix and captions" above);
  about 130-145 words; **50-58 s** in total.
- **15-17 scenes of 2.5-4.5 s**, one per line, every one moving: a camera push or pan, characters acting (not standing),
  snow, smoke, fire, tracers, flags. No still picture for more than 2 s. Transitions as in episode 1 (cut, flash, dip, whip,
  zoom, up, fade).
- Captions lower-middle, 56-64 px, 3-5 words (above). **No giant headlines**: nothing above 100 px except one year once
  (`bigNumber`). At most one small stamp per scene.
- **20-28 sound effects**, each matching something on screen (guns, shells, explosions, steps in snow, wind, radio, medal,
  transitions), 8-12 dB under the voice (`cues` on each scene; whip/zoom/up transitions add a whoosh by themselves), plus an
  ambience bed per scene (`amb`: wind, battle, night, town, memory). A sound in the first second.
- **Music you can hear but never over the voice** (above), following the story. Instrumental only. Normally our own
  composed score with one `music.parts` entry per scene (`"track": "original"`): intro, melody, groove, tension, build,
  danger, quiet, drop (the payoff), pride, mourn, honour, finale. A factory/music/ track is fine if it works better for
  the story, unless its note says "volume only" (it cannot be cut out of the speech band); never any other song.

## 0. Hard rules (never break these)
- Music only from factory/music/ (YouTube Audio Library, see factory/LICENSES.md) or our own composed score; never any other
  song. No film footage, posters or photos. Original art.
- Dignified: no blood, no gore, no death shown (use a symbolic moment). No hateful language about any country or people.
  The enemy is described factually and never caricatured. Living heroes: facts only, respectfully.
- Indian flag correct (saffron top, white with navy 24-spoke chakra, green; 3:2), never touching the ground.
- Never draw international borders or a map outline of India (the globe has none).
- Every claim has a source. A story that is not in the official record is a LEGEND and is labelled as one, on screen and in the voice.
- Upload answers: AI/altered content **Yes**, made for kids **No**.
- Password, verification, captcha or sign-out: do not work around it. `publish.py` writes `factory/NEEDS-OWNER`; stop.
- YouTube's daily upload limit (about 10 uploads in 24 h, re-uploads count) is not the owner's problem (23 Dec): never write
  NEEDS-OWNER for it. `publish.py` exits 4 and prints when a slot frees: wait (sleep in 10-minute steps and update your
  STATUS.md each time, so the supervisor does not close you), then run the same command again. Never try to lift the limit.
- Never upload, edit or delete anything on Tool Man (@tooladay). Never touch Tailgate, Beekeeper or `~/hermes-run` files (read only).
  Never edit factory control files (supervisor.py, start-builder.sh, queue.json, schedule.json). No git push. No new paid anything.

## 1. Keep alive and keep notes
- Write `factory/runs/<id>/STATUS.md` (what is done, what is next) and update it at every stage. The supervisor nudges you after 60 minutes
  without a file change and closes you after 100; a resumed builder starts from your STATUS.md. You have 8 hours at most.
- Read `factory/LEARNINGS.md`, `factory/STATS.md` (views of published Shorts) and `factory/GROWTH.md` if present.
- The VM is shared and busy: run heavy steps with `export OMP_NUM_THREADS=4 OMP_WAIT_POLICY=PASSIVE LS_THREADS=4` and `nice -n 10`,
  at most 4 render workers (build.py already does both).

## 2. Facts (`episodes/<id>/FACTS.md`, first)
- Order of trust: gallantryawards.gov.in citation and biography, then PIB / Indian Army / MoD, then good newspapers; Wikipedia only as a
  second source. Fetch with `.venv/bin/python kit/fetch.py <url> [--grep 'Regex'] [--links]` (verified TLS, pages and PDFs to text).
  Awardee pages: search the web for "gallantryawards.gov.in <name>".
- Format as in episode 02: numbered sources, a table "claim | source", a section for legend, a section for what you left out.
- Check names, unit, rank, dates, place, award, posthumous or living, age. Official PDFs sometimes contain errors (episode 02's
  says "Pauri Garhwal, Nepal"): cross-check anything odd. Never invent quotes, numbers or dialogue.
- vidIQ (optional, at most 1 call per episode): `python3 ~/hermes-run/bin/vidiq.py budget`, then `... tools` and `... call <tool> --args '<json>'`
  for keyword wording. Skip it if nothing is left.

## 3. Script shape (`episode.json`), about 16 lines, final video 50-58 s
`factory/GROWTH.md` ("Patterns") is kept current by the growth review: where it differs from this runbook (hook type, how early the
name comes, title and hashtag format), follow GROWTH.md. Facts, safety and the kit rules here always hold.
1. Hook (first 1.5 s): a question or a surprising true fact; frame 0 already shows the hero in action. 2. The hero's name
within about 5 s (GROWTH.md: 3 s), with a small name tag on screen by 1 s (the scene `stamp`, never a banner; keep it
out of the caption zone above). No name or series card in the first 10 s (so no `T.nameCard` before then). 3. Into the war and the first
action by about 8 s. 4. Only then home town and school, one line at most. 5-11. The action in short sentences, one event
per line.
12. The payoff reveal, on the music's drop (`part` "drop" in `music.parts` plus a `drop_hit` cue), with `"pause_after": 0.5`.
13. What it cost (quiet, symbolic). 14. The award (medal reveal). 15. Legend (only if there is one, badged). 16. A short
question for comments ("... comment mein likhiye - Jai Hind!").

Line fields: `id`, `text` (Devanagari; becomes the Hindi subtitles; digits are fine), `say` (what the voice reads: numbers as Hindi words,
commas where you want a breath, "..." for a real pause), `speaker`, `delivery` (see "Voice, mix and captions"), `cap` (the Hinglish
on-screen caption), `hi` (words of text or cap, punctuation included, to keep yellow), `pause_before`, `pause_after`.
- `cap` must have exactly one word per word of `text` (a lone "—" sticks to the word before). Write `_` for a space inside one word
  ("परमवीर" -> "Param_Vir") and `/` after a word where a caption page may break ("saadhe chaar baje/ chai"), so phrases never split
  ("machine gun", "Vir Chakra"). Natural Hinglish as people type it, matching the voice word for word.
- A line is one scene, so 6-11 words each (2.5-4.5 s with its pause). Top level: `voice` {"engine":"zonos"},
  `music` {"seed": <episode number>, "style": "hardstyle" or "phonk", "track": "original", "parts": {scene id:
  part}}, `lead` 0.25, `gap` 0.12, `tail` 0.8.
- Check early: `.venv/bin/python kit/build.py <id> --from voice --to align`, then the words/s and line lengths in work/<id>/vo.json.

### 3b. Loop chain and hook check: before the first voice step (owner's study order 23 Dec; heroes and stories)
- **Loop chain (gate).** Write `episodes/<id>/loops.txt`, one beat per line (a beat may hold several script lines):
  `closes=a,b~ | opens=c | Hinglish text` (`q~` = part of an answer, `next` = the next-episode teaser, `cta` = the viewer).
  `python3 ~/hermes-run/Hermes/Motion_as_kit/analysis/loopcheck.py episodes/<id>/loops.txt` must print PASS (run it, never
  edit it). Beat 1 opens the main question; every middle beat answers something and opens the next; a side question is
  answered within 3 beats, the main one only after 60 % of the words; everything raised is answered. Never open a question
  the sources cannot answer; a legend stays labelled. Examples that pass: `~/study/examples/legacy-jaswant.txt` and
  `legacy-birbal.txt`. A story's running gag and countdown sit inside a beat. Keep loops.txt in step with the script.
- **Hooks (advisory, no pass mark;** truth and the hook rules decide). Write 5 frame-0 hooks in Hinglish, each with an
  English gloss (heroes: all of this episode's GROWTH.md hook type, so that test stays clean). Put only the glosses in
  `episodes/<id>/glosses.txt` and run `python3 ~/.copilot/skills/yt-script/hookscore.py episodes/<id>/glosses.txt`; use
  its "weakest" hint to improve your options (a number or date, "you"/"aap" early, what is at stake).
- In `factory/runs/<id>/STATUS.md` keep GROWTH.md's `hook: question|fact|quote` line and add `hook_text: <chosen hook>`,
  `hook_score: <n>` and `loopcheck: PASS` (the daily review compares "stayed to watch").

## 4. Voice (natural spoken Hindi, checked)
- voice.py performs every line (speaker, delivery, pauses), checks it with Whisper and records lost words again by
  itself; read its log. Spelling noise is normal; a wrong name or a missing word is not: reword the line (लोककथा ->
  "लोक कथा" in `say`; "आगे आए" -> "आगे बढ़े") or take another seed (`voice.py <id> --redo <line>`).
- A/B wordings: `.venv/bin/python kit/listen.py <id> --try "जसवंत सिंह आगे बढ़े।" --try "..." --speaker veer`;
  `kit/listen.py <id>` (after voice.py) shows what Whisper hears in every take.
- Old Kokoro voice only (the fallback): `listen.py <id> --phonemes`, `pronounce` and `HINDI_FIXES` as before.

## 5. Art (`scenes.js`): every on-screen word in Hinglish (Latin)
- Build on `kit/render/templates.js` (read it): `T.hook, T.view, T.nameCard, T.globe, T.reveal, T.medalReveal, T.star, T.sign, T.tribute,
  T.legend, T.next`; characters in `cast.js` (jawan, jawanOld for 1947-71, sikh, officer, cadet, police, man, woman, mother, father, child);
  props and medals (PVC, MVC, VrC, AC, KC, SC) in `scenery.js`.
- A scene starts on a line or a word: `from: 'born'` or `['born', 'birthday']`; cue words are the Devanagari or Hinglish word.
- Scene options: `trans` (cut, flash, dip, whip, up, zoom, fade), `amb` (wind, battle, night, town, memory), `capY`, `stamp`,
  `cues: (s, w) => [{ t: w('word') or seconds, sfx }]`. Sounds: mg, rifle, shell (whistle then blast, start it 0.7 s before the
  visual hit), explosion, grenade, boom, steps, radio, tank, flag, heartbeat, riser (ends on its cue), medal, shimmer, whoosh,
  impact, impact_soft, drop_hit, wind. Real recordings in factory/sfx/ (Audio Library) are used by kit/sfx.py.
- Draw new art for this hero in your scenes.js: at least a distinctive hook picture and a payoff picture, and show what the
  sound effects are (muzzle flashes with gunfire, bursts with explosions). Characters act: fire, run, lift, salute, point.
- Safe zones: no words below y=1536, or right of x=950 between y=864 and 1536, and none of your own in y 1140-1450
  (captions). Captions place themselves (see "Voice, mix and captions"): keep faces and key action above y=1150.
  `captions: false` where big words already carry the line (e.g. the medal).
  The legend goes through `T.legend` (sepia, badged) and nothing documented goes in there. End card: `T.next({art})` can show
  this episode's picture instead of the next-hero silhouettes; its words must match the spoken question.
- Lessons from review: keep figures' faces clear (no props or other figures across them), keep the flag's chakra uncovered,
  hold every name or medal on screen long enough to read (1.5 s+).
- Look as you go: `.venv/bin/python kit/render.py <id> --auto-sheet 1.5` -> work/<id>/sheet.jpg (or `--sheet 3.2,10,25.5`; it also
  refreshes cues, scenes, caption pages and text sizes). Open it with the view tool and check overlaps, cropped text, empty
  frames, the flag.

## 6. Music and sound
- Our composed score follows the story through `music.parts` (see Style v3); the drop lands on the `drop_hit` cue.
  "style" alternates: odd episodes phonk, even hardstyle. An Audio Library track from factory/music/ is used instead when
  `"track": "original"` is left out (rotated by episode number; put its credit in the description if its .txt asks for one).
  Write `music: <track file or original>` on its own line in your `factory/runs/<id>/STATUS.md`.
- `kit/mix.py` keeps the melody out of 1-4 kHz while anyone speaks and the voice well over the music in 0.8-4 kHz
  (18 dB median, 12 dB p10), pauses 8 dB under the voice, the effects 8-12 dB under it and the ambience low;
  `work/<id>/mix_report.json` has the levels, `kit/music_level.py work/<id>` re-measures the finished mix. To redo only the
  sound: `build.py <id> --from music --to mix`, then `--from mux --to mux`, then `--from check` (no re-render).

## 7. Build and check
- `export OMP_NUM_THREADS=4 OMP_WAIT_POLICY=PASSIVE LS_THREADS=4; .venv/bin/python kit/build.py <id>` (voice, align, plan, music, sfx, mix,
  render, mux, srt, thumb, check; `--from render` etc. to redo part). Render takes 5-10 minutes.
- work/<id>/check.json must be ok: 1080x1920, 50-58 s, -14 LUFS, true peak <= -1 dB, and `style` (voice: speakers,
  deliveries, lost words, loudness; words/s, length, scene count and lengths, captions (place, size, lines, words, time,
  faces), big text, effects and their level, music levels, no frozen picture): fix every "broken" line it lists. Outputs:
  final.mp4 (upload this), final_nomusic.mp4, captions.hi.srt.
- `.venv/bin/python kit/sheets.py work/<id>/final.mp4 --every 1.1 --cols 9 --rows 3 --ui` -> work/<id>/review/. Look at every sheet yourself.
- Then a critic: one fresh sub-agent (task tool, general-purpose, model claude-sonnet-5.6, reasoning max, long_context) that reviews the
  sheets, episode.json, scenes.js and FACTS.md (re-fetching sources) for factual errors, Hindi/Hinglish mistakes, unclear visuals,
  UI-zone problems and anything undignified. Fix every real finding, rebuild, look again.

## 8. Upload (`publish.json`, then one command)
`publish.json` (see episode 02; no "schedule" field, the slot comes from the factory):
- `title`: Hinglish first, hero's name early, a curiosity hook, one Hindi word or name in Devanagari, ends `#Shorts`; 100 characters max.
- `description`: first two lines carry the main search phrases (Hinglish, Hindi, English); then the story in short, the question,
  "Sources:" with links, "AI आवाज़: ..." note (with an Audio Library track say "Animation isi video ke liye bana original kaam
  hai. Music: YouTube Audio Library."; publish.py refuses "original music" then), "Globe imagery: NASA Blue Marble." only if the
  globe is used, 3 hashtags including #Shorts.
- `tags`: 12-18 Hindi and English search phrases. `"thumbnail": false` (channel not verified). `"playlist": "भारत के असली हीरो"`.
Then: `xvfb-run -a .venv/bin/python kit/publish.py <id>`
It takes the robot lock, switches to @legacystoria and confirms the channel ID, claims the slot (soldiers only take 12:00 slots:
18:00 and 21:00 belong to the story series, factory/STORIES-BRIEF.md), uploads SCHEDULED, reads it back in Studio
(Scheduled date and time, title, AI use Yes, not for kids), adds the Hindi subtitles, runs `supervisor.py done`, switches back to Tool Man and
confirms it (also on errors). Exit codes: 0 done; 3 the owner is needed (NEEDS-OWNER written: stop); 4 upload limit (wait
for the printed time, then run again); other = fix and run again.
- It never uploads twice: it first looks for the same title, and finishes a leftover draft instead of making a second one.
  After "unconfirmed" or any error after upload, run it again or with `--check` (read only); never upload by hand.
- The playlists exist (created 23 Dec): if a warning says the playlist was not set, add the video to it in Studio.
- If the result says captions FAILED, the Short is still scheduled: wait ~10 minutes and run `--captions`.
- Studio can be slow or show "Something went wrong": the script reloads and, if it still fails, stops without uploading;
  just run it again. Screenshots of a failure are in work/studio/<id>-*/.
- **Replacing an uploaded video** (e.g. a calmer rebuild; never delete): keep a copy of the old sources and outputs
  (`work/<id>/v1/`), give publish.json a new title, rebuild, then
  `xvfb-run -a .venv/bin/python kit/publish.py <id> --replace <old video id> [--deadline "YYYY-MM-DD HH:MM"]`.
  It uploads into the same slot, reads the new one back (retrying for a few minutes), sets the old one Private and records the
  new URL. If the new one is not verified by the deadline (default 10 minutes before the slot), the new one is set Private and
  the old one goes out. Run the same command again to retry: it re-schedules that private copy instead of uploading again.

## 9. Finish
- Add 3-6 lines to `factory/LEARNINGS.md` (what worked, what broke, what the stats say).
- Final `factory/runs/<id>/STATUS.md`: video link, slot, sources, anything the owner should check.
- If the episode cannot be finished (no trustworthy facts, a broken step you cannot fix):
  `python3 factory/supervisor.py fail <id> "<why>"` and end. Do not ship something weak or unverified.

## 10. Story series (betaal, birbal, tenali)
The owner (23 Dec) added three story series: Vikram Betaal at 21:00, Akbar Birbal and Tenali Rama at 18:00 (soldiers
12:00). Your series guide is `factory/SERIES-<series>.md` (look, voice, shape, sources, tales): read it and the series'
episode 01 first. What differs from the soldier style:
- Shape (stories addendum 1): 60-110 s, 2.1-2.6 words/s (performed, with real pauses), a cut every 3-4 s, a payoff
  about every 12 s, the question with a silent countdown, one clean answer, a hand-off to the next tale. Audience teens
  and adults.
- Build with `.venv/bin/python kit/stories/story_build.py <id>` (performed voices, renderer, Indian score, effects and
  limits); never kit/build.py. Art in your scenes.js on top of kit/render/stories/ (do not change existing functions).
- Sources must be public domain (link in FACTS.md and the description); say "lok-katha" for folk tales. Your own
  retelling and art; never a modern book, TV show dialogue or character designs.
- Opening (23 Dec audit): the first line names the strange thing of this riddle in 8 words or fewer, not "aaj ki paheli".
  The loop chain and hook check of section 3b apply to stories too; your look stays as it is.
- Then sheets, critic, publish.json (`"playlist"` = "Vikram Betaal", "Akbar Birbal" or "Tenali Rama"), publish.py and
  `supervisor.py done` as in sections 7-9. Soldier episodes and kit/build.py stay unchanged.
- "Related video" (link to the previous episode) needs YouTube's one-time verification (checked 23 Dec): skip it until
  the owner has verified, never click Verify.
- Owner 23 Dec 21:07: narration, music balance and captions are being rebuilt (voice-lab/VOICE-BRIEF.md). Until
  factory/VOICE-READY exists, do not upload; then rebuild with the new engine and upload. Never miss a slot: if
  VOICE-READY is still missing 3 h before it, upload the current version. While waiting, update runs/<id>/STATUS.md at
  least every 45 min.
