# Katha series: mythology Shorts with the felt-puppet engine (mytho, 31 Dec)

For the Legacy factory. Read with `factory/RUNBOOK.md` ("Story series" 10, loop and hook gate 3b, critic 7, upload 8, finish 9)
and `factory/PLAN.md` (day A 18:00). Sample story, ready to copy: `stories/katha-sample.{json,js}` (the Yaksha's
questions, about 70 s; its pictures are checked, its voice has not been recorded yet).

## Shape: one standalone surprising story, 60-110 s (story Shorts stay in this range until the 8 Jan verdict)
- 150-270 Hindi words, 2.4-2.8 words/s, 12-20 lines, a new picture every 3-4 s, a payoff about every 12 s.
- 0-3 s: the most surprising true thing, with someone at risk, in one picture ("चार महाबली भाई... बेजान पड़े थे!").
- **Frame 0 shows that moment** (the twist itself, not the lead-up): bright, eyes open, action under way, a 2-4 word
  hook in large Devanagari at the top (Short 3: "मौत झुक गई?!" over Yama bowing). No flash or dip in the first 3 s.
- Loops: stakes, question, head fake, re-hook, each answered. A head fake only where the source really surprises.
  Write `loops.txt` and pass `loopcheck.py` (RUNBOOK 3b) before the voice. Dialogue, never a list; end on a twist.
- **No spoken sign-off.** The last spoken line ends the story; 3 s of silent end card shows the closing question and
  "कमेंट में लिखिए". Put the same question in the description.
- Title (research, growth A5; `~/growth/SEO.md`, Legacy, from 2 Jan): the surprising hook before the first `|` in
  **Hinglish** (Latin letters), never English; after the `|` the name people type ("Mahabharat Katha", "Ramayan
  Katha", "<hero> ki Kahani"); no series number. Description line 1: those words, then the hook in one English
  sentence; line 2: the same in Devanagari. Name three searches the video should win and put them in the title and
  those two lines; at most 15 tags, only spellings people type.
- Standalone only (standalone facts 381K median views vs 111K for numbered serials, research/AUDIENCE.md 2).

## Quality gate (owner, 1 Jan: `~/story/QUALITY.md`; it wins over older rules about saving credits)
- **Script, before the voice:** a fresh sub-agent critic (claude-sonnet-5.6, max effort) with the prompt in
  `~/story/PLAYBOOK.md` section 5, the timed script and stills of the first 14 s. Fix every FAIL it names.
- **Finished video:** `~/audit/video_qa.sh <video> <captions.srt> <meta.json> hi` on the exact file that will be
  uploaded (for the factory: `work/katha-NN/final.mp4` after export). Read `qa/verdict.md`, aim for 8/10 or more for
  hook, picture, consistency, captions and tension, fix the weakest points (up to 3 rounds) and run it again: the
  uploader refuses a video without a verdict newer than it.
- **Never ship:** a wrong or garbled word, voice buried under music, drums, small captions or captions over faces, a
  first second where nothing happens, smeared or broken frames, stepped movement. Sound -14 to -15 LUFS, true peak
  -1 dBTP or lower, voice 18 dB or more over music. Log the scores with the build.
- Before trusting a verdict, check `qa/heard.txt` has the whole script: earlyoom can kill the transcriber (the critic
  then judges an empty transcript), and long files lose sentences. Missing parts: transcribe those ~20 s spans alone.
- **Smooth movement** (rule 7, owner 1 Jan: a 3-10 fps look reads as fake): people, animals, objects and the camera
  move on every frame at 30 fps. Write every movement as a continuous function of `s.t` (`seg`, `ease`, `lerp`,
  `sin`), never `Math.floor(s.t * N)` or a pose that holds and then jumps; if a movement can't be smooth, cut instead.
  The engine already renders every frame (grain and lightning included). `video_qa.sh` checks it and attaches strips;
  check single chunks early with `$P ~/audit/smooth_check.py work/<id>/seg/00.mp4 work/<id>/smooth`.
- What made Ep 3 fail the critic, so avoid it: a hook whose second line answers the first; a hinted promise never paid;
  lists (three examples at most); 7+ s with no new question; a spoken teaser at the end (put it on a silent card); a
  first frame with no visible action (draw the bow, show the person it is aimed at).
- What failed Short 3 (1 Jan, hook 3/10, captions 5/10): a dim first frame with closed eyes and no text; white flash
  transitions (a sampled frame looks broken); captions jumping between shots or over a face (keep one `capY` and move
  the characters instead); a child monkey puppet reused for a "child" stage (it read as Hanuman); a locked reward
  opening before the line that opens it; props that don't read (an "earth" that looked like a plate, plump "starving"
  cows); a shot unchanged for 10 s (light up the part being named, move something). Round 2 added: a bow needs pressed
  palms (`over`: a namaste sprite, as in `stories/s3.js`), not crossed open hands; Indian cows need horns, a hump and a
  bell to read as cows; lock labels and ribbon sub-labels must be phone-readable; a long explanatory stretch before the
  payoff was cut (a lecture loses viewers). Round 3 added: bow with closed eyes, head down and upright palms above the
  chest (crossed forearms read as folded arms); animals apart, short horns, standing on the ground; keep fire and key
  props above the caption band (y < 1390 in a Short); keep giver and receiver on screen while gifts are offered;
  never age or swap a character without a cue; split caption fragments ("hi rakhiye!") with `/` in `hg`. Rounds 4-5:
  keep the pranaam hands at chest height with a dark outline (at chin height they hide the mouth and read as a giggle);
  a refusing character frowns and holds a palm out, never a wave. Round 6 added: never show a person (least of all a
  child) burning or dissolving; for "the body dies, the self stays", break a clay pot around a flame that stays lit.
