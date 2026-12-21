# Addendum: SOUND - fewer, better effects (owner feedback, Mon 21 Dec 2026 22:30 IST)

The owner is asleep. A friend who watched the videos said: "there are many, sometimes unnecessary, sound effects and it is distracting". It is true.
Measured from out/sfx_cues.json of every December piece (cues that are not beds, per minute; the Rattle video has 352 cues in 94 s):

    videos: magnitude 367, deskdive 274, cloudlab 256, tabletopbeamer 240, liquidglass 236, rattle 223, solidcraft 190, argus 185, meshtastic 181, stellarium 170, ladybird 152
    Shorts: solidcraft 771, magnitude 750, ladybird 601, rattle 429, meshtastic 388, tabletopbeamer 265, deskdive 251, stellarium 213, cloudlab 206, liquidglass 189, argus 177
    (ticker_tick x172 in 30 s, key_mech x226, chalk_tap x90, ui_tick x198: a hit for every word, caption, counter step and pixel)

Causes found in the code and the docs:
 1. sfx_mix.py is designed to land an effect on EVERY visual event, and the cue-sheet helpers (on_words, ticks, typing, per-counter steps) emit one cue per item.
 2. SHORT CRAFT (c) "no dead air" (RUNBOOK section 17, addendum section 9) was satisfied with effects ("the music bed and SFX cues carry the gaps"). That rule came from the owner's reference reel and was written by the owner's assistant: reword it so the MUSIC BED and room tone carry the gaps, never extra effects.
 3. Nothing measures effect density or effect level against the voice. The audio gate checks loudness, peak, silence, voice over music and Whisper only.

Goal: voice first. Effects are punctuation (a transition, an impact on a reveal, a riser into a reveal, one signature sound). A viewer must never notice an effect that does not mark a change they need to notice.

## 1. Policy (write it into RUNBOOK.md as a new section "SOUND" FIRST, within 15 minutes, so builders launched meanwhile see it)

Limits are measured on out/sfx_cues.json after the profile of section 2 ran. A "hit" is every cue whose mode is not `bed` and that is not a sustained texture (length > 1.2 s).
 S1  hits per minute: VIDEO <= 30 (at most 45 in 90 s), SHORT <= 40 (at most 20 in 30 s). Sustained textures (loops, room tone, tape runs): at most 6 per minute.
 S2  micro sounds (tick, click, tap, blip, pop, key_*, small knocks, rustles): at most 25 % of the hits, never 3 within 1.5 s, never the same micro sound twice within 0.9 s.
     A burst (a counter, typing, a list) gets ONE hit at its start and at most one accent at its end, or one texture loop. Never a hit per item.
 S3  one sound name at most 6 times a minute, except ONE declared signature sound per piece.
 S4  priority when something has to go (keep in this order): (a) a transition at a scene change, one per cut and not one per element; (b) an impact on the reveal, the stamp, THE CATCH, the key number;
     (c) a riser into a reveal; (d) the hook hit in the first 2 s; (e) the end-card sound. Everything else is optional and goes first.
 S5  level: in the stretches where the voice speaks, the SFX stem is >= 12 dB under the voice (median) and >= 6 dB under it at the 10th percentile; micro sounds sit >= 6 dB under accents.
     Remaining cues are never made louder to compensate.
 S6  NO DEAD AIR stays (no silence over 0.4 s in the final mix) but the music bed and room tone carry the gaps.
 S7  voice, music, picture and timing do not change; only effects are removed or made quieter. Loudness (-14 LUFS, TP <= -1.0), Whisper >= 0.95 and the duration check must still pass.

