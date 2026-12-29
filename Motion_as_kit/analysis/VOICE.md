VOICE.md - voice picking, mastering, the beat grid, cue sheets and the audio gate  (Motion_as_kit/analysis)

RUN THIS  (from Motion_as_kit/, PY=~/hermes-run/venv-media/bin/python; every voice job takes ~/.voice.lock itself (one voice / TTS model job at a time for every agent on this VM), runs nice 10: expect to queue)
  1 (Kokoro only: new episodes read with CHATTERBOX below, one voice, so no bake-off.) Pick the voice by numbers on your own script (measured on DeskDive under load 20-30: 9.3 min of reading, 16.7 min with the lock waits; ~4 min quiet):
      $PY analysis/bakeoff.py episodes/<id>/script.json --lines 0-4 --out ~/hermes-run/batch/voices/<pair> [--target 105] [--exclude af_heart,bm_fable]
    Short: the same on its script with --lines all. Own list: --candidates "af_kore@1.08,am_michael:0.5+am_onyx:0.5@1.03" (NAME[:W][+..][@SPEED]).
    Passes: the 10 default candidates read the first ~36 words, the best 3 read the whole sample (<= 100 words), the best one again at speed -/+0.06.
    One read at a time under the lock, released between reads (chains interleave); --budget-min 9 caps the reading; outputs are rewritten after every
    read and a rerun with the same text is instant (cache/; --cached-only re-ranks without reading). It takes the lock, nice 10 and cores 4-6 itself.
    -> <out>/summary.md (FINAL and FIRST PASS tables, the RECOMMENDED episode.json voice block, clearly different alternates for when another piece took
       the pick, speed variants, takes whisper missed) and ranking.json (every number). Score = 100 x weighted components: whisper match .30, pitch
       liveliness .20, pace .12, pace variation .06, pauses .10, crest .04, loudness range .05, brightness .05, hexgrad's training grade .08 (+ duration
       fit .10 with --target SECONDS). No naturalness model is installed: the numbers rule out bad reads and rank the rest; check one take by ear when
       it matters. Weights and formulas: top of bakeoff.py, bottom of summary.md.
  2 Make the voice (TTS, alignment, mastering, audio data), episodes one after the other:
      ~/hermes-run/bin/voice_chain.sh <id> [<id> ...]
    = per episode under the lock: EPISODE=<id> $PY analysis/tts_kokoro.py ; $PY analysis/align_vo.py ; $PY analysis/audio_vo.py (masters the voice first).
    A long script is voiced in slices of 30 min ($VOICE_SLICE_S): between them the lock is free for other jobs; run voice_chain.sh plainly (wrapped in flock it keeps the lock to the end).
    The three by hand are safe too: tts_kokoro.py and align_vo.py take the lock themselves (voicelock.py). Wrapping any of these in `flock
    ~/.voice.lock` is harmless (a process that inherited the lock does not take it again); VOICE_LOCK=0 turns the lock off (never for a real voice job).
    Any other voice / TTS model command of your own: `flock ~/.voice.lock <command>`.
  3 Check the finished piece:  $PY analysis/qa_audio.py out/final.mp4   (AUDIO GATE below)

CHATTERBOX (Resemble AI, MIT; ~/hermes-run/chatterbox; the house voice of new Tool Man episodes since 25 Dec, owner order)
  "voice": {"engine": "chatterbox", "exaggeration": 0.65, "cfg": 0.4, ...}   the default voice only (no "voice" key); lead/gaps/tail/snap/master as usual.
  Those settings are the October openGym and text-to-cad videos'. Pace: about 3.5 words a second while speaking (the same as Kokoro at 1.05-1.1; short sentences
  read faster), so the word counts stay; a read that comes out short gets a wider line_gap first (October: 0.5-0.7 s). Spell numbers and acronyms in `say` as
  words. Cost: about 30 times real time on a busy VM (measured 25 Dec under load 45), about an hour for a video and its Short: start the voice step early; only
  changed sentences are made again (takes are cached). Every take is checked with whisper and made again with another seed (--tries 3) when it matches poorly, runs
  too long or drops a word (DROPPED in the take log; DROP in the line table: no take had every word, reword the sentence). No
  bake-off. Weights pinned in chatterbox_worker.py. If it fails or would miss a slot: Ming, then Kokoro, and say why in LOG.md.

