# Learnings (newest last)

## Episodes 01-02 (lead, 22 Dec)
- No public views yet (01 publishes 23 Dec 18:00, 02 on 23 Dec 12:00). The owner rated 01 very highly: keep that style.
- Hook that works on paper: a concrete, strange, sourced detail as a question ("4:30 AM ... shaheed ki chai?"), words on frame 0.
- Official citations give precise, checkable details (times, distances, names) that make the action vivid without inventing anything.
- Whisper catches what phoneme listings hide: जसवंत and सिंह needed fixes; test variants with `listen.py --try`.
- The critic on episode 02 found: dead source URLs (use gallantryawards.gov.in/awardees/<id>), captions splitting phrases
  (add "/" breaks), props crossing faces, an end card not matching the voice. Check these yourself before the critic does.
- The hook's question must be answered by the end ("why tea?" -> "jawans believe he is still on duty").
- Studio upload quirks (now handled in kit/yt/uploader.py): a title or description ending in a hashtag opens a popup that
  blocks buttons; the content list sometimes fails to load; a fresh video's subtitle buttons appear only on hover.
- The VM can reach load 70+, and Studio pages then take a minute or more. publish.py waits and retries; if it exits 1,
  run it again (it never uploads twice).

## Episode 03 (Shaitan Singh, builder, 22 Dec)
- Hook = an odd detail from the citation itself (he ordered his men to leave him) as a question; the drop answers it.
  No legend needed: a documented aftermath (found there in Feb 1963) made the quiet beat. No views yet.
- Voice: when Whisper garbles a word, reword it (फ़ौज->सेना, बाँहें->हाथ, टूट->तबाह, डटे रहे->पीछे नहीं हटे); split
  names in `say` ("जोध पुर", "परम वीर"). Music seed 10 is used (and 3 by ep 02): pick a new one.
- Art: put hook words and captions in the top third when faces fill the bottom. The critic caught a pointing arm over a
  face and a muzzle flash touching a friendly helmet: check action poses at full size.

## Owner review of the Batra Short (22 Dec 20:56): judged too fast, too busy with effects, without popular music
- Measured: 2.98 words/s, 16 scenes (shortest 1.7 s), 41 effects. Fixed by Style v2 in RUNBOOK.md; the build check enforces it
  (episode 02 v2: 2.4 words/s, 13 scenes, 7 effects 15 dB under the voice, 42+ caption pages held 0.8 s or more).
- No copyrighted song ever. Music: the six instrumental YouTube Audio Library tracks in factory/music/ (rotated, phonk and
  hardstyle styles alternating); our own composed score only as a fallback.
- Voice at speed 0.81 is calm and clear; "जय हिंद" needs the series-wide IPA fix (in kit/tts.py HINDI_FIXES).
- 22:10 owner: music must never distract. Now measured and enforced (music 22 dB under the voice, no leads while speaking);
  tracks come from the YouTube Audio Library. Studio traps: the channel check's upload page redirects late and can override
  the next navigation (retry until the URL holds); downloads need accept_downloads; under load a fresh upload can be missing
  from the list for minutes (publish.py now retries, and a rerun re-schedules a withdrawn private copy).

## Episode 04 (Abdul Hamid, builder, 22 Dec)
- Fact hook as a visual contrast ("EK JEEP vs PATTON TANK!"), punch-in on the tank, gunshot by 3.5 s. Counts differ by
  source (citation 2, war memorial 7, plaque 8): narrate the citation, attribute the total on screen, explain in description.
- Voice: भिड़/टुकड़ी/चढ़ आई/जल उठा/गाँव/श्रद्धांजलि garbled -> टकरा/(drop it)/हमला बोला/जला दिया/इलाक़े/सलामी; कमांडर needs IPA.
- Critic caught: a caption missing a spoken word (diff text vs say), T.star's snow mountains on a plains battle (draw the
  real terrain), cards on screen under 1 s (cue 1.5 s+ before the cut), the wrong tank hit for "the front one".
- At load 75 a Studio read-back saw the wrong page once; rerunning publish.py finished it. Music seed 4 now used.

## Episode 04 v2 (calm rebuild)
- The rig draws its own hands, so fists painted on a gun show as 3-4 hands: aim the rig hands under them (IK, handAngles).
- soldierShape faces the viewer: mirror it (sx: -1) for soldiers seen from behind saluting a grave with the right hand.
- A gun drawn in front of a close-up reads as a rifle: keep the jeep it is mounted on in the shot.
- "तीस गज़" was heard as "तीज": pronounce "tˈiːsː" fixes it. Label hits by date when two days share one count.
- Publishing at load ~90: publish.py --replace verified first time (~8 min); it now retries read-backs itself.

## Episode 03 v2 (calm rebuild, 22 Dec)
- To get under 65 s at speed 0.81, merge or cut weak lines (14 lines/164 words -> 12/139); don't speed the voice up.
- "Music too loud in pauses" (9.4 dB) was the finale's last 808 landing just after "Jai Hind!": +0.2 s `tail` fixed it.
- "तोपें गरजती" is heard as "गरचती" (use "गोलाबारी के बीच"). Big words that repeat the caption crowd it: drop them.

## Owner on Jaswant v2 (23 Dec 08:18): found dull: slow, oversized captions, effects and music that did not fit
- The calm Style v2 overshot. Style v3 (RUNBOOK) is episode 1, only slightly calmer: 2.8 words/s, 16 moving scenes of
  2.5-4.5 s, 64 px word-by-word captions, 20-28 matching effects plus ambience beds, a story-following score.
- 03 v3 numbers that passed: 2.80 words/s, 56.3 s, 27 effects, music 15 dB under the voice speaking and 9-10 in pauses
  and at the drop. Level each pause on its own (`mix.py`): quiet parts of the score fall 20+ dB under otherwise.
- Owner measures pause music as its typical level there (80th percentile; Batra reads 9-10): kit/music_level.py reports it.
- Art that works without headlines: muzzle flashes, bursts, an incoming shell, rings for a heartbeat, footprints
  appearing, a raised year once. A real far-gunfire loop under battle scenes sounds better than synth bursts.

## Upload limit (23 Dec)
- An unverified channel takes about 10 uploads per 24 h ("Daily upload limit reached" in the upload dialog); re-uploads
  count. The 11th was refused. Not an owner problem (owner, 11:05): wait for the next free slot (publish.py exits 4 and
  prints it), never write NEEDS-OWNER for it, it stops all builders. Build once and upload once; check fully before uploading.
- Correction (foreman, 25 Dec): it is a calendar day that resets at midnight Pacific (13:30 IST in winter), not a
  rolling 24 h. studio.log: 10 uploads per Pacific day on 22, 23 and 24 Dec, refusals after the 10th; 24 Dec 14:28 and
  14:36 IST were accepted with 10+ uploads already in the past 24 h. publish.py's "run again after" still assumes rolling
  and can name a time after the real reset. Judge: a refused upload goes through at its first retry after 13:30 IST.
- Judged (foreman, 25 Dec 18:20): FAILED as written. Refused at 13:33 IST, accepted at 14:28, then 6 more by 15:07. The
  log also fits a 24 h window that opens with its first upload (14:16, 14:18, 14:23, 14:28 IST on 22-25 Dec), or a late
  midnight reset. So plan on 10 per window and expect the next one about 24 h after this window's first upload, not at
  13:30. publish.py already retries at whichever time comes first.

## Episode 05 (Manoj Pandey, builder, 22 Dec)
- Quote hook from a diary entry in the MoD biography, words on frame 0; the SSB answer (badged "kaha jata hai") pays off at
  the medal. No views yet. Music: factory/music/3-phonk-target-fuse.mp3.
- Music pauses read 9.4 dB from a 100 ms word gap inside the drop (music still ducked there); kit/mix.py now ducks the bed a
  bit more only when that happens. `build.py <id> --to mix` checks levels in 3 min before rendering.
- Voice: "दाएँ/बाएँ" are heard as "दाई/बाई" (say "दाईं/बाईं तरफ़"); "ख़ून साबित करने" can sound like "prove a murder"
  ("अपना ख़ून").