## 2. Tooling (do this FIRST; target ready about 00:30 IST; then `touch ~/hermes-run/daily/SOUND-READY`)

 2a. Add a `role` to every sound in analysis/sfx_catalog.json (transition / accent / micro / texture), derived from its `category`; a test fails when a sound has no role.
 2b. analysis/sfx_sparse.py: a deterministic, idempotent profile. Input: the cue list. Output: the sparse list under S1-S5 (drop micro first, then low-priority accents; choose per window by priority, then by level; prefer cues on beats or stressed words when equal).
     It writes out/sound_report.json (before/after counts per role and per sound, the dropped cues with the reason). sfx_mix.py applies it by default (env SFX_PROFILE=dense switches it off for tests and diffs).
     Fix the helpers in cues_lib.py that tick per word or per counter step so they emit one cue per burst by default (document it in VOICE.md "CUE SHEETS").
 2c. Gate: checks `sfx_density` (S1-S4 on out/sfx_cues.json) and `voice>sfx` (S5, from out/stems) in analysis/qa_audio.py and as rows of bin/final_gate.sh (video and Short, in out/gates.json).
     Calibrate on the real pieces: the three densest (magnitude-short, solidcraft-short, ladybird-short) must FAIL on their current mixes and PASS after the profile; put those measured numbers into the test.
 2d. Critics: the sound-engineer critic brief gets: "count the effects you would not miss; any effect that does not mark a change the viewer must notice is a P2; density over S1 is a P1". It judges with sound_report.json and the stems, since nobody can listen on this VM.
 2e. Tests (unit tests plus a fixture from two real cue sheets), the RUNBOOK section SOUND (S1-S7, how to run the profile, the gate), README step 9 "Sound" (it says an effect lands on every visual event: say that a sparse set of effects lands on the beats that matter; keep daily/tests/test_readme_contract.py green),
     a MISTAKES.md row (mistake: 150-770 effects per minute, found by the owner's friend; guard: the sfx_density gate and the critic rubric), a PLAYBOOK row SND-1 (HYPOTHESIS: sparse effects keep viewers longer; evidence: the owner's friend, 21 Dec; the retro compares average view duration of the 23 dense pieces made so far with the sparse ones once 3 exist).
     Run the whole suite (green), commit with bin/gitlock (no push).
 2f. HOLD: the SolidCraft builder (and any builder that reaches its upload step) must not upload before ~/hermes-run/daily/SOUND-READY exists. After it exists the builder re-sounds its own pair with the profile, re-runs the audio gate and bin/final_gate.sh, and only then uploads.

## 3. Re-sound the 10 scheduled uploads (none is public yet; the first goes public Tue 22 Dec 14:00 IST)

| slot (IST) | piece | job | old URL | episode |
|---|---|---|---|---|
| Tue 22 14:00 | Meshtastic video | 20261220-e4879a | youtu.be/J0vttallpG8 | 2026-12-19-meshtastic |
| Tue 22 16:00 | Meshtastic Short | 20261220-6b4b80 | shorts/VbcqrXU9QQQ | 2026-12-19-meshtastic-short |
| Tue 22 20:00 | Stellarium video | 20261220-c748eb | youtu.be/1rkrgvCmvpM | 2026-12-19-stellarium |
| Tue 22 22:00 | Stellarium Short | 20261220-8cd665 | shorts/WoGmg-2g8ag | 2026-12-19-stellarium-short |
| Wed 23 14:00 | TableTop Beamer video | 20261221-3f9624 | youtu.be/PA5za_d826E | 2026-12-20-tabletopbeamer |
| Wed 23 16:00 | TableTop Beamer Short | 20261221-7674f9 | shorts/NOtgkTdck4g | 2026-12-20-tabletopbeamer-short |
| Wed 23 20:00 | Cloud Lab video | 20261219-58e9fa | youtu.be/RiQB7z5O15Y | 2026-12-22-cloudlab |
| Wed 23 22:00 | Cloud Lab Short | 20261219-df72bf | shorts/khzRvFIZsLo | 2026-12-22-cloudlab-short |
| Thu 24 14:00 | Ladybird video | 20261221-8b39c8 | youtu.be/-KoOo8d6u10 | 2026-12-20-ladybird |
| Thu 24 16:00 | Ladybird Short | 20261221-27f285 | shorts/7UDBRMDV_Vo | 2026-12-20-ladybird-short |

