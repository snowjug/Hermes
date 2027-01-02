# Night horror Shorts: series guide for factory builders

Owner: horror at night on @legacystoria, 22:00 IST, playlist **डरावनी कहानियाँ | Horror Stories**. From 5 Jan it airs
every 3rd night (factory PLAN.md, Day A). Build 3 days ahead. **You never upload.** You finish with a `publish/`
folder that has `final.mp4`, `captions.srt`, `meta.json`, `qa/verdict.md` and `READY`; the factory uploads it.

The owner's quality gate `~/story/QUALITY.md` applies (it wins over older rules). The uploader refuses a `final.mp4`
without a newer `qa/verdict.md` (`~/audit/video_qa.sh`) and expects -14 to -15 LUFS, true peak -1 dBTP or lower.

The first film, "कल आना" (`~/horror/v7/`, published from `~/horror/publish/`), is the quality bar. Watch
`~/horror/publish/final.mp4` before your first episode. Owner ratings: the ending 9/10; he rejected paper-cut
movement, forced sound effects (drums, drones, stings), AI-sounding narration and choppy speech. An independent
review of the first cut (v6) found: nothing moving and no text in the first seconds, small low captions, one bed angle
for 20 s, a door that did not match between cameras, a figure too dark to read and a black tail. Do not repeat these.

## 0. The machine (read first)

- One horror build at a time. Run heavy steps only through `~/horror/kit/film.sh` (or `kit/run.sh GB cmd`): it waits
  for memory, runs niced and first in line for `earlyoom`, and retries. Never start a model or a render bare.
- Voice (TTS) jobs hold `~/.voice.lock`, speech recognition `~/.listen.lock` (`kit/voice.py` takes both itself). The
  queues can be hours behind other series: start the voice step first and do images meanwhile.
- `df -h /` before you start. The floor is 12 GB free; if less than 3 GB is free, stop and write it in your STATUS.
- Work only in your episode folder (any folder you own, e.g. `~/horror/series/07-tasveer/`). Read `~/horror/kit/`,
  never edit it for one episode: copy a script into your folder if you must change it.

## 1. Story rules

- **Original, or a public-domain folk legend** told in your own words (ideas in §9). Never copy anyone's story,
  script, video, audio or thumbnail.
- **Clearly fiction.** Never "real footage", "true story", "सच्ची घटना". No real people, no real incidents, no real
  place presented as haunted.
- No gore or blood, nothing sexual, no children in danger, no self-harm. Fear comes from what you almost see and hear.
- The strongest fear is a **familiar voice or face that is wrong** (a mother calling while she is not home).
- **The twist in the first second**: the viewer hears or sees the wrong thing at once (the voice that cannot be there,
  the face that is not right), and the next line says why it is wrong ("माँ तो अंदर सो रही है..."). Frame 1 is a
  picture, never black or a fade: the feed shows it while the viewer swipes in. The voice starts within 0.4 s with its
  big caption already on screen, and something moves in the picture (a latch rattling, a door pushed, a hand).
- Then, 45-59 s in all (a Short over a minute is blocked worldwide if it gets any Content ID claim): one simple rule, the rule broken, three rising beats that each show
  something new, a jumpscare, one quiet aftershock, end. No spoken sign-off: put the closing question in the
  description (and, if you like, as a last on-screen card). **No black tail**: end on her (the camera creeping in
  on her face) with the closing line captioned; if it echoes the opening line, the Short loops.
- **Change something every 2-3 s.** No single camera angle for more than about 8 s without a punch-in (`view`, §3).
  The same place must look the same from every camera (attach the first plate to the other angle), and she must look
  like the same woman everywhere; a figure in the dark must still be readable on a phone.
- **It must read on mute**: tint her lines, and label a voice on a phone ("माँ • पापा के फ़ोन से"). A story beat the
  pictures alone don't carry needs a voiced, captioned line: the gate reads an on-screen-only sentence as a missing
  voice. A short "काल्पनिक" tag stays top right for the whole film (the kit does it).
- **Continuity between cameras**: a door opened on CCTV is still open in the next shot; what one camera shows, the next
  one agrees with.
- Few words: 6-10 spoken lines, under 90 words. The narrator speaks at most twice. Silence is part of the script.

## 2. Make an episode