- Critic caught: a grin during the assault, pointing left while saying right, an arrow over faces, the payoff's bunker on the
  opposite side from the plan shot (mirror the canvas; draw numbers after). A flat hand near the shoulder reads as a thumbs-up.

## Episode 04 v3 (style v3, 23 Dec)
- 16 lines/146 words at voice 0.98 = 2.8 words/s, 56.6 s. The last scene includes the tail: keep the last line at 10 words.
- Voice: "बस तीस गज़" heard as "तीज/ती से" -> "सिर्फ़ तीस गज़ से"; "आड़" -> "आर्ड" -> "खेत में छिपकर"; "उड़ाए" -> "तबाह किए".
  Whisper writes सात as साथ in every variant (ignore it).
- sfx.py has no 'bell', 'tick' or 'pop' (older art used them: KeyError). Camera zoom pushes markers near x=950 into the UI column.

## Episode 05 v3 (Manoj Pandey, builder, 23 Dec)
- 143 words at voice 1.0 = 2.71 words/s, 57.8 s; long lines (numbers, clause lists) push a scene past 4.5 s: check vo.json first.
- Voice: "ग्रेनेड से" is heard "ग्रेनेज"; "ग्रेनेड फेंका" with ɡɾɛːnˈeːɖ + pʰˈeːŋkaː is clean. लखनऊ -> lˈʌkʰnˈɔː.
- Art: keyframe a throwing arm over the helmet so it never crosses the face; trans 'flash' into T.medalReveal shows bare rays
  for 0.25 s (use 'fade').

## Review 23 Dec: first numbers (01 and 02 at 12-15 h)
- SUPPORTED (n=5, 24 Dec; was HYPOTHESIS n=2): the opening loses people: stayed to watch 53.8-66.4% on all five public
  Shorts (01-04, betaal-01); under 60% is weak, 70%+ good. Work hardest on the first 1.5 s (words, motion and sound from frame 0).
- HYPOTHESIS (n=1): a calm pace did not cost watch time: 02 (2.40 words/s, 7 effects, music 22 dB under) averaged 57 s of 65,
  01 (2.98, 41, 14 dB) 29 s of 59. Both had 86 px captions. Much else differs and the owner found 02 boring, so keep following
  Style v3 until more Shorts are read.

## Story series (betaal-01, birbal-01, tenali-01, 23 Dec)
- Voice: heavy pitch shifts and fast speeds swallow words; keep characters 0.9-1.14 and speed <= 1.0, then listen back.
  "पहेली" is written पहली by Whisper even with exact IPA (ignore). "झगड़" lost its sound -> "तकरार"; "मान गए" was heard
  "मान गई" in a woman's voice -> "बात मान ली"; "जलनखोर" -> "जलने वाला".
- Art: raised hands cross the face unless the elbows bend outwards (left arm negative, right positive): check stills.
  An answer card raised or centred before the reveal reads as the answer. Text over 100 px (scaled stamps too) fails.
- Music and sfx cues are per scene part; scenes of 1.7-5 s (7 s for the question): split at a visual beat if longer.
- Check teasers against the next queue entry, and keep descriptions from giving away the answer.
- tenali-01 critic: captions must not cover faces at a reveal (move capY); show who does the narrated action (thieves
  pouring, the box dropped by Tenali); pulling needs a rope in the hands; a character must not lip-sync the narrator;
  watching eyes stay above the bottom/right UI zones; no 3 s without a change. A blink can close eyes on frame 0.
- A still picture > 2 s fails the check: add a slow push-in (or ripples, breathing) to quiet moments.

## Episode 06 (Yogendra Yadav, builder, 23 Dec)
- News-angle hook ("posthumous" while alive); m.rediff.com/news/1999/aug/ has Kargil award reports. Rig arm 0 = the RIGHT arm.
- Voice: निन्यानबे heard as 1909 (निन्यानवे is fine), साढ़े सोलह हज़ार as सारे 16,000 (सोलह हज़ार पाँच सौ), "हिल फ़तह" garbled, a
  line ending "साथी शहीद" heard "साथ ही" (add हो गए). Caption pages of one word fail the check: run `--to plan` and read pages.json.
- A helper named face() in scenes.js silently kills every scene (rig.js has face()): wrap the file in an IIFE, keep window.thumbnail.
- Critic caught: an altitude written as a cliff height ("16,500 ft ki chattaan"), a grin beside the fallen namesake's card,
  salutes by a bareheaded patient, names cropped by the camera (draw cards in over()). Cross-fades over a memorial: use 'dip'.
- New lower-middle captions: raise the action above y≈1180 (capY 1290 or none). The kit picks each page's height to miss
  faces; after a `render.py --sheet` run, pages.json lists y and cover for every page. A group raised with c.translate
  needs its ground drawn past 1920 + the raise (and the camera zoom), or the lower edge shows as a line.
- New voice (ZONOS3): the "hushed" delivery garbled घ (घातक heard "धातक"); "tell" with a full stop before the word fixed it.
  To fit 58 s, trim pause_after (no re-record) or a word; a pace change re-records every line. T.medalReveal `at` must be a word.
- Final critic caught: fallen comrades returning later with the same faces; a tracer across the crawler's helmet; "Yogendra
  Yadav" in a title reading as the politician (use the rank: "Grenadier Yogendra Yadav").

## Episode 07 (Arun Khetarpal, builder, 23 Dec)
- Fact hook with the burning tank, a burst and the pill on frame 0; "21 saal" first, name by 1.2 s; the end question
  ("21 ki umar mein aap kya kar rahe the?") loops back. No views yet.
- New `cannon` cue in kit/sfx.py (factory/sfx/cannon-fire.mp3). Voice: "स्क्वाड्रन" needs skʋˈɔːɖɾən, "फ़ामागुस्ता" fɑːmɑːɡˈʊstɑː.
- Critic caught: a shell streak crossing the hero's face, a flipped figure saluting left-handed, a tag() label pushed
  below y=1536 by the camera zoom, tank drawings without barrels (looked like jeeps/robots). Check paths and flips full size.
- A lead upload hold (factory/upload-order.json) can outlast the 8 h box: tell the lead early (tmux send-keys -t legacy:agent).
- Zonos rebuild (24 Dec): about 2.5 words/s with "..." pauses widened to 0.45 s; budget words so speech stays under ~52 s,
  and trim line-end `pause_after` (no re-record) to fix length. Heard wrong: "फ़ौजी" -> "फुजी" (write फौजी in `say`),
  "अकेले अरुण ने" -> "अरोन" (put the name earlier), "इक्कीस। टैंक" -> "स्टैंक" once. The check accepts 2 lost words in 10,
  so read vo.json `heard` yourself; `listen.py --try "..." --speaker veer --delivery proud --seed 2` tests a wording.

## Betaal 02 (four brothers make a lion, builder, 23 Dec)
- Draw the riddle's logic: a maned lion after brother 2 contradicted "the first three didn't know", so grow the mane only
  after brother 3. Names/roles on labels must not cover heads; a recap of ignorance as "?" shrugs (blindfolds read as captives).
- Props must read at a glance at full size: a pink "flesh" blob read as raw meat (use light/aura), dotted cloth bundles as
  strawberries, a fur patch as a biscuit, spiky "hair" as a porcupine. Show dropped objects being carried earlier.
- Voice: "मांस" heard as "मास" (mˈaːns fixes), "मुँह बंद" as "मून बंद" (reword), a 2-word "तोता बोला" slurred ("तभी तोता बोला").
  At VM load ~90 a full story build takes ~15 min and listen.py over 34 lines ~35 min: listen only to changed lines after.

## Birbal 02 (make the line shorter, builder, 23 Dec)
- Keep a puzzle object the same size in every view: the critic saw the king's line "shrink" at the reveal (520 -> 410 px).
  An extra foreground hand needs the rig arm hidden (behind: [true, false]), or the character has three hands.
- Folk tales need "lok-katha" on screen and in the voice, not only in the description (episode 1 lacks it too).
- Lower-middle captions: translate each scene's drawing up and extend floors/skies, else a light strip shows at the bottom.
- Kokoro: courtiers' pitched "मैं" was heard "मेड" (mˈɛ̃ː fixes), narrator "लोक कथा" as "लोग कथा" (लोक: lˈoːkk).

