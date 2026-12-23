# Legacy Storia: voice, mix and captions (snapshot, 24 Dec 2026)

A code and docs snapshot of the parts of `~/legacystoria-run` (on the VM) rebuilt after the 23 Dec review: the AI
voice sounded flat, music was louder than the voice, and captions at the top got in the way. It is not runnable on its
own: the rest of the kit, the episodes, all media and the models stay on the VM. Same folder layout as on the VM.

- `voice-lab/VOICE-BRIEF.md`: the order. `voice-lab/FINDINGS.md`: measurements, bake-off, choice and results.
  `voice-lab/REPORT.md`: the short report.
- `factory/RUNBOOK.md` (top section) and `SERIES-*.md`: how episode builders use it.
- Voice: `kit/performance.py` (who speaks and how, per line), `kit/voice.py`, `kit/tts.py`; engine setup
  `kit/voice_setup.py`, designed voices `kit/voice_design.py`, `kit/voice_engine/textnorm_stub.c`.
- Mix: `kit/mix.py` (speech-band limits, peak limiter in pauses), `kit/music_level.py` (independent re-check).
- Captions: `kit/render/overlays.js` and `player.js` (lower-middle, never over a face), face logging in `core.js`,
  `rig.js`, `stories/*.js`.
- Build checks: `kit/build.py`, `kit/stories/story_build.py`.
- `episodes/05-manoj-pandey/episode.json`: an example of the per-line performance script.