- What the script critics caught on Ep 3: two explanatory lines in a row (cut one); a promise made in the hook but
  never made concrete (name the place or person); a backstory right after a cliffhanger; a hesitation promised but
  never shown; scene-setting between the hook and the words it promised (cut straight to them); procession or
  description filler and any list of more than three.
- What the video critic caught on Ep 3: a bow must be held at the grip and visibly drawn on frame 0 (place it from
  `cast(n).grips`, not a guessed point); the threat in the hook must be bigger than the hero and move; anger needs a red
  face and straight V brows (`face.angry`), fear needs shaking and raised hands; no rare symbol glyphs or loose letters
  as icons (draw shapes or whole words); show on screen what the voice says now, not the previous story's image; clip a
  bowstring around the head (it must not cross the face); cream arrow feathers (red ones at the chin read as a tongue);
  draw petals and particles behind text cards (on top they look like extra matras); iconography counts (Brahma has
  four faces: `cast('brahma').head()` twice, behind the body).

## Honesty and respect
- Public-domain source (K. M. Ganguli's Mahabharata, Wilson's Vishnu Purana, old Upanishad translations), named in the
  description; folk or later versions say "लोककथा" on screen **and** in the voice. Never invent a scripture quote; say
  the dialogue is retold. Never copy anyone's script, footage or thumbnail.
- Deities respectful, no gore, no mockery of any caste, community, religion or disability. AI-voice note, not made for
  kids. Keep clear of the epics channel's Ramayan episodes.

## Set up once
```
mkdir -p ~/legacystoria-run/felt/stories
cp -r ~/mytho/engine ~/mytho/sfx ~/legacystoria-run/felt/
cp ~/mytho/stories/katha-sample.json ~/mytho/stories/katha-sample.js ~/legacystoria-run/felt/stories/
```
Work only in `felt/` (the engine finds everything relative to its folder; it also reads the Legacy models and
`~/narrator/kit/summary.py`, read only). Do not edit engine files; report problems in your STATUS.md.
`P=~/legacystoria-run/.venv/bin/python`, run from `felt/`. Ids are `katha-NN` (never start an id with `s`).

