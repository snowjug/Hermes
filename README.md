# Hermes

**A YouTube channel that runs from a Windows laptop.** Every video explains one developer tool that is trending this week. The script is fact-checked against the tool's own pages, the narration is an AI voice made on the laptop, the animation is written as code, and a browser robot uploads the result to YouTube Studio.

Channel: **[Tool Man (@tooladay)](https://www.youtube.com/@tooladay)**, one new tool every day.

[![God's Eye View: A Spy Satellite in Your Browser](Motion_as_kit/episodes/2026-10-11-godseye/publish/thumbnail.jpg)](https://youtu.be/YzoN6lRXSQA)

**Latest:** [God's Eye View: A Spy Satellite in Your Browser](https://youtu.be/YzoN6lRXSQA) (1:57) · [the Short](https://youtube.com/shorts/MoFSl1cbfkQ) (0:27), also as an Instagram Reel · about [God's Eye View](https://github.com/bilawalsidhu/gods-eye-view) (published 11 Oct)

Each video has its own look. The 90-second videos and the 30-second vertical Shorts are written, voiced, animated and rendered separately; a Short is not a reformat of the video.

---

## What's in this repository

| Folder | What it does | Built with |
|---|---|---|
| [`Motion_as_kit/`](Motion_as_kit/) | Makes the videos. Each video is an episode folder with its own script, voice, theme and TypeScript "plates", which draw every frame as a function of time, locked to the voiceover's word timings. Headless Chrome renders them with motion blur. | three.js / WebGL, Vite, Playwright, ffmpeg, Chatterbox, wav2vec2 |
| [`yt-automation/`](yt-automation/) | **ytauto** uploads the videos. It is a queue that fills in the title, description, tags, thumbnail and AI-content disclosure in YouTube Studio through a signed-in Chrome profile, then publishes or schedules. Each Short also goes to [Instagram](https://www.instagram.com/tooladay/) as a Reel at the same time. | Python, Playwright, SQLite |
| [`tech-daily/`](tech-daily/) | **techdaily**, the earlier daily pipeline. It collects trending tools from GitHub, Hacker News, Product Hunt, Reddit and Google Trends, researches one, fact-checks a script and builds a HyperFrames video. | Python, Claude Code (`claude -p`), HyperFrames |

[Hermes Agent](https://github.com/NousResearch/hermes-agent) runs the schedule (`ytauto tick` every 10 minutes) and [Claude Code](https://www.anthropic.com/claude-code) does the writing and the coding.

## How a video gets made

```mermaid
flowchart LR
  A["Pick a trending tool<br/>GitHub · HN · Product Hunt"] --> B["Script<br/>every claim from the tool's<br/>README and website"]
  B --> C["Voice<br/>Chatterbox, on the laptop<br/>each take checked by Whisper"]
  C --> D["Word timings<br/>wav2vec2 forced alignment"]
  D --> E["Plates<br/>one visual idea per line<br/>TypeScript + WebGL"]
  P["Photos<br/>Wikimedia Commons, credited<br/>→ paper cutouts"] --> E
  E --> F["Render<br/>headless Chrome → ffmpeg<br/>4-sample motion blur"]
  F --> G["Sound<br/>effects on visual events,<br/>music ducked under the voice, −14 LUFS"]
  G --> I["ytauto<br/>YouTube Studio upload"]
  I --> R["Instagram Reel<br/>the Short, at its publish time"]
  B --> S["30-second Short<br/>own script, vertical plates,<br/>its own theme"]
  S --> I
```

1. **Script.** A 90-second video is about 17 lines and 260 words: a hook, how the tool works, an honest catch, and the sign-off. A Short is about 80 words. Each script lives in its episode's `script.json` (for example [the disktree one](Motion_as_kit/episodes/2026-10-04-disktree/script.json)): `text` is what appears on screen, `say` is what the voice reads.
2. **Voice.** [`tts_chatterbox.py`](Motion_as_kit/analysis/tts_chatterbox.py) makes the narration on the laptop with Chatterbox. It records one take per sentence at a lively setting (exaggeration 0.65, cfg 0.4). faster-whisper listens back, and a take that doesn't match its sentence is recorded again. The AnyPS5 pair tried a single ElevenLabs read through vidIQ, cut to length by [`edit_vo.py`](Motion_as_kit/analysis/edit_vo.py). Next to Chatterbox it sounded like a stock AI narrator, so the channel went back. A video reaches 90 seconds through its script, never by speeding the voice up. From the Jev pair on, the narration comes from the ElevenLabs API through [`tts_elevenlabs.py`](Motion_as_kit/analysis/tts_elevenlabs.py): the premade voice Chris on eleven_v4, picked from four test reads because it had the widest pitch range and the cleanest Whisper transcript. It makes one request per line with the lines around it as context, so the delivery flows, and it checks each take with Whisper too.
3. **Timing.** [`align_vo.py`](Motion_as_kit/analysis/align_vo.py) force-aligns the script to the audio, so every word has a start and an end. Cuts land in the pause before a line, and each animation starts on the word it illustrates.
4. **Photos.** When a real object helps (a console, a circuit board, a graphics card), its photo comes from Wikimedia Commons under a free licence and is credited in the description. [`cutouts.py`](Motion_as_kit/analysis/cutouts.py) keys out the background and turns each photo into a sticker, a print or a torn clipping, with its own shadow.
5. **Plates.** Each line gets its own scene in the episode's `scenes/`, built on the shared toolkit in [`app/src/scenes/`](Motion_as_kit/app/src/scenes/). For example:
   - magpie: a plotter pen writing "married" in cursive, a gateway with packets flowing both ways, a travel-adapter analogy, an operator's switchboard;
   - disktree: a race against WizTree on a stopwatch, a treemap that grows box by box and dives into folders, amber hatching for reclaimable space, mark → review → delete with a rescan;
   - the disktree Short: giant slammed words on yellow paper, comic-thick tiles, snap-zoom dives;
   - AnyPS5: a paper collage on a desk. Photo cutouts drop in and land with a shadow, red string pins the PS5 to a laptop, a marker circles the chip and crosses out what isn't included, headlines are ransom letters, and the captions sit on torn paper strips ([`_collage.ts`](Motion_as_kit/app/src/scenes/_collage.ts));
   - the AnyPS5 Short: a glitching screen with RGB-split type and photos that tear between frames.
   - openGym: a garage-gym desk on kraft paper. A drawn body map lights up by training volume, turns orange where muscles are recovering and greys out the legs; plates slide onto a drawn barbell for the plate math; receipts get stamped SUBSCRIPTION;
   - the openGym Short: an electric-blue sports court with chalk lines, giant chalk-white and lime words slammed in on the beat, and every line paired with a picture that explains it.
   - REA: a motion comic on newsprint. Ink-bordered panels land one by one while the camera travels across the page; Ben-Day halftone, speed lines, onomatopoeia (BOOM!, ZIP!, EXACT!), speech and thought balloons, and a robot detective in a fedora as the AI agent. The narration is lettered into yellow caption boxes, word by word;
   - the REA Short: one continuous group chat. Tool Man's lines arrive as typing dots and then bubbles that letter in as they're spoken, the viewer reacts in blue bubbles, and the evidence arrives as photo messages.
   - PPT Master: a keynote stage. A spotlight drifts over a deep-navy stage with light beams and bokeh; slides fly in from depth, a PDF bursts into a fan of finished slides, argument nodes flip into slides, and a PowerPoint editor lights up part by part ([`keynote.ts`](Motion_as_kit/episodes/2026-10-12-pptmaster/keynote.ts)). Captions are short phrases low on the screen, with the spoken word on an orange pill;
   - the PPT Master Short: a 90s desktop meme in one continuous shot. Bevelled windows pop open on a teal desktop (a reminder, a progress bar, the finished deck, an agent chat, a "Go to sleep?" dialog with two Yes buttons) while a sticky note and the clock tick towards midnight. Meme captions in white with a black outline, the spoken word in yellow.
   - text-to-cad: a live CAD viewport. Real 3D parts drawn by a small renderer written for it ([`_cad3d.ts`](Motion_as_kit/app/src/scenes/_cad3d.ts)): a phone stand prints itself layer by layer under a glowing nozzle and flips upright, a bracket grows from 40 to 60 mm when one number in its script changes, thin walls and overhangs light up red and orange, a robot arm moves its joints. An axis gizmo turns with the camera, dimension lines underline the headlines, and the spoken word sits in a blue CAD selection box with grips;
   - the text-to-cad Short: a flat-pack assembly manual. Each line is a page that swipes in: numbered steps, line drawings of the same 3D parts, "1x FREE" parts-list callouts, a little person giving a thumbs up. The spoken word gets a yellow highlighter stroke.
   - Jev: Swiss editorial motion design. Warm paper with a faint 12-column grid, giant black grotesk type that rises out of masks word by word, and one vermilion accent. The motif carries the story: chat AIs are walls of grey text, and Jev is a single red dot that lands on an answer. Scenes cut behind red and black slabs, section counters and source footnotes sit in the corners like a magazine spread, and the captions run left-aligned with a red underline under the spoken word;
   - the Jev Short: a TV quiz show. A deep indigo stage with sweeping spotlights, gold hexagonal answer panels that lock orange and turn green, a price ladder up to 444×, lifelines, and a final question: "Will you subscribe?"
   - ArtCraft: a film set seen through the director's monitor. A hazy dark stage under a key light, a viewfinder overlay (REC, timecode, lens, frame brackets), letterbox bars that close for the cinematic beats, and a clapperboard that rises and claps between acts. The 3D is grey-box blocking from [`_cad3d.ts`](Motion_as_kit/app/src/scenes/_cad3d.ts), which gained lathes, spheres, capsules, posable wooden mannequins and a camera on a tripod; the "generated" shots are painted from that same blocking, and the captions are serif subtitles;
   - the ArtCraft Short: an artist's sketchbook. Cream cold-press paper under a wire spiral, a page per beat that flips up over the binding, pencil line art of the same mannequins and camera, watercolour washes that bloom out to a dried edge, and hand lettering written stroke by stroke by a pencil, using the engine's single-stroke fonts. The captions are hand-printed word by word as they are said.
   - Diagram Design (the first 2-minute video): drawn the way the skill draws. A dark drafting canvas with a dot grid that travels with the camera, hairline nodes with mono tag chips, edges that route at right angles and draw themselves, one coral accent, and serif headers with a mono eyebrow. Plates hand over with whip pans that the renderer's sub-frames motion-blur. The hook is a transformation: the same eight boxes go from a pastel, shadowed, tangled default diagram to a clean one on the grid. Captions sit in a hairline caption node;
   - the Diagram Design Short: a design tool's canvas. A white frame, live YOU and AGENT cursors, a comment that asks for the diagram, an inspector that logs each change (fill, stroke, effects), a pull-out to 44 frames, and captions styled as a selected text layer.
   - God's Eye View: the whole video is a spy-satellite sensor feed. A night globe drawn from the lights of a few hundred cities (no map file), with flights on great circles, ships on sea lanes, satellites on inclined orbits, quakes, fires, weather and camera pins; a thin HUD with a UTC clock and track counts; titles that decode from random glyphs; static bursts at every cut; and four sensor modes that recolour everything (clear, night-vision green in a tube, FLIR ironbow, CRT amber with scanlines);
   - the God's Eye View Short: a classified dossier on a desk under a lamp. A manila folder stamped TOP SECRET opens on satellite prints, pages slide onto the stack with counts unredacted as they're said, a contact sheet of camera stills goes night-vision green, and the last stamp gives the twist: the data is real (and public). Captions are typewritten slips.
   - DeskDive: a descent through the layers of a desktop. The desktop is a stack of glass panes in a deep shaft and the camera sinks through them in real three.js perspective, with fog, marine snow, a depth gauge and a small sonar scope as the HUD. The demo's cursor draws a plan by itself and a 17 MB card rolls up; then each pane is one layer: capture (a counter to 5.74 ms), the model you plug in, the Confirm gate with its own countdown, the hands (10-15 ms clicks), and a long dive where depth is time and a stopwatch runs to the model's 1,358.83 ms. The recreated screens are tagged RECREATED or ILLUSTRATION, and the spoken word sits in sonar teal ([`main.ts`](Motion_as_kit/episodes/2026-12-19-deskdive/scenes/main.ts));
   - the DeskDive Short: a split-flap departure board in perspective, casting a shadow on a graphite-blue wall. Every cell is a pair of flaps that fall through the alphabet and land on the beat, and the landings fire lamps, light bars, camera kicks and sounds. The hero row spells DESK / DIVE / FREE, an AI cursor clicks the steps, the HUD's Confirm pill (redrawn from the README) flips in, a stopwatch runs to 1.4 S and DELAYED lands on the music's break as the wall flushes red. The last frame feeds the first, so it loops ([`main.ts`](Motion_as_kit/episodes/2026-12-19-deskdive-short/scenes/main.ts)).
   - Argus: a control-room wall of 96 CRT monitors, the hundred-eyed giant watching a PC. The wall curves round the camera in real three.js perspective and spills its glow into a dark room; as the name is said every monitor opens as an eye. The camera dollies along it on the beat of the music and lands on one monitor per feature, where the project's UI, redrawn from its README demos, fills the screen. A tape machine tears and re-tracks the picture at the hops, the rewind to the freeze spike and the NO SIGNAL catches, so the UI stays crisp. Captions are tape subtitles, the spoken word in OSD yellow ([`main.ts`](Motion_as_kit/episodes/2026-12-20-argus/scenes/main.ts));
   - the Argus Short: a microscope. A bright lavender transmitted-light field in a dark eyepiece, where every process is an organism (stained cells, flagellates, ciliates, rods) that swims and goes soft as the focus pulls. When the PC freezes they stop and frost over, and pen rings circle the suspects. The iris opens to full frame for the UI beats (a 30-day slide, the metric cards, a pointer clicking the History spike) and the lighting flips to dark-field, neon organisms, for the culprit. Labels are written by a pen, captions are dark label plates, and the last frame feeds the first so it loops ([`main.ts`](Motion_as_kit/episodes/2026-12-20-argus-short/scenes/main.ts)).
   - Liquid Glass: a trading-card pack. The hook is a giant GLASS word with a pill that turns into a refracting lens; a cream holographic card carries the name, a foil pack tears open and five verb cards flip up. The camera pushes into each card's live glass demo (recreated from the docs, tagged ILLUSTRATION), then comes a wall of 21 cards, a frosted-glass terminal and a THE CATCH card with five stamped rows. The glass is a small WebGL shader kit written for it (refraction, dispersion, frost), the foil is a prism shader, and the spoken word sits in gold foil on a plum plate ([`main.ts`](Motion_as_kit/episodes/2026-12-21-liquidglass/scenes/main.ts));
   - the Liquid Glass Short: a phone-sized stage over a looping aurora wallpaper, with a faint ruled grid as the page so straight lines show the bending. An arrow droplet melts into an action button, a wall of 20 verb chips lands as a counter reaches 20, a selection travels as a lens that bends the tab labels, and a glass bead springs back when you let go early; then a frosted catch card over drifting pills. The page is one tall world the camera scrolls, the last frame is the first again so it loops, and the captions are a glass capsule that stretches between phrases ([`main.ts`](Motion_as_kit/episodes/2026-12-21-liquidglass-short/scenes/main.ts)).
   - Cloud Lab: a pixel-voxel diorama in a real three.js scene ([`main.ts`](Motion_as_kit/episodes/2026-12-22-cloudlab/scenes/main.ts)). A counter climbs to 2,867,200 over the project's own render, which pixelates into a voxel cloud built from its seed-18 density volume, on a checkered platform under seven lighting rigs with a sky each. Five tabs walk the engine's stages (coloured ellipsoids, an erosion front that carves the blocks, false-colour density and sun views, a fan of rays into a 16 × 9 pixel screen); the real picture slams in, sliders sway the cloud and a terminal types the README's own code. HUD and captions are a 5 × 7 pixel font, the spoken word in yellow, with an ILLUSTRATION tag on the drawn parts;
   - the Cloud Lab Short: one cloud cut from paper, in layers with real parallax ([`main.ts`](Motion_as_kit/episodes/2026-12-22-cloudlab-short/scenes/main.ts)). Dusk-blue sheets, gold light, rose and ice-blue accents. Seven paper strips, one cloud in seven lights, slam together into a poster; scissors cut round the cloud; each new light is an iris that grows from its sun beside a one-line card of the README's own call with one word changed. A framed print flips through real renders, the scissors cut `npm run build` in two, two hang tags swing in for the catch, and the strips drop back so it loops. Captions are one paper tag per word, the spoken one gold.
   - Stellarium: a planetarium night. The sky is drawn from the Hipparcos catalogue with a procedural Milky Way and a dusk horizon, the camera whips between observing sites, and the date readout rolls back to an example birth night. The clock is dragged 200,000 years either way while the Big Dipper bends out of shape by its stars' own motion; the guide's Date and Time window is redrawn (tagged ILLUSTRATION), a ladder of star catalogues climbs from 600,000 stars to 220 million, and Orion is drawn six ways from the project's own sky-culture files. The catch is red: the 489 MB Windows installer, a not-for-spacecraft-planning stamp and the Moon, asked for in the year −180,000. The plate smears the sky along the camera's path so the motion blur stays continuous, and the captions are serif with the spoken word in gold ([`main.ts`](Motion_as_kit/episodes/2026-12-19-stellarium/scenes/main.ts));
   - the Stellarium Short: a brass-and-paper star wheel on a desk under a lamp, in real three.js perspective. A vermilion ring on a pointer arm slides round the precession circle while a year counter ticks up to +14,000, the labels Errai, Alderamin, Deneb and Vega light as the pole passes them, a "nearly 47°" plate lands on the payoff and a red THE CATCH stamp slams down for the date-range warning. The captions are dark cards with the spoken word in brass, and the last frame is the first again so it loops ([`main.ts`](Motion_as_kit/episodes/2026-12-19-stellarium-short/scenes/main.ts)).
   - Meshtastic: a laser-cut plywood model on a night workbench, in real three.js, with a low raking light catching the cut edges ([`main.ts`](Motion_as_kit/episodes/2026-12-19-meshtastic/scenes/main.ts)). Radios with status LEDs sit on a terraced birch terrain; a message is a wavefront of light that climbs the steps and is blocked by ridges, each node waits a random time (shorter for a weaker signal) so the farthest repeats first and the others cancel, and a ticket loses a punch per hop. A range panel zooms out from "several kilometres" to the project's 354 km record, the name is laser-engraved into a birch plaque, and the docs' own sentences are typed out on quote cards. The terrain is lit with baked light maps so the software renderer stays fast ([`fx.ts`](Motion_as_kit/episodes/2026-12-19-meshtastic/fx.ts)).
   - the Meshtastic Short: a paper-and-print metro map. One vertical orange line, a yellow ticket with three punch cells that hops station to station, and a route bullet that is the hero of every match cut (3, 2, 1, 0, MAX 7, "Really, 3 is fine.", a red padlock). The docs are quoted on blue notice boards, the default key AQ== sits on a dark ticket, a red banner slams in for the catch, and the last frame is the first again so it loops ([`main.ts`](Motion_as_kit/episodes/2026-12-19-meshtastic-short/scenes/main.ts)). Plate-level motion-blur taps keep the fast hops smooth.

   Every video and Short now ends with the channel's subscribe motion graphic ([`_subscribe.ts`](Motion_as_kit/app/src/scenes/_subscribe.ts)): the Tool Man card rises, a cursor clicks Subscribe and rings the bell. The videos also show a smaller version partway through.

   Each episode picks a theme in `episode.json`: `signal` (ink and orange), `blueprint` (navy and cyan), `pop` (yellow paper, black and pink), `scope` (oscilloscope green), `riso` (risograph pink and blue), `collage` (paper, ink and red marker), `glitch` (black, hot pink and cyan), `kraft` (kraft paper, red marker, lime), `court` (electric blue, chalk white, lime), `comic` (newsprint, ink, comic red and yellow), `chat` (a messaging screen), `keynote` (a navy keynote stage, orange and violet), `retro` (a 90s teal desktop with grey windows), `viewport` (a CAD viewport: graphite, grid, printer orange), `manual` (an assembly manual: white paper, black lines, yellow), `swiss` (editorial: warm paper, black grotesk, vermilion), `quiz` (a quiz-show stage: indigo, gold, orange and green), `cinema` (a film set: a dark stage, tungsten amber, REC red), `sketchbook` (cream paper, graphite, watercolour), `axon` (a dark drafting canvas, hairlines, one coral accent), `artboard` (a design tool's light canvas, selection blue), `sat` (a spy-satellite feed with sensor modes), `dossier` (a classified file on a walnut desk, red stamps), `bench` (a profiler on a lab bench: near-black blue, graph paper, signal orange for slow, green for verified), `sonar` (a descent through the deep sea: abyss teal, sonar pings, sodium amber for depth), `flap` (a split-flap departure board: charcoal flaps, warm white, amber, green ON TIME, red DELAYED), `vhs` (a CCTV / VHS camcorder: cold grey phosphor, burned-in timecode, REC red), `lens` (a microscope slide: a bright field in a dark eyepiece, pink and purple stains), `foil` (a trading-card pack on a plum table: cream stock, gold foil, holographic glints), `aurora` (frosted glass over an aurora gradient: indigo, violet, pink, mint), `voxel` (a voxel diorama at a pastel sunrise: indigo shadows, coral, butter, mint), `papercut` (layers of cut paper with soft shadows: dusk blue, gold light), `zenith` (a planetarium dome at night: blue-black sky, starlight white, star gold, ice-blue guides) or `planisphere` (a brass-and-paper star wheel on a dark desk: cream stock, navy ink, vermilion, brass).
6. **Render.** [`render-node.mjs`](Motion_as_kit/app/scripts/render-node.mjs) renders in resumable 5-second parts and joins them without re-encoding. `fanout` runs several workers on one Vite server (each takes every Nth part), and `--adopt --redo 15-20` re-renders only the parts a fix touched; `--samples-map` raises the motion-blur samples for the parts that hold a fast move.
7. **Sound.** [`sfx_mix.py`](Motion_as_kit/analysis/sfx_mix.py) plays the episode's `sfx_cues.py`: every effect sits on something you see. The music bed is synthesised by [`make_music.py`](Motion_as_kit/analysis/make_music.py) (sections with a drop on the payoff) and dips whenever the voice speaks; the TTS voice is picked by a metric bake-off on the real script ([`bakeoff.py`](Motion_as_kit/analysis/bakeoff.py)) and mastered ([`master_vo.py`](Motion_as_kit/analysis/master_vo.py)). The mix is −14 LUFS.
8. **Captions.** [`make_srt.py`](Motion_as_kit/analysis/make_srt.py) writes the word timings as an SRT file, so the captions spell names and numbers the way the screen does.
9. **Upload.** `ytauto add … --visibility public` then `ytauto upload`. The title puts the search phrase first, the first two lines of the description repeat it, and the description ends with three hashtags, plus #Shorts on a Short (following the [claude-youtube](https://github.com/AgriciDaniel/claude-youtube) SEO notes).

## Make one yourself

Requirements: Windows 10/11, macOS or Linux (a GPU-less Linux box renders through software WebGL, slowly), Node 24, Google Chrome, ffmpeg with libx264, Python 3.11+ with [uv](https://docs.astral.sh/uv/), and a Python 3.11 environment with `chatterbox-tts` and `faster-whisper` for the voice.

```bash
cd Motion_as_kit/app && npm install && cd ..
export EPISODE=2026-10-04-disktree      # an episode folder in Motion_as_kit/episodes/

# 1. write the episode's script.json, then make the voice: Chatterbox on the laptop,
#    or one ElevenLabs read cut to length with analysis/edit_vo.py (see the Motion_as_kit README)
python analysis/tts_chatterbox.py

# 2. word timings and loudness envelopes
uv run --no-project --with onnxruntime --with numpy python analysis/align_vo.py
uv run --no-project --with numpy python analysis/audio_vo.py

# 3. write the plates and preview them (space = play, [ ] = previous/next plate)
cd app && npx vite

# 4. render in resumable parts, then sound and mux (output in episodes/$EPISODE/out/)
node scripts/render-node.mjs parts --fps 30 --part-sec 10 --samples 4 --noaudio
cd .. && uv run --no-project --with numpy python analysis/sfx_mix.py
E=episodes/$EPISODE/out
ffmpeg -i $E/picture.mp4 -i $E/mix.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k $E/final.mp4
uv run --no-project --with numpy python analysis/check_video.py $E/final.mp4
python analysis/make_srt.py             # captions, in episodes/$EPISODE/publish/captions.en.srt

# 5. upload
../yt-automation/.venv/Scripts/ytauto.exe add $E/final.mp4 --metadata episodes/$EPISODE/publish/metadata.json --thumbnail episodes/$EPISODE/publish/thumbnail.jpg --visibility public
```

The alignment model (`analysis/models/w2v2_base_960h_q.onnx`) and the sound-effect library (`audio/sfx/`) come with the Motion as Code starter kit and are not in this repository. The [Motion_as_kit README](Motion_as_kit/README.md) covers the details, and [ytauto's README](yt-automation/README.md) covers signing in and scheduling.

## Published

| Date | Video | Short | Tool |
|---|---|---|---|
| 22 Dec 2026 | [Meshtastic®: Radios That Text With No Cell Service (354 km Record)](https://youtu.be/J0vttallpG8) | [Why Meshtastic® Messages Hop Only 3 Times by Default (Open Source)](https://youtube.com/shorts/VbcqrXU9QQQ) | [Meshtastic](https://github.com/meshtastic/firmware) · [video episode](Motion_as_kit/episodes/2026-12-19-meshtastic/) · [Short episode](Motion_as_kit/episodes/2026-12-19-meshtastic-short/) |
| 22 Dec 2026 | [Cloud Lab: This Free Tool Draws Clouds From Almost 3 Million Numbers](https://youtu.be/RiQB7z5O15Y) | [Cloud Lab: One Cloud, Seven Lights (Free WebGL Clouds)](https://youtube.com/shorts/khzRvFIZsLo) | [Cloud Lab](https://github.com/lovisdotio/cloud-lab) · [video episode](Motion_as_kit/episodes/2026-12-22-cloudlab/) · [Short episode](Motion_as_kit/episodes/2026-12-22-cloudlab-short/) |
| 21 Dec 2026 | [Stellarium: Rewind the Sky to the Night You Were Born (Free)](https://youtu.be/1rkrgvCmvpM) | [The North Star Won't Always Be North (Stellarium, a Free App)](https://youtube.com/shorts/WoGmg-2g8ag) | [Stellarium](https://github.com/Stellarium/stellarium) · [video episode](Motion_as_kit/episodes/2026-12-19-stellarium/) · [Short episode](Motion_as_kit/episodes/2026-12-19-stellarium-short/) |
| 21 Dec 2026 | [Liquid Glass UI: Free React Buttons That Bend Light](https://youtu.be/Z3p5r17VLKU) | [Liquid Glass UI: a Free React Button With a Melting Arrow](https://youtube.com/shorts/1qnxiSo1nXM) | [Liquid Glass UI](https://github.com/bilalgursen/liquid-glass) · [video episode](Motion_as_kit/episodes/2026-12-21-liquidglass/) · [Short episode](Motion_as_kit/episodes/2026-12-21-liquidglass-short/) |
| 20 Dec 2026 | [Windows Task Manager Charts Stop at 60 Seconds. Argus Keeps 30 Days](https://youtu.be/kpBlz_A8zZ8) | [Which Program Froze Your PC Yesterday? A Free Task Manager Remembers](https://youtube.com/shorts/tj9y6ilIKKc) | [Argus](https://github.com/Ray-lea/Argus) · [video episode](Motion_as_kit/episodes/2026-12-20-argus/) · [Short episode](Motion_as_kit/episodes/2026-12-20-argus-short/) |
| 19 Dec 2026 | [DeskDive: The Free 17 MB AI Agent That Controls Your Desktop](https://youtu.be/WF1TVUDHgpE) | [DeskDive's Departure Board: Four Steps, One Is Delayed (Free App)](https://youtube.com/shorts/EUnqUbk78wI) | [DeskDive](https://github.com/lymvista/DeskDive) · [video episode](Motion_as_kit/episodes/2026-12-19-deskdive/) · [Short episode](Motion_as_kit/episodes/2026-12-19-deskdive-short/) |
| 16 Oct 2026 | [AI Diagrams Are Ugly. This Free Skill Fixes Them](https://youtu.be/9ayq4Xw5MFs) | [POV: You Asked AI for a Diagram](https://youtube.com/shorts/uIPad3LHsp4) | [Diagram Design](https://github.com/cathrynlavery/diagram-design) · [video episode](Motion_as_kit/episodes/2026-10-16-diagramdesign/) · [Short episode](Motion_as_kit/episodes/2026-10-16-diagramdesign-short/) |
| 15 Oct 2026 | [ArtCraft: The Free Open-Source AI Film Studio](https://youtu.be/SgS1dlVNm1s) | [POV: You Finally Control the AI](https://youtube.com/shorts/kvD4f2xYKiE) | [ArtCraft](https://github.com/storytold/artcraft) · [video episode](Motion_as_kit/episodes/2026-10-15-artcraft/) · [Short episode](Motion_as_kit/episodes/2026-10-15-artcraft-short/) |
| 14 Oct 2026 | [Jev AI Explained: Why This Viral Model Refuses to Talk](https://youtu.be/LFBzu2XimsE) | [POV: An AI That Only Answers Multiple Choice](https://youtube.com/shorts/9HMcW7TLq10) | [Jev](https://typesafe.ai) · [video episode](Motion_as_kit/episodes/2026-10-14-jev/) · [Short episode](Motion_as_kit/episodes/2026-10-14-jev-short/) |
| 12 Oct 2026 | [This Free AI Makes Your PowerPoint For You](https://youtu.be/Rz_2v0rOnyY) | [POV: The Presentation Is Due Tomorrow](https://youtube.com/shorts/BolrB8fdkK0) | [PPT Master](https://github.com/hugohe3/ppt-master) · [video episode](Motion_as_kit/episodes/2026-10-12-pptmaster/) · [Short episode](Motion_as_kit/episodes/2026-10-12-pptmaster-short/) |
| 11 Oct 2026 | [God's Eye View: A Spy Satellite in Your Browser](https://youtu.be/YzoN6lRXSQA) | [POV: Your Browser Is a Spy Satellite](https://youtube.com/shorts/MoFSl1cbfkQ) · [Reel](https://www.instagram.com/tooladay/reel/DeXCiNfJ-hJ/) | [God's Eye View](https://github.com/bilawalsidhu/gods-eye-view) · [video episode](Motion_as_kit/episodes/2026-10-11-godseye/) · [Short episode](Motion_as_kit/episodes/2026-10-11-godseye-short/) |
| 11 Oct 2026 | [Text to CAD: This Free AI Designs Real Parts You Can 3D Print](https://youtu.be/V49xrALL4AE) | [POV: Your AI Just Learned CAD](https://youtube.com/shorts/c1-7FowoDKs) · [Reel](https://www.instagram.com/tooladay/reel/DeV3bUVpMLg/) | [text-to-cad](https://github.com/earthtojake/text-to-cad) · [video episode](Motion_as_kit/episodes/2026-10-11-texttocad/) · [Short episode](Motion_as_kit/episodes/2026-10-11-texttocad-short/) |
| 11 Oct 2026 | [This Free AI Tool Reverse-Engineers Any App](https://youtu.be/6ZxAIGAm9Qo) | [This AI Takes Apart Any App](https://youtube.com/shorts/UJ0Iwi7PSdk) | [REA](https://github.com/morluto/rea) · [video episode](Motion_as_kit/episodes/2026-10-11-rea/) · [Short episode](Motion_as_kit/episodes/2026-10-11-rea-short/) |
| 10 Oct 2026 | [This Free Workout Tracker Knows You Skipped Leg Day](https://youtu.be/-uAf9tqI8aU) | [This Free Gym App Knows You Skip Legs](https://youtube.com/shorts/FRRxkiQ8wfM) | [openGym](https://github.com/DuarteSantos8/openGym) · [video episode](Motion_as_kit/episodes/2026-10-10-opengym/) · [Short episode](Motion_as_kit/episodes/2026-10-10-opengym-short/) |
| 9 Oct 2026 | [PS5 Games on PC With No Emulator? How AnyPS5 Does It](https://youtu.be/kCeu58HlppU) | [PS5 Games on PC, No Emulator](https://youtube.com/shorts/1lL9B3y0eJQ) | [AnyPS5](https://github.com/boykopovar/AnyPS5) · [video episode](Motion_as_kit/episodes/2026-10-09-anyps5/) · [Short episode](Motion_as_kit/episodes/2026-10-09-anyps5-short/) |
| 4 Oct 2026 | [This Free ElevenLabs Alternative Runs on Your Laptop](https://youtu.be/2CW_zb6y_ps) | [This Free App Copies a Voice From a 10-Second Clip](https://youtube.com/shorts/rlxaVkBudiM) | [VoiceStudio](https://github.com/debpalash/VoiceStudio) · [video episode](Motion_as_kit/episodes/2026-10-04-voicestudio/) · [Short episode](Motion_as_kit/episodes/2026-10-04-voicestudio-short/) |
| 4 Oct 2026 | [Shopify's Founder Built a Free Disk Cleaner: 4 Million Files in 3.4 Seconds](https://youtu.be/4MmSMJ2c2aQ) | [Your Disk Is Full. But Full of What?](https://youtube.com/shorts/vZ9y7XhO3pc) | [disktree](https://github.com/tobi/disktree) · [video episode](Motion_as_kit/episodes/2026-10-04-disktree/) · [Short episode](Motion_as_kit/episodes/2026-10-04-disktree-short/) |
| 3 Oct 2026 | [Codex on DeepSeek, Claude Code on Kimi: How This Free 15 MB App Does It](https://youtu.be/TuOnUlJSWho) | [Short (reframed)](https://youtube.com/shorts/Y63pJ4viW14) | [magpie](https://github.com/yetone/magpie) · [episode](Motion_as_kit/episodes/2026-10-03-magpie/) |

## How the videos are doing

Two sources. **Public views** are YouTube's own counters, read on 11 October 2026 at 16:30 IST. The other columns are YouTube Analytics from the first upload (27 September) to 10 October, read through the vidIQ connector. Analytics runs a day or two behind, so it doesn't count the AnyPS5 or openGym pairs yet.

| Upload | Length | Public views | Views in Analytics | Engaged views | Average watched | Of its length | Likes | Subscribers gained |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| [text-to-cad](https://youtu.be/V49xrALL4AE) (after 6 h) | 1:30 | 8 | | | | | 1 | |
| [text-to-cad Short](https://youtube.com/shorts/c1-7FowoDKs) (after 6 h) | 0:30 | 108 | | | | | 5 | |
| [openGym](https://youtu.be/-uAf9tqI8aU) (after 27 h) | 1:30 | 9 | | | | | 2 | |
| [openGym Short](https://youtube.com/shorts/FRRxkiQ8wfM) (after 27 h) | 0:30 | **1,209** | | | | | 15 | |
| [AnyPS5](https://youtu.be/kCeu58HlppU) | 1:30 | **5,966** | | | | | 9 | |
| [AnyPS5 Short](https://youtube.com/shorts/1lL9B3y0eJQ) | 0:30 | **3,065** | | | | | 39 | |
| [magpie](https://youtu.be/TuOnUlJSWho) | 1:26 | 105 | 70 | 42 | 0:43 | 50% | 3 | 0 |
| [magpie Short](https://youtube.com/shorts/Y63pJ4viW14) (the video, reframed) | 1:26 | 363 | 358 | 140 | 0:42 | 50% | 13 | 2 |
| [disktree](https://youtu.be/4MmSMJ2c2aQ) | 1:30 | 29 | 21 | 19 | 0:53 | 59% | 1 | 3 |
| [disktree Short](https://youtube.com/shorts/vZ9y7XhO3pc) | 0:30 | 195 | 190 | 56 | 0:24 | 81% | 3 | 0 |
| [VoiceStudio](https://youtu.be/2CW_zb6y_ps) | 1:30 | 80 | 39 | 30 | 0:29 | 32% | 1 | 2 |
| [VoiceStudio Short](https://youtube.com/shorts/rlxaVkBudiM) | 0:30 | 249 | 242 | 57 | 0:19 | 65% | 12 | 1 |
| [Laya](https://youtu.be/Yb5DsnWOCMk) (techdaily) | 3:18 | 15 | 14 | 11 | 1:12 | 37% | 0 | 0 |
| **Channel** | | **11,401** | **934** | **355** | | | **104** | **8** |

YouTube counts any playback as a view; engaged views is its stricter count of people who kept watching. In all, Analytics shows 223 minutes watched, 6 comments and 6 shares. The text-to-cad pair went up on 11 October at 10:20 IST; the REA pair (11 October, 18:00), the PPT Master pair (12 October, 19:00), the Jev pair (14 October, 18:55), the ArtCraft pair (15 October, 18:55) and the Diagram Design pair (16 October, 18:55) are scheduled.

What the numbers say so far:
- **AnyPS5 broke out, and keeps going.** It was the top trending repository on GitHub that week, and the pair has 9,031 views: almost four times everything else on the channel combined. Its video is the first in the paper-collage style, and it is the only 90-second video so far that found an audience of its own.
- **Shorts bring the steady audience.** The openGym Short passed 1,200 views in its first day, while its 90-second video had 9, and six hours in, the text-to-cad Short has 108 views to its video's 8. Leaving AnyPS5 aside, the Shorts have 90% of the views (2,124 of 2,370), so every Short's description links to its video, and since 11 October each Short also goes to Instagram as a Reel.
- **Native 30-second Shorts hold viewers better than a reframed video.** The disktree Short keeps viewers for 81% of its length and the VoiceStudio Short 65%. The magpie Short, the full video reframed to vertical, holds 50%. That is why every Short since has its own script and plates.
- **The 90-second videos get fewer views but more of each viewer's time.** disktree holds viewers longest (59%) and brought 3 of the channel's 8 new subscribers.

## Lessons from running this on a laptop

- **Bun can't drive Chrome on Windows.** Playwright's pipe and WebSocket connections both hang under Bun there. The renderer therefore runs on Node and sends frames to ffmpeg over HTTP, with 4 frames in flight.
- **Laptops sleep in the middle of renders.** On battery, an idle Windows laptop drops into Modern Standby, which kills headless Chrome. Keep the machine awake while rendering. Renders are split into 10-second parts so an interrupted run resumes where it stopped.
- **Rendering is slow on a laptop GPU, and twice as slow on battery.** On an Intel Iris Xe, 4-sample motion blur renders at about 1.2 frames per second on power, so a 90-second video takes roughly 40 minutes. The paper-collage plates are heavier (photo cutouts with soft shadows, a paper shader): the AnyPS5 video rendered at 0.8 frames per second plugged in and 0.5 on battery, 64 minutes in all. A Chatterbox voice takes 25–45 minutes on the CPU. Keep the laptop plugged in.
- **Background jobs stop after 30 minutes.** Long steps are resumable: voice takes are cached, and renders resume at the next unfinished part.
- **Choose the voice by ear, not by brand.** A premium ElevenLabs voice sounded like every other AI channel; the free Chatterbox voice, made on this laptop, sounded natural.
- **Don't edit a plate while its episode renders.** Vite reloads the page, and the render dies with "Failed to fetch". Render one episode at a time and leave its files alone until it finishes.
- **Vite 8 allows one dev server per project.** `render-node.mjs` starts its own Vite for every run and hides its output, so a second `render-node.mjs stills` run, or a preview started during a long `parts` render, fails with only `ERR_CONNECTION_REFUSED`. Wait for the render, or start the second server with `--bypass-lock` and its own `cacheDir`.
- **A word that appears on two script lines needs two keys.** `take()` keeps its words in one dictionary keyed by the word, so the second "tests" silently replaces the first and the animation anchored on it fires at the wrong time (or never). Write `['tests3', 'tests']` and `['tests5', 'tests']`.
- **Don't mux with `-shortest`.** With a WAV mix that ends a few milliseconds before the picture, ffmpeg cut the last four frames of a Short. The voice and the picture are the same length by construction, so the plain mux is right.
- **Chatterbox needs `setuptools<80`.** Its audio watermarker still imports `pkg_resources`.
- **Whisper mishears tech names.** It hears "Claude" as "cloud", "Codex" as "codecs" and numbers as digits. The voice check compares letters through a fix-up table, so good takes aren't thrown away.
- **Studio's hashtag suggestions can block the next click.** A description that ends in a hashtag (#Shorts) can leave the suggestion list open over the title box, and Escape would close the whole upload dialog. ytauto types a space to end the hashtag, which closes the list. The failed attempt still leaves a private draft in Studio, so check for one before retrying.
- **Studio refuses a Schedule click made before its content checks finish.** It answers with "We're still checking your content" and leaves the video a draft. ytauto now waits for the wizard to say "Checks complete", dismisses that notice if it still appears and presses the button once more, and `ytauto verify` finishes any draft that slips through. The Content list shows only the date, so the time has to be read from the video's own Visibility card (state, date, time and time zone) after every upload.
- **Sub-frame motion blur shows stepped copies on fast camera moves.** With 3-4 samples a card edge that travels 70-130 px per frame is printed three or four times, 12-20 px apart. Either smear the camera path inside the plate (continuous streaks at 4 samples) or raise the samples for the parts that hold the move to 8-12; `--samples-map` is applied per 5-second part, so a window costs its whole part.
- **Projects ship while you are making the video.** DeskDive released v0.4.0 five hours before its upload and its README stopped repeating one of the headline numbers. Re-fetch the releases, README and benchmark page right before the fact check, date every volatile number on screen and in the description, and say in the description what changed.
- **A global look problem cannot be fixed by a partial re-render.** A ground shader or lighting change touches every part, so look at the global lighting on stills before the first full render, and use `--adopt --redo` for everything local (a 5-second part costs 5-25 minutes, a whole 90-second video 1.5-2.5 hours on 7 vCPUs).
- **Check against the uploader's real limit, not YouTube's.** `ytauto add` cuts a description at 4,900 bytes (`DESCRIPTION_MAX_BYTES`) and drops the last paragraph, so the DeskDive video (4,977 bytes, fine for YouTube's 5,000) went live without its closing line and hashtags while a 5,000-byte check passed it. Keep descriptions under 4,900 bytes, read the title and description back from Studio after every upload, and use `ytauto update-details <job>` to push a corrected description to a live video.
- **Nobody could listen.** The audio was judged by measurements (loudness, per-word voice-over-music margins, spectra, a Whisper transcript of the final mix); play every piece once.

## Credits

- Engine and visual language: [pdoom-video](https://github.com/mexicat/pdoom-video) by mexicat (Giacomo Magnanini), MIT. See [`LICENSE.pdoom-engine`](Motion_as_kit/LICENSE.pdoom-engine).
- Workflow: the *Motion as Code* starter kit (voiceover → alignment → plates → render → sound).
- Voice: [Chatterbox](https://github.com/resemble-ai/chatterbox) by Resemble AI (MIT). Speech recognition: [faster-whisper](https://github.com/SYSTRAN/faster-whisper). Alignment: wav2vec2-base-960h (ONNX).
- [three.js](https://threejs.org), [Vite](https://vite.dev), [Playwright](https://playwright.dev), [ffmpeg](https://ffmpeg.org), [HyperFrames](https://github.com/heygen-com/hyperframes).
- Fonts: Archivo, IBM Plex Mono and Cormorant Garamond (SIL OFL), plus the EMS and Hershey single-stroke fonts.

## Licence

The code in this repository is MIT-licensed: see [`LICENSE`](LICENSE). Two exceptions: the engine in `Motion_as_kit/app/src/engine/` is MIT-licensed by its own author (see [`LICENSE.pdoom-engine`](Motion_as_kit/LICENSE.pdoom-engine)), and files that came with the Motion as Code starter kit keep their authors' terms. Fonts are under the SIL Open Font License.

## Not in this repository

The repository is public, so these stay on the laptop:
- browser profiles (the signed-in YouTube session);
- the job database;
- API keys (`.env`);
- rendered media;
- virtual environments, `node_modules` and model weights;
- the starter kit's original scenes, voiceover and sound effects;
- third-party screenshots used in a video (fetched from the tool's own repository) and example slides from a tool's own gallery (credited in the description);
- the photos behind the paper cutouts (each episode's `img/credits.json` lists the source, author and licence of every photo);
- the voice and music audio (since the AnyPS5 pair; the word timings stay in each episode's `data/`).

See [`.gitignore`](.gitignore).
