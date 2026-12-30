# Long-form episode pipeline

One Hindi mythology episode (8-12 min, 1920x1080, 30 fps) from a checked script to a scheduled video. Scripts live
in `episodes/<id>/episode.json`; working files in `work/<id>/` (not published).

## Steps
| # | Step | Command (from `~/epics`) | Output |
|---|---|---|---|
| 1 | Fetch the source texts, check every claim | `pipeline/fetch_sources.sh` | `src/` |
| 2 | Narration (Maya 2, casting, character voices, flow and Whisper checks) | `flock ~/.voice.lock bash pipeline/record.sh <id>` (records takes in parallel, checks them, then `voice.py`) | `vo.wav`, `vo.json` |
| 2b | Listen back to the shaped narration (or the mix) | `flock ~/.voice.lock python pipeline/asr_check.py <id> [wav]` | word error per line |
| 3 | Look at stills (also writes the real timeline) | `python pipeline/render.py <id> --sheet t1,t2,...` | `sheet.jpg`, `timeline.json` |
| 4 | Score, effects, mix | `python pipeline/audio.py <id>` | `mix.wav`, `mix_report.json` |
| 5 | Picture | `python pipeline/render.py <id> --video --workers 4` | `video.mp4` |
| 6 | Mux picture and mix | `ffmpeg -i video.mp4 -i mix.wav -c:v copy -c:a aac -b:a 320k -movflags +faststart final.mp4` | `final.mp4` |
| 7 | Subtitles, description and chapters | `python pipeline/subs.py <id>` and `python pipeline/meta.py <id>` | `captions.*.srt`, `publish.json` |
| 8 | Upload (private, scheduled) through the YouTube Data API, then playlist, subtitles and read-back; no end screen (the API has none) | `python pipeline/studio.py upload <id>`, `finish <id>`, `check <id>` | `upload.json` |
| 9 | Shorts (vertical crops of the same painting, word-lit captions) | `flock ~/.voice.lock python pipeline/shorts.py <id>`, then `studio.py shorts <id>` | `shorts/*.mp4` |

Every step that records or hears voice runs under the machine-wide lock, `flock ~/.voice.lock <command>` (retakes too;
wrap a script like `record.sh` as a whole, not its inner processes): overlapping voice jobs get earlyoom-killed.

Python is the narration/upload virtualenv of the Shorts factory (it has Playwright, Whisper, numpy, scipy).

## How it is built
- **Picture:** our own Canvas engine in headless Chrome (`pipeline/render/`), a Pahari miniature folio: red ruled
  frame, cartouche labels for kanda and sarga, profile figures, stylised trees, water, birds. Scenes read the word
  times from the narration, so actions land on the words. A director layer (`director.js`) cuts and moves the camera
  inside each scene, a living-world layer (`world.js`) adds leaves, birds and light shafts, set pieces
  (`setpieces_*.js`) stage the big moments, and chapter breaks turn a folio page (`transitions.js`). Figures blink,
  sway and lip-sync to the recorded voice.
- **Sound:** everything is synthesised (tanpura drone, bansuri, santoor, drums, effects), so the audio is free to use
  anywhere. The mix is -14 LUFS, true peak -1.5 dBTP, the score about 17 dB under the voice while it speaks, with its
  speech band carved away under the words. It swells only at the big moments. Effects are sparse: only for things the
  viewer sees happen.
- **Voices:** a deep storyteller and one voice per character (`casting.py` makes audition clips). Maya's voices have
  no age or pitch controls, so `voicefx.py` shapes each with Praat (pitch and formants, age tremor, grit, a room) and
  sets each line's level by its mood; recited verses can be chanted. Connected sentences with short pauses; a line
  that lost words or broke up is recorded again. Sanskrit verses get several takes, the one heard closest wins.
  `"no_shift": true` keeps voices unshifted (only warmth and room); `"takes_dir"` uses lines recorded elsewhere
  (one `<line id>.wav` each), with the same word timing and speech-to-text checks.
- **Version 3 layout** (`"version": 3`, `render/v3.js`): a cold open on the strangest image, the verse with its
  meaning, a loop to a later payoff, a title card instead of a spoken title, the next question at the end with the
  middle left free for the end screen. `"burn": true` adds word-lit Hinglish captions (`hinglish.json`, one Latin word
  per Hindi word) on a band below a slightly smaller painting, so they never cover a face.
