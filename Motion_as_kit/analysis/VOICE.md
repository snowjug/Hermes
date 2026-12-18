VOICE.md - voice on the beat, the grid, cue sheets and the audio gate  (Motion_as_kit/analysis)

episode.json
  "voice": {"engine": "kokoro", "voice": "am_michael", "speed": 1.08, "lead": 0.25, "sentence_gap": 0.26, "line_gap": 0.4,
            "tail": 0.9, "tempo": 1.0,                     <- unchanged; "voice" may still be {"am_michael": .7, "am_fenrir": .3}
            "blend": {"af_heart": 0.6, "am_adam": 0.4},    style vectors mixed by weight (normalised); wins over "voice"
            "lang": "en-gb",                               phonemiser; default en-gb for b* voices (a blend: its heaviest voice)
            "threads": 4,                                  onnxruntime + whisper threads ($KOKORO_THREADS)
            "snap": {"mode": "beat", "min_gap": 0.25, "max_gap": 1.0, "fallback": "none"}}   (true = these defaults)
  "music": {"bpm": 100, "downbeat_offset": 0.25,           the grid; offset defaults to voice.lead
            "file": "music_raw.wav", "db": -17, "duck": 8}  a block without "file" only declares the grid (sfx_mix skips the bed)
script.json
  lines[].speed 1.15       read this line at its own speed (cached per speed)
  lines[].pause_after 0.7  silence before the next line (replaces line_gap; with snap it replaces min_gap for that break)
  "fix": {"zog": "zod"}    whisper mishearings to fold before the match check (tts_kokoro.py and qa_audio.py)

SNAPPING (tts_kokoro.py)
  Grid: beat 0 at downbeat_offset, a beat every 60/bpm s, 4 beats a bar. mode "beat" = every beat, "halfbar" = beats 1 and 3, "bar" =
  downbeats. With no music.bpm the beats in audio/music_meta.json are used.
  A line's first-word ONSET is the first moment the 3 ms power of its take is within 34 dB of the file's 99th-percentile 10 ms level: the
  voiced test align_vo.py uses. Against lyrics.json's first-word starts (26 sentence starts, 2 episodes) that onset is within a median
  1 ms, std 7 ms, worst 30 ms (CTC starts a soft "th" early). A 6-line test (blend, 100 bpm, beat snap) came out of align_vo.py with its
  line starts 0-30 ms (mean 8 ms) off the beat.
  Line 1 goes on the first grid point at or after max(lead, the take's ~0.03 s pre-roll). Line n goes on the first grid point that leaves
  min_gap seconds between the previous line's last voiced moment and this onset (takes never overlap). Silence is inserted, speech is
  never stretched; sentence_gap inside a line and tail are unchanged; tempo is applied before the onset is measured.
  If that gap would pass max_gap (pause_after + max_gap - min_gap when pause_after is set) the point is kept and the line is flagged
  LONG; fallback "finer" first tries halfbar, then beat (marked * in the table). Use mode beat/halfbar for a 100 bpm bed: a bar
  (2.4 s) leaves a gap over 1 s most of the time.
  Final table: line, take start, measured onset, gap, grid point (bar.beat), onset-to-grid error (ms, measured on the written file),
  whisper match, text; then total length. --list prints voice, accent, sex, hexgrad grade, measured median f0, pitch spread, words/s.
  Takes are cached with a match score (work/vo_kokoro/*.json); --no-check skips whisper on takes cached without one.

VOICES (voices_catalog.py)
  Every voice (54) and 13 blends read one fixed 2-sentence test (a number, an acronym) at speed 1.0 and 1.08; whisper match, median
  f0, pitch spread (semitones), words/s, peak. No wav is kept: scores live in analysis/voices_scores.json, the table is rebuilt with
  `python analysis/voices_catalog.py --report-only --out ~/hermes-run/batch/voices.md` (VM copy: ~/hermes-run/batch/voices.md). It
  ranks for energetic explainer narration, gives a use note per voice and eight well-separated picks with a starting speed each.
  Numbers rule out bad reads; they cannot say which of two good voices is nicer: check one take by ear.

GRID FOR THE SCENES (audio_vo.py -> data/audio.json)
  1 audio/music_meta.json {beats[], downbeats[], sections[{name,start,end}], bpm, drop_at, time_signature?} is used as it is.
  2 else music.bpm: beats at downbeat_offset + k*60/bpm over the whole duration, downbeats every 4th.   3 else nominal 120 bpm.
  onsets.kick = downbeats, onsets.snare = beats 2 and 4 (with 1 or 2; with 3 kick stays the line starts), onsets.vocal = word starts,
  onsets.line = line starts. `sections` = the music's, `line_sections` = one per line (the old `sections`). Fields audio.ts reads are kept.

CUE SHEETS (cues_lib.py, used from episodes/<id>/sfx_cues.py)
    from cues_lib import Sheet
    S = Sheet(globals())                                   # binds sfx_mix's cue(), LY, DUR; every builder also keeps S.cues
    S.at_cuts("whoosh_soft", -24, dt=0.04, snap=True)       # a whoosh at each cut; snap = nearest beat in the pause or on the line's own beat
    S.on_line("Meet Pixel", "impact_small", -20)            # first word of a line;  S.t(line, word, nth=0, end=False) = a time
    S.on_words("One command", ["500", ("the", 1)], "ui_blip", -23)    # a cue per word; (word, nth) picks a repeat
    S.hit(S.bar_after(S.t("The catch", "PNG")), "stamp", -22)         # beat_after, bar_after, beat_near, beats_between
    S.on_beats(S.t("Install it"), DUR - 1.2, "ui_tick", -30, every=2);  S.ticks(t0, t1, 6, "ui_tick", -30, 0.9, 1.4)
  Sheet.load(<episode dir>) collects without sfx_mix (tests). A failed query lists the lines. All 24 old cue sheets still give identical cue lists.
  sfx_mix.py --dry: cues per sound, cues outside 0..DUR, sounds missing from audio/sfx.  A mix with a music bed writes out/stems/
  {voice,sfx,music}.wav by itself (--stems: also for a voice-only mix, --no-stems: none).

AUDIO GATE (qa_audio.py)
    nice -n 10 python analysis/qa_audio.py out/final.mp4 [--script script.json] [--episode <id>] [--video v.mp4] [--stems DIR] [--no-whisper]
  PASS/FAIL per check, exit 0 / 1 (a check failed) / 2 (unreadable); the last stdout line is JSON {pass, lufs, true_peak_db, lra,
  silence_max_s, similarity, voice_over_music_db, checks}. Checks: loudness -14 +/-0.7 LUFS (own BS.1770-4, agrees with ffmpeg ebur128 to
  0.01 LU; both printed), true peak <= -1.0 dBTP, no clipping run > 3 samples at >= 0.999, no silence > 1.5 s (first 0.3 s and last 1.0 s
  left out), voice >= 10 dB (median) and 6 dB (10th percentile) over the music stem while speaking (needs out/stems from sfx_mix.py, else SKIP),
  audio = video length within 0.1 s (final.mp4 or --video), whisper base.en round trip of the FINAL mix against the script's `say`
  text and its displayed text through `spoken`: letters similarity >= 0.95 (misheard names: add them to script.json "fix"). 110 s file: 12 s.
