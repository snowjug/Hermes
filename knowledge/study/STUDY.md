# Study: two reels (Wed 23 Dec 2026)

Method: faster-whisper `small` transcripts with word times (`r*/analysis.txt`); frames at 1 fps, then 6 fps for all of reel 1
and 30 fps at five entrances; demucs (htdemucs) to split voice from the rest, then onset detection on the non-voice stem
(`r*/events.txt`); demucs and its model were deleted afterwards. Nothing from either reel is copied into our work.

---

## Reel 1: "Can Claude run your entire YouTube channel?" (speedy_devv, 52 s, 1080x1920, 60 fps)

**What it says.** Hook: everyone says Claude runs their channel and nobody shows how. Then: the free GitHub "YouTube agent
skill" (11 helpers), how to install it, what each helper does (find outlier videos, write a script with five first lines,
title and thumbnail, cut points, read the retention export), what it cannot do (make the video), a plug for their own
animation tool, and "comment YOUTUBE for the links". 190 words at about 4 words/s, speaking 91 % of the time.

### Layout
- One stage for the whole reel, no hard cuts (scene detection finds one, at 25.6 s, and it is a fast swap).
- **Captions** at the top (baseline near y = 390 of 1920), one centred line, about 75 px geometric sans, sentence case.
- **Hero zone** in the middle (y 470-1250): one object at a time (chart, search, app icons on a sphere, repository card,
  list of scored videos, thumbnail, retention graph, upload dialog, empty phone frame).
- **Anchor** at the bottom (y 1280-1720): a chat prompt box that stays for most of the reel and shows the current command
  (`/yt-viral`, `/yt-script` ...). It tells you where you are without a progress bar.