(Verify each job's episode from the job's own metadata before touching it. The Ladybird builder is in its upload stage: let it finish its normal DONE steps; do not fight it.)
All inputs exist: out/picture.mp4, out/stems, sfx_cues.py, publish/ (metadata, thumbnail, captions). Picture, voice, music, title, description, thumbnail, captions, tags, pinned comment and slot stay the same; only the effects change.
There is NO tool yet that retires an old upload in Studio (`ytauto cancel` only marks the database). Build bin/studio_retire.py: it sets an old, never-public upload's Visibility to PRIVATE (never delete anything), reads it back, refuses any video that is public or not in the replace journal,
takes the robot lock, and needs a successful --dry-run of the same DRIVER_VERSION before its first real use (same pattern as studio_chores.py: the dry-run opens the Visibility dialog, picks Private and cancels without saving).

Replacement procedure per piece, as a RESUMABLE state machine with a journal (daily/replace.json: remixed -> gated -> uploaded_new -> scheduled_new -> retired_old -> registries_updated -> done; every state is verified before the next):
 R1  Preconditions: now is at least 3 h before the slot; the old upload reads back as Scheduled at the slot (studio_read.py / studio_schedule.py); no daily/NO-REPLACE file; the robot is free (it has a lock; on exit 75 retry).
 R2  Re-sound: sfx_mix.py with the sparse profile -> out/mix.wav (+ stems), then ffmpeg mux with out/picture.mp4 using -c:v copy into out/final.sparse.mp4. Gates on that file: bin/final_gate.sh (loudness, TP, Whisper, freeze, duration, sfx_density, voice>sfx) must all PASS;
     the duration must equal the old file's (+-0.1 s) and the frame count must be identical. Keep the old out/final.mp4 (rename, do not overwrite).
 R3  Upload as a NEW ytauto job with the same publish_at, metadata, thumbnail and captions; read it back in Studio: Scheduled at the exact slot, same title and description, a Short stays a Short. For a moment two copies are scheduled; that is intended (a crash then leaves a duplicate, never a gap).
 R4  Only after R3 reads back correctly: retire the old upload with studio_retire.py (Private) and read it back. Mark the old ytauto job cancelled.
 R5  Everything that stores the old id moves to the new id: grep the old id under ~/hermes-run (README Published row via the kit lock, the jobs database, runs/*/LOG.md and state, STATUS "Scheduled by the factory", chores.json, analytics registry, topic_claim records, PRIORITY-TOPICS published lines). Edit each deliberately; no blind sed on shared files. Then commit with bin/gitlock (no push).
 R6  Limits: one piece at a time; at most 8 replacement uploads in a rolling 24 h; stop the whole operation after 2 failures in a row; on a Studio upload limit, captcha, sign-in or verification prompt STOP (never type a password, never complete a Google verification), `touch daily/NO-REPLACE`, write OWNER-TODO and leave the originals.
 R7  A piece that fails any step keeps its ORIGINAL scheduled (the old upload is never retired before the new one is verified). A piece whose slot is less than 3 h away is left as it is.
 R8  Order: PILOT = the Ladybird pair (Thu 24, the furthest slot, so a failure costs nothing) once its builder reports DONE. Check the pilot end to end (Studio read-backs, README row, registries, the contract test, the full suite). Then the rest in slot order, Tue 22 14:00 first.
     If the pilot has not passed by Tue 08:00 IST, stop Phase 2, leave all originals and write why in OWNER-TODO.
 Controls: `touch ~/hermes-run/daily/NO-REPLACE` stops Phase 2 at once (the journal keeps the state).

## 4. Report (the owner reads it in the morning)

 - daily/SOUND-REMIX.md: one row per piece: hits/min before -> after, SFX-to-voice dB before -> after, old id -> new id, state.
 - OWNER-TODO.md: delete the N private duplicates in Studio when convenient (list their ids); anything left unfinished and why.
 - MORNING-REPORT.md: three lines: what changed in the sound, how many of the 10 were replaced, what is left.
 - Public pieces (DeskDive, Argus, Liquid Glass, Rattle, Magnitude and the October ones) are NOT touched: YouTube cannot swap the audio of a published video, and a re-upload would lose its views and its URL. Say so in the report; the owner decides.

## 5. Never

Touch a public piece; delete anything in Studio; change voice, music or picture; push to GitHub; use or ask for the owner's Google password; start Phase 2 before SOUND-READY and the studio_retire dry-run; touch Tailgate or Beekeeper.
If you are blocked, write it into OWNER-TODO.md, keep every original scheduled, and carry on with the rest of the factory.
