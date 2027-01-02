<a id="readme-top"></a>

<div align="center">

<img src="docs/assets/banner.svg" alt="Tool Man: one new open-source tool, explained in 90 seconds, every day. A YouTube channel that writes, voices, animates, reviews, schedules and measures its own videos." width="100%">

<br>

### Pick a tool &nbsp;→&nbsp; prove every claim &nbsp;→&nbsp; animate it in code &nbsp;→&nbsp; let critics break it &nbsp;→&nbsp; schedule it &nbsp;→&nbsp; learn from the numbers

**A YouTube channel that runs itself.**<br>
Every day it explains new free and open-source tools in a 90-second video and a native 30-second Short. The script is checked against the tool's own pages, the narration is a local AI voice, the animation is written as code, and a browser robot schedules the upload. Afterwards the channel reads its own numbers and writes down what it learned.

<br>

<a href="https://www.youtube.com/@tooladay"><img alt="Watch on YouTube" src="https://img.shields.io/badge/YOUTUBE-@TOOLADAY-FF0000?style=for-the-badge&labelColor=0A1019&logo=youtube&logoColor=white"></a>
<img alt="2 videos and 2 Shorts a day" src="https://img.shields.io/badge/CADENCE-2_VIDEOS_%2B_2_SHORTS_A_DAY-FF6B2C?style=for-the-badge&labelColor=0A1019">
<img alt="Every piece has its own look" src="https://img.shields.io/badge/LOOKS-45%2B_THEMES-8B5CF6?style=for-the-badge&labelColor=0A1019">
<img alt="Runs on one VM" src="https://img.shields.io/badge/RUNS_ON-ONE_16--CPU_VM-0891B2?style=for-the-badge&labelColor=0A1019">
<img alt="MIT licence" src="https://img.shields.io/badge/LICENCE-MIT-10B981?style=for-the-badge&labelColor=0A1019">

<br><br>

<img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-plates-3178C6?style=flat-square&logo=typescript&logoColor=white">
<img alt="three.js" src="https://img.shields.io/badge/three.js-WebGL-000000?style=flat-square&logo=threedotjs&logoColor=white">
<img alt="Vite" src="https://img.shields.io/badge/Vite-preview-646CFF?style=flat-square&logo=vite&logoColor=white">
<img alt="Playwright" src="https://img.shields.io/badge/Playwright-render_%26_upload-2EAD33?style=flat-square&logo=playwright&logoColor=white">
<img alt="ffmpeg" src="https://img.shields.io/badge/ffmpeg-mux-007808?style=flat-square&logo=ffmpeg&logoColor=white">
<img alt="Python" src="https://img.shields.io/badge/Python-ytauto_%26_factory-3776AB?style=flat-square&logo=python&logoColor=white">
<img alt="Kokoro" src="https://img.shields.io/badge/Kokoro--82M-local_voice-F59E0B?style=flat-square">
<img alt="Whisper" src="https://img.shields.io/badge/faster--whisper-voice_check-412991?style=flat-square">
<img alt="SQLite" src="https://img.shields.io/badge/SQLite-upload_queue-003B57?style=flat-square&logo=sqlite&logoColor=white">
<img alt="GitHub Copilot" src="https://img.shields.io/badge/GitHub_Copilot_CLI-builders-000000?style=flat-square&logo=githubcopilot&logoColor=white">
<img alt="vidIQ" src="https://img.shields.io/badge/vidIQ_MCP-search_demand-1E40AF?style=flat-square">

<br><br>