## Betaal 03 (Mandaravati and three suitors, builder, 23 Dec)
- Loop chain: a revival lands at ~54% of the words, too early for the main question; open the riddle itself in line 1.
- Critic caught: "जान दी" reads as "died", not "gave life" (use "जीवन दिया"); 1-2-3 badges must follow the order the story
  uses; a ghost with closed eyes and crossed arms reads as a laid-out body; lifted book covers cross faces.
- Rig arms: for hands below the shoulder, elbows out = positive bend on the left arm, negative on the right (opposite when raised).
- betaal-04 (ch. 83): Tawney's answer argues from caste; don't repeat that reasoning (frame it around skill and valour).
- ZONOS3 "betaal" voice talks at ~1.5 words/s: set `"pace": 1.2` (2.0 is no faster) and cut words. Lengths vary up to 2x
  by seed: pre-record seeds into voice.py's take cache and keep the fastest clean one (work/betaal-03/seedtakes.py,
  pick.py; transcribing many takes of one line in one Whisper window drops words, so interleave lines).
- ZONOS3 slips: "..." inside a line can cut it off; ब्याह/डट/श्मशान/पुण्य slur; the young bhai1 babbles after very short
  lines; "दुलहन" is said better than "दुल्हन". Fast takes can hold caption pages under 1.15 s: keep such lines to 5 words.

## Episode 12 (Albert Ekka, builder, 24 Dec; air date 27 Dec, his birthday)
- ZONOS3 slips: "अल्बर्ट" after के/तब/तो came out "अलबड" (say the surname "एक्का"), "चोट" as "चोड" (near a slur: reword),
  "ग्रेनेड" clipped ("बम फेंका" clean), and "तो एक्का..." synthesised as silence ("फिर एक्का" fine). Check take durations.
- Spelling noise from Whisper (एका/एक्का, गायल/घायल) causes slow retakes: list variants in episode.json "numbers".
  At VM load ~100 a voice pass took 10-25 min; `"pace": 0.6` gave 2.57 words/s; a render took 4 min.
- Critic caught: one newspaper's venue was wrong (PVCs were given before the 26 Jan 1972 parade, The Hindu archive);
  legs swinging into a window read as severed, a burst where the hero just entered reads as his death, and crouching
  rig shadows sit at the hips (draw your own shadow).

## Story series, Zonos rebuild (legacy:stories, 24 Dec)
- OWNER (24 Dec) on betaal-02: choppy, pauses between words (the "speed" 1.23 stretch of slow takes) and the caption
  plate on hands, the bone and Betaal's chin. Do not stretch takes to fix length; keep captions off faces, hands and
  the key prop (voice2 is changing voice and captions).
- Captions treat countdown medallions and riddle cards as faces: keep them above y≈1150 (inside the thought bubble).
  Faces of the neighbouring scene count during transitions: give sibling scenes the same LIFT.
- `story_build.py <ep> --from plan --to plan` (under a minute) then pages.json `cover` shows caption overlaps early.
- ZONOS3 slips: "आँच" came out "आज" (गर्मी); "एक हड्डी" merged into "एक खड़ी" (say "एक, हड्डी"); "chuckle" garbled a
  punchline ("teasing" was clear); a `solemn` two-sentence line dropped the second sentence until the 4th take.
- Listen to the finished mix line by line (cut at vo.json times): Whisper on the whole file silently skips sentences.
- Very short shouted lines ("मैं! मैं! मैं!") babble extra words: try another courtier voice and a few `seed`s
  (birbal-02: bhai4 excited seed 5, bhai3 calm seed 8). Whisper writes that "मैं" as "में": judge by ear and count bursts.
- Title or description change on a scheduled video needs no re-upload: set_details() (kit/yt/uploader.py) under
  robot_lock on LEGACY (switch, then switch_back), then `publish.py <ep> --check` with the new title in publish.json.
  Not while factory/POLICY-HOLD exists (no extra Studio sessions).

## Review 24 Dec: 01-04 and betaal-01 at 13-38 h
- SUPPORTED (n=3): retention holds to about 0:04, then falls fastest until 0:12 (01 to about 65%, 03 to about 45%).
- WEAKENED 25 Dec (the fall also starts at 0:04 while still in the hook: see below). HYPOTHESIS (n=3): the cause is the switch to biography right after the hook (birth year, regiment, home town, "17,000 ft").
  Until 0:12 go straight to the next action or question; put name, regiment, place and year on screen, not in the voice.
  (Dated heroes: keep the date to one short line.)
- HYPOTHESIS (n=4): faster did not buy watch time: average viewed 50% (01), 34% (03, 04: Style v3, 2.8 words/s) against 74%
  (calm 02). Only one calm Short, and hook, hero and hour differ: keep Style v3, do not add speed to fix retention.
- HYPOTHESIS (n=1): a riddle story holds like a hero: betaal-01 (110 s) stayed 63.7%, 58 s average, 1,166 views at 13 h.
- DISPROVED 25 Dec, 05 got 1,470 views at 22 h from 12:00 (was HYPOTHESIS n=1): 12:00 gets fewer views (03: 134 at 22 h against 833-1,166 at 13-15 h for 19:30-21:00). No slot change yet.

## Niche research 24 Dec (public winners; full evidence ~/research/PLAYBOOK.md, per video WINNERS.md). HYPOTHESIS for us.
- Hero frame 0: a CLOSE-UP face mid-action plus 3-6 big hook words (V0FQJQ8C9GE 80M, JoU5BXfkptY 29.9M). None of our
  hero openings so far had a close-up face. Title as a question (better in 33 of 48 hero-side channels); put a sourced number
  in the hook when the record has one, never a disputed count.
- Hero voice: the biggest winners let the hero speak (Yadav 89M, 65.5M use his own interview). Ours: only a documented
  quote, attributed on screen and in the voice, in our narrator's voice. One human stake early, from the record only.
- Story frame 0: the tale's strangest object or moment, not a talking face (pot up a tree 2.0M, 1,000 pots 2.5M, poisoned
  kheer 1.6M). Title: that strange detail as why/who/how (a bare "?" alone showed no effect); no "moral/kids/cartoon".
- Titles (research/AUDIENCE.md, 25 Dec, newer): a standalone surprising fact beats a numbered serial (Maya Effects
  median 381K vs 111K), so no `#<n>` in titles; series and order stay in the description and playlist. Stories may run
  to 110-150 s, heroes at most 60 s.
- Topics with search pull: Tukaram Omble (80M, 15.5M, 15M) and Mohit Sharma (23.8M, 17M).
- Never copy real or film footage, circled real faces, or "fought without a head" legends.

## 06 rebuild for the niche pattern (lead, 24 Dec)
- Close-up frame 0 + big words; line 1 his own quote, attributed in line 2. Take quotes from a page that quotes him
  directly and compare two sources (Oneindia printed "उसके ऊपर" as "उन पर ऊपर"). His account vs the citation: keep apart.
- A big rotated face has a larger face box than it looks: set that scene's `capY: 1382`. Keep the throw/reveal before
  the scene's last 0.3 s, or it is never seen.

## Experiment 1 (foreman, 24 Dec): no personal history spoken between 0:04 and 0:12
- Rule for every new hero: in that window the voice gives action or a question, never birth, age, home, school or joining
  the army; show such facts on screen. Read work/<id>/vo.json before the upload.
- Compare what is already built (no re-upload): follows the rule: 06 (25 Dec), 07 (26 Dec). Breaks it: 05 (24 Dec,
  school and commission at 7-10 s), 12 (27 Dec, birthday and age at 3-7 s).
- Judge (daily review, each at 24-48 h; all in by 29 Dec): from the retention curve, viewers at 0:12 divided by viewers at
  0:04, plus "stayed to watch". Both followers above both breakers on the first number: SUPPORTED. Both below: drop the
  rule. Mixed: keep testing on the next two heroes. Hero, hour and date differ too, so this is a hint, not proof.