```
E=~/horror/series/07-tasveer; mkdir -p $E/raw
cp ~/horror/kit/example/story.json $E/        # then write your own story.json over it
~/horror/kit/film.sh $E voice                 # first, in the background (it can wait hours for the voice lock);
#                                             # when it finishes, read voice/report.json
# ... meanwhile make the images into $E/raw/ (§4), then:
~/horror/kit/film.sh $E stills                # look at check/stills.jpg
~/horror/kit/film.sh $E render audio          # picture work/video.mp4, sound work/mix.wav
~/horror/kit/film.sh $E publish check         # checks; look at check/contact.jpg and check/moves.jpg
~/horror/kit/film.sh $E qa                    # the owner's gate: publish/qa/verdict.md (fix, up to 3 rounds, §7)
~/horror/kit/film.sh $E --ready               # only when every check in §7 passes: writes publish/READY
```
`~/horror/venv/bin/python ~/horror/kit/render.py $E --frames 3.2 14.5` renders single frames to `check/` for a quick
look. `render.py $E --scenes door,jump` re-renders only those scenes. Every step can be run again.

## 3. story.json

See `kit/example/story.json` (a complete 21 s test film using existing images; do not publish it). Times are seconds
from the start of the film.

```
{"id": "07-tasveer",
 "meta": {"title": "Hinglish hook | हिंदी नाम 👻",        # hook before "|" in Latin letters, at most 100 characters
          "description": "Hinglish first line... 🎧\n\nहिंदी पंक्तियाँ, closing question.\n\nकहानी: ...",
          "tags": ["horror story", "hindi horror story", "डरावनी कहानी", ...]},   # total under 500 characters
 "voices": {...},        # §5
 "lines": [...],         # §5: every spoken line, when it starts and where it is heard
 "stills": {...},        # §4
 "scenes": [...],        # in order; each ends at "end", the next starts there; the last "end" is the film length
 "sounds": [...],        # §6
 "cards": [[from, to, "उस रात माँ घर पर नहीं थी।", 960, 64]]}    # on-screen text: from, to, text, y, size
```
The fiction notice, licence credits and hashtags are added to the description by `kit/publish.py`; do not write your
own credits. Captions come from the spoken lines, timed from the built voice, large (size 82) at y=1230 (60-68 % down,
clear of the Shorts buttons and title), and "काल्पनिक कहानी" is on screen for the first 2.3 s. Set `"caption_y"` on a
line if a face, hands or a key prop sit there (never cover a face; under a close face use 1420), `"caption": false` to
hide one. Look at `check/contact.jpg`: a caption must not sit on anything the viewer needs to see.

**Scenes** (`look`, plus `frames`: `[[time, "still"], ...]` = which image is on screen from when):

| look | what it is | extra fields |
|---|---|---|
| `cctv` | grey security camera look (smooth motion, see the movement rule), date, clock, REC; the camera never moves | `camera` "CAM 01", `room` "रसोई", `clock` "03:00:00", `view` [zoom, x, y], `static` [t] (one frame of snow), `light` [cx, cy, rx, ry, floor, gain] |
| `phone` | his own handheld camera, colour | `push` [[t, zoom, x, y], ...], `handheld` px, `torch` [cx, cy, radius, floor], `screen` {quad: 4 corners of the phone in the still, name, state, time, from, to} draws a call on the phone |
| `flash` | the phone camera taking flash photos in the dark | `shots` [t, ...] (each shows the frame of its time for 0.9 s), `zooms` [per shot], `center` [x, y] |
| `selfie` | front camera recording, timer | `record_from` t (black before), `push`, `tremble_from` t |
| `ring` | a full-screen incoming call | `name` "पापा", `time` "03:06" |
| `jump` | the jumpscare: a fast push into her face with shake, under 1 s | `center` [x, y] |
| `still` | a plain picture, slow push | `push`, `handheld` |
| `black` | nothing | |

Every scene also takes `glitch` [t] and `eyes` [{"from", "to", "at": [[x, y], ...], "strength": 60}]: a glint where
her pupils are (1080x1920 pixels of the still).


## 4. Images (image_generation): 20-30 per film

