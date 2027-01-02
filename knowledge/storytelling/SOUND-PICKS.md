# Sound picks (storylab, 2 Jan 2027; refreshed every 3 days)

No commercial songs in any upload (lead). Files we upload carry only CC0/CC BY, NCS (credited, see below) or our own
music. The Audio API picks are library instrumentals that Instagram attaches at publish; never mix their previews in.

## What the niche's viral reels use (10 recent reels, public links, 2 Jan)
- Narrated story reels use their own mixed audio, not a library song: [saikat.sayss](https://www.instagram.com/reel/Dhqcy6HpxZ-/)
  425k likes, [mytho_legend](https://www.instagram.com/reel/DhmFwvyx5F8/) 115k, [Odd Little Epics](https://www.instagram.com/reel/DhfgJ_Uq3v2/) 5.6k.
- Devotional edits use library songs with singing (e.g. [this one](https://www.instagram.com/reel/DhURHs0yLLo/), 18k):
  not for narration.
- [Reel 5](https://www.instagram.com/reel/DhneAWwTuwu/) (psychology fable, 249k): the bed is "Skins (Ultra Slowed +
  Reverb)" by KREZUS & Surreal_dvd (Black 17 Media / The Orchard). Commercial: never in our uploads; not in the Audio API
  search. Use our own ACE-Step track in that mood instead (`~/deliver/music-samples/`).
- Level: the music in narrated reels sits only about 7–9 dB under the voice, in the speech band too (two Odd Little
  Epics, speech against pauses; demucs will refine it). That is much louder than our gate.

## Level
Narration at least 18 dB over the music at 0.8–4 kHz (owner's quality gate). `audio_volume` 12 until a live API Reel is
downloaded and measured; no second bed under it (use the no-music render).

## Instagram Audio API picks
Checked 2 Jan on the first 45 s of each preview with a voice detector (Silero VAD): no voice, light percussion. The
demucs check is still queued (the VM is short of memory).

```json
[
 {"audio_id": "1310837464075668", "title": "Raghupati Raghav", "artist": "stereogully", "use": "ramayan", "audio_volume": 12, "singing": false, "why": "The Ram bhajan tune as an instrumental; almost no percussion"},
 {"audio_id": "1744694772899065", "title": "Vaishnav Jan (Instrumental)", "artist": "stereogully", "use": "ramayan", "audio_volume": 12, "singing": false, "why": "A gentle bhajan tune for tender scenes"},
 {"audio_id": "693461010391802", "title": "Sundaram", "artist": "Satish Raghunathan", "use": "ramayan", "audio_volume": 12, "singing": false, "why": "Calm devotional instrumental; top hit for a ramayan search"},
 {"audio_id": "517243736060681", "title": "Yashoda", "artist": "Vijay Karthigeyan", "use": "ramayan", "audio_volume": 12, "singing": false, "why": "Soft, little percussion; home and childhood scenes"},
 {"audio_id": "3934898500170786", "title": "Mystical Caverns", "artist": "bbox", "use": "facts", "audio_volume": 12, "singing": false, "why": "Mystery cue for did-you-know reveals"},
 {"audio_id": "326825401347064", "title": "Hamsadhvani", "artist": "Jayme Stone", "use": "facts", "audio_volume": 12, "singing": false, "why": "A bright, auspicious raga for openings and origin stories"},
 {"audio_id": "1726256084475685", "title": "Chakram", "artist": "Satish Raghunathan", "use": "facts", "audio_volume": 12, "singing": false, "why": "Instrumental with a fitting name for weapon facts (Sudarshan)"},
 {"audio_id": "1170091474736740", "title": "Surya (Instrumental)", "artist": "Jayme Stone", "use": "facts", "audio_volume": 12, "singing": false, "why": "Sun and creation facts"}
]
```

## Free to mix into YouTube and Instagram files (CC BY 4.0: credit in the description or caption)
Credit line, with the title changed: `"Dhaka" Kevin MacLeod (incompetech.com), licensed under CC BY 4.0,
https://creativecommons.org/licenses/by/4.0/`

| Track | Use | Licence and source |
|---|---|---|
| Dhaka (sarod, dilruba, drone; no drums) | Ramayan, mystery | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), [page](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1400003) |
| Enchanted Journey (solo harp) | wonder, calm | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), [page](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100799) |
| Monkeys Spinning Monkeys (very widely used) | Birbal, Tenali comedy | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), [page](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1400011) |
| Scheming Weasel (faster version) | tricksters, riddles | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), [page](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100085) |
| Ossuary 6 - Air (synth drone) | dilemma and night scenes (not before a horror jumpscare, HR2) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), [page](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1500048) |
| Temple bell, `sounds/sound-cc0/bell1.wav` | openings, reveals (effect) | [CC0](https://creativecommons.org/publicdomain/zero/1.0/), no credit, [free-sfx-library](https://github.com/Robj1925/free-sfx-library) |

If YouTube raises a claim on a CC BY track, dispute it with the licence link.

**NCS (NoCopyrightSounds) is allowed too** (lead): free for our own channels with the credit its track page gives
("Song: … / Music provided by NoCopyrightSounds / Free Download/Stream: https://ncs.io/…"); on Shorts and Reels also tag
@nocopyrightsounds and add #ncs. Download by hand only: its [terms](https://ncs.io/usage-policy/terms) ban automated or
bulk downloading, so no agent fetches it. Trim only, and pick instrumentals ([usage policy](https://ncs.io/usage-policy)).