## Experiment 1b (foreman, 26 Dec): line 2 is the next thing that happens (for every hero not yet uploaded)
- NOT SUPPORTED 2 Jan (24 kept .58 and 09 .52, both under .62; see Review 2 Jan). Line 2 now follows LS2.
- Why (review 26 Dec, n=6 heroes): viewers leave when line 2 stops the hook's moment for setup. Heroes keep 32-62% of
  their 0:04 viewers at 0:12; stories, whose line 2 stays in the scene, keep 66-77%.
- Rule: line 2 continues the hook's own moment with an action or a threat. War, date, unit, place and "X ne kaha" go on
  screen, not in the voice, until 0:12. The name goes inside line 1 (or in line 2 as the one acting). Where RUNBOOK
  section 3 reads differently, this wins. 05, 06, 07 and 12 are still judged under Experiment 1.
- First case: 24-tukaram-omble (28 Dec 12:00): its setup line "26/11 की रात... मुंबई पर आतंकी हमला!" moves on screen.
- Judge: 0:12 / 0:04 at 24-48 h on the first two heroes built this way. Both 0.66 or more (the lowest story):
  SUPPORTED. Both under 0.62 (the best hero so far): drop it. Else test two more. Also stayed to watch against 66%.

## Hero frame 0 (foreman, 27 Dec): a big face on the very first frame (the 24 Dec rule, now with our numbers)
- First frames of our finished Shorts against stayed to watch: a large face or eyes looking out 65-75% (betaal-01, 02,
  03, birbal-01, tenali-01); heroes with a small face or none 53-59% (01 silhouette and title, 02 big time and objects,
  04 tiny gunner in a wide field, 05 small figure at a desk); 06 and 03 (soldiers in mid shot) 66%. Series, date and
  voice differ too: HYPOTHESIS (6 heroes).
- Rule: at 0.00 s the hero's face is at least a third of the frame width (360 px of 1080), eyes to the viewer, hook
  words above it. Never a title card, silhouette, objects alone or a wide shot. Before upload, look at that one frame:
  `ffmpeg -v error -y -ss 0 -i work/<id>/final.mp4 -frames:v 1 work/<id>/frame0.png`
- Predicted before their readings: 07 and 12 open on small figures (stayed under 62%), 24 on a larger face (over 62%).
- Judge: stayed to watch at 24-48 h of the next two heroes built this way. Both 66% or more: SUPPORTED. Both under
  59% (today's hero median): drop it. Experiment 1b is then judged on 0:12 / 0:04 alone.

## Owner on betaal-02 (24 Dec 21:00): choppy narration, captions over the action
- Choppy: ZONOS3 takes read word by word, then stretched 1.23x, gave silences between words with no punctuation
  (1.8 per 10 s; good takes 0.4, ElevenLabs 0.0-0.3). Now: kit/flow.py measures them, voice.py closes them to 0.04 s and
  re-records choppy takes, build.py's check (so publish.py) fails above 1.0 per 10 s or 2 in one line, and publish.py
  refuses a check.json without it. Never fix pace by stretching more than 1.15x: change the words or the voice.
- Captions: the plate sat on hands, a bone and Betaal's chin. Now centred about y 1450 of 1920 (above the Shorts
  buttons), never over a face, a hand or a key prop: hands are logged by the rig and folk art; scenes call logKey() around
  any other prop the line is about (bone, grenade, box, pot); check stills of every caption page.
- Voice from 24 Dec (voice-lab/round2): "voice": {"engine": "maya"} (Maya 2 Native, Apache-2.0, kit/performance.py casts
  it; "maya_speed" 0.92-1.15). Popular human Hindi narrators talk at 2.5-2.8 words/s, pause 0-6% of the time, and pause
  only for a beat before a reveal: keep line-end pauses short (0.05-0.2 s) and save "..." for that beat.
- Voice choice: nobody can hear on the VM and automatic scores passed a voice the owner rejected. Pick by blind human
  votes (voicearena.com per language) and compare samples with popular human narrations; give the owner A/B files.
- Captions check boxes only for logged faces/hands/props: also look at a contact sheet of the finished MP4 (a painted
  river label sat under the plate in 07). Cards and stamps move with the art when a scene is lifted.
- Replacing a scheduled Short needs a title the old one does not have (publish.py refuses a duplicate).
- Continuous delivery leaves few real pauses, so pause music read "hardly audible": mix.py lets an opening rise past its
  loudest hit (cap_peaks still trims it) instead of turning the whole score down.

## Voice round 3 (voice2, 26 Dec): why it still sounded AI, and what fixed it
- Pitch/formant shifting a finished take (voicefx) wrecks it: Ep 1's live voice scored 1.85 on a naturalness model,
  the untouched takes 3.5-3.9, ElevenLabs 3.61. Never shift a narrator's pitch; pick a voice that is already right.
