# Voice lab findings (23-24 Dec 2026)

## The complaint, measured (betaal-01, old build)
Speech band 0.8-4 kHz while speaking: voice over music median 13.4 dB, p10 6.9; in pauses the loudest music was 4 dB
OVER the voice level in that band. One Kokoro voice (hf_beta / hm_psi) for everyone: Betaal's median pitch moved only
0.23 semitones between lines, pauses about 0.14 s per line. Captions at y=640 (top third). Why the music won: mix.py
added the melody stem into the bed everywhere with only a mild dip, although music.py's comment said the leads play
only where no one speaks.

## Candidates (free, commercial use allowed, no gated or unofficial sources; licences read 23 Dec)
| model | licence | CPU speed here (load ~80) | per-line control | verdict |
|---|---|---|---|---|
| ZONOS3-Mini (zonos3.cpp) | weights Apache-2.0, code MIT | ~15-25 s a line (RTF 3-5) | emotion, pace, whisper, emphasis, age/pitch/texture | **chosen** |
| VoxCPM2 (llama.cpp Q8) | Apache-2.0 | 2-6 min a line (RTF 45-90) | style in words | used only to design voices |
| Chatterbox ML V3 (llama.cpp Q8) | MIT | 4-5 min a line (vocoder slow) | none in this runtime | dropped |
| Veena | Apache-2.0 | 3B model, 7.6 GB, 4 fixed voices | few | not downloaded (disk, speed) |
| Kokoro (old) | Apache-2.0 | seconds | speed only | fallback |
Excluded: Indic Parler-TTS and IndicF5 (gated), XTTS-v2 and MMS-TTS (non-commercial), Indic-Speak (own licence with
conditions). Voices: invented from text descriptions with VoxCPM2 and cloned by ZONOS3's speaker encoder; no real
person's voice anywhere.

## Same Betaal lines through each engine
Three hard lines (hook, reveal, shock), each transcribed alone by Whisper large-v3-turbo:
| engine | WER | UTMOS | DistillMOS | pitch spread between lines |
|---|---|---|---|---|
| Kokoro (old) | 0.23 | 3.07 | 3.11 | 0.19 st |
| VoxCPM2 | 0.29 | 3.26 | 3.33 | 2.11 st |
| Chatterbox | 0.40 | 3.14 | 3.83 | 0.43 st |
| ZONOS3 (performed, first take) | 0.42 | 3.39 | 3.03 | 1.52 st |

All eight lines (first takes, no retries):
| | Kokoro | ZONOS3 voice only | ZONOS3 performed |
|---|---|---|---|
| WER | 0.17 | 0.22 | 0.26 |
| pitch moves within a line (SD) | 5.0 st | 2.4 st | 4.0 st |
| pitch spread between lines | 0.23 st | 0.49 st | 2.7 st |
| silence inside lines | 0.14 s | 1.55 s | 1.79 s (now capped at 0.6 s a gap) |
| Betaal / Vikram median pitch | 130 / 119 Hz | 84 / 74 Hz | 101 / 81 Hz |

Clarity settings on four hard lines (mean WER): speaker CFG 1.5 **0.34**, another seed 0.45-0.55, Hindi-accent
direction 0.51, greedy 0.62. CFG 1.5 is now always on; lost words are re-recorded (up to 4 takes, the delivery
softened on the last two), and Hindi number words are compared as digits.

## Result on a full Short (05, the first rebuild)
- Speech band 0.8-4 kHz while speaking: voice over music median 28.6 dB, p10 18.1 (targets 18 / 12); loudest music in
  pauses 9.0 dB under the voice (8+); no melody there while anyone speaks. Full band 14.6 dB under, so the music is
  still heard. The first build failed only on drum hits in pauses: a limiter now holds those peaks 9 dB under.
- Voice: 2.75 words/s, every line WER 0.20 or less when recorded.
- Whisper on the finished video, in 20 s windows: WER 0.16 with music and effects, 0.11 voice only, 0.08 for the old
  Kokoro v2 (its own script). So the new voice is a bit less clear to Whisper than the old one; music is not the cause
  of most of it. Whisper skipped one phrase in the long windows but heard it exactly on its own.
- Captions: every page lower-middle, none over a face; art lifted in scenes.js.

## What these numbers can and cannot tell
- WER: whether the words come through (to one ASR); not whether it sounds good. Noisy: the same take scored 0.25 or
  0.38 in different runs; short lines punish one spelling variant heavily.
- Pitch spread and pauses: that the voice moves and breathes; not that it does so in the right places.
- UTMOS / DistillMOS: naturalness predictors trained mostly on English and Japanese; they ranked the engines in
  different orders, and a flat clean voice scores well. Not used to decide.
- Nobody could listen on the VM. ZONOS3's Hindi is somewhat less accurate than Kokoro's or VoxCPM2's (some clusters:
  ब्याह, दूल्हे): the Whisper check and rewording cover this, and the owner should listen to the samples.