- **Shorts** (`shorts.json`): a Short may join several stretches (`"segments"`, by line or word), with crops fixed to
  lines and words (`"shots"`), so a re-recorded narration keeps them in step. A stretch that starts inside a line is
  cut by ear: the frame nearest the quietest point between the words where Whisper no longer hears the skipped word
  (`CHECK` in the output means no frame passed). `shorts_preview.py <id>` shows the crops before the narration exists.
  Only Shorts with a `"slot"` are uploaded; Instagram mirrors each (claim, `work/<id>/shorts/`, caption from
  `shorts.json`), so keep that layout and the audio our own (YouTube Audio Library files are for YouTube only).
  Every Ramayan teaser ends on a closing card (`episodes/cta`: the narrator says where the full episode is, over the
  score; the card names our channel and playlist), since Shorts cannot link to it; its description must start with the
  episode link (`studio.py` refuses otherwise).
  Frame 0 shows a large face or the strangest moment, never a bare prop: `"open": {"draw", "crop"}` draws a picture
  of its own (e.g. `r3CoverDawn`) for the first stretch (or `"dur"` seconds), under the same headline and audio.
  The first spoken words are the question or the twist: stretches play in the order listed, so cold-open on those
  words (e.g. Ep 2: `[["kh3", 1], ["kh3", 5]]`, then the story, then the answer from the next word).
- **Episode 2 onwards** gets its own scene file (`render/r2.js`, `r3.js`, with new art in `r2_art.js`, `r3_art.js`): each scene is a list of
  shots anchored to lines and words, using the shared figures and backdrops; on-screen cards are Hinglish (hidden in
  Shorts, which have their own headline and captions). Its score and effects live in `cues_<id>.py` (`audio.py` picks
  it up by name), and its thumbnail is a drawing function (`render.py r3 --call thumbnailDawn`). Before the takes are
  final, `render.py <id> --sheet` draws every shot on estimated timings.

## Rules learned
- Open on the strangest moment; no background talk in the first 12 seconds.
- Viewers notice stillness and a flat narrator before anything else: a new shot every 4-8 s, nothing frozen for more
  than 1.5 s (`compare.py` measures it), and a narrator with range.
- The first 15 seconds need their own staging, not a rearranged version of a later scene. Carry that through the
  first 40 s: compare frame by frame with the last cut and restage whatever looks the same.
- A weak voice setting shows up in speech-to-text before anyone listens: run `asr_check.py` on the shaped narration.
  Praat's "Change gender" blurred consonants ("श्लोक" heard as "श्रोक"); ffmpeg's Rubber Band keeps them.
- Replacing a few seconds of a finished render: keep a copy of `video.mp4` (every render overwrites it), render
  `--from/--to` on keyframes (scene changes add keyframes, so list them with `ffprobe`), then concat with stream copy,
  and check every packet's timestamp step before muxing (a cut one frame off doubles a frame and shifts the rest).
- Memory: a 9-minute mix peaks near 4 GB, and `earlyoom` stops whatever pushes the machine low, so check `free -m`
  first. A step piped into `tail` hides that it was stopped: check its output file exists.
- Shorts render with the director off (the composed painting, not the video's framing): set each crop from the
  Short's own view (`shorts.py --sheet`), not from frames of the finished video.
- Shorts too: start on a character asking or calling, not on narration that sets the scene. Check the first 5 seconds
  of each cut, and move the crop to whoever is being addressed. Put lines that follow each other in one segment (two
  segments there repeat a beat of the score), and start a segment at `[line, 0]` to trim the lead before its first word.
  `r2Card` hides itself in Shorts but `bigWords` and panels do not (the crop cuts them): guard them with `HIDE_REF`.
  Pan with `[anchor, cx, cw, cx2, cw2]`, keep `cx` within 62+cw/2 .. 1858-cw/2 (beyond it the folio border shows),
  and keep flying figures below y≈150, which a crop narrower than 1100 cuts off.
- Say which edition a claim comes from, and label later tradition as later tradition.
- Description: one Hindi line near the top with the terms people type (YouTube autocomplete, hi/IN), and the same as
  tags; claims stay as the sources say (e.g. Shanta as Rama's sister is the Bhagavata Purana's). `meta.py` refuses
  tags over 480 characters.
- Community sensitivity: never draw a sacred figure's legendary "past self" as a villain; avoid labels that a living
  community hears as a slur; name the text, not the accusation.
- Narration: Whisper's Hindi spellings are not errors (map them in `numbers`). Re-listen to suspicious lines in
  isolation: real faults hide in dropped aspiration or voicing (गूँज, छा, प्रचलित); rephrase rather than re-take
  endlessly. The voice can leave a click after a final pause: `voice.py` mutes it.
- Picture: check one still per narration line for covered faces, clipped or piled-up words and anachronisms (a
  character shown before the story introduces them); `ffmpeg freezedetect` finds stretches that need camera motion.
  It misses an empty frame with drifting particles, so also measure detail (edge density, twice a second) and give
  every line something to look at from its first word.
- Chapters: first stamp 0:00, every chapter at least 10 seconds, or YouTube shows none.
- The director's cuts must switch on the same frame as a scene's own picture change (`director.js` offsets), or the new
  picture flashes with the old framing.
- YouTube Studio (browser path only; uploads now use the API): playlists are made from the Content list's "Create" menu; the daily upload limit counts re-uploads;
  a newly added subtitle language offers an icon button rather than the "Add" link. End screens: the timeline's marker
  takes clicks meant for its row; a playlist is its own element, added after deleting the template's video; its picker
  entry has the same name as the Playlist dropdown on the page behind, so click the picker's one.