- Chatterbox Multilingual V3 Hindi (MIT, exaggeration 0.65, cfg 0.4; the engine of the owner's favourite old videos)
  matches human narrators' pace, pauses and pitch movement far better than Maya clones (clones paused 10-17%). Casting:
  models/voice/chatterbox-hi/voices.json.
- Betaal (owner: deeper, scarier): cb-betaal ~85-115 Hz (was ~150). Our own additions, not asked for: a very faint echo
  and low double (kit/spirit.py), a near whisper on the riddle ("whisper": ["अब बता विक्रम"]), chuckle written
  "हः हः हः...". Pick takes over 115 Hz again.
- A noise-driven (vocoded) whisper scored 1.2 on the naturalness model and sounds robotic: hush = quieter, thinner,
  a little breath (spirit.whisper, 3.5). Reverb costs naturalness too: keep echoes faint.
- Time-stretch speech only with ffmpeg atempo: rubberband dropped takes from 3.9 to 2.5 (every Short with a speed
  change before 26 Dec had this; rebuild from the voice step fixes it with the cached takes).
- Hear every Chatterbox take on its own: batched Whisper "heard" राजा where the take said राचा (next to other clips it
  fills in the expected words). Its weak words: "फूँक" (फूब), "लौटाने" (लटाने): rephrase rather than retry forever.
- Never condition a voice on its own synthetic takes: the storyteller prompted with katha_hi2 (a Chatterbox output)
  rushed (3.45 words/s), mangled words ("घाव" → "फूटकाव") and scored 2.69 on naturalness. A real human reference (IIT
  Madras Indic TTS Hindi female, "f48") gives 2.7 words/s, 95% words, 3.87. Narrator and Betaal's "katha" use it.
- Chatterbox garbles long inputs: lines over 16 words are spoken sentence by sentence (kit/tts.py sentences()).
- Narrator recast (owner 26 Dec: a calm DEEP storyteller): IIT Madras Indic TTS Hindi male (SPRINGLab/IndicTTS-Hindi,
  CC BY 4.0), ~105 Hz, naturalness 3.99, best of 8 deep men. He talks ~3 words/s: "pace": 0.92 in voices.json.
  cb-narrator = sutradhar (epics) and kahani (Birbal/Tenali). Betaal's "katha" stays a woman so the two differ.
- Chatterbox (all voices) says झ as ज: reword (झाड़ियों → पेड़ों, झूठी → असत्य). For a long line with one bad clause,
  record clauses separately and keep the best of each (voice-lab/round3/splice.py).
- Gap closing must never cut inside a word: it chopped stop consonants (शक्ति → "शती"). Fixed in kit/flow.py.
- Catching slips (v3): transcribing alone misses swapped sounds ("शिकारी" heard right by us, "शिकाली" by epics).
  voice-lab/round3/confuse.py compares the forced-alignment likelihood of each word and its one-letter swap; below -0.5
  is a real slip. A clause that passes alone can still be heard wrong inside the whole line: check the final file too.
- Most Whisper "errors" are normal fluent speech (लय → "लै", चौंक गए → "चौंग गए", रचयिता → "रचैता"): add them to
  SPELLINGS in record_v3.py instead of re-recording. Keep a good clause from an earlier take (stitch_parts.py).
- Credit: the Betaal reference voice is IIT Madras Indic TTS (CC BY 4.0); say so in the description (factory/LICENSES.md).
- VoiceStudio's engine list (github.com/debpalash/VoiceStudio, glanced 26 Dec): the one untried commercial-use Hindi
  option is VoxCPM2 (Apache-2.0, huggingface.co/openbmb/VoxCPM2), a 2B-parameter model built for a GPU. Its default
  OmniVoice weights are non-commercial; Supertonic was tried (samples/5).
- Ep 2 takes (27 Dec): a clause-final "हों" comes out "हूं", कैकेयी often "कहकेई" (कै-कई works), ऋष्यशृंग as
  रिश्यश्रिंग: reword or respell (voice-lab/round3/record_v3.py SAY/WORDS). Marginal words flip between decodings: check
  each final file on its own too (repick.py does both).
- Ep 3 takes (27 Dec): the Chatterbox voices cannot say साठ (→ साथ; use हज़ारों), loses retroflex/medial aspirates
  (डेढ़ → डेड़, ठहरे → थहरे, चढ़ा → चड़ा, विघ्न → विगन, महर्षि → मारशी, तभी → तबी), तप → तब, क्रोध → ग्रोध, राघव →
  रागो, टूट → तूट; reword early. अगस्त्य needs the respelling अगस्तिय. 16 GB VM: one model job at a time
  (voice-lab/round3/wait_mem.sh).
- Ep 4 takes (28 Dec): also ओर मुँह → "और मूँ", बादल → बादर, पहाड़ → पहार, समेत → समेच, पग ज़मीन → पक, उन्हीं → उनी,
  आज्ञा → आज्या (use तरफ़, पर्वत, और, आदेश); राक्षस and शिखरी came out right spelt राक्शस, शिक्खरी. Per episode:
  voice-lab/round3/ep_takes.sh <ep> (rerun-safe), margins.py to tell real slips from Whisper's spelling.

## Ramayan long-form and its Shorts: words people search (foreman, 25 Dec; YouTube autocomplete, hi/IN)
- "रामायण का पहला श्लोक", "रामायण किसने लिखी थी", "रामायण कैसे लिखी गई", "वाल्मीकि रामायण भाग 1", "वाल्मीकि डाकू की
  कहानी", "क्रौंच पक्षी की कहानी", "रामायण की कहानी शुरू से", "how ramayana was written". Use them where true, in the
  first two description lines and in chapter or Short titles.
- Every chapter must last at least 10 s and the first stamp is 0:00, or YouTube shows no chapters at all.
- Judge (Ep 1, at 48 h and 7 days): share of views from YouTube search and the search terms listed in Studio.
- Ep 2 and 3 (foreman, 27 Dec, autocomplete): nobody is suggested "ऋष्यशृंग"; people type "श्रृंगी ऋषि की कथा",
  "राम की बहन शांता", "पुत्रकामेष्टि यज्ञ", "राम जन्म की कथा", "ताड़का वध", "बला अतिबला विद्या". Use the popular name
  next to the Sanskrit one in description and tags. Sent to `epics` before the Ep 2 upload. Judge (Ep 2 at 7 days): these
  in Studio's search terms, and search share of views.
- Shorts cut from a long episode (25 Dec, part of Experiment 1): the first spoken line is the question or the twist,
  never the scene-setting line before it (no opening on "और…" or "धीरे धीरे…"). Check the first 5 s of each cut.
  Judge: stayed to watch of the Ramayan s2 and s3 at 48 h against s1; one set only, so a hint.
- Teaser frame 0 (foreman, 27 Dec, HYPOTHESIS): a teaser cut from the episode starts on whatever the episode shows
  first; Ep 2's s1 started on a bare fire with no face. Give frame 0 a large face at the tale's strangest moment (the big
  face and strange-moment rules above, never measured on teasers). Epics re-rendered s1 to open on Sumitra with two
  bowls. Judge: s1 stayed to watch at 48 h (about 2 Jan) against the story median (71% on 27 Dec); one piece, a hint.
- A teaser's audio is cut separately from its picture: s1 had the question on screen at frame 0 but spoke it only at
  about 12 s. Start the voice on the episode's own question line (`shorts.json` segments may start and end on a word),
  then tell the story. Sent to `epics` 27 Dec for s1 and Ep 3; judged with frame 0 above (both changes, one reading).

## Betaal 04 (Anangarati and the four men of skill, builder, 25 Dec)
- Four choices fit as four riddleCards at 0.84 scale in one row (x 180/420/660/900). Never hint the answer outside the
  reveal: "jawab hunar aur veerta par" in the description was a spoiler (critic).
- Captions want 3+ words a page, so a 2-word opening ("Toh suno!") drags in the next word and splits phrases: check
  pages.json after `--from align --to plan` (after `voice.py --redo`, re-plan from align, not plan).
- Rig: raised hands need x outwards (arm0 negative) or they cover the face; arms coming from off-frame read as detached.
  The `steps` cue plays a snow recording (not for roads); 4 suitors and a parrot gag held every limit at 91.7 s.
- The daily upload limit freed at 14:24 IST, past the 8 h box: queued `factory/runs/betaal-04/upload_queue.sh` in tmux
  `betaal04up` (retries exit 4, tells the lead) and set DONE; claimed slot 26 Dec 21:00 stays.

## Birbal 03 (counting the crows, builder, 25 Dec)
- Frame 0 as a close-up Akbar under a "?" made of crows, pulling back to Birbal by 1.8 s, gives a face and the strange
  thing at once. Scenes also get sampled by the previous caption page during a transition: keep the next scene's hands up.
- Effects on a word mask it in the final mix (bells over "मिलने", drum over "बीरबल", rooster over the narrator): put cues
  in pauses and check final.mp4 line by line with Whisper. `listen.py --try` uses one Maya voice for every speaker.
- Maya: "सूझी" is heard "सूजी", "लोक कथा" "लो कथा" ("ये लोक, कथा" is clean), "गिना" "किना". Numbers: the kit spells 95
  "पचानवे" (map "पंचानवे" in "numbers"). Critic found a third arm from a `behind` arm held outwards: keep it inside.
- Daily limit again past the box: tmux `birbal03up` runs `factory/runs/birbal-03/upload_queue.sh`.

## Topic demand (foreman, 25 Dec; research rule L6): Tukaram Omble moved to the front of the undated heroes
- He is the next hero build, for 28 Dec 12:00 (public winners on him: 80M, 15.5M, 15M). Experiment 1 is judged on 05,
  06, 07 and 12, so this does not mix with it; follow its rule in this build too.
- Judge (daily review, 48 h after it is public): views against the median of the undated heroes 01-05 (about 900 on
  25 Dec) and stayed to watch against their 59%. 1,800 views or more: search demand is worth ordering the queue by
  (one Short, a hint). Under 900: leave the queue order alone.

## Review 25 Dec: eight public Shorts at 13-62 h
- SUPPORTED (n=8): the opening is still the weak point: heroes stayed to watch 53-67% (mean 59%); stories 65-74%.
- SUPPORTED (n=6 curves): curves stay above 100% until 0:04, then fall. All five heroes fall fastest at 0:04-0:06, even
  while 05 was still quoting its diary, so this fall is not caused by the biography line alone (replays probably inflate
  the 0:04 value).
- SUPPORTED (n=3): story openings hold better than hero openings: betaal-01 65%, birbal-01 72%, betaal-02 74% (heroes
  mean 59%). New voice, puzzle hook and hour differ too.
- HYPOTHESIS (n=2; SUPPORTED 26 Dec, see below): loopcheck: PASS builds hold the opening: birbal-01 72%, betaal-02 74% against 53-67% for the six without.
- HYPOTHESIS (n=8): slower builds (2.40-2.54 words/s) stayed 68% and viewed 58%, faster (2.75-2.98) 58% and 44%, but 3 of
  the 4 slow ones are stories; effects count and music level show no pattern. Effects cannot be told apart: do not change
  pace for this.
- HYPOTHESIS (n=1): a high stayed-to-watch does not buy reach on its own: birbal-01 stalled at 148 views, betaal-02 1,434.
- Experiment 1 baselines (viewers 0:12 / 0:04): heroes before the rule 0.40 (04), 0.41 (03), 0.60 (01), 0.64 (02); breaker
  05 0.49. Also note 0:06→0:12, which replays distort less: 0.58, 0.57, 0.73, 0.76; 05 0.67. Followers 06 and 07 next.

## Betaal 05 (three delicate queens, builder, 25 Dec)
- Maya was heard wrong on "उज्जयिनी", "छत" ("छट"), "निकली" and "आई" ("आए"); "उज्जैन", "ऊपर वाले", "निकल पड़ी" and "गूँजी"
  came through.
- To pick a better read: synth seeds as `<take_paths stem>-s<seed>.wav` in takes/, Whisper them, set that `"seed"` on the
  line (voice.py reuses the file). `"voice": {"max_pause": 0.25}` tightened lines without cutting words.
- A hook starting "Raja!" took its own caption page and left a gap at 0:00; start on the question itself.
- The critic caught a teaser bubble showing an old man though ch. 92's hero is still young: check teaser art and words
  against the next tale's source too.

## Omble (24, Bharat ke Asli Hero, 26 Dec)
- Maya said the names right as "तुकाराम ओम बले" (split) and "एके सैंतालीस". A `"numbers"` map for Whisper spelling variants
  stops needless retakes.
- A gun struggle reads as the hero firing unless the attacker visibly holds the grip and the barrel points into the hero:
  the critic flagged it twice. Draw that from the start.
- A medalReveal drops the previous line's last caption page if it starts within 1.15 s of the medal's first word, and
  check.json misses it: compare words per line in pages.json with the cap, or set that line's `pause_after` to 0.5.

## Teaser openings (foreman, 26 Dec; research: first words are the surprise)
- A teaser or Short cut from a longer story starts on its first content word: skip a leading "और" or an address such as
  "भगवन!" (Ep 1 v3 s2 and s3 already do; asked `epics` to do the same for Ep 2 s2 and s3).
- Judge: stayed to watch of Ep 2 s2 and s3 at 48 h against 70% (the research target for episode Shorts). Two pieces on
  different tales: a hint only.

## Review 26 Dec: eleven public Shorts at 13-86 h
- WEAKENED 2 Jan (an action line 2 lost as much; see LS2). HYPOTHESIS (n=6 heroes): viewers leave when line 2 stops the hook's moment for setup (birth, home, unit, war, date,
  place, "X ne kaha"). Heroes keep 32-62% of their 0:04 viewers at 0:12; stories, whose line 2 stays in the scene, keep
  66-77% (n=3). Try in every new hero: line 2 = what happens next in that moment; names, war, date, place on screen only.