- **Actor**: a small boxy coral mascot (their brand's) stands on the anchor and *does* each sentence: types, carries, drops,
  builds a pyramid (11 copies = 11 helpers), shines a torch, holds a magnifier, bumps the empty frame.

### Type, palette, background
- Caption words appear one at a time, blur-to-sharp in about 2 frames (30 fps view); the current word is white, earlier
  words drop to about 45 % grey at once. One word per phrase gets a "design-tool selection box" (blue outline with two corner
  dots) drawn in about 0.15 s.
- Flat near-black background `#101010` (no gradient). Cards `#1f1f1f` to `#302f2d`, mascot coral about `#d26f52`,
  white type; colour only on content (app tiles, thumbnail, chart blue). Sometimes a dimmed, blurred grid of thumbnails or
  locked videos sits behind the hero (depth and "the whole internet" feeling).

### Motion vocabulary (measured on frames)
| element | enters | moves | leaves | timing / easing |
|---|---|---|---|---|
| prompt box | from lower centre, small and blurred, scales up | stays | stays | ~0.3 s, ease-out; its text types a letter at a time |
| cards and chips ("The YouTube" / "agent" / "skill") | pop from a squashed, blurred state | settle with a slight overshoot | pushed or flipped away | ~0.17 s, back-out |
| repository card | unfolds row by row, top to bottom | star count rolls up | folds into the next object | rows every ~2 frames (70 ms) |
| ranked list "x times normal" | board flies up into three rows | numbers roll 0 to 12.23x | rows tumble apart | 0.40 s, **ease-out cubic** (values 0.30, 3.06, 5.36, 7.24, 8.74, 9.90, 10.77, 11.39, 11.81, 12.05, 12.18, 12.23); rows staggered ~0.1 s |
| analytics card | the channel page turns in 3D into the chart card | counter rolls slowly, then explodes on "millions" with a particle burst | flies down | counter ease-in then ease-out, peak exactly on the stressed word |
| empty phone frame (what it can't do) | dashed outline grows from the centre | mascot bumps it | stays for the next beat | ~0.3 s, ease-out |
| mascot | hops in, squashes on landing | arcs between targets, faces change (happy, wide, wink) | runs off / gets covered | 0.3-0.5 s hops |
| item trains (thumbnails placed, icons popping, tiles) | one by one | | | every ~0.23 s (8th notes at ~129 BPM) |

Transitions are object-led, never a wipe: the old hero flies up or flips while the new one arrives, with heavy motion blur.

### Sentence by sentence
| s | said (short) | on screen | sound |
|---|---|---|---|
| 0.0 | everyone uses Claude to automate the channel | dimmed wall of video cards, prompt box types "Run my YouTube channel", mascots jump on; channel page filled one thumbnail at a time | swish on entry; one soft tick-swish per thumbnail |
| 3.5 | and pull in millions of views | page turns into an analytics card; views roll from 452 to 4.2M; line chart draws; particle burst | whoosh on the turn, shimmer and hit on "millions" |
| 5.4 | nobody shows you how | search box types the query; video cards flip past; all become "Video unavailable" (locked) | card flips, then a low thump as the last lock lands |
| 7.7 | here's everything, and one thing it can't | particle cloud condenses into a sphere; 11 tool tiles pop around it; one slot stays empty | shimmer burst, per-tile pops, **thump on "can't"** |
| 11.3 | a free skill on GitHub | mascot grabs the empty slot; repository card unfolds; star count rolls | soft whoosh; quiet ticks |
| 13.0 | called the YouTube agent skill | three big word chips stack in | one pop per chip |
| 14.6 | paste the link, tell it to install | URL drops into the prompt box; 3D letter blocks fall and type "Install this skill" | drop and typing hits |
| 17.3 | 11 helpers, each with one job | mascots tumble into an 11-strong pyramid, then a grid of 11 labelled tiles | whoosh, settle |
| 20.1 | one finds videos that beat their channel | command `/yt-viral`; torch scans thumbnail rows; 2x bars rise; ranked list rolls | scan swishes, then count-up |
| 24.6 | the next writes a script, five first lines | a script page fills line by line while the mascot runs on it; five hook cards fly in | paper swishes, one per card |
| 28.6 | another does title and thumbnail | thumbnail builds piece by piece; score chip 74 then 92 | a few hits |
| 31.0 | it even says where to cut | timeline with waveform; red cut bars; "45 cuts, 9.6 s" | cuts |
| 32.7 | the one I'd install it for | finished thumbnail; cursor click; `/yt-retention` | click |
| 34.6 | YouTube gives you a file | retention card, a "You" cursor, CSV file drops in | drop |
| 36.0 | when people leave | the file bursts into particles that form the retention area chart | particle shimmer |
| 37.8 | it tells the exact second | magnifier over the dip: "0:16, 4.2 % leave here", then the line being said, with a waveform | one swell |
| 42.5 | you still press upload | upload dialog; the cursor presses Publish | click |
| 44.0 | what it can't do is make the video | dashed empty frame grows; mascot bumps it | **thump** |
| 46.3 | we use their tool for that | their product card slams in | two heavy thumps |
| 47.8 | give it your script, it animates | script slides in, a finished vertical video plays beside it | soft swishes |
| 50.1 | comment YouTube for both links | comment bar types "YouTube"; two link cards land | **thump** on the last card |

### Sound design (measured after removing the voice)
- **No music bed.** The non-voice audio is almost all percussive noise (drum stem -28 dBFS, bass -66, "other" -51) and it
  drops to -55/-59 dBFS between events. What sounds like a bed is a dense train of effects.
- Effect families and what each marks: *swish/shimmer* = one item placed or a particle burst; *whoosh* = the hero object
  changing; *pops* = tiles or chips arriving; *low thumps* = only the big beats (6.95 locks, 8.56 sphere, 10.66 "can't",
  45.4 the empty frame, 46.7-47.1 the product card, 51.7 the last card); *click* = the cursor.
- Levels: voice median -18.8 dBFS; non-voice about 15 dB under it while speaking; loudest effects (-4 dBFS peak) sit on
  visual slams, mostly in gaps between words.
- Where nothing appears, nothing sounds. The rhythm of the per-item ticks comes from the animation (0.23 s spacing), so the
  sound reads as the motion itself rather than as added effects.

### Why it works
1. Every sentence has a picture that *acts it out*, so it is understood on mute and never static.
2. One stage and one anchor: the eye never has to re-find where it is.
3. Word captions with one marked word put the stress where the voice puts it.
4. The mascot turns a tool list into a story with a character, and gives a face to "it".
5. Numbers roll with ease-out, so the big value lands on the word.
6. The honest "what it can't do" beat (with an empty frame) makes the rest believable and sets up their product plug.

**What we take:** continuous stage, actor, anchor, word captions with one highlight, ease-out counters, object pushes,
thumps only on big beats. **What we don't:** their mascot, their fonts and prompt box, the selection-box highlight (our
`viewport` theme already uses it), per-item sounds (our factory rule: one cue per burst), and the comment-for-links bait.

---

## Reel 2: "open and close loops" (seo.bros, 56 s, 81k likes)

**What it says.** Two hosts, one asks what the other means. Answer: open a question, close it with an answer that opens the
next one, over and over, so people cannot leave. Example: a brother missing for two days, car at the airport, a one-way
ticket to Vegas, to marry a girl. Closes by pointing out that you are still watching. 184 words at 4 words/s, speaking 80 %.

**Look.** Talking head for the first 3 s, then a light paper-grey card layout: the speaker's clip in a rounded square at the
top, a two-or-three word caption in heavy black with the key word in crimson, and one hand-drawn icon at the bottom that
acts out the line (closed/open circles, two stick figures with "..." and "?", a car, a plane, a ring, a fishing hook on
"still hooked", a phone with five script lines and "? QUESTION" tags). The unknown is drawn as an empty circle or "?".

**The chain (s = seconds).**
| s | line (short) | answers | opens |
|---|---|---|---|
| 0.0 | how do you make a video impossible to scroll past? | - | how? (Q0) |
| 3.4 | open and close loops | Q0, partly | what does that mean? |
| 5.0 | (second host) what does that mean? | - | voices the viewer |
| 6.2-9.9 | say something that makes people go "what?" so they stay | what it means | then what? |
| 11.7-15.0 | answer it, and the answer makes them ask again | then what? | how often? |
| 17.0 | over and over, until they can't leave | how often | - |
| 21.4 | I'm lost, give me an example | - | what's the example? |
| 24.4 | my brother went missing for two days | the example | what happened? |
| 30.0 | we found his car at the airport | where | why the airport? |
| 36.2 | a one-way ticket to Vegas | why airport | why Vegas? |
| 40.2 | to marry a girl that week | why Vegas | who is the girl? (never answered) |
| 45.1 | see, you're still hooked | proof | - |
| 46.5 | every line answered something and gave you something new | Q0 fully | - |

**Sound.** A real music bed (tonal; bass and harmony stems present), about 17 dB under the voice. Very few effects: a
highlight hit at 1.7-2.1 s ("impossible"), a noise riser from 19 s that releases into a chime as the red circle closes on
"can't leave" (20.7-21 s), a second riser into the hook dropping on "still hooked" (45-46 s). Nothing per word.

**Why it works.** The viewer is always holding exactly one open question, and the next sentence is the only way to close it.
The second host asks the viewer's question out loud, so each loop is explicit. The last story question is left open and
traded for the lesson; we will not do that (an unanswered question we raised is bait).

### The script rule: LOOP CHAIN (testable)
Tag every beat (a line, or a few lines of a long story) with what it `closes` and `opens`. `q~` = gives part of an answer.
1. L1 beat 1 opens the main question Q0 and closes nothing.
2. L2 every middle beat closes or partly answers something, and every one except the payoff beat opens something new.
3. L3 nothing closed that is not open; no beat closes its own question.
4. L4 a side question closes within 3 beats.
5. L5 Q0 is answered only after 60 % or more of the words.
6. L6 everything is answered by the end, except the CTA question or the next-episode teaser.

Check: `python3 ~/hermes-run/Hermes/Motion_as_kit/analysis/loopcheck.py script.json` (lines carry `closes`/`opens`) or a
beats file (`closes=.. | opens=.. | text`). Exit 0 = pass.

### Examples (all four PASS loopcheck; full files in `examples/`)
Hooks scored with the skill's `hookscore.py` (five or more options each; the winner is used in the example):

| example | winning hook | score | weakest property |
|---|---|---|---|
| Tool Man, scrcpy | Before you pick up your phone again: why not answer that text from your PC? | 60 WORKABLE | specificity 40 |
| Tool Man, LocalSend (the sample) | Before you email yourself another photo: why not send it over your own Wi-Fi? | 60 WORKABLE | specificity 40 |
| Legacy, Jaswant Rawat | Before you drink your next chai, why does a soldier lost in 1962 get his at 4:30? (Hinglish in the file) | 86 STRONG | curiosity 76 |
| Legacy, Birbal | Before you scroll: how did one small lamp cost a poor man 100 gold coins? (Hinglish in the file) | 70 WORKABLE | specificity 56 |

Chains:
- **scrcpy** (facts from today's FACTS.md): answer texts from the PC? → put the phone's screen in your computer → which
  tool? → scrcpy → does the phone need an app? → no root, no app → what can I do? → type, drag files, record → how good? →
  open source, 158,000 stars → catch? → Android only, USB debugging (closes Q0) → what would you use it for?
- **LocalSend** (the sample script): send a file with no internet? → your Wi-Fi and one free app → LocalSend → devices find
  each other → the file goes straight across, no cloud → HTTPS → Windows/Mac/Linux/Android/iPhone → free, 100k+ stars → the
  catch: same network (closes Q0) → what would you send first?
- **Jaswant Rawat** (lines already fact-checked by the factory; the 72-hour story labelled lok-katha): why does he still get
  chai? → who he was → three attacks, then a machine gun 30 m away → did they reach it? → grenades, gun captured → did he
  come back? → shot on return, gun never dropped → Maha Vir Chakra → the legend (labelled) → today → that is why the chai →
  CTA.
- **Birbal ki khichdi** (retelling): how did a lamp cost him 100 coins? → Akbar's challenge → a poor father enters the icy
  pond → how did he survive? → a palace lamp → did he get paid? → a minister says no → who helps? → Birbal → his plan? →
  absent at court → what is he cooking? → a pot high on a bamboo over a tiny fire → Akbar: it can't heat! → then how did the
  lamp? → he gets 200 → next tale.

**Honest limits of the scorer:** it is English-only (it does not see *kyun*, *kaise* or *aap*, so the Hinglish lines score
about 36 while their English glosses score higher), it rewards words like "before" and "why" (easy to game: do not start
every hook with "Before you"), and its own docstring says it cannot tell a creator's hits from misses. In today's audit, 12
real Tool Man openings scored 27-45 ("weak"), the best video's included. So: compare your own options with it, never use a
score as a pass mark, never promise views.

## Limits of this study
- Two reels, chosen by the owner; no retention data for either, so "why it works" is a reading of the craft, not a measurement.
- Reel 1's likes (3.1k) and comments (3.5k) are inflated by the "comment YOUTUBE" bait, so they are not evidence of quality.
- Sound classes come from spectral features of a separated stem; separation can leak voice into effects and the reverse.