MING (Ming-3.0-tts 0.5B, inclusionAI, MIT; ~/hermes-run/ming; the fallback since 25 Dec. Never delete that folder: Legacy Storia's voice workers run on its venv)
  "voice": {"engine": "ming", "voice": "US_Emma", "speed": 1.05, ...}   voices: US_Emma (F, American), UK_George (M, British), UK_Charlotte (F, British);
  lead/gaps/tail/snap/master as for Kokoro. Why: blind Artificial Analysis listeners rate it 1175 against Kokoro's 1060 (24 Dec). Costs: about 10 to 15
  minutes for a video and its Short on a busy VM (int8, $MING_THREADS 6); it can skip words, so every take is checked with whisper and made again with a
  new seed (--tries 3): read the take log. The bake-off and the voice catalogue are Kokoro only. If Ming fails, the step stops: switch the episode to Kokoro.

MASTERING (master_vo.py; audio_vo.py runs it before it reads the voice)
  "voice": {"master": true}  is the default; false = off (an earlier mastering is undone); {"presence_db": 3, "ratio": 2.5, "deess": 0.7, "makeup_db": 1}
  sets options (DEFAULTS at the top of master_vo.py). An episode with an "edit" block (edit_vo.py has its own chain) is left alone unless "master" is set.
  Chain: high-pass 80 Hz, +2.5 dB at 4 kHz, de-ess 5-8 kHz (3:1, at most 6 dB), 3:1 compression (threshold at the 65th percentile of the speech levels,
  8 dB knee, 6 ms attack, 140 ms release, 4 ms look-ahead), the take's speech level restored (cue-sheet dB and music.db keep their meaning), true-peak
  limiter at -1.5 dBTP (0.25 dB margin), 8 ms fades, mono. Zero-phase filters and in-place gains: same length, every word on the same sample, so
  data/lyrics.json and the beat-snapped onsets stay valid (cross-correlation lag per 1 s window: 0 samples, 9 at worst = 0.4 ms).
  Files: audio/voiceover.raw.wav = the TTS take, voiceover.wav/.mp3 = mastered, voiceover.master.json = options + sha1 + stats. A second run changes
  nothing; a new TTS take is mastered afresh. One file: master_vo.py in.wav out.wav --report [--script script.json] (before/after table, whisper).
  Four real takes (DeskDive, Argus, their Shorts), before -> after: crest 21.3/23.4/20.0/22.2 -> 17.0/18.8/17.7/18.9 dB; LRA 4.0/4.8/3.0/3.5 -> 2.2/3.3/
  1.8/2.6 LU; true peak -1.0/-0.7/-1.0/-0.8 -> -5.3/-5.3/-3.3/-3.9 dBTP; speech level unchanged; whisper match 0.9958/0.9916/1.0/0.9956 -> 0.9958/
  0.9912/1.0/1.0. BS.1770 loudness moves -0.2..+0.2 LU for DeskDive and about -1 LU for the sibilant bm_fable voice (the de-esser; add makeup_db 1).

episode.json
  "voice": {"engine": "kokoro", "voice": "am_michael", "speed": 1.08, "lead": 0.25, "sentence_gap": 0.26, "line_gap": 0.4, "tail": 0.9, "tempo": 1.0,
            "blend": {"af_heart": 0.6, "am_adam": 0.4},    style vectors mixed by weight (normalised); wins over "voice"
            "lang": "en-gb",                               phonemiser; default en-gb for b* voices (a blend: its heaviest voice)
            "threads": 4,                                  onnxruntime + whisper threads ($KOKORO_THREADS)
            "snap": {"mode": "beat", "min_gap": 0.25, "max_gap": 1.0, "fallback": "none"}}   (true = these defaults)
  "music": {"bpm": 100, "downbeat_offset": 0.25,           the grid; offset defaults to voice.lead
            "file": "music_raw.wav", "db": -17, "duck": 8}  a block without "file" only declares the grid (sfx_mix skips the bed)
script.json: lines[].speed 1.15 (this line's speed), lines[].pause_after 0.7 (silence before the next line; with snap it replaces min_gap),
  "fix": {"zog": "zod"} (whisper mishearings folded before the match check, tts_kokoro.py and qa_audio.py)

SNAPPING (tts_kokoro.py)
  Grid: beat 0 at downbeat_offset, a beat every 60/bpm s, 4 beats a bar; mode beat = every beat, halfbar = beats 1 and 3, bar = downbeats (no music.bpm:
  the beats of audio/music_meta.json). A line's first-word ONSET is the first moment the 3 ms power of its take is within 34 dB of the file's 99th-percentile
  10 ms level (align_vo.py's voiced test): against lyrics.json starts median 1 ms off, worst 30 ms. Line 1 goes on the first grid point at or after
  max(lead, pre-roll); line n on the first grid point that leaves min_gap seconds after the previous line's last voiced moment. Silence is inserted, speech
  never stretched. A gap past max_gap flags the line LONG (fallback "finer" tries halfbar, then beat first, marked *). Use beat/halfbar for a 100 bpm bed.
  The final table: line, start, onset, gap, grid point, onset-to-grid error (ms), whisper match, text; --list: voice, accent, sex, grade, median f0, spread.

VOICES (voices_catalog.py, bakeoff.py)
  Every voice (54) and 13 blends read one 2-sentence test at speeds 1.0 and 1.08 (analysis/voices_scores.json; table: ~/hermes-run/batch/voices.md, rebuilt
  with `python analysis/voices_catalog.py --report-only --out ~/hermes-run/batch/voices.md`), eight well-separated picks with a starting speed each.

GRID FOR THE SCENES (audio_vo.py -> data/audio.json)
  1 audio/music_meta.json {beats[], downbeats[], sections[{name,start,end}], bpm, drop_at} as it is;  2 else music.bpm (beats at downbeat_offset + k*60/bpm,
  downbeats every 4th);  3 else nominal 120 bpm. onsets.kick = downbeats, onsets.snare = beats 2 and 4 (1 or 2; with 3 kick = line starts), onsets.vocal =
  word starts, onsets.line = line starts. `sections` = the music's, `line_sections` = one per line. Everything audio.ts reads is kept.

CUE SHEETS (cues_lib.py, from episodes/<id>/sfx_cues.py)
    from cues_lib import Sheet
    S = Sheet(globals())                                   # binds sfx_mix's cue(), LY, DUR
    S.at_cuts("whoosh_soft", -24, dt=0.04, snap=True)       # a whoosh at each cut; snap = nearest beat in the pause or on the line's own beat
    S.on_line("Meet Pixel", "impact_small", -20)            # first word of a line;  S.t(line, word, nth=0, end=False) = a time
    S.on_words("One command", ["500", ("the", 1)], "ui_blip", -23)    # ONE blip, on "500" (a burst is one hit: RUNBOOK section 18); each=True: a cue per word; (word, nth) picks a repeat
    S.hit(S.bar_after(S.t("The catch", "PNG")), "stamp", -22)         # beat_after, bar_after, beat_near, beats_between
    S.on_beats(S.t("Install it"), DUR - 1.2, "ui_tick", -30, every=2);  S.ticks(t0, t1, 6, "ui_tick", -30, 0.9, 1.4)   # ONE cue each (the first beat, the first tick); each=True: every beat / all 6
  SPARSE SOUND (RUNBOOK section 18, analysis/sfx_sparse.py): effects are punctuation (a transition per cut, an impact on a reveal, a riser, the hook hit, the end-card sound, ONE signature sound),
  never one per word, caption or counter step. on_words, on_beats, ticks, sfx_mix.typing and type_words cue ONE hit per burst unless each=True; SFX_PROFILE=dense brings the old behaviour back
  (tests and diffs, never an upload). A sheet may declare SIGNATURE = "<sound>" (the one sound allowed more than 6 times a minute). After the sheet ran, sfx_mix.py thins it to the policy and writes
  out/sound_report.json; analysis/sfx_catalog.json gives every sound a role (transition / accent / micro / texture). The music bed and room tone carry the gaps, never extra effects.
  Sheet.load(<episode dir>) collects without sfx_mix. sfx_mix.py --dry lists cues per sound and any outside 0..DUR; a mix with a music bed writes
  out/stems/{voice,sfx,sfx_hits,music}.wav (--stems: also voice-only, --no-stems: none).

AUDIO GATE (qa_audio.py)
    nice -n 10 python analysis/qa_audio.py out/final.mp4 [--script script.json] [--episode <id>] [--video v.mp4] [--stems DIR] [--no-whisper]
  PASS/FAIL per check, exit 0 / 1 (failed) / 2 (unreadable), last stdout line JSON. Checks: -14 +/-0.7 LUFS, true peak <= -1.0 dBTP, no clipping run > 3 samples,
  no silence > 1.5 s, voice >= 10 dB (median) / 6 dB (10th pct) over the music stem (needs out/stems, else SKIP), voice>sfx: the effects >= 12 dB (median) / 6 dB (10th pct) under the voice
  where the voice speaks and an effect is audible (S5; out/stems/sfx_hits.wav), sfx_density: S1-S3 on out/sfx_cues.json (hits a minute, micro share, bursts, one sound at most 6 a minute except the
  signature; a missing cue list FAILS), audio = video length within 0.1 s, whisper
  round trip of the FINAL mix against the script (letters similarity >= 0.95; misheard names go in script.json "fix"). 110 s file: 12 s.