- Experiment 1 interim: follower 06 obeyed the rule (no biography) and still fell hardest, 0.32 (0:06→0:12: 0.46) at
  "Ye kaha Yogendra Yadav ne... Kargil ki jang... 3 July ki raat"; breaker 05 0.51 (0.69). 07 and 12 next.
- NOT SUPPORTED 29 Dec (see Review 29 Dec). WEAKENED 27 Dec (07 passed the loop check and stayed 45%, the lowest yet). Was SUPPORTED (n=5 against 6): loopcheck: PASS builds stayed 66.4-74.7%, the others 53.3-66.0% (betaal 75 and 71 against
  65; hero 06 highest of the heroes). New voice and captions came at the same time: the loop chain's own share is unknown.
- HYPOTHESIS (n=1): a good hook does not carry a slow middle: 06 had the best hero stayed (66%) and the lowest average
  viewed (29%).
- HYPOTHESIS (n=3 against 2): question-hook heroes stayed 59-66%, quote 53-56% (06 is a quote plus a question).

## Build notes tenali-02 (26 Dec)
- The narrator voice says घोड़े as गोडे/खोड़े and झ as ज, and re-takes "fast" lines up to 6 times (about 2.5 min each under
  load): reword, or give a hook with these words to a Maya character voice.
- Keep effects off words (Whisper mishears the masked word in the final mix): cue them in pauses or at line ends. Per-line
  `maya_speed` 0.92-0.95 brought a long script from 2.71 to 2.57 words/s without new takes.
- Clip close-up horse heads to their window (`horseHead(..., {clip})` in episodes/tenali-02/scenes.js) or the neck floats
  over the wall. For a tug-of-war, draw one thick tail and put the fists on it with `reach()`.
- Hindi subtitles can show "Automatic / Ineligible" right after upload; `publish.py <id> --captions` 10 min later worked.

## Build notes betaal-06 (26 Dec)
- Chatterbox (betaal, katha) says डुबकी as "डुक्की" and mangles उज्जैन, "पर सुबह", छिन: reword (गोता, "मगर") after
  testing with `kit/listen.py --try`. The caption pager wants 3+ words a page, so write phrases that long.
- On review sheets, time the payoffs: a riddle card, the answer glow or a breaking pot can be on screen under 0.5 s
  before the cut; flip earlier or give the next scene a smaller `lead`.
- The critic caught what the maker stops seeing: a poof on Nandi, riddle hints in earlier shots (lamp, ticks, one card's
  halo), crossed arms reading as refusal (`pray()` in episodes/betaal-06/scenes.js draws a namaste), "morning" under a moon.
- The story check counts text after camera zoom: a "?" drawn at 130 px with zoom failed "nothing above 100 px".

## Review 27 Dec: fourteen public Shorts at 13-110 h
- WEAKENED 28 Dec (see below); was HYPOTHESIS (n=3, none clean): reach may have fallen after the 26 Dec restriction. 07, birbal-02, betaal-04 had 272, 235, 92
  views at 13-22 h (ten earlier at that age: median 1,240). betaal-04 stayed 71% and got 92 (betaal 1-3: 1,166-1,434) but
  also switched to the cb Betaal voice. Do not rewrite hooks or style over views from 26 Dec on; judge by stayed.