## Build one Katha
1. **Facts and script:** `FACTS.md` (source passages), `loops.txt`, hook check, then the script critic (PLAYBOOK 5).
2. **`stories/katha-NN.json`** (copy the sample):
   - `lines`: `id`, `v` (voice), `who` (the character's cast name, for lip sync; omit for the narrator), `mood`
     (narrator), `hi` (spoken Hindi = subtitles), `say` (only to respell a word for the voice), `hg` (one Hinglish word
     per `hi` word; `*yellow*`; `/` where a caption may break), `gap` after the line (0.3 inside a thought, 0.45
     between beats, 0.6-0.8 around a reveal), `max_gap` (longest pause inside the line, about 0.35-0.45), `pause`
     (`{"की,": 0.7}`: a beat after that word, at its punctuation, for a reveal or a sound effect).
   - `voices`: narrator `h9062` with the sample's moods and EQ (the owner's choice); characters pick other references
     (`ml7521` deep elder, `pa3629` stern, `s5739` man, `s8938` young man, `bn7` king, `m20` youth, `f34` child,
     `as10019` bright). All are IIT Madras Indic TTS or IISc SYSPIN (CC BY 4.0): keep that credit line in `meta`.
   - `music`: `[line id, mood]` pairs (danger, mystery, wonder, warm, sorrow, divine, journey, playful, rising, epic,
     silence, outro). Keep `"drums": false` (owner: no drum beats).
   - `sfx`: `[anchor, name, level dB (-10 to -14 works), max seconds]`; anchors `a3`, `a3$` (line end),
     `a3:शब्द-0.2`. Effects only play between words: one with no pause within about a second is dropped (ambience
     such as rumble, waves or heartbeat needs 0.6 s), so give key actions a `pause` and check `no_room` in
     `work/katha-NN/mix.json`. Names are in `engine/audio.py` (LIBRARY, SYNTH).
   - `meta` (title, description, tags), `tail` 3.2 (the end card), `capY` 1440, `capSize` 84, `liveBox` true (boxed
     current word).
3. **`stories/katha-NN.js`** (the pictures): `STORY({scenes, ribbons})`; a scene is `add(id, start, draw, {cam, in})`,
   starting at `L(line)` or `W(line, word)`. Tools: `actor(g, cast(name), t, {x, y, scale, face, handL, ...})`
   (x, y = feet), `layer(g, s.cam, depth, fn)` for parallax, `seg/ease/back` for timing; sets in `engine/web/sets.js`
   (sky, hills, ground, trees, huts, pillars, throne, gate, water, fire, medallions), effects in `fx.js`, animals and
   chariot in `animals.js`, characters in `cast.js` (add new ones in your story file, as the sample does). Captions sit
   at y 1340-1560: keep faces above y 1320, and put no words of your own in that band; name ribbons on top. A bow is
   `lean` (radians, from the waist), not `rot` (which tips the whole puppet).
4. **Look before any voice** (no models, a few minutes):
   ```
   $P engine/check_cues.py katha-NN && $P engine/fake_timeline.py katha-NN
   $P engine/render.py katha-NN work/katha-NN/timeline-fake.json --scenes 0.7 --out work/katha-NN/sheet.jpg
   ```
   Look at the sheet: faces clear of captions, nothing floating or cut, every scene different.
5. **Voice** (30-60 min plus queueing). The lead's rule (1 Jan): one model job per `~/.voice.lock` turn, and never
   wait for memory while holding it. `engine/voice.sh` does that (it checks memory before locking and gives the lock back
   if memory ran out), so never wrap a multi-step script in it or in `flock`.
   `engine/narrate3.sh katha-NN` (takes, word checks, retakes, picks, voice track; each step takes the lock itself).
   It must end with `lines with a wrong word as voiced: none` (`work/katha-NN/heard.log`). Reword a line that keeps
   slipping and run it again (finished takes are reused).