[Overview](#overview) &nbsp;·&nbsp; [Featured](#featured) &nbsp;·&nbsp; [Gallery](#gallery) &nbsp;·&nbsp; [How a video gets made](#how-a-video-gets-made) &nbsp;·&nbsp; [The daily factory](#the-daily-factory) &nbsp;·&nbsp; [Quality gates](#quality-gates) &nbsp;·&nbsp; [Learning loop](#learning-loop) &nbsp;·&nbsp; [Repository](#repository) &nbsp;·&nbsp; [Make one yourself](#make-one-yourself) &nbsp;·&nbsp; [Published](#published) &nbsp;·&nbsp; [Numbers](#numbers) &nbsp;·&nbsp; [Roadmap](#roadmap) &nbsp;·&nbsp; [Lessons](#lessons) &nbsp;·&nbsp; [Credits](#credits)

</div>

<img src="docs/assets/divider.svg" alt="" width="100%">

<a id="overview"></a>

## ✨ Overview

**Tool Man** is one YouTube channel, [@tooladay](https://www.youtube.com/@tooladay), built as a small production line. It does not use screen recordings. It **rebuilds each tool as an animated scene in code**: a laser-cut plywood radio map, a night library that is an AI model, a chalkboard that refuses to compile, a split-flap departure board for a latency number. Every video and every Short gets **its own look and its own music**, and a voice picked for the tool, so two pieces never feel like a template.

Behind the channel a **daily factory** keeps going without a person at the keyboard: it chooses topics from what people are searching *this week*, builds two pairs a day (a video and its own Short each), lets independent critics review the finished render, schedules the upload, then reads the analytics and rewrites its own playbook.

> *Every claim comes from the tool's own pages. Every number is dated. Everything we drew that is not the tool's real output is labelled ILLUSTRATION. The honest catch is always in the video.*

<div align="center">

| 🎬 **2 + 2** | 🎨 **45+** | 🔊 **12** | 🧪 **8 gates** | 🔁 **1 loop** |
|:---:|:---:|:---:|:---:|:---:|
| videos and Shorts<br>every day | themes in the engine,<br>a new look per piece | music moods,<br>all synthesised by code | loudness · voice · freeze · pace<br>lint · facts · critics · read-back | measure, review,<br>update the playbook |

</div>

### Tool Man vs. a typical tool-review channel

| | A typical channel | **Tool Man** |
|---|---|---|
| **The picture** | Screen recordings and stock footage | Every scene is a TypeScript "plate": a pure function of time, rendered offline with motion blur |
| **The facts** | From memory or a press article | A fact table with a primary-source URL per claim, re-fetched right before upload |
| **The voice** | A paid voice or the creator | Kokoro-82M on the CPU, each take checked by Whisper against the script |
| **The review** | Watch it once and hit publish | Independent critics score the rendered file; a P1 or P2 finding holds the release |
| **The schedule** | A person clicks Schedule | A robot fills in YouTube Studio, then a verifier reads Studio back to prove it |
| **After publishing** | Look at the views | Studio analytics are read at 24 hours and 7 days and turned into rules with an evidence count |

> [!NOTE]
> **Status: running every day.** The daily factory started on the night of 19 December 2026. As of 21 December the channel has nine pairs (a video plus its own Short): four from the hand-supervised batch that came first and five that the factory built on its own. The channel is small and its numbers are early, so the learning loop labels every rule `HYPOTHESIS` until three pieces agree. Every number on this page comes from YouTube Studio or from a file in this repository; where a number is not known, the page says so in words.

<img src="docs/assets/divider.svg" alt="" width="100%">

<a id="featured"></a>

## 🔥 Featured: the first breaking-lane pair

When a tool goes viral, the factory starts an extra builder with a 14-hour clock, because a trend loses value by the hour. The first one was **Anthropic's Rattle**, a verified programming language that had 23,000 GitHub stars in under three days. The pair was built, checked and scheduled in about 14½ hours.

<div align="center">

<table>
  <tr>
    <td valign="middle" align="center">
      <a href="https://youtu.be/gtkaSSie46I"><img src="docs/gallery/rattle-video-preview.webp" alt="Preview loop of the Rattle video: a chalkboard where one function is called with index 7 on a list of three, and the run-time check becomes a proof." width="100%"></a>
    </td>
    <td valign="middle" align="center" width="24%">
      <a href="https://youtube.com/shorts/rnd9glMmsE0"><img src="docs/gallery/rattle-short-preview.webp" alt="Preview loop of the Rattle Short: a thermal receipt printer with a typed headline and a counter that rolls from 1 to 0." height="330"></a>
    </td>
  </tr>
  <tr>
    <td align="center"><b><a href="https://youtu.be/gtkaSSie46I">Anthropic's Rattle: Out of Bounds? This Free Language Won't Build It</a></b><br><sub>1:35 · a slate chalkboard lecture, theme <code>slate</code></sub></td>
    <td align="center"><b><a href="https://youtube.com/shorts/rnd9glMmsE0">The Short</a></b><br><sub>0:30 · a thermal receipt, theme <code>thermal</code></sub></td>
  </tr>
</table>

<sub>Both previews are short silent loops cut from the finished files. Open the video for sound, the project's own README and the honest catch.</sub>

</div>

| Time | Chapter | What you will see |
|:---:|---|---|
| [0:00](https://youtu.be/gtkaSSie46I?t=0) | **Item 7 in a list of 3** | The same function called twice: a run-time check that crashes, and the README's own `Vec::at` that has no check at all |
| [0:14](https://youtu.be/gtkaSSie46I?t=14) | **What is Rattle?** | A free, Rust-like language from Anthropic, a research preview with over 23,000 stars in under three days |
| [0:29](https://youtu.be/gtkaSSie46I?t=29) | **How it works** | Contracts become proofs; the check does not disappear, it moves from run time to build time |
| [0:48](https://youtu.be/gtkaSSie46I?t=48) | **Demos** | A verified compiler, a verified zlib, a ray tracer, Linux booting on a formal x86 model |
| [1:08](https://youtu.be/gtkaSSie46I?t=68) | **The catch** | Research preview, not maintained, not security audited, and the README's own "do not use in production" |

> [!IMPORTANT]
> The BEFORE panel in this video is a recreated illustration of what a run-time bounds check produces, and the build-refusal screen is a constructed example. Both are labelled on screen and in the description. Every claim about Rattle itself comes from its README, its guide and its threat model.

<img src="docs/assets/divider.svg" alt="" width="100%">

<a id="gallery"></a>

## 🖼️ Gallery

Everything built so far (as of 21 December 2026): **nine videos and ten Shorts**, each with a look of its own. Click a picture to watch it.

### Videos

<table>
  <tr>
    <td width="33%" valign="top" align="center"><a href="https://youtu.be/WF1TVUDHgpE"><img src="docs/gallery/2026-12-19-deskdive.jpg" alt="DeskDive video thumbnail" width="100%"></a><br><b>DeskDive</b> · <code>sonar</code><br><sub>A descent through the glass layers of a desktop.</sub></td>
    <td width="33%" valign="top" align="center"><a href="https://youtu.be/kpBlz_A8zZ8"><img src="docs/gallery/2026-12-20-argus.jpg" alt="Argus video thumbnail" width="100%"></a><br><b>Argus</b> · <code>vhs</code><br><sub>A control-room wall of 96 CRT monitors watching a PC.</sub></td>
    <td width="33%" valign="top" align="center"><a href="https://youtu.be/Z3p5r17VLKU"><img src="docs/gallery/2026-12-21-liquidglass.jpg" alt="Liquid Glass UI video thumbnail" width="100%"></a><br><b>Liquid Glass UI</b> · <code>foil</code><br><sub>A trading-card pack that unwraps a glass shader kit.</sub></td>
  </tr>
  <tr>
    <td width="33%" valign="top" align="center"><a href="https://youtu.be/gtkaSSie46I"><img src="docs/gallery/2026-12-20-rattle.jpg" alt="Rattle video thumbnail" width="100%"></a><br><b>Rattle</b> · <code>slate</code><br><sub>A chalkboard where the bounds check becomes a proof.</sub></td>
    <td width="33%" valign="top" align="center"><a href="https://youtu.be/J0vttallpG8"><img src="docs/gallery/2026-12-19-meshtastic.jpg" alt="Meshtastic video thumbnail" width="100%"></a><br><b>Meshtastic</b> · <code>strata</code><br><sub>Laser-cut plywood terrain where a message is a wavefront of light.</sub></td>
    <td width="33%" valign="top" align="center"><a href="https://youtu.be/1rkrgvCmvpM"><img src="docs/gallery/2026-12-19-stellarium.jpg" alt="Stellarium video thumbnail" width="100%"></a><br><b>Stellarium</b> · <code>zenith</code><br><sub>A planetarium night that drags the clock 200,000 years.</sub></td>
  </tr>
  <tr>
    <td width="33%" valign="top" align="center"><a href="https://youtu.be/PA5za_d826E"><img src="docs/gallery/2026-12-20-tabletopbeamer.jpg" alt="TableTop Beamer video thumbnail" width="100%"></a><br><b>TableTop Beamer</b> · <code>beam</code><br><sub>A ceiling projector that draws fire and fog of war on a real table.</sub></td>
    <td width="33%" valign="top" align="center"><a href="https://youtu.be/DaabgL4ejW4"><img src="docs/gallery/2026-12-21-magnitude.jpg" alt="Magnitude video thumbnail" width="100%"></a><br><b>Magnitude</b> · <code>stacks</code><br><sub>A night library that is an AI model: 384 books are its experts.</sub></td>
    <td width="33%" valign="top" align="center"><a href="https://youtu.be/RiQB7z5O15Y"><img src="docs/gallery/2026-12-22-cloudlab.jpg" alt="Cloud Lab video thumbnail" width="100%"></a><br><b>Cloud Lab</b> · <code>voxel</code><br><sub>A pixel-voxel diorama built from a 2.8-million-number cloud.</sub></td>
  </tr>
</table>

### Shorts

Each Short has its own script and its own plates. It is never the video reframed to vertical.

<table>
  <tr>
    <td width="20%" valign="top" align="center"><a href="https://youtube.com/shorts/EUnqUbk78wI"><img src="docs/gallery/2026-12-19-deskdive-short.jpg" alt="DeskDive Short: a split-flap departure board" width="100%"></a><br><b>DeskDive</b><br><code>flap</code></td>
    <td width="20%" valign="top" align="center"><a href="https://youtube.com/shorts/tj9y6ilIKKc"><img src="docs/gallery/2026-12-20-argus-short.jpg" alt="Argus Short: a microscope slide where every process is a cell" width="100%"></a><br><b>Argus</b><br><code>lens</code></td>
    <td width="20%" valign="top" align="center"><a href="https://youtube.com/shorts/1qnxiSo1nXM"><img src="docs/gallery/2026-12-21-liquidglass-short.jpg" alt="Liquid Glass Short: frosted glass over an aurora" width="100%"></a><br><b>Liquid Glass</b><br><code>aurora</code></td>
    <td width="20%" valign="top" align="center"><a href="https://youtube.com/shorts/rnd9glMmsE0"><img src="docs/gallery/2026-12-20-rattle-short.jpg" alt="Rattle Short: a thermal receipt printer" width="100%"></a><br><b>Rattle</b><br><code>thermal</code></td>
    <td width="20%" valign="top" align="center"><a href="https://youtube.com/shorts/VbcqrXU9QQQ"><img src="docs/gallery/2026-12-19-meshtastic-short.jpg" alt="Meshtastic Short: a metro map with a punched ticket" width="100%"></a><br><b>Meshtastic</b><br><code>transit</code></td>
  </tr>
  <tr>
    <td width="20%" valign="top" align="center"><a href="https://youtube.com/shorts/WoGmg-2g8ag"><img src="docs/gallery/2026-12-19-stellarium-short.jpg" alt="Stellarium Short: a brass star wheel" width="100%"></a><br><b>Stellarium</b><br><code>planisphere</code></td>
    <td width="20%" valign="top" align="center"><a href="https://youtube.com/shorts/NOtgkTdck4g"><img src="docs/gallery/2026-12-20-tabletopbeamer-short.jpg" alt="TableTop Beamer Short: a projector's-eye view of a battlemap" width="100%"></a><br><b>TableTop Beamer</b><br><code>arcana</code></td>
    <td width="20%" valign="top" align="center"><a href="https://youtube.com/shorts/qf22_zK-MFE"><img src="docs/gallery/2026-12-21-magnitude-short.jpg" alt="Magnitude Short: a broadsheet front page" width="100%"></a><br><b>Magnitude</b><br><code>broadsheet</code></td>
    <td width="20%" valign="top" align="center"><a href="https://youtube.com/shorts/khzRvFIZsLo"><img src="docs/gallery/2026-12-22-cloudlab-short.jpg" alt="Cloud Lab Short: one cloud cut from paper" width="100%"></a><br><b>Cloud Lab</b><br><code>papercut</code></td>
    <td width="20%" valign="top" align="center"><a href="https://youtube.com/shorts/8r3flTXRBBY"><img src="docs/gallery/2026-12-18-fastanything-short.jpg" alt="Fast Anything Short: a benchmark bench" width="100%"></a><br><b>Fast Anything</b><br><code>bench</code></td>
  </tr>
</table>

<sub>Video pictures are the uploaded thumbnails; Short pictures are a frame from the hook. The full list of looks, with what each one is made of, is under [The look of every piece](#the-look-of-every-piece).</sub>

<img src="docs/assets/divider.svg" alt="" width="100%">

<a id="how-a-video-gets-made"></a>

## 🎞️ How a video gets made

```mermaid
%%{init: {"flowchart": {"nodeSpacing": 22, "rankSpacing": 30, "padding": 8, "subGraphTitleMargin": {"top": 6, "bottom": 6}}}}%%
flowchart TB
    subgraph W["1 · Write it"]
        direction LR
        T["Topic<br/>what people search"] --> F["Facts<br/>every row sourced"]
        F --> S["Script<br/>video + its own Short"]
        S --> V["Voice<br/>Kokoro, on the CPU"]
        V --> A["Timing<br/>word-level align"]
    end
    subgraph M["2 · Make it"]
        direction LR
        P["Plates<br/>TypeScript + WebGL"] --> R["Render<br/>headless Chrome"]
        R --> X["Mix + mux<br/>-14 LUFS"]
        SND["Sound<br/>music + SFX in code"] --> X
    end
    subgraph C["3 · Check, ship, learn"]
        direction LR
        G["Gates + critics<br/>code and reviewers"] --> U["Upload<br/>Studio robot"]
        U --> Z["Read-back<br/>Studio confirms"]
        Z --> N["Analytics<br/>24 h and 7 days"]
        N --> L["Playbook<br/>feeds the next topic"]
    end
    W --> M
    M --> C

    classDef core fill:#0A1019,stroke:#22D3EE,color:#F1F5F9,stroke-width:1.5px
    classDef make fill:#2A160B,stroke:#FF6B2C,color:#F1F5F9,stroke-width:1.5px
    classDef check fill:#10342B,stroke:#10B981,color:#F1F5F9,stroke-width:1.5px
    classDef learn fill:#24163F,stroke:#8B5CF6,color:#F1F5F9,stroke-width:1.5px
    class T,F,S,V,A core
    class P,R,X,SND make
    class G,U,Z check
    class N,L learn
    style W fill:#22D3EE14,stroke:#22D3EE,stroke-dasharray:4 4,color:#64748B
    style M fill:#FF6B2C14,stroke:#FF6B2C,stroke-dasharray:4 4,color:#64748B
    style C fill:#10B98114,stroke:#10B981,stroke-dasharray:4 4,color:#64748B
    linkStyle default stroke:#64748B,stroke-width:1.6px
```

Two loops close the circle: a critic's P1 or P2 finding sends the piece back to the plates, and the playbook feeds the next topic.

| ① Topic | ② Facts | ③ Script | ④ Voice | ⑤ Plates |
|:---:|:---:|:---:|:---:|:---:|
| Trending tools from GitHub, Hacker News and vidIQ search demand | A table of claims, each with a primary-source URL and a date | About 17 lines and 240 words for a video, 80 words for a Short | Kokoro-82M, one take per sentence, Whisper listens back | One scene per line, drawn as a function of time |

| ⑥ Render | ⑦ Sound | ⑧ Gates | ⑨ Critics | ⑩ Ship and learn |
|:---:|:---:|:---:|:---:|:---:|
| Headless Chrome, 3 to 12 motion-blur samples, resumable parts | Music, effects and ducking, all synthesised | Loudness, peak, freeze, captions, lint | Independent reviewers score the rendered file | Schedule, read back, measure, update the playbook |

<details>
<summary><b>Every step in detail</b> (what each tool does and where it lives)</summary>

<br>

1. **Topic.** `trend_scan.py` reads Hacker News, GitHub trending and new risers every three hours and scores each candidate by attention, recency and how well the tool shows on screen. `vidiq.py` adds search demand through vidIQ's official MCP server, behind a credit budget. `topic_claim.py` refuses a tool the channel already covered, a repeated category, and a second AI topic within 24 hours.
2. **Facts.** Every spoken or shown claim maps to a row in `FACTS.md` with a primary-source URL: the README, the docs, the release page, the licence file, the project's own benchmark. Marketing claims are attributed ("the project's README says"). Stars and releases are re-fetched right before the upload.
3. **Script.** A 90-second video is a hook, how it works, one wow, an honest catch and a sign-off. A Short is its own idea with its own script and plates; it is never a reformat of the video. Titles start with the tool's exact name, because 69 to 85 % of a video's views come from YouTube search.
4. **Voice.** [`tts_kokoro.py`](Motion_as_kit/analysis/tts_kokoro.py) makes one take per sentence on the CPU, with the lines around it as context. faster-whisper listens back and a take that does not match is made again at a slightly different speed. Voices can be blended, and each line's first word can snap to the music's beat grid. Earlier episodes used Chatterbox and then ElevenLabs; the channel went local so a voice costs nothing and every take can be checked.
5. **Timing.** [`align_vo.py`](Motion_as_kit/analysis/align_vo.py) force-aligns the script to the audio with wav2vec2, so every word has a start and an end and each animation lands on the word it illustrates.
6. **Photos.** When a real object helps (a console, a circuit board, a graphics card), its photo comes from Wikimedia Commons under a free licence and is credited in the description. [`cutouts.py`](Motion_as_kit/analysis/cutouts.py) keys out the background and turns it into a sticker, a print or a torn clipping.
7. **Plates.** Each line gets a scene in the episode's `scenes/`, built on the shared kit in [`app/src/scenes/`](Motion_as_kit/app/src/scenes/). A plate is a pure function of time, so it renders the same on any machine. Anything the channel drew that is not the tool's real output is tagged ILLUSTRATION on screen.
8. **Render.** [`render-node.mjs`](Motion_as_kit/app/scripts/render-node.mjs) drives headless Chrome and pipes frames to ffmpeg. A central queue (`rq`) fans each job out over the VM's cores in resumable parts, so a crash costs one part, not the whole video.
9. **Sound.** [`synth_*.py`](Motion_as_kit/analysis/) writes a music bed in one of twelve moods and a sound-effect kit from code; [`sfx_mix.py`](Motion_as_kit/analysis/sfx_mix.py) lands a sparse set of effects on the beats that matter (a transition per cut, an impact on a reveal, a riser, one signature sound), keeps them well under the voice and ducks the music under the voice to -14 LUFS. The `sfx_density` and `voice>sfx` gates hold the line.
10. **Captions.** [`make_srt.py`](Motion_as_kit/analysis/make_srt.py) writes the word timings as an SRT file, so the captions spell names and numbers the way the screen does.
11. **Gates, critics, upload.** See [Quality gates](#quality-gates). The robot [`ytauto`](yt-automation/) fills in YouTube Studio; the title puts the search phrase first, the first two lines of the description repeat it, and the description ends with three hashtags (plus #Shorts on a Short). A verifier reads the Visibility card, the title and the description back.

</details>

<a id="the-look-of-every-piece"></a>

<details>
<summary><b>The look of every piece</b> (what each video and Short is made of, and the theme list)</summary>

<br>

Each line of a script gets its own scene in the episode's `scenes/`, built on the shared toolkit in [`app/src/scenes/`](Motion_as_kit/app/src/scenes/). For example:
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
- Rattle: a slate classroom chalkboard under a warm lamp, drawn by an invisible hand ([`main.ts`](Motion_as_kit/episodes/2026-12-20-rattle/scenes/main.ts)). One call, item 7 of a list of three, is chalked twice: BEFORE, a typical run-time bounds check typed in red that crashes (the slate cracks and an eraser wipes it away), and AFTER, the README's own `Vec::at` with no bounds check and a contract row that the caller must prove. Seven boards slide up with a slow camera push and drifting chalk dust, and a glowing chalk tip sparks wherever a stroke is being drawn; a counter climbs past 23,000 stars, the README's reason sits on a taped card under a mint highlighter, a check token flies from run time to build time, a paper card carries the zlib bars, the project's own ray-traced room is taped on, and THE CATCH is red chalk. Every invented diagram is tagged ILLUSTRATION and the spoken word sits on a yellow chalk underline;
- the Rattle Short: a thermal-receipt printer. Tickets tear off one after another under a warm lamp: a typed headline and a run-time counter that rolls from 1 to 0, the README's own function, a BEFORE ticket stamped CRASHED (an illustration), a ruler of cells with a proof gate that stops index 7 and a BUILD REFUSED stamp (a constructed example), then the licence, the maker and the stars on their own tickets, the catch in red and the caller's proof in green. Captions print on label tape under the printer, and the last ticket is the first again so it loops ([`main.ts`](Motion_as_kit/episodes/2026-12-20-rattle-short/scenes/main.ts)).
- TableTop Beamer: a ceiling projector over a dark game table, in real three.js perspective ([`main.ts`](Motion_as_kit/episodes/2026-12-20-tabletopbeamer/scenes/main.ts)). The hook is a fire that follows a token across a hex board, then the camera climbs the projector's beam to the lens; a projection shader keeps every effect as light that falls on whatever stands on the table. Mint hexagons snap onto the rooms as the optional camera calibrates, a counter climbs to 24 piece types, and a callout diagram walks the PC, the Raspberry Pi and the projector (its labels are projected with the camera of each frame, so they stay one crisp label while the camera whips back). A mirror-per-pixel card shows why a DLP projector's black pixels send out almost no light. The RPG part swaps the board for a painted map with fog of war, fire, ice and water brushes, inch rulers and a castle cutout. The catch is three numbered hardware items, a 327-of-350 card and a hobby-project stamp. The recreated dashboards and the map are tagged ILLUSTRATION, the captions are plain light type under the table, and a band of light sweeps along the title and the closing lockup.
- the TableTop Beamer Short: a projector's-eye view of a real table ([`main.ts`](Motion_as_kit/episodes/2026-12-20-tabletopbeamer-short/scenes/main.ts)). A violet fog of war lies over a painted map and a circle of light opens as the hook is said; fire, ice and water brushes are drawn stroke by stroke with their own rings, then a cone and a circle measured in real inches and a castle cutout that drops onto the table. THE CATCH is three neon light icons (the DLP projector, the Pi, the PC) with the README's own spec labels, then the title lockup and the subscribe card, and the last frame feeds the first, so it loops. The captions are projected text cut by a faint micromirror grid, with the spoken word flashing cyan.
- Magnitude: a night library that is an AI model ([`main.ts`](Motion_as_kit/episodes/2026-12-21-magnitude/scenes/main.ts)). 384 books on a wall are the experts of a 249 GB model; the reading desk and its lamp are the graphics card, a book cart is RAM and the stacks are the SSD. On "it runs" seven lit experts walk to the desk, the project's own benchmark is typed onto three index cards with speed bars on one scale, three borrower slips get agent chips and a cursor click, and the catch cards end on a gauge that counts up to 70 % of the frontier. Everything we drew is tagged ILLUSTRATION; the numbers are the project's own, dated.
- the Magnitude Short: a broadsheet front page, THE DAILY TOKEN ([`main.ts`](Motion_as_kit/episodes/2026-12-21-magnitude-short/scenes/main.ts)). "A 44 GB AI model. A 12 GB graphics card." is typed under an EXTRA stamp while a 12 to 44 GB counter overruns its bar; ink blots and tear-offs turn the page into a clipping with a FREE sticker, a 384-cell grid with TOKEN counters, tier rows, a benchmark receipt, an orange 77 TOK/S flood, a WE DID NOT RUN IT stamp and a red SLOW SSD page, and the last frame is the first, so it loops.
- Ladybird: a night city of processes, in real three.js ([`main.ts`](Motion_as_kit/episodes/2026-12-20-ladybird/scenes/main.ts)). Three dark towers stand for Chrome, Firefox and Safari, then the name raises a lit fourth and the camera lifts to an isometric city: one building per kind of process in the project's docs, each placed by a light streak from the hub. Sandbox domes ring on a spoken word, a hostile page's beam stops at its dome, the compositor crashes and the hub starts a new one, and a renderer opens into the five stages that turn HTML into pixels. The release card shows the project's own uBlock Origin first-start numbers, 19.2 s before and 2.7 s now, the catch is amber, and a roadmap band closes it. Every drawing is tagged ILLUSTRATION, and the captions are bold type with the spoken word on a cyan pill;
- the Ladybird Short: a brutalist poster about site isolation ([`main.ts`](Motion_as_kit/episodes/2026-12-20-ladybird-short/scenes/main.ts)). Raw concrete slabs wipe in like formwork (planks, a rising pour, hazard-tape swipes), a black band carries the captions with the spoken word on an acid-yellow pill, and the headline is typed from the first frame: WHAT IF A WEBSITE TURNS HOSTILE? Twelve sealed rooms each hold a live mini-page; one turns red, the camera dives into it and it pushes at its wall three times; the image decoder splits off into its own sealed cell, ALPHA lands on a caution slab, and a cursor picks a site for the closing question. The last frame is the first again, so it loops.
- SolidCraft: a maker's bench at night, in real three.js ([`main.ts`](Motion_as_kit/episodes/2026-12-21-solidcraft/scenes/main.ts)). A glowing HEIGHT counter runs from 24 to 32 MM while a teal Raspberry Pi 4 case rebuilds on a cutting mat (a finite printed sheet with a border, centimetre numerals and a protractor); the title is printed on label tape, a recreated repo card counts its dated stars and rings the licence, and the history rewinds to an empty design so that the demo's nine steps rebuild the case along a timeline strip. A recreated Parameters card takes a new height and the timeline replays from the first step that uses it. Gears, a folding bracket and a printed case are our own drawings of the README's feature list, and THE CATCH is three tape tags with a hazard bar and their source lines. Everything we drew is tagged ILLUSTRATION, and the captions print on label tape with the spoken word in aqua.
- the SolidCraft Short: a stencilled work order worked off panel by panel, in Canvas2D with an isometric case ([`main.ts`](Motion_as_kit/episodes/2026-12-21-solidcraft-short/scenes/main.ts)). One panel at a time sits over an ink caption slab with a licence-and-stars badge, and 18 cuts (colour floods, dropping plates, hazard-stripe wipes, venetian slats) bring a new picture about every two seconds. "FREE CAD. ONE NUMBER." is typed while the Pi 4 case assembles itself on an ink grid and a 24 MM counter rolls to 32 as it rises; then REDRAW IT ALL is struck out and stamped NOT NEEDED. A redrawn GitHub page, the demo's eight steps with a stamp each, nine feature tiles on a timeline and a Parameters dialog that types 32 lead to the catch: two plates quoting the docs and the disclaimer. The last 0.9 s rewind the case into the empty grid and the first 0.3 s of the hook close the loop. Captions are word by word with the keyword on a yellow pill.
- Cinetic: ink on cream print stock ([`main.ts`](Motion_as_kit/episodes/2026-12-22-cinetic/scenes/main.ts)). A procedural splash of paint sits behind one word, and changing one word in a line of code (`ink = "Cobalt"` to `"Coral"`) sends a new ink travelling through it; ink floods open the sections. A redrawn repository card collects the licence, the stars and the GitHub Trending rank, the brief is typed into a recreated prompt, three inks and eight effect demos play on small cards, and a dark slide holds the project's own test numbers (7 of 23 blind wins, time and token bars) before the catch. Everything recreated is tagged ILLUSTRATION.
- the Cinetic Short: a gallery wall at night in a tall frame ([`main.ts`](Motion_as_kit/episodes/2026-12-22-cinetic-short/scenes/main.ts)). The framed print is the project's Jump example, redrawn: one word of code on the museum placard repaints it (Cobalt, Coral, Lagoon) as the camera pushes in, then ink splashes and hard cuts move between the brief, the four helps, the GitHub page and the catch, and a splash of cobalt at the end closes the loop.
- TECHO5: a walnut shelf at night, in real three.js ([`main.ts`](Motion_as_kit/episodes/2026-12-22-techo5/scenes/main.ts)). A generic smart display plays invented sponsored cards in cold blue while Amazon's own help page is quoted and stamped REMOVE IT; on "without Amazon" the camera pulls back, a floor lamp clicks on, the wall floods amber and the same screen shows TECHO5's clock. Its screens then play full frame, a server box answers "Alexa", four install cards light one by one, a sunrise rises in the dark room, THE CATCH turns the display into a brick, and a before and after split grows back into the room. Everything recreated is tagged ILLUSTRATION; the subscribe card appears at the end only.
- the TECHO5 Short: a wall of pasted posters in Canvas2D ([`main.ts`](Motion_as_kit/episodes/2026-12-22-techo5-short/scenes/main.ts)). Each beat is one poster torn off or slapped on: Amazon's quote about the ads, the licence and stars ringed while Fire OS and Alexa are ripped out, your clock, photos, weather and smart home, AirPlay, cameras and a sunrise, a two-part catch with hazard tape and a brick, and a split poster asking whether you would risk it; the first poster slaps back on so it loops.
- NOCA: a night office wall of eight lit agent monitors, in real three.js ([`main.ts`](Motion_as_kit/episodes/2026-12-23-noca/scenes/main.ts)). The camera pulls back from one screen to eight as one terminal starts eight tasks, then the demos are recreated full screen (a missing chip dragged into a circuit board and routed, a 3D part rebuilt from a video, a train trip on a mock site). The eight screens freeze on "distrust", a glass sandbox slams shut around the agent's pointer under NVIDIA's line that it cannot be trusted to limit itself, five controls play as diagrams (one a second window covering the button and a refused click, with the check's limit written under it), the benchmark bar drops from the 88.1% level to 44.4%, and the catch ends on a separate machine. Everything recreated is tagged ILLUSTRATION.
- the NOCA Short: a video referee's replay check ([`main.ts`](Motion_as_kit/episodes/2026-12-23-noca-short/scenes/main.ts)). It opens on the ruling, CLICK REFUSED, then replays a mail draft as another window jumps over the Save button, zooms into the blind click in slow motion and runs the window check with its limit under it. A five-control scoreboard, a sandbox the keys bounce off, a redrawn repository card and a referee holding up a yellow card for the catch follow, and the ruling slides back on so it loops. The window and check graphics are illustrations.
- scrcpy: a sunlit desk in real three.js ([`main.ts`](Motion_as_kit/episodes/2026-12-23-scrcpy/scenes/main.ts)). The phone's screen flies off a stand into a window on the monitor, a message typed on the keyboard lands on both, a file dragged onto the window dives into the phone, and the mirrored camera films the real mug on the desk. Three setup steps follow (the official page, a fake one crossed out, Allow), the cable comes out once `scrcpy --tcpip` has run, video frames and click chips travel on two dotted arcs, and the catch is acted out on the phone's Allow prompt. Everything recreated is tagged ILLUSTRATION.
- the scrcpy Short: die-cut stickers on colour floods ([`main.ts`](Motion_as_kit/episodes/2026-12-23-scrcpy-short/scenes/main.ts)). A buzzing "Dinner at 8?" opens it, the screen peels onto a PC, the reply is typed on a real keyboard and answered, then drag and drop, the `--record` command, NO ROOT and NO APP stamps, a phone-to-PC diagram, the name, a repository card, three setup steps and THE CATCH; the question card peels back to the hook so it loops.
- Blood: a motorsport timing wall over a 3D code city in real three.js ([`main.ts`](Motion_as_kit/episodes/2026-12-24-blood/scenes/main.ts)). A skyline of blocks stands for 3.6 million lines; one changed line turns red, only what depends on it rises in purple along arcs while unaffected tests are marked skipped, and the blocks lift off to spell BLOOD. Panels then float over the city with code from the README and docs, a side-by-side race with ripgrep at the project's measured speeds, a yellow-flag catch and build bars where Cargo wins by far. Recreated screens are tagged ILLUSTRATION.
- the Blood Short: a stadium scoreboard at night ([`main.ts`](Motion_as_kit/episodes/2026-12-24-blood-short/scenes/main.ts)). An LED board counts 3,600,000 lines, asks how fast, lights 0.2 s, runs a grid of SKIP and RUN test lamps and the repository card, then THE CATCH, a 9.5 s against 0.74 s rebuild readout and a pre-alpha warning, and flips back to the first frame so it loops.
- Immich: a holiday-night photo archive in real three.js ([`main.ts`](Motion_as_kit/episodes/2026-12-24-immich/scenes/main.ts)). A swarm of 640 photo cards regroups for every line: results for "dog in the snow", a flight out of their cloud into your own server, a phone backup, the timeline, faces, a night map, a vortex that collapses into one print before it turns into numbers, a turning halo behind the version 4 features and your photos orbiting the server for THE CATCH. The app's screens are recreated from its docs and tagged ILLUSTRATION.
- the Immich Short: kinetic cards over a camera roll that scrolls behind every beat ([`main.ts`](Motion_as_kit/episodes/2026-12-24-immich-short/scenes/main.ts)). WHERE'S THAT PHOTO? opens on a pile of prints, the found dog flies on to the name card, cards push, drop, rise and zoom through while soft prints swing past, the words and photos meet in a small turning 3D space, and Nut the helper acts out each line before it loops.
- Hacker News Undocumented: a desk under a UV torch in real three.js ([`main.ts`](Motion_as_kit/episodes/2026-12-25-hnrules/scenes/main.ts)). A recreated front page poses its riddles in room light (a greyed comment, a sinking story), then the same page under the torch shows the list's rules as glowing invisible ink. Camera flights cross the desk to a comment thread, the second-chance pool, a karma meter, two clocks and the official pages; Christmas turns the top bar red before a before-and-after split. Stories and user names are made up and tagged ILLUSTRATION.
- the Hacker News Short: a switchboard under a recreated page ([`main.ts`](Motion_as_kit/episodes/2026-12-25-hnrules-short/scenes/main.ts)). Four toggles each power a different page (latest, over, pool and the 25 December colours), the lamp colour runs up a cable into the panel's bezel, GOOD POSTS GET MISSED is stamped word by word, and every switch is thrown back off so it loops.
- WLED: a snow-globe house at night in real three.js ([`main.ts`](Motion_as_kit/episodes/2026-12-25-wled/scenes/main.ts)). The roof strip counts down to 2027 and the sky fills with fireworks, then the camera glides from the gable to a workbench where an ESP32, a 5 V supply, a fuse and a strip are wired, flashed and joined to Wi-Fi. Back at the house a recreated phone repaints it with colours, segments and presets, a Time setup card runs the countdown to zero, and the power catch, a checklist and the 16.1.0 security update close it. The sky clock and fireworks are ours; everything recreated is tagged ILLUSTRATION.
- the WLED Short: a theatre-marquee stage in the kinetic style ([`main.ts`](Motion_as_kit/episodes/2026-12-25-wled-short/scenes/main.ts)). A countdown in a lit window opens it, then one hero card per beat: the wiring, a phone running WLED's real effect names across a big strip, the power catch, and a 00:02, 00:01 climax that fires full-frame fireworks on "zero". Nut the helper acts out each line, and it loops.
- DSH Go: a brass pneumatic-tube post office in real three.js ([`main.ts`](Motion_as_kit/episodes/2026-12-26-dshgo/scenes/main.ts)). A coding agent stops on its terminal and its question rides a paper capsule through glass tubes to a phone, where a recreated approval card is tapped Allow once or Decline. Brass name plates list the agents it drives, then come phone control with its passwords-and-payments rule, a computer paired over SSH or by scanning a code, Steer and Queue, a honeycomb Agent Hive and THE CATCH as paper slips. Recreated screens are tagged ILLUSTRATION.
- the DSH Go Short: an enamel-tiled tube station ([`main.ts`](Motion_as_kit/episodes/2026-12-26-dshgo-short/scenes/main.ts)). YOUR AGENT STOPPED. slams in over a waiting clock, the question capsule drops to the phone and the card is answered with a tap, the agents slot in as brass plates, then the licence and stars card, THE CATCH and a closing question that loops back to the first frame.
- Free My TV: a night living room lit by the TV, in real three.js ([`main.ts`](Motion_as_kit/episodes/2026-12-26-freemytv/scenes/main.ts)). The same TV shows a stock Google TV home with a sponsored banner, then Free My TV's home over the same apps: a glass shelf, picks, inputs and weather, and a dark look at sunset. Three setup steps, the one-button way back and THE CATCH (LG and Samsung TVs keep their own home screen, casting stops on a Chromecast with Google TV) follow. Recreated screens are tagged ILLUSTRATION.
- the Free My TV Short: a remote as the actor ([`main.ts`](Motion_as_kit/episodes/2026-12-26-freemytv-short/scenes/main.ts)). Each press of its orange Home button sends an infrared wave that repaints the wall and turns the screen above: Google's own help line, the old home screen dropping into a drawer (switched off, not uninstalled), the glass shelf, the picks, a licence-and-stars card, the Original switch and THE CATCH, then the first frame again so it loops.
- the GNM Head Short: a sculptor's atelier in real three.js ([`main.ts`](Motion_as_kit/episodes/2026-12-28-gnm-short/scenes/main.ts)). Google's real head mesh, computed by its own code from the official weights, stands as a porcelain bust on a plinth before seamless colour sweeps. A cursor drags live slider values and the face changes, SMILE, WINK and PUCKER arrive as giant words, an x-ray front shows the eyeballs, teeth and tongue, then a licence-and-stars card, THE CATCH as raw grey clay, a recreated browser demo and a closing question that loops back to the first frame.
- the LocalSend Short: air-mail postcards in the kinetic style ([`main.ts`](Motion_as_kit/episodes/2026-12-29-localsend-short/scenes/main.ts)). An email to yourself is crossed out and drops its photos back into the iPhone, one folds into a paper plane that flies to a Windows PC, then pick, tap and Accept in the recreated app, NO CABLE / NO CLOUD / NO ACCOUNT stamps, the platforms, a licence-and-stars card, the Wi-Fi trick, THE CATCH and a closing question that loops back to the first frame. Recreated screens are tagged ILLUSTRATION.
- the Have I Been Pwned Short: hard cuts between flat colour cards around real screenshots of haveibeenpwned.com, composited in Python with PIL and ffmpeg ([`compose.py`](Motion_as_kit/episodes/2026-12-30-pwned-short/compose.py)). P@ssw0rd opens it with its 6,421,554 leak count, account chips show the reuse risk, the real check page zooms in for typing and out for the tap, the red result lands, a panel shows that only five characters of a scrambled code are sent, then change it, one password per site, NOT FOUND ≠ STRONG and a question that runs back into the first frame. Our own graphics are tagged as illustrations.
- 7 Free Websites: headless-Chrome recordings of the seven sites in a rounded window on a soft pastel backdrop, one accent colour per item, chapter cards, highlight rings, a drawn cursor, price and size-bar cards and before/after wipes, composited in Python with PIL and ffmpeg ([`compose.py`](Motion_as_kit/longform/compose.py), shot list in [`storyboard.py`](Motion_as_kit/episodes/2026-12-29-freewebsites/storyboard.py)). The husky howl and a voice memo before and after AudioMass are the real demo sounds, over a lofi bed rendered in parts ([`make_bed.py`](Motion_as_kit/longform/make_bed.py)).
- the 7 Free Websites Short: a vertical cut of item one: surfers vanish from a beach photo as Photopea's healing brush paints them out, under a "REMOVE PEOPLE FOR FREE" headline, with a price card, keyword-pill captions and a grid of the other six sites ([`vertical.py`](Motion_as_kit/longform/vertical.py)).
- the keybr Short: hard cuts between flat colour cards around real screenshots of keybr.com, composited in Python with PIL and ffmpeg ([`compose.py`](Motion_as_kit/episodes/2026-12-31-keybr-short/compose.py)). It opens on the practice text with typos ringed in red over a keyboard with its F and J bumps marked, pulls back from the bumps to the typing and hand diagrams, lights the six start letters as they are timed, holds a music drop before the slowest letter turns orange and flies into "R EVERYWHERE", flips two locked letters open, then the catch and a question that loops back to the first frame. Headlines, rings, stickers and captions are our own graphics.
- 9 Chrome Features: real screen recordings of Chrome 159 on a desktop driven by a small recorder ([`desktop.py`](Motion_as_kit/longform/desktop.py)), so the tab strip, menus and Google Lens are Chrome's own. They sit on a soft pastel backdrop with one accent colour per item, chapter cards, highlight rings, a drawn cursor, key tiles and a nine-tile recap, composited in Python with PIL and ffmpeg ([`compose.py`](Motion_as_kit/longform/compose.py), shot list in [`storyboard.py`](Motion_as_kit/episodes/2026-12-31-chrometricks/storyboard.py)).
- the Chrome Short: a vertical cut of item nine ([`short_board.py`](Motion_as_kit/episodes/2026-12-31-chrometricks-short/short_board.py)). A handwritten opening-hours sign turns into pasted text under "PHOTO TO TEXT, NO TYPING": right-click, Google Lens, a box around the hours, Copy text, all seven days in Notepad, then the catch and a pointer to the full list, with keyword-pill captions and a music drop before the result ([`vertical.py`](Motion_as_kit/longform/vertical.py)).
- the City Roads Short: maps exported by city-roads itself and real screenshots of the site, composited in Python with PIL and ffmpeg ([`compose.py`](Motion_as_kit/episodes/2027-01-01-cityroads-short/compose.py)). It opens pulling back from every road in Paris in gold on midnight navy, flips through the shapes of London, Manhattan, Chandigarh, Barcelona and Amsterdam, searches Mumbai, dives to the sea bridge crossing its harbour, turns the grey map gold on midnight blue with the site's colour pickers, then holds it on a phone outline and loops back with a question. Headlines, stickers, the bridge highlight, tap rings, captions and the phone outline are our own graphics.
- the workout.cool Short: real screenshots of workout.cool, cropped and composited in Python with PIL and ffmpeg ([`compose.py`](Motion_as_kit/episodes/2027-01-02-workoutcool-short/compose.py)). It opens on "PAID FOR THE GYM?" over the site's body map with the chest lit, crosses out the kit a busy gym would take, taps muscles on the map, grows the first of six moves into its written steps, logs a set, shows the free and Premium lines with the catch, switches to Bodyweight for home and asks which muscle comes first. Headlines, stickers, the crosses, tap rings, highlights, the tick, captions and the subscribe card are our own graphics.

Every video and Short now ends with the channel's subscribe motion graphic ([`_subscribe.ts`](Motion_as_kit/app/src/scenes/_subscribe.ts)): the Tool Man card rises, a cursor clicks Subscribe and rings the bell. The videos also show a smaller version partway through.

Each episode picks a theme in `episode.json`: `signal` (ink and orange), `blueprint` (navy and cyan), `pop` (yellow paper, black and pink), `scope` (oscilloscope green), `riso` (risograph pink and blue), `collage` (paper, ink and red marker), `glitch` (black, hot pink and cyan), `kraft` (kraft paper, red marker, lime), `court` (electric blue, chalk white, lime), `comic` (newsprint, ink, comic red and yellow), `chat` (a messaging screen), `keynote` (a navy keynote stage, orange and violet), `retro` (a 90s teal desktop with grey windows), `viewport` (a CAD viewport: graphite, grid, printer orange), `manual` (an assembly manual: white paper, black lines, yellow), `swiss` (editorial: warm paper, black grotesk, vermilion), `quiz` (a quiz-show stage: indigo, gold, orange and green), `cinema` (a film set: a dark stage, tungsten amber, REC red), `sketchbook` (cream paper, graphite, watercolour), `axon` (a dark drafting canvas, hairlines, one coral accent), `artboard` (a design tool's light canvas, selection blue), `sat` (a spy-satellite feed with sensor modes), `dossier` (a classified file on a walnut desk, red stamps), `bench` (a profiler on a lab bench: near-black blue, graph paper, signal orange for slow, green for verified), `sonar` (a descent through the deep sea: abyss teal, sonar pings, sodium amber for depth), `flap` (a split-flap departure board: charcoal flaps, warm white, amber, green ON TIME, red DELAYED), `vhs` (a CCTV / VHS camcorder: cold grey phosphor, burned-in timecode, REC red), `lens` (a microscope slide: a bright field in a dark eyepiece, pink and purple stains), `foil` (a trading-card pack on a plum table: cream stock, gold foil, holographic glints), `aurora` (frosted glass over an aurora gradient: indigo, violet, pink, mint), `voxel` (a voxel diorama at a pastel sunrise: indigo shadows, coral, butter, mint), `papercut` (layers of cut paper with soft shadows: dusk blue, gold light), `zenith` (a planetarium dome at night: blue-black sky, starlight white, star gold, ice-blue guides), `planisphere` (a brass-and-paper star wheel on a dark desk: cream stock, navy ink, vermilion, brass), `slate` (a chalkboard in a dark lecture hall: green-black slate, chalk white, yellow chalk for the contract, mint for the proof, red chalk for the crash), `thermal` (a till receipt on a dark counter: thermal-paper white, black print, red stamps, proof green), `beam` (a game table in a dark room lit only by a ceiling projector: blue-black room, projector white, fire orange, calibration mint), `arcana` (the projector's-eye view of a battlemap: light on pure black, arcane-fog violet, template cyan), `isocity` (an isometric night city on a floating baseplate: indigo ink, cool bone, cyan data packets, amber windows, mint for sandboxed, red for hostile), `brutal` (a brutalist poster: raw concrete, black rules, hazard orange, acid-yellow pills, red stamps), `filament` (a maker's bench at night: near-black desk, PETG teal, hot-end orange), `stencil` (industrial work-order graphics: hazard yellow on black, steel greys, alarm red for the catch, PETG teal), `inkwell` (cream print stock and ink black with cobalt, coral, lagoon and tangerine), `museum` (a gallery wall at night: plum black, a warm spot, brass labels, a cream ink print), `hearth` (a walnut shelf at night: a cold blue ad screen turning hearth amber), `wheatpaste` (a wall of pasted posters: black paste, paper white, poster red and caution yellow), `nightshift` (a night office: deep blue-black, coral pointers, mint for done), `replay` (a video-referee replay: broadcast navy, ruling yellow, card red and cyan check lines), `daylight` (a sunlit desk: warm cream and wood, cobalt and tangerine) `sticker` (die-cut stickers on flat floods of hot pink, orange, lime and plum), `pitwall` (a motorsport timing wall: carbon ink, sector purple, flag red and amber), `scoreboard` (a stadium LED board at night: amber dot matrix, green lamps, red warnings), `keepsake` (a holiday-night photo archive: indigo-black, photo-paper white, search blue and fairy-light amber), `frost` (deep pine winter green with coral, gold and mint), `blacklight` (a dark desk under a UV torch: violet-black, warm paper and glowing invisible ink), `switchboard` (a steel switch panel: gunmetal, cream, amber lamps and Christmas red), `snowglobe` (a house in falling snow at night: deep navy, warm LED gold, ember and mint) `marquee` (a New Year's Eve theatre marquee: deep plum, bulb yellow, warm cream and teal), `pneumatic` (a brass pneumatic-tube post office: walnut, brass, glass and paper capsules), `tubestation` (an enamel-tiled tube station: teal tiles, brass pipes and coral signs), `primetime` (a night living room lit by the TV), `clicker` (a TV over a big remote on cream, with an orange Home button), `atelier` (a sculptor's studio: a porcelain bust on a plinth against saturated seamless backdrops), `airmail` (cream air-mail paper, striped postcards and a folded-paper plane) `lockbox` (a password alarm: midnight navy, security yellow, coral and leak red, mint all-clear), `keycap` (a night desk: ink, keycap cream and unlocked-letter lime), `sunroom` (a soft pastel backdrop per item with navy type, for real screen recordings), `goldleaf` (every road drawn in gold on midnight navy, for real map exports) or `volt` (a gym poster: volt lime, near-black ink and coral tap rings).

</details>

<img src="docs/assets/divider.svg" alt="" width="100%">

<a id="the-daily-factory"></a>

## 🏭 The daily factory

The factory is plain Python plus a few Copilot CLI agents, running on **one 16-vCPU, 64 GB virtual machine** under `tmux` and `cron`. Nothing depends on a laptop being open.

```mermaid
%%{init: {"flowchart": {"nodeSpacing": 22, "rankSpacing": 30, "padding": 8, "subGraphTitleMargin": {"top": 6, "bottom": 6}}}}%%
flowchart TB
    subgraph D["Decide (plain Python, no AI)"]
        direction LR
        CRON["cron<br/>every 10 minutes"] --> SUP["Supervisor<br/>one pass, never raises"]
        SUP --> RUN["Runway<br/>6 pairs scheduled ahead"]
        SUP --> TREND["Trend scan<br/>Hacker News, GitHub, vidIQ"]
        TREND -->|breaking trend| PRIO["Priority queue<br/>14 h box"]
    end
    subgraph B["Build (Copilot CLI sessions)"]
        direction LR
        BUILD["Pair builders<br/>up to 3 at once"] --> RQ["Render queue<br/>one machine, many parts"]
        RQ --> GATE["Gates + critics<br/>or the run FAILs"]
        GATE --> UP["Upload + read-back<br/>Studio robot"]
    end
    subgraph S["Ship and learn"]
        direction LR
        SLOT["Slots (IST)<br/>14:00 video, 16:00 Short<br/>20:00 video, 22:00 Short"] --> PUB["YouTube publishes<br/>at the slot"]
        PUB --> DIGEST["Analytics<br/>24 h and 7 days"]
        DIGEST --> RETRO["Retro + playbook<br/>feeds the next topic"]
    end
    D --> B
    B --> S

    classDef core fill:#0A1019,stroke:#22D3EE,color:#F1F5F9,stroke-width:1.5px
    classDef make fill:#2A160B,stroke:#FF6B2C,color:#F1F5F9,stroke-width:1.5px
    classDef check fill:#10342B,stroke:#10B981,color:#F1F5F9,stroke-width:1.5px
    classDef learn fill:#24163F,stroke:#8B5CF6,color:#F1F5F9,stroke-width:1.5px
    class CRON,SUP,RUN,TREND core
    class BUILD,PRIO,RQ make
    class GATE,UP,SLOT,PUB check
    class DIGEST,RETRO learn
    style D fill:#22D3EE14,stroke:#22D3EE,stroke-dasharray:4 4,color:#64748B
    style B fill:#FF6B2C14,stroke:#FF6B2C,stroke-dasharray:4 4,color:#64748B
    style S fill:#10B98114,stroke:#10B981,stroke-dasharray:4 4,color:#64748B
    linkStyle default stroke:#64748B,stroke-width:1.6px
```

Plain Python decides what to build, Copilot sessions build it, the gates decide whether it ships, and the playbook feeds the next topic.

| | Piece | What it does |
|:---:|---|---|
| 🧭 | **Supervisor** | Runs from cron every 10 minutes and after a reboot. Keeps the tmux session, the render queue and the upload cron alive, starts builders when the runway is short, restarts dead or stuck ones, enforces time boxes and cleans the disk. It never raises: every error is logged and the pass ends. |
| 📅 | **Slots** | Two pairs a day: video 14:00 + Short 16:00 and video 20:00 + Short 22:00 IST. A free slot is claimed atomically; a breaking pair may take an earlier slot and move one unpublished evergreen pair later, with every move read back from Studio. |
| 🔥 | **Breaking lane** | When a tool goes viral (a Hacker News story over 400 points, thousands of stars in days, a top trending spot) the supervisor starts one extra builder with a 14-hour box, because a trend loses value by the hour. |
| 🧱 | **Pair builder** | One Copilot CLI session per pair (`claude-sonnet-5.6`, autopilot). It follows [`daily/RUNBOOK.md`](factory/daily/RUNBOOK.md) end to end and may FAIL a run instead of posting something below the gates. |
| 🎞️ | **Render queue** | `rq` runs the jobs of every builder on the same cores in priority order, with fan-out workers and a fairness rule that protects a run that is close to its time box. |
| 🤖 | **ytauto** | A Playwright robot that fills in YouTube Studio, schedules the upload and (optionally) posts the Short as an Instagram Reel. See [`yt-automation/`](yt-automation/). |
| 🔎 | **Verifier** | Reads Studio back after every upload and after every slot: visibility, date and time, title, description. It finishes a draft the robot left behind. |

<details>
<summary><b>Controls</b> (every one is a file; nothing needs a login)</summary>

<br>

| To do this | Create this file |
|---|---|
| Stop starting new builders (running ones finish) | `~/hermes-run/daily/PAUSE` |
| Stop everything now | `~/hermes-run/daily/STOP` |
| Never move a scheduled pair to make room for a breaking one | `~/hermes-run/daily/NO-BUMP` |
| Never add automatic trend priorities | `~/hermes-run/daily/NO-TREND-AUTO` |
| Read the live state | `cat ~/hermes-run/daily/STATUS.md`, or attach to tmux window `factory` |

</details>

<img src="docs/assets/divider.svg" alt="" width="100%">

<a id="quality-gates"></a>

## 🛡️ Quality gates

A piece is never uploaded below the bar. If it cannot pass inside its time box, the run is marked FAILED and the supervisor tries another topic.

| Gate | What it checks | Threshold |
|---|---|---|
| 🔊 **Loudness** | Integrated loudness and true peak after the AAC encode | -14 LUFS ± 0.7, peak ≤ -1.0 dBTP |
| 🗣️ **Voice** | A Whisper transcript of the final mix against the script | ≥ 0.95 match; voice at least 10 dB over the music |
| 🧊 **Freeze** | Frozen or black frames | no stretch ≥ 1.0 s |
| ⏱️ **Pace** (Shorts) | A new visual at least every 3.5 s, motion in the first 2 s, no silence over 0.4 s | fails the gate |
| 📝 **Lint** | Title (tool name in the first 4 words, no "POV:", ≤ 70 characters), description under 4,900 bytes, tags, captions, thumbnail, disclosure | fails the upload |
| 📚 **Facts** | Every claim has a source row; an independent fact-checker re-reads them | no WRONG or UNSOURCED claim |
| 👀 **Critics** | Art, motion, sound and click-through reviewers score the *rendered* file | no open P1 or P2; scores ≥ 8 (a documented 7 is allowed as P3) |
| 🔁 **Read-back** | Studio is read after the upload | state, date, time, title and description match |

<details>
<summary><b>Truth rules</b> (what keeps a fast channel honest)</summary>

<br>

- Primary sources only. Blogs and Hacker News threads are leads, never the source of a claim in a video.
- A research preview, a beta, "not maintained" or "do not use in production" always goes into the honest-catch line **and** the description.
- Fast-moving facts (stars, forks, issues, releases) are re-fetched right before the upload and dated on screen.
- A company's name is text only: no logos, and "not affiliated with" in every description. Trademark policies are read and followed.
- The channel never claims it tested or ran a tool it did not. Recreated screens are tagged ILLUSTRATION; constructed examples are labelled as such.
- Radio and spectrum projects are covered only with the authorisation sentence and no steps or settings for transmitting.
- A before/after must start from the same input, with a fair baseline, and the AFTER must be reproducible from the project's own docs.

</details>

<img src="docs/assets/divider.svg" alt="" width="100%">

<a id="learning-loop"></a>

## 🧠 Learning loop

The channel is small, so it never claims more than the data shows. It keeps a **playbook of rules, each with an evidence count and a confidence label**, and a **mistakes log in which every mistake needs a guard** (a test, a lint, a supervisor rule or a runbook line) so it cannot happen twice.

```mermaid
%%{init: {"flowchart": {"nodeSpacing": 26, "rankSpacing": 36, "padding": 10}}}%%
flowchart LR
    PUB["A piece goes public"] --> READ["Studio Reach tab<br/>at 24 h and 7 days"]
    READ --> RETRO["Retro<br/>HIT / OK / MISS against<br/>the channel's own median"]
    RETRO --> REV["Daily review"]
    VID["vidIQ<br/>search demand, outliers"] --> REV
    MIS["Mistakes log<br/>every row needs a guard"] --> REV
    REV --> PB["Playbook<br/>HYPOTHESIS, SUPPORTED, RETIRED"]
    PB --> NEXT["Next topic, title, thumbnail, hook"]
    NEXT --> PUB

    classDef a fill:#0A1019,stroke:#22D3EE,color:#F1F5F9,stroke-width:1.5px
    classDef b fill:#24163F,stroke:#8B5CF6,color:#F1F5F9,stroke-width:1.5px
    classDef c fill:#10342B,stroke:#10B981,color:#F1F5F9,stroke-width:1.5px
    class PUB,READ,NEXT a
    class RETRO,REV,PB b
    class VID,MIS c
    linkStyle default stroke:#64748B,stroke-width:1.6px
```

| Label | Meaning |
|---|---|
| `HYPOTHESIS` | fewer than 3 pieces back it: a hint, not a law |
| `SUPPORTED` | 3 or more pieces, all in the same direction; deviating needs a one-line reason |
| `RETIRED` | contradicted twice; kept for the record |

**What it has learned so far** (every number is from Studio, read-only, as of 21 December 2026):

| Rule | Evidence | Label |
|---|---|---|
| Never start a title with "POV:" | all 6 pieces with a POV title got 12 to 181 views | `SUPPORTED` |
| Spectacle and tangible results beat abstract or productivity-only topics | ArtCraft, Text to CAD, God's Eye View and AnyPS5 against the abstract pieces | `SUPPORTED` |
| A Short's views come from the Shorts feed (68 to 84 %), not from search | DeskDive Short, Fast Anything Short | `SUPPORTED` |
| Never trust a robot's "done": read it back | a draft reported as scheduled, a description cut without a word, a Reach page of another video | `SUPPORTED` |
| A tool people are searching for **right now** reaches far more people than an evergreen one | DeskDive video: 9.0K impressions, 5.0 % click-through, 85 % of views from search. Liquid Glass UI video: about 110 impressions. | `HYPOTHESIS`: the breaking-lane pairs are the test |
| A search-volume score alone does not predict reach | vidIQ scored three published names 84, 74 and 71; they got 248, 9.0K and 110 impressions | `HYPOTHESIS` |
| The tool's exact name goes first in the title | DeskDive's top search term is its own name (59.9 % of search views) | `HYPOTHESIS`, and enforced by the lint |

**Latest study, 23 December 2026:** [Hooks and style: what two reels taught us](docs/learnings/2026-12-23-hooks-and-style.md): an open-loop script rule with a checker, a hook score check and a new kinetic Short style.

<details>
<summary><b>Mistakes the factory has already turned into guards</b></summary>

<br>

| Mistake | Guard |
|---|---|
| The robot reported "scheduled" while Studio held a draft | a read-back of the Visibility card after every upload, plus a verifier that finishes drafts |
| A description was silently cut at 4,900 bytes | the lint fails above 4,900 bytes |
| One builder's theme registration aborted another run's render | the render hash covers only the episode's own theme |
| A breaking run's time box would have thrown away a night of rendering | a late-stage extension, capped at 22 h |
| A render queue starved a normal run near its box | a box guard that lifts its jobs ahead of breaking jobs |
| Disk fell 0.9 GB an hour with three builders | tiered clean-up of finished runs' leftovers |
| A loudness filter fell back to dynamic mode and lost up to 3.5 dB | the final gate measures the file after encoding |
| Analytics were recorded against the wrong video | a stale page is read once more and never filed under the wrong id |

The full list, with the test that guards each row, is in [`factory/daily/MISTAKES.md`](factory/daily/MISTAKES.md); the rules are in [`factory/daily/PLAYBOOK.md`](factory/daily/PLAYBOOK.md).

</details>

<img src="docs/assets/divider.svg" alt="" width="100%">

<a id="repository"></a>

## 📦 Repository

| Folder | What it does | Built with |
|---|---|---|
| [`Motion_as_kit/`](Motion_as_kit/) | Makes the videos. Each video is an episode folder with its own script, voice, theme and TypeScript plates, which draw every frame as a function of time, locked to the voice's word timings. Headless Chrome renders them with motion blur. | three.js / WebGL, Vite, Playwright, ffmpeg, Kokoro, wav2vec2 |
| [`yt-automation/`](yt-automation/) | **ytauto** uploads and schedules. It is a queue that fills in the title, description, tags, thumbnail and AI-content disclosure in YouTube Studio through a signed-in Chrome profile, verifies the result, and can post each Short to Instagram as a Reel. | Python, Playwright, SQLite |
| [`factory/`](factory/) | A source snapshot of the **daily factory**: the supervisor, the topic, trend, slot and bump tools, the render queue, the gates, the learning loop and their tests. It runs on the production VM; this copy gives it a history. | Python, cron, tmux |
| [`tech-daily/`](tech-daily/) | **techdaily**, the earlier fully automatic daily pipeline. | Python, Claude Code, HyperFrames |

[Hermes Agent](https://github.com/NousResearch/hermes-agent) and [GitHub Copilot CLI](https://github.com/github/copilot-cli) do the scheduling and the writing.

### Tech stack

| Technology | Purpose |
|---|---|
| **TypeScript · [three.js](https://threejs.org) · [Vite](https://vite.dev)** | Plates (scenes), the live preview and the themes |
| **[Playwright](https://playwright.dev) + headless Chrome** | Offline rendering with sub-frame motion blur, and the Studio robot |
| **[ffmpeg](https://ffmpeg.org)** | Muxing, loudness measurement, freeze detection, contact sheets |
| **[Kokoro-82M](https://github.com/hexgrad/kokoro) via [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx)** | Local text-to-speech on the CPU |
| **[faster-whisper](https://github.com/SYSTRAN/faster-whisper)** | Checks every take and the final mix against the script |
| **wav2vec2 (ONNX)** | Forced alignment of words to audio |
| **numpy synthesis** | Music in 12 moods and sound-effect kits, written as code |
| **Python · SQLite · cron · tmux** | The upload queue, the supervisor, the render queue |
| **[vidIQ MCP](https://support.vidiq.com/en/articles/15082430-vidiq-mcp)** | Search demand and outliers, read-only, behind a credit budget |
| **GitHub Copilot CLI** | The pair builders and their independent critics |

<img src="docs/assets/divider.svg" alt="" width="100%">

<a id="make-one-yourself"></a>

## 🛠️ Make one yourself

Requirements: Node 22+, Google Chrome, ffmpeg with libx264, and Python 3.11+ with [uv](https://docs.astral.sh/uv/). The voice needs `kokoro-onnx` and `faster-whisper`.

```bash
cd Motion_as_kit/app && npm install && cd ..
export EPISODE=2026-12-20-rattle          # an episode folder in Motion_as_kit/episodes/

# 1. write the episode's script.json, then make the voice (Kokoro, checked by Whisper)
python analysis/tts_kokoro.py

# 2. word timings and loudness envelopes
uv run --no-project --with onnxruntime --with numpy python analysis/align_vo.py
uv run --no-project --with numpy python analysis/audio_vo.py

# 3. write the plates and preview them (space = play, [ ] = previous / next plate)
cd app && npx vite

# 4. render in resumable parts, then sound and mux (output in episodes/$EPISODE/out/)
node scripts/render-node.mjs parts --fps 30 --part-sec 5 --samples 4 --noaudio
cd .. && uv run --no-project --with numpy python analysis/sfx_mix.py
E=episodes/$EPISODE/out
ffmpeg -i $E/picture.mp4 -i $E/mix.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k $E/final.mp4
uv run --no-project --with numpy python analysis/check_video.py $E/final.mp4
python analysis/make_srt.py               # captions, in episodes/$EPISODE/publish/captions.en.srt

# 5. upload (see yt-automation/README.md for signing in and scheduling)
ytauto add $E/final.mp4 --metadata episodes/$EPISODE/publish/metadata.json \
  --thumbnail episodes/$EPISODE/publish/thumbnail.jpg --visibility public --at "2026-12-23 14:00"
```

The alignment model (`analysis/models/w2v2_base_960h_q.onnx`), the Kokoro model files and the sound-effect library come with the Motion as Code starter kit or the Kokoro release and are not in this repository. The [Motion_as_kit README](Motion_as_kit/README.md) covers the details and [ytauto's README](yt-automation/README.md) covers signing in and scheduling.

<img src="docs/assets/divider.svg" alt="" width="100%">

<a id="published"></a>

## Published

<sub>Newest first. A row is added when a pair is scheduled, so a date that has not arrived yet means the pair is private until its slot (videos at 14:00 and 20:00, Shorts at 16:00 and 22:00 IST) and its links start working then.</sub>

| Date | Video | Short | Tool |
|---|---|---|---|
| 5 Jan 2027 | — | [Free Workout App: Tap a Muscle, Get a Workout](https://youtube.com/shorts/lLCoJs7O9P0) | [workout.cool](https://github.com/Snouzy/workout-cool) · [Short episode](Motion_as_kit/episodes/2027-01-02-workoutcool-short/) |
| 4 Jan 2027 | — | [Free City Map Wallpaper: Every Road in Your City](https://youtube.com/shorts/Wv6roJ-GVw4) | [City Roads](https://github.com/anvaka/city-roads) · [Short episode](Motion_as_kit/episodes/2027-01-01-cityroads-short/) |
| 5 Jan 2027 | [9 Hidden Chrome Features You'll Wish You Knew Sooner](https://youtu.be/4UQ09QOwwlY) | [Copy Text From a Photo in Chrome on a Computer (Free)](https://youtube.com/shorts/9Tp0sLmEUIQ) | [Google Chrome](https://www.google.com/chrome/) · [video episode](Motion_as_kit/episodes/2026-12-31-chrometricks/) · [Short episode](Motion_as_kit/episodes/2026-12-31-chrometricks-short/) |
| 3 Jan 2027 | — | [Why Do F and J Have Bumps? Type Without Looking](https://youtube.com/shorts/CtwUmGgPZHw) | [keybr](https://github.com/aradzie/keybr.com) · [Short episode](Motion_as_kit/episodes/2026-12-31-keybr-short/) |
| 2 Jan 2027 | [7 Free Websites That Replace Apps You Pay For](https://youtu.be/rTdpq-bgihg) | [Remove a Person From a Photo for Free (No Install)](https://youtube.com/shorts/cDkIF0FjoHI) | [Photopea and 6 more free websites](https://www.photopea.com) · [video episode](Motion_as_kit/episodes/2026-12-30-freewebsites/) · [Short episode](Motion_as_kit/episodes/2026-12-30-freewebsites-short/) |
| 2 Jan 2027 | — | [Was Your Password Leaked? Check Free, No Sign-Up](https://youtube.com/shorts/GWEwxZzBgFQ) | [Have I Been Pwned](https://haveibeenpwned.com) · [Short episode](Motion_as_kit/episodes/2026-12-30-pwned-short/) |
| 1 Jan 2027 | — | [Send Photos From iPhone to PC Without a Cable (Free)](https://youtube.com/shorts/1jA2Ec6UXXs) | [LocalSend](https://github.com/localsend/localsend) · [Short episode](Motion_as_kit/episodes/2026-12-29-localsend-short/) |
| 31 Dec 2026 | — | [Google GNM Head: Free 3D Head Model You Can Reshape](https://youtube.com/shorts/eor5-Xp0MQY) | [GNM Head](https://github.com/google/GNM) · [Short episode](Motion_as_kit/episodes/2026-12-28-gnm-short/) |
| 30 Dec 2026 | [Free My TV: Remove Google TV Home Screen Ads (Free, No Root)](https://youtu.be/TmYevWaC7Cw) | [Free My TV: Get the Ad Banner Off Your Google TV](https://youtube.com/shorts/6DMl2Ta3XIs) | [Free My TV](https://github.com/simbasjungles/free-my-tv) · [video episode](Motion_as_kit/episodes/2026-12-26-freemytv/) · [Short episode](Motion_as_kit/episodes/2026-12-26-freemytv-short/) |
| 29 Dec 2026 | [DSH Go: Control Claude Code and Codex From Your Phone (Free)](https://youtu.be/1NknhxuWHW0) | [DSH Go: Claude Code Waiting? Say Yes From Your Phone](https://youtube.com/shorts/O4kECE1zfZs) | [DSH Go](https://github.com/ccch1mneyyy/dsh-Go) · [video episode](Motion_as_kit/episodes/2026-12-26-dshgo/) · [Short episode](Motion_as_kit/episodes/2026-12-26-dshgo-short/) |
| 28 Dec 2026 | [WLED: Free New Year Countdown for LED Strips, Then Fireworks](https://youtu.be/zNh9iAyBkls) | [WLED: Make Your LED Strip Count Down to New Year (Free)](https://youtube.com/shorts/vcfz5Uky7iQ) | [WLED](https://github.com/wled/WLED) · [video episode](Motion_as_kit/episodes/2026-12-25-wled/) · [Short episode](Motion_as_kit/episodes/2026-12-25-wled-short/) |
| 25 Dec 2026 | [Hacker News Undocumented: Why Posts Sink (Free List)](https://youtu.be/XaS_MFG769Q) | [Hacker News Has Hidden Switches: 3 URLs to Try](https://youtube.com/shorts/vqqeu_sEoBM) | [Hacker News Undocumented](https://github.com/minimaxir/hacker-news-undocumented) · [video episode](Motion_as_kit/episodes/2026-12-25-hnrules/) · [Short episode](Motion_as_kit/episodes/2026-12-25-hnrules-short/) |
| 27 Dec 2026 | [Immich 4.0: Free Google Photos Alternative With Local AI Search](https://youtu.be/SjRKYAgnZDI) | [Immich: Free Google Photos Alternative, Just Describe It](https://youtube.com/shorts/KzsrUfiLp30) | [Immich](https://github.com/immich-app/immich) · [video episode](Motion_as_kit/episodes/2026-12-24-immich/) · [Short episode](Motion_as_kit/episodes/2026-12-24-immich-short/) |
| 24 Dec 2026 | [Blood Programming Language: 0.2 s to Check 1 Changed Line in 3.6M?](https://youtu.be/qM0ioBWsdwE) | [Blood Programming Language: Fast to Check, Slow to Rebuild?](https://youtube.com/shorts/HIbnsdcuiJw) | [Blood](https://github.com/anomalyco/blood) · [video episode](Motion_as_kit/episodes/2026-12-24-blood/) · [Short episode](Motion_as_kit/episodes/2026-12-24-blood-short/) |
| 26 Dec 2026 | [scrcpy: Control Your Android Phone From PC or Mac (Free, No Root)](https://youtu.be/dnict4SIaxg) | [scrcpy: Answer Android Texts Without Touching Your Phone (Free)](https://youtube.com/shorts/fqmcoxM4QTE) | [scrcpy](https://github.com/Genymobile/scrcpy) · [video episode](Motion_as_kit/episodes/2026-12-23-scrcpy/) · [Short episode](Motion_as_kit/episodes/2026-12-23-scrcpy-short/) |
| 26 Dec 2026 | [NVIDIA NOCA: Open-Source AI Agents That Use 8 Desktops at Once](https://youtu.be/3DrtCJ54GM8) | [NVIDIA NOCA: An AI That Looks Before It Clicks](https://youtube.com/shorts/nCBK84zMOqs) | [NOCA](https://github.com/NVIDIA/NOCA) · [video episode](Motion_as_kit/episodes/2026-12-23-noca/) · [Short episode](Motion_as_kit/episodes/2026-12-23-noca-short/) |
| 25 Dec 2026 | [Echo Show Ads? TECHO5 Rips Out Amazon's Whole System (Free)](https://youtu.be/fHXRS3kr5lM) | [TECHO5: Kill the Echo Show Ads You Can't Turn Off (Free)](https://youtube.com/shorts/cyEUTtecLL4) | [TECHO5](https://github.com/HuskerMinion/techo5) · [video episode](Motion_as_kit/episodes/2026-12-22-techo5/) · [Short episode](Motion_as_kit/episodes/2026-12-22-techo5-short/) |
| 22 Dec 2026 | [Cinetic: Free Claude Code Skill to Make Launch Videos](https://youtu.be/wxVGn8ZzbRM) | [Cinetic: This Painting Is Code (Free Claude Code Skill)](https://youtube.com/shorts/ToeMA3QFDQk) | [Cinetic](https://github.com/Leonxlnx/cinetic) · [video episode](Motion_as_kit/episodes/2026-12-22-cinetic/) · [Short episode](Motion_as_kit/episodes/2026-12-22-cinetic-short/) |
| 27 Dec 2026 | [SolidCraft: Free Open-Source CAD, One Number Rebuilds the Whole Model](https://youtu.be/fk_6C6txuR8) | [SolidCraft: Free CAD, Change One Number and It Rebuilds](https://youtube.com/shorts/o9DobNH_HPE) | [SolidCraft](https://github.com/tangency-labs/solidcraft) · [video episode](Motion_as_kit/episodes/2026-12-21-solidcraft/) · [Short episode](Motion_as_kit/episodes/2026-12-21-solidcraft-short/) |
| 24 Dec 2026 | [Ladybird Browser Alpha: Free, Not Built on Chrome or Firefox](https://youtu.be/G1uBAJOVQJs) | [Ladybird: What If a Website Attacks Your Browser?](https://youtube.com/shorts/SYbi4S5AAxo) | [Ladybird](https://github.com/LadybirdBrowser/ladybird) · [video episode](Motion_as_kit/episodes/2026-12-20-ladybird/) · [Short episode](Motion_as_kit/episodes/2026-12-20-ladybird-short/) |
| 21 Dec 2026 | [Magnitude: Run AI Models Bigger Than Your GPU (Free, Open Source)](https://youtu.be/DaabgL4ejW4) | [Magnitude: A 44 GB AI Model on a 12 GB GPU? (Its Own Benchmark)](https://youtube.com/shorts/qf22_zK-MFE) | [Magnitude](https://github.com/magnitudedev/magnitude) · [video episode](Motion_as_kit/episodes/2026-12-21-magnitude/) · [Short episode](Motion_as_kit/episodes/2026-12-21-magnitude-short/) |
| 23 Dec 2026 | [TableTop Beamer: Free App That Projects Fire onto Real Board Games](https://youtu.be/AAP9hg3zhZo) | [Fog of War on a Real Table (TableTop Beamer, a Free App)](https://youtube.com/shorts/lvoFztaORss) | [TableTop Beamer](https://github.com/McFredward/TableTop-Beamer) · [video episode](Motion_as_kit/episodes/2026-12-20-tabletopbeamer/) · [Short episode](Motion_as_kit/episodes/2026-12-20-tabletopbeamer-short/) |
| 21 Dec 2026 | [Anthropic's Rattle: Out of Bounds? This Free Language Won't Build It](https://youtu.be/gtkaSSie46I) | [Anthropic's Rattle Language: This Function Has No Bounds Check](https://youtube.com/shorts/rnd9glMmsE0) | [Rattle](https://github.com/anthropics/rattle) · [video episode](Motion_as_kit/episodes/2026-12-20-rattle/) · [Short episode](Motion_as_kit/episodes/2026-12-20-rattle-short/) |
| 22 Dec 2026 | [Meshtastic®: Radios That Text With No Cell Service (354 km Record)](https://youtu.be/ltq499e37CM) | [Why Meshtastic® Messages Hop Only 3 Times by Default (Open Source)](https://youtube.com/shorts/4GPclSSbpGs) | [Meshtastic](https://github.com/meshtastic/firmware) · [video episode](Motion_as_kit/episodes/2026-12-19-meshtastic/) · [Short episode](Motion_as_kit/episodes/2026-12-19-meshtastic-short/) |
| 22 Dec 2026 | [Cloud Lab: This Free Tool Draws Clouds From Almost 3 Million Numbers](https://youtu.be/A_q5pVCDl-w) | [Cloud Lab: One Cloud, Seven Lights (Free WebGL Clouds)](https://youtube.com/shorts/naIqrsuVB_4) | [Cloud Lab](https://github.com/lovisdotio/cloud-lab) · [video episode](Motion_as_kit/episodes/2026-12-22-cloudlab/) · [Short episode](Motion_as_kit/episodes/2026-12-22-cloudlab-short/) |
| 22 Dec 2026 | [Stellarium: Rewind the Sky to the Night You Were Born (Free)](https://youtu.be/hMaZttS8EHg) | [The North Star Won't Always Be North (Stellarium, a Free App)](https://youtube.com/shorts/nYMkS1kkaYI) | [Stellarium](https://github.com/Stellarium/stellarium) · [video episode](Motion_as_kit/episodes/2026-12-19-stellarium/) · [Short episode](Motion_as_kit/episodes/2026-12-19-stellarium-short/) |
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

<img src="docs/assets/divider.svg" alt="" width="100%">

<a id="numbers"></a>

## 📈 Numbers

Studio's own counters, read at 24 to 48 hours after each piece went public. Small samples: read them as hints, not as results.

| Piece | Impressions | Click-through | Views | From search | Top search term |
|---|---:|---:|---:|---:|---|
| DeskDive video | 9.0K | 5.0 % | 1.3K | 85 % | `deskdive` (60 %) |
| DeskDive Short | | | 471 | 18 % | `deskdive` (44 %) |
| Argus video | 248 | 2.4 % | 43 | 81 % | not enough data |
| Liquid Glass UI video | 111 | 0.9 % | 3 | 67 % | not enough data |
| Fast Anything Short | | | 262 | 4 % | not related to the tool |

What the numbers say so far:

- **Reach is decided by what people search for that week.** The same pipeline and the same quality bar produced 9.0K impressions for one tool and 111 for another. That is why topics now come from a trend scan and a search-demand check, not from a list.
- **Shorts bring a steady audience whatever the topic**, mostly from the Shorts feed (68 to 84 %), so a Short is judged by views and where they came from, not by search.
- **A 90-second video holds about half its length** (DeskDive: 0:47 of 1:35), which is the baseline to beat.
- **The earliest videos (October)** show the same pattern: the three best performers (AnyPS5, ArtCraft and God's Eye View) were visual and tangible, and every "POV:" title flopped.

<details>
<summary><b>October readings</b> (the first month: Studio and public counters, 11 October 2026)</summary>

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

</details>

<img src="docs/assets/divider.svg" alt="" width="100%">

<a id="roadmap"></a>

## 🧭 Roadmap

- [x] Eight, then forty-five, looks: a new theme for every piece, with Kokoro voices and 12 synthesised music moods
- [x] A render queue that fans every job out over the whole VM, in resumable parts
- [x] **The daily factory:** two pairs a day, scheduled and read back in YouTube Studio
- [x] A **breaking lane** for tools that go viral, with a 14-hour box and a slot bump
- [x] Gates and independent critics on every rendered file
- [x] **The learning loop:** retros, a playbook with confidence labels and a mistakes log with a guard per row
- [x] Search demand from vidIQ, behind a credit budget
- [x] The robot posts each piece's pinned comment and sets each Short's "Related video" once it is public, reading both back (first done on the Rattle pair, 21 December)
- [ ] Instagram Reels for every Short (needs a one-time sign-in)
- [ ] Title and thumbnail tests read back into the playbook
- [ ] Enough readings (8 or more videos per slot) to say which publish slot works best

<img src="docs/assets/divider.svg" alt="" width="100%">

<a id="lessons"></a>

## 🧪 Lessons

What running this taught us. Some of it was learned on a laptop, the rest on the VM.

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

<img src="docs/assets/divider.svg" alt="" width="100%">

<a id="credits"></a>

## 🙏 Credits

- Engine and visual language: [pdoom-video](https://github.com/mexicat/pdoom-video) by mexicat (Giacomo Magnanini), MIT. See [`LICENSE.pdoom-engine`](Motion_as_kit/LICENSE.pdoom-engine).
- Workflow: the *Motion as Code* starter kit (voiceover → alignment → plates → render → sound).
- Voice: [Kokoro-82M](https://github.com/hexgrad/kokoro) (Apache-2.0) through [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx); earlier episodes used [Chatterbox](https://github.com/resemble-ai/chatterbox) by Resemble AI (MIT). Speech recognition: [faster-whisper](https://github.com/SYSTRAN/faster-whisper). Alignment: wav2vec2-base-960h (ONNX).
- [three.js](https://threejs.org), [Vite](https://vite.dev), [Playwright](https://playwright.dev), [ffmpeg](https://ffmpeg.org), [HyperFrames](https://github.com/heygen-com/hyperframes).
- Search-demand research: [vidIQ](https://vidiq.com) through its official MCP server.
- Fonts: Archivo, IBM Plex Mono and Cormorant Garamond (SIL OFL), plus the EMS and Hershey single-stroke fonts.
- Every tool the channel explains belongs to its authors; each video's description links the source and carries a "not affiliated" line.

## 📄 Licence

The code in this repository is MIT-licensed: see [`LICENSE`](LICENSE). Two exceptions: the engine in `Motion_as_kit/app/src/engine/` is MIT-licensed by its own author (see [`LICENSE.pdoom-engine`](Motion_as_kit/LICENSE.pdoom-engine)), and files that came with the Motion as Code starter kit keep their authors' terms. Fonts are under the SIL Open Font License.

## 🔒 Not in this repository

The repository is public, so these stay on the production machine:

- browser profiles (the signed-in YouTube session) and API keys (`.env`, the vidIQ key);
- the job database and the factory's state (topic registry, run folders, status pages);
- rendered media, virtual environments, `node_modules` and model weights;
- the starter kit's original scenes, voice-over and sound effects;
- third-party screenshots used in a video and example slides from a tool's own gallery (credited in each description).

<img src="docs/assets/divider.svg" alt="" width="100%">

<div align="center">

<img src="docs/assets/logo.svg" alt="Tool Man logo" width="72">

**One new tool every day.**

<sub>Animated in code · Checked against the source · Measured afterwards · <a href="https://www.youtube.com/@tooladay">@tooladay</a></sub>

<br>

<a href="#readme-top">⬆&nbsp;Back to top</a>

</div>