1. **Her reference first** (1024x1536): one full picture of the ghost (face, hair, sari). Every image with her in it
   gets this reference attached, plus "the same woman as the reference". The first film's is
   `~/horror/v4/raw/her_ref.png`: reuse her or make a new one per story. Same for him: one reference of face and
   clothes, attached every time.
2. **Empty plates:** each room from its camera, without people ("grainy black-and-white night-vision security camera
   view of a small Indian village bedroom, empty bed... high corner, 9:16 framing inside a 2:3 picture").
3. **Edits of the plate** for everything that happens: attach the plate (and reference) and ask to change only that
   ("Edit the FIRST image: add the man, barefoot, one step inside the door, mid-stride, lit by the room light, with a
   contact shadow. Keep everything else exactly the same: framing, walls, objects, tone."). Never "paste" or "cut out".
4. Keep the action inside the middle 864 px (x 80-944): the sides are cropped. Keep faces above y=1100 of 1536 so
   captions sit below them. A hand or phone close to the camera: use that whole image (no `base`); composited, it
   looks stuck on.
5. Save every image as `raw/<name>.png` (copy from the image_generation output path), then list it in `stills`:

```
"stills": {"door_empty": {"gray": true},
           "door_w1": {"base": "door_empty", "boxes": [[144, 600, 640, 1504]], "soft": 12, "gray": true},
           "look":    {"base": "gap", "boxes": [[430, 470, 720, 680]], "gray": true}}
```
`boxes` are raw 1024x1536 pixels around what changed. With `base`, only the change is taken from the edit, aligned and
exposure-matched, so the room never shimmers. `soft` takes the whole box with soft edges (walking poses); without it a
tight change mask is used (faces, hands, small things). `gray` for CCTV.

Words like "horror film still, fiction" help; no blood, wounds or real people. Check `check/stills.jpg`: same face
everywhere, no doubled objects, no extra fingers, no pasted edges. Redo what fails.

## 5. Voice (Chatterbox Multilingual V3 Hindi only; never ElevenLabs, never anyone's real voice)

| role | ref | licence | settings |
|---|---|---|---|
| narrator (male) | `h9062` | IIT Madras Indic TTS, CC BY 4.0 | exaggeration 0.5, cfg 0.3, EQ 350 Hz -1.5, 2.5 kHz +3.5, 5.5 kHz +1.5 |
| her, mother, woman | `sf823` | IISc SYSPIN, CC BY 4.0 | exaggeration 0.55, cfg 0.35, highshelf 2.5 kHz +2.5, 5.5 kHz +1 |
| other men / women | `h9052`, `mr7511` / `f48` | IIT Madras, CC BY 4.0 | as the narrator / as her |

Refs are in the Legacy kit (`models/voice/chatterbox-hi/refs`, its `voices.json` says whose they are); the kit reads
them read-only. Only clips whose licence is listed there. Voices and lines, in story.json:

```
"voices": {"narrator": {"ref": "h9062", "exaggeration": 0.5, "cfg": 0.3, "temperature": 0.8, "hz": [80, 170], "eq": [...]},
           "her": {"ref": "sf823", "exaggeration": 0.55, "cfg": 0.35, "temperature": 0.8, "hz": [150, 320], "eq": [...]}},
"lines": [{"id": "door", "voice": "her", "say": "बेटा... दरवाज़ा खोलो।", "at": 4.6, "place": "door", "seeds": 4},
          {"id": "ear", "voice": "her", "say": "तुमने... दरवाज़ा खोल दिया।", "at": 30.0, "place": "ear_right",
           "whisper": 0.1, "pairs": [["खोल", "कोल"]],
           "phrases": [["तुमने...", 0.2], ["दरवाज़ा खोल दिया।", 1.4]]}]
```
- `place`: `room` (narrator), `door` (through a closed door), `outside`, `phone`, `ear_left`, `ear_right` (in one ear:
  headphones), `behind`, `near` (with `az` -90..90).
- `phrases` (optional): each phrase's text and onset (seconds from `at`), for exact timing; `max_end` if it must end
  by a moment. `"..."` makes a real pause. Keep phrases whole: never gaps between words inside a phrase.
- `whisper` 0.1-0.15 turns the take into a true whisper (consonants kept); a list `[0.12, 0.25, 0.4]` tries them in
  turn (more of the voice kept) until the words are understood. `pairs` checks an easily confused sound. If a word
  smears only after processing, `"eqs": [[], ["equalizer=f=2200:t=q:w=1:g=-3"]]` also tries other EQ chains.
- `voice.py` records several takes, transcribes the processed audio and keeps the first that is word-perfect, adds
  takes for lines that have none, and reports in `voice/report.json`. Every line must end with `wer 0.0`.
- **A line that keeps coming out wrong** (short questions and 2-4 word lines often do): give other ways to say it in
  `"texts"`, e.g. `["किससे बात कर रहे हो, बेटा?", "अरे, किससे बात कर रहे हो, बेटा?"]` (a lead or tail around the exact
  words is recorded and cut off again), and `"temps": [0.8, 0.6]`. If it still slips, reword it. Changed lines
  get new takes; unchanged ones are kept. Known slips of these voices: झपट, घमंड, छ→च, घ→ग, ो→ू, तभी, a final थ
  (see `~/narrator/RECIPE.md`).

## 6. Sound (in-scene only)

Every sound must come from something in the room or a believable source off screen. **No music, drums, drones, booms,
stings or whooshes.** Recorded CC0 sounds, placed with direction (`az`, -90 left to +90 right, beyond 90 behind) and
room (`gate`, `kitchen`, `passage`, `bedroom`, `outside`, `well`). Fewer sounds, more quiet: fear is what you almost
hear. Silence 0.3-0.5 s before each hit (`{"cue": "silence", "from": t0, "to": t1}`).

Cues (`kit/sounds.py`): `knock` `latch` `bolt` `door_creak` `wood_creak` `nail_scratch` `nail_grip` `step` `wet_step`
`drop` `bed_creak` `cloth` `cloth_slide` `vessel` `neck_crack` `her_breath` `his_sigh` `his_gasp` `shutter` `buzz`
`connect` `scream` (her voice, for the one jumpscare: two takes at `rate` 0.86 and 1.18, `lufs` -9 and -11);
ambiences with `from`/`to`: `room_tone` (always, under every indoor scene), `crickets`, `breath_scared`; the phones'
own: `ringtone` (`far`: true when it rings in another room), `incoming_tone`, `ringback`, `line_hiss`.
More CC0 effects: `python3 ~/horror/kit/fetch_sfx.py search dog` then `get <path>`, used as `{"file": ..., "at": t}`.
Never Instagram-restricted or YouTube Audio Library sounds (the factory also posts these to Instagram).

Levels are set per sound in LUFS (the kit's defaults are tuned); the kit then gains the whole mix to -14.5 LUFS
integrated through a true-peak limiter at -2 dBFS, so the quiet stays far under the voices and the scare. Keep words
clear: the kit filters door and phone voices only lightly (v6's heavy "through the door" filter was heard as खुलू),
and no latch, knock or creak may sound over a word (a clank's tail did the same in v7's first cut).

## 7. Checks before READY

1. `voice/report.json`: every line word-perfect. `film.sh` again after any change.
2. `publish` passes: 1080x1920, at most 180 s (keep 45-59 s), -15 to -14 LUFS, true peak, a first frame that is not
   black, title and description rules (Hinglish hook and first line, AI and काल्पनिक notice, credits), SRT inside
   the film. Watch the first second with sound off and on: is the twist there?
3. Look at `check/contact.jpg` and `check/moves.jpg` yourself, then ask a fresh critic
   (`~/horror/venv/bin/python ~/horror/kit/check.py $E --critic`): no cut-out look, no face that changes, no gore.
   Fix what it names; do not let it change a jumpscare that works.
4. Optional: `~/legacystoria-run/.venv/bin/python ~/horror/kit/check.py $E --listen` (is each line still heard in the
   finished mix?).
5. **The gate** (`~/story/QUALITY.md`): `film.sh $E qa` (`~/audit/video_qa.sh` on `publish/final.mp4`), read
   `publish/qa/verdict.md` and `heard.txt`. Aim for 8/10 on hook, picture, consistency, captions and tension; fix the
   weakest points and run it again, up to 3 rounds. Never ship a wrong or garbled word (check the dry take when
   `heard.txt` differs), captions over faces or too small, a first second where nothing happens, or broken frames.
6. Then `film.sh $E --ready`: it keeps the judged file and writes READY only if the verdict is newer than it. Any
   re-render after `qa` needs a new `qa`. After the upload, delete `$E/work/` to save disk (keep raw/, stills/, voice/).

## 8. Images and time per film

Measured on this VM (31 Dec, other builds running). Plan **20-30 images** and **2-3 hours of work plus the voice queue**.
"कल आना" took about 100 image_generation calls over three versions (60 in v4, 40 in v5, 3 in v6).

| step | time |
|---|---|
| story.json and image prompts | 30-45 min |
| 20-30 image_generation calls, about 1 in 4 redone | 30-45 min |
| `stills` | 1 min |
| `voice`: 6-10 lines, 4-6 takes each, about 1 min a take plus the speech checks | 30-45 min holding the lock, **after a queue that was 1-5 hours** |
| `render` | about 15 min per minute of film |
| `audio`, `publish`, `check` (each critic sheet costs about 2 AI credits) | 5-10 min |
| `qa` (speech check, then a fresh critic, about 40 AI credits a round) | 15 min, **plus the listen queue** (1 h+ on busy days) |

Start the voice step as soon as story.json has its lines, and do the images while it waits.

## 9. Fourteen stories (original or folk legend; write your own words)

1. **तीसरी पुकार** (Bengali folk "Nishi daak"): रात में कोई अपना नाम लेकर बुलाए, तो तीसरी बार से पहले जवाब नहीं देते; उसने दूसरी पर दे दिया।
2. **उल्टे निशान** (folk churel): सुनसान बस-स्टॉप पर मिली औरत साथ चलती है, पर कीचड़ में पैरों के निशान उलटी तरफ़ जाते हैं।
3. **एक ज़्यादा**: आख़िरी बस में कंडक्टर हर स्टॉप पर गिनता है, और गिनती हमेशा एक ज़्यादा आती है; खिड़की में वो तुम्हारे बगल में बैठी है।
4. **परिवार की तस्वीर**: दीवार पर टँगी पुरानी फ़ोटो में हर रात एक चेहरा थोड़ा और पास आ जाता है, आज वो फ़्रेम के बाहर खड़ा है।
5. **दादी का वीडियो कॉल**: दादी वीडियो कॉल पर आशीर्वाद दे रही हैं, और उनके पीछे वाले पलंग पर दादी सो रही हैं।
6. **गैलरी**: सुबह फ़ोन में पाँच नई फ़ोटो हैं, सब में तुम सो रहे हो, और आख़िरी फ़ोटो कमरे के अंदर से ली गई है।
7. **देर से पलक**: आईने में तुम्हारी परछाईं आधा सेकंड देर से पलक झपकाती है, फिर एक रात वो झपकाती ही नहीं।
8. **पीपल वाली लिफ़्ट** (folk): पीपल के नीचे बाइक रोककर लिफ़्ट दी, रियर-व्यू मिरर में पिछली सीट ख़ाली है, पर बाइक भारी होती जा रही है।
9. **कमरा नंबर 9**: हॉस्टल में रूममेट बाहर से दरवाज़ा पीट रहा है, और वही रूममेट बगल के पलंग पर सो रहा है।
10. **कुएँ से आवाज़** (folk): रात को कुएँ से तुम्हारी अपनी आवाज़ पानी माँगती है, बाल्टी खींचो तो भारी, ऊपर आती है तो गीले बाल।
11. **फाटक वाला**: बंद रेलवे फाटक पर लालटेन वाला आदमी हाथ हिलाकर पार बुलाता है; टाइम-टेबल में उस वक़्त कोई ट्रेन नहीं, सिर्फ़ उसकी।
12. **तीन बजे की घोषणा**: घर का स्मार्ट स्पीकर 3 बजे कहता है "मेहमान अंदर आ गए हैं", और किसी ने कुछ पूछा ही नहीं था।
13. **रसोई की चूड़ियाँ**: रोज़ रात रसोई से चूड़ियों और बर्तनों की आवाज़; CCTV में कोई खाना परोस रहा है, दो थालियाँ, तुम्हारी और उसकी।
14. **पुराना नंबर**: साल भर पहले बंद हुआ नानी का नंबर कॉल करता है, और नानी पूछती हैं "बाहर कौन खड़ा है? खिड़की मत खोलना।"