- HYPOTHESIS (n=7 heroes): a small face on frame 0 and a setup line 2 lose viewers. 07 (wide shot; line 2 "सुनिए, 71 की
  जंग...") stayed 45% and kept 0.48 of its 0:04 viewers at 0:12 (heroes 0.33-0.62, stories 0.61-0.77), as predicted.
- Experiment 1 interim: followers 06 0.33 and 07 0.48 are below breaker 05 (0.51). If 12 is also above both, drop the rule.
- SUPPORTED (n=3): Birbal and Tenali bring search: 26%, 14%, 12% of views; heroes and Betaal 0-7%. Keep the series name
  in the title.
- HYPOTHESIS (n=14): builds at 2.55 words/s or less stayed 68% and viewed 62% against 59% and 40%, but 6 of 7 are stories.
- Ramayan long-form: Ep 1 v2 at 39 h had 32 impressions, CTR 6.2%, 6 views (reviews/long.csv): under 100, no conclusion.
## Build notes 09-sanjay-kumar (27 Dec)
- Maya `veer` slips on घुसपैठिए, हड़कंप, बौछार, टूट पड़े, फ़्लैट टॉप: use plain words (दुश्मन, खलबली, चोटी). Judge a doubtful
  take by Whisper forced alignment with letter swaps, not only its transcript; a `--redo` take can be worse.
- The critic caught what the maker misses: the enemy fleeing against the line of fire, one star per shoulder for a
  captain, a "ढेर!" that rose like a question. Check direction of action, insignia and intonation.
- Art: `E.back(0)` is 2e-16, not 0 (a "not yet shown" part can draw); `logHidden` rocks or walls also clip the previous
  scene's caption boxes during a fade. earlyoom kills voice.py (4-6 GB) when others fill memory: check `free -g`, rerun.
- Restoring an earlier take: keep its old time (`cp -p`, or `touch -m -r timeline.json vo.wav` if it is the take that was
  built). A `vo.wav` newer than `final.mp4` reads as "a rebuild is in progress" to the Instagram robot, which then skips
  the reel 12 h after its slot (09 would have lost its 30 Dec reel after a byte-identical restore; foreman, 28 Dec).

## Birbal 04: title it with the words people type (foreman, 28 Dec; YouTube autocomplete, hi/IN)
- "akbar birbal chor" completes to "akbar birbal chor ki dadhi mein tinka" (dadhi, one a, not the queue's "daadhi");
  "चोर की दाढ़ी में तिनका" also completes to "... मुहावरे का अर्थ" (students want the idiom's meaning).
- For birbal-04: start the title with "Chor Ki Dadhi Mein Tinka" and keep "Akbar Birbal" in it; put that phrase in the
  description, plus one line giving the idiom's meaning that uses "मुहावरे का अर्थ".
- Judge at 48 h: search share 14% or more (middle of the Birbal and Tenali readings 26, 14, 12%) and the idiom among the
  search terms: SUPPORTED. Under 5% (where heroes and Betaal sit): the words did not help. One Short, so only a hint.

## Review 28 Dec: seventeen public Shorts at 13-134 h
- Reach did not stay down after the restriction: 27 Dec 12:00 and 18:00 got 1,394 (22 h) and 1,480 (16 h); the three of
  26 Dec stayed at 233-449 at about 2 days.
- SUPPORTED 31 Dec (n=4, see Review 31 Dec); was HYPOTHESIS (n=2: betaal-05, birbal-01): a Short can stall in the feed despite a good opening: betaal-05 26 views, 81%
  stayed on about 21 feed showings; birbal-01 170 views, 71% stayed. No limit shown. Do not change a build over it.
- Experiment 1 result: MIXED (0:12 / 0:04: followers 06 0.33, 07 0.52; breakers 05 0.51, 12 0.45 at 22 h). Keep the rule;
  judge the next two, 24 (Omble) and 09 (Sanjay), at 24-48 h against the breakers.
- Hero frame 0 predictions: 07 stayed 49% as predicted (under 62%), 12 64% (predicted under 62%): 1 of 2; 24 to come.
- HYPOTHESIS (n=4 against 2): question-hook heroes stayed 59-66%, quote 53-55%, fact 49-59%.
- HYPOTHESIS (n=1): dated 12 got 1,394 views at 22 h (undated heroes at 22 h: 134-1,470) with 3% search: no
  anniversary search seen.
- HYPOTHESIS (n=1): birbal-03 (close face under a "?" of crows, exact count 95,463 in the title) stayed 78.5%.
- SUPPORTED (n=4): Birbal and Tenali bring search: 12-24% of views (birbal-01, 02, 03, tenali-01); heroes and Betaal 0-7%.
- Pace and effects still move with series (2.57 words/s or less: 71% stayed, 62% viewed against 60% and 42%, but 8 of 9
  slow ones are stories); music level shows no pattern. Their effects cannot be told apart: no style change.
- Ramayan long-form: Ep 1 v3 at 15 h had 8 impressions and 2 views (reviews/long.csv): under 100, no conclusion.
- HYPOTHESIS (28 Dec, n=1, niche): a Birbal title where Birbal first seems beaten, then turns it (-Yq0tRf5r_Q "चुनौती
  में हार गया... फिर पलट दिया", 734K, 25× its channel). Only when the tale truly has that turn.
- Next reviews: Studio's channel table (Insights > Advanced mode, breakdown by Content) gives views, average viewed,
  likes, shares and subs of every Short in one load; a per-video page takes about 20 s, and in-app URL changes do not
  navigate.

## Ramayan Ep 3: the verse people type (foreman, 28 Dec; YouTube autocomplete, hi/IN)
- "kausalya supraja rama" completes to the verse itself and to "... suprabhatam"; the "meaning" searches use the
  spelling "kousalya supraja rama meaning" (also "... purva sandhya pravartate meaning").
- For Ep 3 (sent to `epics`, before the 31 Dec upload): both verse lines and their meaning in the description under both
  spellings, plus the tag "Kousalya Supraja Rama meaning". Title unchanged.
- Judge in Studio at 7 days (about 9 Jan): a kausalya/kousalya phrase among the search terms: SUPPORTED. 100 or more
  views and none: the words did not help. Under 100 views: no conclusion.

## 28 Dec: hero hooks are LS1 (growth engine, ~/growth/DECISIONS.md; judged 14 Jan)
- MISSED, closed 2 Jan (24 .61, 09 .58 against .65). Line 1 stays a how/why question; line 2 now follows LS2.
- Line 1 a how/why question the viewer cannot answer yet, never a claim or quote that tells the deed; line 2 what
  happens next. Experiment 1b stays, except its "name in line 2" option: the name goes in line 1 or on screen only.
  24 Omble and 09 Sanjay Kumar already count. Stories unchanged.

## Review 29 Dec: nineteen public Shorts (official API only; Analytics through 26 Dec)
- Studio's "stayed to watch" is no longer read. Judge openings by 0:10 / 0:03 and feed engaged/views. Restated at the
  same ranks (hero median now 56%, best hero 06 64%): hero frame 0 = both 64% or more SUPPORTED, both under 56% drop;
  Experiment 1b's 66% bar is 64%; Omble's "heroes 01-05" bar (was 59% stayed) is 55% feed engaged.
- SUPPORTED (n=7 stories, 8 heroes): stories hold the opening better: 0:10 / 0:03 .71 against .54, feed engaged 62%
  against 56%. Every hero's steepest fall starts at 4-5 s (16-32 points), mostly on a setup line 2 (06 "Ye kaha...",
  07 "Suniye, 71 ki jung", 12 birthday and age); stories lose 7-19 (worst birbal-02, "Suno, lok katha hai").
- Loop chain: NOT SUPPORTED. Heroes with loopcheck PASS kept .41/.51/.56 (06, 12, 07), without it .44-.68 (01-05).
  The earlier gap was stories against heroes. Keep the check for the script; do not expect it to hold viewers.
- Experiment 1 on API curves (0:12 / 0:04: 06 .34, 07 .52; 05 .52, 12 .46): still mixed; 24 and 09 decide.
- Words/s, effects and music level show no stable link within heroes or within stories: no style change.
- Ramayan long-form: Ep 1 v3 at 39 h had 4 views, 10 impressions, CTR 10% (reviews/long.csv): under 100, no conclusion.

## Birbal 04 build (chor ki dadhi mein tinka, builder, 29 Dec; scheduled 1 Jan 18:00)
- Critic: a thief in a navy turban, long beard and cross-strap read as a Sikh/Nihang. Draw villains with no religious
  markers (head-cloth and eye mask); give suspects Mughal pagris. A glowing straw read as a wand, a twisting cloth as a snake.
- Text stamps popped on a line's last word flash 0.4 s before the cut: show them from the scene start or drop them.
- An effect on a word blurs it in the final mix even when the take is clean ("अंगूठी", "हुज़ूर", "सीख"): put cues in
  pauses with a short "dur" and check final.mp4 line by line with Whisper.
- earlyoom killed the voice step when a preview render ran beside it and another agent's render: record voice alone.

## Review 30 Dec: twenty public Shorts (official API only; Analytics through 27 Dec)
- SUPPORTED (n=9 stories, 9 heroes): stories hold the opening better: 0:10 / 0:03 .70 against .57, feed engaged 64%
  against 57%, average viewed 55% against 46%.
- HYPOTHESIS (n=3): birbal-02, 03 and betaal-05 fall steepest on the line that says "lok katha", but their 0:12 / 0:04
  (.61-.70) is no worse than that of stories without it (.61-.77): not shown to be the cause. DECISIONS L2 still holds.
- HYPOTHESIS (n=1, preliminary: first hours only, 116 engaged): 24 Omble kept 0.59 (0:10 / 0:03) and 0.55
  (0:12 / 0:04), 58% engaged; lines 2-3 still said a place ("Chowpatty") and a time ("raat saadhe baarah"). Under 1b
  those go on screen only. LS1, 1b and frame 0 are judged with 09 (public 30 Dec 18:00).
- Experiment 1 still mixed (0:12 / 0:04: followers 06 .34, 07 .55; breakers 05 .52, 12 .46).
- Omble demand judged (46 h): 1,094 views, 1% from search; above the 01-05 median (924) but under the 1,800 bar: no case
  for ordering the queue by search demand.
- SUPPORTED 31 Dec (n=5, see Review 31 Dec); was HYPOTHESIS (n=2): reach is settled by 48 h: 01 went 922 -> 924 and 02 491 -> 495 by day 7.
- Pace, effects and music still cannot be told apart from series (within stories the faster half is a little higher):
  no style change.
- Ramayan long-form: Ep 1 v3 at 63 h had 5 views, 10 impressions (all search), CTR 10%, 54 s average view (9%): under
  100, no conclusion.
- HYPOTHESIS (30 Dec, n=1, niche): an animated hero Short can open on the injury itself: l29O_8b5_50 (Somnath Sharma,
  572K in 3 days) has his plaster-cast hand huge on frame 0 under 5 words, title "... kaise bachaya?". Our big-face rule
  stays until tested. 08-somnath-sharma (25 Jan): make our own opening; never copy its words, frame or title.

## Build betaal-07 (30 Dec)
- Voice: earlyoom killed the worker again and again while other agents filled RAM and swap; a loop that waits for 6 GB
  free and re-runs the voice step finishes it (cached takes are reused; pass --redo again on every retry of a retake).
- Within the allowed error Whisper passed "लाजकुमार" for राजकुमार: also run voice-lab/round3/confuse.py on vo.wav.
- A per-line Whisper pass on the finished mix found effects covering words: put cues in pauses, not on speech.
- "लोक कथा" came out split by a pause (write लोककथा); a fresh video critic caught a king-as-prince misread on line 2.

## Review 31 Dec: nineteen public Shorts (official API only; Analytics through 28 Dec)
- HYPOTHESIS (n=1, first full day, 616 engaged): 24 Omble kept 0.60 (0:10 / 0:03) and 0.58 (0:12 / 0:04), 59% engaged;
  the steepest fall (105 -> 68% at 4-8 s) is on "Chowpatty par wireless goonja... / Raat saadhe baarah...". Builders:
  lines 2-3 say what happens; the place and the clock time go on screen only (LS1, 1b).
- Where the tests stand: LS1 (0.65) now needs 09 and the next LS1 hero both. 1b cannot reach SUPPORTED (0.66) with 24
  and 09; it is dropped if 09 is also under 0.62. Hero frame 0: 24's 59% sits between the bars (56 / 64), so these two
  cannot settle it: keep the rule. Experiment 1 still mixed (followers 06 .34, 07 .54, 24 .58; breakers 05 .52, 12 .46).
- SUPPORTED (n=4): a good opening does not ensure reach: birbal-01 (0.81; 163 views at 40 h), betaal-04 (0.74; 234),
  tenali-02 (0.70, 63% viewed; 426), betaal-05 (0.67; 37), while stories with like openings got 1,400-1,900 at about
  2 days. Judge a build by its curve; do not rewrite hooks or style over a low view count.
- SUPPORTED (n=5): reach is mostly settled by 48 h: 01-04 and betaal-01 added 2-16% between 37-59 h and day 7.
- Pace, effects and music still follow series (9 of 10 slow builds are stories): no style change.
- Ramayan long-form: Ep 1 v3 at 87 h had 6 views, 16 impressions (15 in search), CTR 19%, 46 s average view: under
  100, no conclusion. Ep 2 not in Analytics yet.
## Build 25-neerja-bhanot (31 Dec)
- Listen to the finished mix line by line, not just the takes: effects on words hid "घुस आए"/"हाईजैक"/"पर", and the
  drone under the "build"/"danger" parts turned घुस->खुस, हाईजैक->हाईचेक (margin -5). Cues in speech gaps, "groove".
- The WER take picker chose "जन्न दिन" over a clear "जनम दिन": score key words' takes by forced alignment.
- Critics read a red scarf drifting as "she was shot" as blood, and fists/rope at mouth height as gagging.
- While the voice is queued (3 h here), check art on an estimated timeline; runs/25-neerja-bhanot/ has the scripts.

## Review 1 Jan: twenty-one public Shorts (official API only; Analytics through 29 Dec)
- SUPPORTED (n=11 stories, 9 heroes): stories hold the opening better: 0:10 / 0:03 .70 against .56, feed engaged 63%
  against 57%, average viewed 56% against 46%.
- SUPPORTED (n=8): reach is mostly settled by 48 h: 01-05, betaal-01, betaal-02 and birbal-01 added 1-16% by day 7.
- HYPOTHESIS (n=19 curves): the two common shapes are an end plunge (9) and a steady slide (9). Builders: end on the
  payoff with the question in the description (already the rule); put a new turn by the middle.
- HYPOTHESIS (n=4: birbal-02, 03, betaal-05, 06): stories fall fastest on the "lok katha" line; say it after 0:12 (L2).
- LS1: 24 Omble is .60 (bar .65); now 09 and 25-neerja must both reach it.
- Pace, effects and music still follow series, with no common direction inside stories and heroes: no style change.
- Ramayan long-form, HYPOTHESIS (1 Jan, n=2): long episodes get almost no impressions (Ep 1: 17 in all, 6 views; Ep 2:
  15 on day 1, 2 views), so their openings cannot be judged yet; the Short teaser is the way in (R1).
- HYPOTHESIS (1 Jan, n=1, niche): a Betaal title can turn the series' own premise (o1VPqR3fZEU, "the Betaal was not
  running away, he was saving Vikram", 305K in 3 days). Only when the tale truly has that turn; never copy the words.

## birbal-13 (2 Jan): first build under the quality gate (last QA: hook 7, picture 6, consistency 7, captions 8, tension 7)
- QA's Whisper on the mix "corrects" to common words (पर->और, पाँच घड़े->पाज): check the dry take's own `heard` in
  vo.json, or CTC (runs/birbal-13/ctc_check.py; it leans to shorter spellings), before re-voicing.
- The drum, dhol and fanfare sfx cues are drum synths (never-ship): drop them and keep another cue in the first second.
- The kit shrinks captions to 56-58 px to stay on one line: override window.captionLayout in scenes.js (64 px, two rows);
  window.captionPages can be overridden per line for a bad page break.
- folk() draws the head outside `lean`: to bend a figure, draw legs() upright and rotate folk(.., {legs:false}) at the hip.

## Review 2 Jan: twenty-three public Shorts (official API only; Analytics through 30 Dec)
- SUPPORTED (n=11 stories, 10 heroes): stories hold the opening better: 0:10 / 0:03 .70 against .57, feed engaged 63%
  against 58%, average viewed 55% against 46%.
- Heroes, line 2 (LS2 in ~/growth/DECISIONS.md): add a second surprise about the same question, never a new scene, place
  or name. Merely continuing the action did not hold (24, 09). Keep no biography before 0:12 (L2).
- HYPOTHESIS (n=6 heroes): Experiment 1 is weak, not settled: 0:12 / 0:04 followers 06 .34, 07 .54, 24 .58, 09 .52;
  breakers 05 .52, 12 .46. Hero frame 0: 24 and 09 both 59% feed engaged, between the bars: inconclusive, keep the rule.
- SUPPORTED (n=3: 09, 24, betaal-06): the end plunge sits on spoken sign-offs and teasers ("aap kya poochhenge? Jai
  Hind!", "Lo, main chala... / Agli baar:"). End on the payoff; question and next tale on screen and in the description.
- HYPOTHESIS (n=1): birbal-04 turns a proverb on its head ("Chor ki dadhi mein tinka... tha hi nahin!"): 613 views at
  2 h, 1,443 at 16 h (09: 361, 922). Copy the turn only where the tale really has it. Title test at 48 h.
- HYPOTHESIS (n=3): title language alone does not explain stalls: Hanuman reached 393 from 26 after a Hinglish retitle,
  the retitled Ep 2 teaser stayed at 4, Hinglish-titled horror-01 had 2 at 12 h. Do not rewrite hooks over a stall.
- Pace, effects and music still follow series (10 of the 11 slow builds are stories): no style change.
- Ramayan long-form, HYPOTHESIS (2 Jan, n=2): long episodes are barely shown (Ep 2 at 63 h: 2 views, 15 impressions,
  CTR 0%; Ep 1: 17 impressions in 111 h). Under 100 views: no conclusion; the Short teaser stays the way in.