6. **Render, mix, package:** `$P engine/finish.py katha-NN --parts 2` -> `shorts/katha-NN/` (about 6-10 min). For
   cheap picture fixes after the QA, render in 20 s chunks instead: `$P engine/segments.py katha-NN`, then
   `$P engine/finish.py katha-NN --skip-video`; a fix that leaves the timing alone re-renders only its chunks
   (`segments.py katha-NN --only 0,3`).
7. **QA:** `$P engine/qa.py shorts/katha-NN/final.mp4 work/katha-NN/qa.jpg` (view it), `work/katha-NN/mix.json`
   (music 18 dB or more under the voice), optional `~/earshot/ears timeline`.
8. **Hand over:** `$P engine/export_factory.py katha-NN --factory ~/legacystoria-run` writes `episodes/katha-NN/`
   (episode.json, publish.json, playlist "Katha") and `work/katha-NN/` (final.mp4, captions.hi.srt, vo.json and a
   `check.json` measured from the build: words, pauses inside phrases, music and effect levels, loudness, length
   60-110 s, frozen frames, sign-off, title and credit). It must print `check ok`.
9. **Quality gate and upload:** run the QA of the section above on `work/katha-NN/final.mp4`, then RUNBOOK 7-9 and
   `publish.py katha-NN`. The lead adds the katha series to `slots.json`, `supervisor.py` and the queue, and creates the
   "Katha" playlist on the first upload.

## Words this voice slips on (reword, do not keep retaking)
- झ→ज, छ→च, घ→ग or ख (घोड़े at a line end → "खोड़े"), ढ़→ड़, ड→द, त into क (भारत की → "भारक").
- A final थ or ध (रथ → "रत", बेसुध → "बेसुद"; follow it with a vowel word or "जैसा"), ब्राह्मण, तुम्हारे→"तुमारे".
- A final य drops (अगस्त्य → "अगस्ते"): respell in `say` only (अगस्तिय, पुलस्तिय). ताड़का is said right as "ताड़ का".
- Also garbled (Ep 3): राक्षसी, लौट→"लोट" (use वापस), अक्षौहिणी, बिसात, शोभा, स्नान→"सनान", सुबह→"सुबै", वध→"वद",
  बाघ→"बाग", सूअर→"सूर", श्रेष्ठ (use महान), यज्ञ→"यग्ग" (use हवन), बाधा→"बादा", अपवित्र, साहस (use हिम्मत),
  टिकते, सुख, रूप at a line end, शांत→"शान्थ", साधु→"सादु", कुलगुरु (use गुरु), इक्ष्वाकु, आऊँगा→"हाऊंगा",
  वृत्रासुर (say "एक भयानक असुर" and put the name on a ribbon).
- Respell in `say` only: अश्विनी → अश्वनी; वृ, कृ etc. are heard as रि and count as right.
- Fine as heard: ज्ञ/ग्य, गायें/गाएं, जाग्रत → "जागरत", ष/श.

## Story ideas (check the source before writing)
| Hook idea | Source | The surprise |
|---|---|---|
| Four mighty brothers lay lifeless by a lake (sample) | Mahabharata, Vana Parva | Yudhishthir picks Nakul, not Bhim or Arjun |
| One boon that trapped Death | Vana Parva (Savitri) | "a hundred sons" needs her husband alive |
| A king climbed onto the scale himself | Vana Parva (Usinara/Shibi) | the dove grows heavier than all his flesh |
| He was born wearing armour, and cut it off | Vana Parva (Karna) | gives it to Indra knowing who he is |
| The archer who gave his thumb | Adi Parva (Ekalavya) | the teacher who never taught him |
| A five-year-old who became the pole star | Vishnu Purana 1, Bhagavata 4 | insulted, not comforted, then fixed forever |
| An elephant king calls for help from under water | Bhagavata 8 (Gajendra) | only after strength fails |
| A boy with a bent body silenced the court | Vana Parva (Ashtavakra) | he brings back his drowned father |
Also `~/research/TOPICS.md` once research writes it.
