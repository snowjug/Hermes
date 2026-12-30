SOUND.md - music beds and sound effects for Motion_as_kit (v3: composed music with a form). Plain ASCII.
All audio is synthesised from scratch with numpy/scipy (no samples, no downloads, no third-party audio: no licence or Content ID question) and seeded:
the same episode.json gives the same file. Python: ~/hermes-run/venv-media/bin/python. Shared VM: run heavy jobs as  taskset -c 4-6 nice -n 10 <cmd>.
Nobody has listened to it: it is verified with numbers (last section), taste calls (layer balance, busyness) were set by measurement only.

DRUM-FREE IS THE DEFAULT (owner, 30 Dec, daily/FEEDBACK-30DEC.md: the old bed's snare was "annoying"). Whatever "mood" says, make_music renders one of
the two soft beds below (warm-pad unless the mood is soft-keys) and music_meta.json says "percussion": false, which the audio gate `drum-free` requires
for every episode dated 2026-12-30 or later. Those episodes also get the quiet levels of music_policy.py: at least 22 dB under the voice while it speaks
and no lift in the pauses (sfx_mix.py does both). "percussion": true in episode.json brings the drum moods back (not for Tool Man uploads).
  warm-pad    60-84 (70)  C major   slow warm pads over a soft low note; an even level from start to end (the default)
  soft-keys   60-84 (72)  G major   the same with a sparse soft electric piano

QUICK START (music)
  EPISODE=<id> python analysis/make_music.py [--seconds N] [--bpm B] [--mood M] [--key "A minor"] [--seed S] [--stems] [--plan] [--out DIR] [--list-moods]
  EPISODE=<id> python analysis/make_music.py --snap 7.3,14.2,22.8                  # the bar lines nearest to reveal times (seconds), with the error in ms
  EPISODE=<id> python analysis/make_music.py --snap 7.3,14.2,22.8 --suggest-form   # ... and a "form" with the drops on those bars (paste it into "music")
  Run it AFTER the voice is final: the length comes from data/audio.json "duration", the voice windows from data/lyrics.json (written by audio_vo.py).
  A 100 s piece takes 10-20 s. Writes audio/music_raw.wav (48 kHz stereo 24-bit, exactly `duration` long), audio/music_meta.json, audio/music_events.json
  and with --stems audio/stems/{drums,bass,harmony,lead,fx}.wav (float, big: keep audio/stems/ out of git).
  music_raw.wav: -14 LUFS integrated, true peak <= -2 dBTP (soft clip + glue compressor + look-ahead limiter), 8 ms fade-in, no DC, no clipping, ends on a
  button chord on the last bar line that rings out into the tail (only the last 0.25-0.8 s is faded). sfx_mix.py sets its level against the voice (music.db),
  then levels and ducks it under the voice with analysis/music_policy.py (RUNBOOK section 18, S9-S12: about 15 dB under the voice while it speaks, about 9 dB
  in the pauses, one smooth duck per stretch of speech; music.duck is no longer used). While the voice speaks the lead stem is muted (no sharp lead over the
  voice) and a dynamic EQ dips the music ~3 dB around 3 kHz (a little at 1.4 and 6.5 kHz), both baked into the file. "voice_dip": false switches the dip off,
  a number sets the dB (the lead stays muted). Stereo width folds to mono (worst octave -2.6 dB).

EPISODE.JSON "music" (all optional; the keys of versions 1 and 2 still work)
  "mood" (below)  "bpm"  "key" ("F# minor")  "seed"  "downbeat_offset" (seconds: bar 1 beat 1 in the FINAL timeline; default voice.lead, else 0.2)
  "form" [sections]  "duration" (default data/audio.json)  "tail" (seconds after the last bar line; default max(2, voice.tail))
  "drop_at" seconds|null (legacy: one drop on the nearest bar line)  "lock_drop": true (nudge the tempo <= 8% so a bar line is exactly there)  "sections" (legacy)
  "breakdown": auto|true|false  "swing" 0..1  "carve" dB  "lufs" -14  "true_peak" -2  "voice_dip" true|false|dB  "engine" 3 (1 = first-generation arrangements)
  and for sfx_mix.py: "file" "db" "duck" "fade_in" "fade_out" "source".

FORM (sections in order; bars add up to the piece, the last may be "rest")
  {"name": "intro", "bars": 4, "intensity": 0.25}     {"name": "build", "bars": 2, "intensity": [0.4, 0.9]}  (a ramp over the bars)
  {"name": "drop", "bars": 8}                         {"name": "break", "bars": 4, "intensity": 0.35, "stop": true}
  {"name": "drop2", "bars": 8, "elements": {"lead": false}}     {"name": "outro", "bars": "rest", "intensity": [0.5, 0.15]}
  name gives the role (intro build drop break drop2 outro; or "kind"). intensity 0..1 (defaults intro .25, build .4>.9, drop 1, break .35, outro .5>.15) sets the
  loudness arc and which layers play: pad 0, arp .2, hat .3, bass .35, perc .4, kick .5, stab .5, snare .55, lead .6, counter .85 (harmony third in drop2).
  "elements": {layer: false|true} switches a layer (pad arp stab texture kick snare hat perc fill bass lead counter) or a stem (drums bass harmony lead fx)
  off, or on at any intensity. Per section also: "riser" (bars of riser before it, 0 = none), "hit": false, "fill": false, "stop": true (a breath before it).
  At every boundary that lifts the energy: a noise riser ending exactly on the bar line, a reverse cymbal ending on it, an impact + the mood's own hit on the
  downbeat, a drum fill in the bar before, a breath; where the energy falls (break, outro): a downlifter. All of it sits on bar lines (bpm + downbeat_offset).
  Reveals: --snap prints, per reveal time, the bar line, err_ms and "falls on beat 2.6" (if that is late in the bar, "after" is nearer in feel).
  Python: from synth_form import snap_to_bars, suggest_form; snap_to_bars(times, bpm, d0, mode="nearest"|"before"|"after", beats=False).
  Cut on bars in an edit: t = min(meta["downbeats"], key=lambda d: abs(d - wanted)).

MOODS (--list-moods). The first eight are composed: fixed progression, a hook, grooves with ghost notes, fills, their own hits.
  mood             bpm (default) key (default)  character                                                                 best for
  deep-sea-pulse   64-84 (72)    D phrygian     sonar pings spell a falling triad, sub drone, heartbeat pumping the pad, creaks, hall   deep sea, sonar, thriller
  mission-control  118-134 (124) C dorian       staccato telemetry riff, click kick, acid 16th bass, dub stabs + echo, radar pings      dashboards, terminals, split-flap
  synthwave        100-122 (108) A minor        singing detuned lead (E E D C E, climbs to G), gated snare, rolling bass, supersaw       neon, VHS, retro-futurist
  lofi-warm        68-90 (80)    F major        vibraphone tune over ii-V-I-vi 9ths, swung dusty drums, tape wobble, vinyl               cosy, notebook, macro, lens
  corporate-tech   104-128 (118) G major        marimba+bell hook D G B A B D, broken-beat kick, claps, plucked stabs                    product, SaaS, explainer, glass UI
  glass-ambient    54-76 (62)    E lydian       glass bells fall B A# G# (the lydian fourth), slow pads + shimmer, 6 s hall              glass, liquid, calm, premium
  chiptune-arcade  126-168 (148) C major        heroic pulse lead G G A G E, triangle bass, noise drums, power-chord hits, dry           voxel, arcade, pixel, level-up
  paper-folk       88-116 (100)  D major        flute tune F# E D F# A, fingerpicked then strummed strings, upright, brushes, wood       paper, craft, storybook
  newspaper-swing 112-168 (138)  F major | documentary-lite 72-104 (90) D major | glitch-idm 96-150 (134) E phrygian | industrial-lab 86-128 (98) F# phrygian:
  first-generation arrangements; they follow the form's sections and element switches but not the intensity layers. Keep a mood's default mode (minor, dorian...).

audio/music_meta.json (seconds in the FINAL timeline, 6 decimals)
  schema(3) bpm key mood time_signature(4) downbeat_offset seed bars bar_len beat_len swing swing_level duration last_bar_line tail lufs true_peak_db engine voice_dip_db
  beats[] every beat   downbeats[] every bar line   drop_at first drop (a bar line) or null
  sections[] {name, kind, start, end, bars, bar0, bar_start, intensity [a, b], elements}  contiguous 0..duration, every boundary on a bar line
  events[] {type, t, bar, ...}: riser (t start, ends = the bar line) | reverse_cymbal (ends) | impact | fill (t = start of that bar) | downlifter | button
audio/music_events.json: kicks[] snares[] (grid times of the drum hits), melody[] [t, midi, length] (the hook, for visuals that follow the tune), events[]

SOUND EFFECTS  python analysis/make_sfx.py [--only a,b] [--list] [--audition NAME] [--catalog] [--out DIR] [--refresh-legacy]
  119 sounds, 276 takes (2-3 each) in audio/sfx/<name>_<k>.mp3 (gitignored; mono 48 kHz 192 kbps; sfx_mix.py globs "<name>_*.mp3", so no name may start with
  another name + "_"; make_sfx.py checks). Every take: DC-free, peak -1 dBFS before the encode, 4-12 ms fades (none on loops). analysis/sfx_catalog.json:
  sounds[name] = {category, description, mode, gain_db, takes, loop, durations[], ...}, kits[key] = {look, sounds[]}. mode = how sfx_mix.py places it: onset
  (transient on the cue), peak (loudest point), end (last sample on the cue: risers), raw (starts on the cue). gain_db = the cue db to start from. Names
  unknown to sfx_mix.py (all the new ones):
    import json; CAT = json.loads((ROOT / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
    MODE.update({k: v["mode"] for k, v in CAT.items()}); hit = lambda t, name, **kw: cue(t, name, CAT[name]["gain_db"], **kw)   (or cues_lib.Sheet)

KITS = the sound of each world: name, mean duration in s, cue dB (= gain_db), mode if not onset. Also in the catalogue: kits["deskdive-video"]["sounds"].
  deskdive-video (deep sea): sonar_ping 2.2 -22.5; deep_ping 3.2 -23; sonar_return 2.4 -25; pressure_creak 1.8 -17.5 raw; hull_knock 0.6 -18; bubble_stream 1.6
    -19.5 raw; bubble_burst 0.8 -23; air_escape 1.4 -20.5 raw; descent_whoosh 2.6 -21 raw; heartbeat 1.6 -23 raw; rumble 3 -21 raw; sub_drop 1.4 -22.5; boom_hit 2.4
    -12; whoosh_sub 0.9 -20 peak; rise_long 3 -22.5 end; downlifter_long 2.5 -24.5 raw; ui_bubble 0.32 -23; data_stream 1.5 -25 raw; radar_blip 0.32 -25; room_tone 6 -40 raw (bed)
  deskdive-short (split-flap board, station): flap_cascade 1.6 -30 raw; flap_row 1.1 -30 raw; splitflap_long 1.4 -30 raw (last clack at +1.12 s); splitflap_short 0.5 -30
    raw; splitflap_flap 0.05 -31; station_chime 2.4 -20; printer_feed 1.4 -23 raw; thunk_stamp 0.45 -18; stamp 0.8 -16; heavy_stamp 0.9 -15; confirm_chime 1.2 -17;
    ui_ping 0.9 -22; success_ding 1.1 -20.5; count_roll 1.3 -25 raw; ticker_tick 0.06 -25; key_enter 0.22 -26
  argus-video (VHS, tape): vhs_tracking 1.6 -16.5 raw; tape_hiss 6 -41.5 raw (bed, loops); vcr_clunk 0.4 -18; static_burst 0.7 -18 raw; tape_rewind 1.3 -24 raw; tape_stop
    1.1 -24 raw; glitch_burst 0.3 -23 raw; glitch_stutter 0.55 -20.5 raw; power_down 1.2 -22 raw; power_up 1.1 -21.5 raw; key_enter 0.22 -26; mouse_click 0.14 -19;
    vinyl_crackle 6 -32.5 raw (bed)
  argus-short (lens, slide, macro): focus_whirr 0.9 -27.5 raw; lens_clink 0.6 -23; slide_click 0.35 -27; macro_tick 0.12 -27; camera_shutter 0.26 -19; stopwatch_click
    0.16 -23; ui_tick 0.06 -25; ui_swipe 0.3 -26 peak; whoosh_soft 0.75 -22 peak; card_flip 0.26 -25; paper_slide 0.6 -23; ui_pop 0.14 -22
  liquid-glass (video and Short): glass_chime_low 2.4 -19.5; glass_chime_mid 2.2 -19.5; glass_chime_high 2 -21; glass_cascade 1.8 -20 raw; refraction_swoosh 1 -22.5 peak;
    soft_tap 0.15 -26; foil_crinkle 1 -23 raw; ui_chime 1.2 -20; ui_ping 0.9 -22; success_ding 1.1 -20.5; confirm_chime 1.2 -17; ui_pop 0.14 -22; ui_swipe 0.3 -26 peak;
    whoosh_soft 0.75 -22 peak; rise_mid 1.5 -22.5 end; rise_tone 1.5 -24.5 end
  cloudlab-video (voxel, arcade): voxel_place 0.16 -23; voxel_stack 0.8 -23 raw; block_thud 0.45 -17.5; block_break 0.6 -19; arp_pickup 0.6 -18; coin_pickup 0.55 -22.5;
    pickup 0.38 -17; level_up 1.2 -20; power_up 1.1 -21.5 raw; ui_blip 0.16 -20; thump 0.4 -14.5; impact_small 0.5 -15; falling_pieces 1.5 -27; laser_zap 0.35 -23
  cloudlab-short (paper craft): paper_rustle 1.3 -23 raw; paper_fold 0.55 -23 peak (the crease, at 0.23 s, is on the cue); scissor_snip 0.3 -23; page_turn 0.8 -22 peak;
    paper_rip 0.85 -23 raw; paper_flip 0.45 -20.5 peak; paper_slide 0.6 -23; paper_crumple 0.95 -23 raw; paper_slap 0.25 -21; card_deal 0.32 -25 peak; card_shuffle 1.2 -25
    raw; thump 0.4 -14.5
  Starting levels only (a take lands at -1 dBFS peak plus the dB): the loudest cues of a kit sit near -17 dB, beds at -32..-42, taps and ticks at -23..-27.

CHECKING WITHOUT LISTENING
  python analysis/synth_report.py <wav|mp3|sfx name|episode id>    duration, peak, true peak, LUFS, bands, stereo, ends, clicks, onsets, drum onsets vs the grid
  python analysis/make_sfx.py --audition NAME                      the same for every take and where sfx_mix.py will put it
  python analysis/synth_selftest.py --pieces --lengths 60 [--sfx]  renders the 8 pieces (their tempos, a form with drops on reveals), prints tables A-C and the
        pairwise distinctness; --keep leaves the files in analysis/scratch/soundtest. Measured, 60 s pieces (3 cores, nice 10; render 5-13 s each):
  piece           bpm  LUFS   TP   crest  L/R  worst mono-fold  kick ms med/max  snare max ms  boundaries/events off the bar line
  deep-sea-pulse   76  -14.0 -3.8  12.1  0.79  -2.0 dB (8 kHz)   +0.33/0.35        -             0.000 ms
  mission-control 124  -14.0 -3.0  12.6  0.93  -1.0              +0.06/0.09        0.07          0.000
  synthwave       104  -14.0 -3.0  12.7  0.85  -1.0              +0.06/0.08        0.08          0.000
  lofi-warm        84  -14.0 -4.1  12.4  0.95  -0.5              +0.23/0.24        0.09          0.000
  corporate-tech  118  -14.0 -3.8  12.4  0.91  -1.5              +0.35/0.43        0.09          0.000
  glass-ambient    62  -14.0 -4.2  12.7  0.61  -2.6              +0.33/0.34        -             0.000
  chiptune-arcade 148  -14.0 -2.0  14.6  0.96  -0.5              +0.07/0.09        0.09          0.000
  paper-folk      100  -14.0 -2.6  14.4  0.93  -0.7              +0.23/0.31        3.15 (brush)  0.000
  ffmpeg ebur128 agrees with the own meter to 0.1 LU / 0.1 dB; no clipped samples, DC < 2e-3, no clicks; most alike pair: mission-control / corporate-tech.

SPARSE SOUND (RUNBOOK section 18; analysis/sfx_sparse.py, analysis/sfx_mix.py, analysis/qa_audio.py)   added Mon 21 Dec 2026 after the owner's friend found the effects distracting (152-771 a minute)
  Effects are punctuation, the voice comes first. sfx_catalog.json gives every sound a role: transition (whooshes, swipes, page turns), accent (impacts, stamps, risers, chimes), micro (ticks, clicks, taps,
  blips, pops, key strikes, small knocks, rustles), texture (loops, streams, rolls, beds). After a cue sheet ran, sfx_sparse.sparsify() keeps one hit per burst, drops micro sounds first, keeps a transition per
  cut > impacts > risers > the hook hit (first 2 s) > the end-card sound, holds a piece to about 21 hits a minute (video) / 28 (Short) and makes micro sounds 6 dB quieter than the accents. The limits the gates
  enforce: video <= 30 a minute (<= 45 in 90 s), Short <= 40 (<= 20 in 30 s), textures <= 6 a minute, micro <= 25 % of the hits and never 3 within 1.5 s, one sound at most 6 a minute except ONE signature.
  Level (S5): where the voice speaks the effects sit >= 12 dB under it (median) and >= 6 dB at the 10th percentile; sfx_mix.py trims the whole effect stem when a mix is louder (never raises it). It writes
  out/sound_report.json (before/after counts, every dropped cue and why, the trim, `audibility`) and out/stems/sfx_hits.wav. Audibility (S8): the peak of every hit as rendered; below -55 dBFS the `sfx_audible` gate FAILS it (never length= on a riser or reverse whoosh: their first 0.3 s is 30-40 dB under their peak), below -45 dBFS it is only listed. Measured on the dense pieces of 21 Dec (data in daily/tests/fixtures/sound): Magnitude Short
  372 hits = 734 a minute -> 14 (28 a minute), Ladybird Short 339 (599) -> 15 (27), DeskDive video 429 (273) -> 31 (20). SFX_PROFILE=dense switches the profile off (tests and diffs only).
