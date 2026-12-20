# sound_v2: how the Stellarium video's sound was made (round-2 sound review)

The first mix (analysis/sfx_mix.py + the engine's bed) passed the audio gate but the round-2 sound-engineer critic measured a buried bed, sub-only hits, risers cued 0.5 s early,
a syllable-rate ducker, a mono dry image and a one-loop bed. Everything below is audio-only (nothing in the picture changed).

| file | what |
|---|---|
| `mix_v2.py` | a copy of `analysis/sfx_mix.py` with: duck keyed on `data/lyrics.json` word spans (+ a bypass after each reveal), a section gain curve for the bed (`MUSIC`), a speech-band (1-6 kHz) duck on the effects, SFX high-pass at 35 Hz, a stereo hall send (synthetic IR, `HALL`, class defaults in `DEFAULT_SEND`), voice compressor + look-ahead limiter + shelf + a touch of air (`VOICE`), a master peak limiter so the final loudnorm stays linear, a 100 ms fade-in and a 0.6 s fade-out. Writes `out/mix_raw.wav`, `out/mix.wav` (-14.1 LUFS) and the stems `out/stems/{voice(mono),sfx,music}.wav` for `qa_audio.py`. `EPISODE=<id> python sound_v2/mix_v2.py [--out DIR]`. |
| `../sfx_cues.py` | the cue sheet (valid for the standard `sfx_mix.py` too, see the `HALL` shim at the top): a mid-range crack layer under every hit, risers end 60 ms before the hit, hook events +6..+10 dB with moving pans, typing at <= 9 strikes per second, tonal cues checked against the bed's chords (`chime_check.py`). |
| `lead_music.py` | re-renders the bed (glitch-idm, same seed and form) with a topline by wrapping `analysis/make_music.py` (the engine is not edited; the lead uses its own rng): a glass-FM lead in drop 1 (call and answer on the E-A-F-E sus2 chords, the phrygian F -> E cadence), a rising figure in drop 2, the drop-1 tune an octave up with a doubled octave in the last drop. Run on a scratch copy of the episode (`EPISODE=<id>-thumbwork`), then copy `audio/music_raw.wav`. |
| `measure.py` | the review's own measurements (gate margin with the real `qa_audio.voice_margin`, word-level voice-over-music and -SFX, hit test on a phone (HP 250 Hz), cue audibility, stereo, loudness, AAC round trip). `tune_music.py` tunes the bed's curve against the gate. |

Result (measure.py): voice-over-music at word level 14.9 median / 11.3 p10 (was 18.2 / 12.1), qa_audio gate 13.6 / 6.7 (needs 10 / 6), side/mid -17.9 dB (was -27.3), loudnorm second pass linear (was dynamic with 56 limiter clusters), -14.1 LUFS, true peak -1.8 dBTP after AAC, Whisper 0.994.
