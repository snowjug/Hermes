# Voice lab status (times IST)

## Now
- 24 Dec 01:00: VOICE-READY (00:08). 05 replaced for 24 Dec 12:00: https://youtube.com/shorts/NdoPU4CkIYg (all checks
  pass, subtitles published, v2 7vFK2YZ5vyc Private). Owner samples in voice-lab/samples/. Snapshot committed to the
  hermes repo (d4ad83f, legacystoria/, not pushed).
- legacy:stories is rebuilding betaal-02, birbal-01, tenali-01 (art already lifted; birbal-01 voice running). I watch
  factory/schedule.json and verify each. Left after that: REPORT.md, final commit, DONE.
- 24 Dec 01:20, kit fixes: medal card captions stop at the name (builder 07's report); sign boards and the tribute name
  card keep captions off; `--from render` now refreshes caption data before the check (05 re-verified, ok); Whisper
  spelling noise no longer counts as lost words.
- 24 Dec 01:40, two more reported bugs fixed: a numeric cue on the medal card crashed the render (my regression, builder
  06), and words the medal card had hidden came back over the next scene's fade (builder 07). Both tested in the browser.
- 24 Dec 02:52: birbal-01 replaced for 18:00: https://youtube.com/shorts/KbTCbyd7DxE (old Z9-eEFH2YCg Private,
  subtitles published). Checked: speech band 26 dB over music, 2.54 words/s, mean Whisper WER 0.06.
- betaal voice ran slow (1.77 words/s): added opt-in "speed" (pitch-preserving) and "max_pause" that reshape recorded
  takes; sent settings for betaal-02 to legacy:stories (about 107 s).
- 24 Dec 04:22: betaal-02 uploaded for 21:00: https://youtube.com/shorts/D-yQ-4t7g9E (subtitles published). Checked:
  107 s, 2.46 words/s, speech band 22 dB over music, mean WER 0.08. Left: tenali-01 (25 Dec 18:00), REPORT.md, DONE.
- 24 Dec 09:40, DONE (lead's order: the owner is closing the laptop). REPORT.md written; snapshot committed, not pushed.
  Still to upload: tenali-01 (YouTube daily limit until 14:19 IST; legacy:stories retries; the old-voice version stays
  scheduled for 25 Dec 18:00 until replaced), birbal-02 and 07 (their builders). Disk 4.5 GB free: asked hermes:agent,
  legacy:stories and legacy:agent to prune.
- 24 Dec 09:42: the legacy lead removed old soldier backups (5.4 GB free) and found the recent growth is Beekeeper's Rust
  builds (~20 GB), not hermes as I had written; REPORT.md corrected. Beekeeper is off limits to this factory.

## Decisions (23 Dec)
- ZONOS3-Mini (Apache-2.0; zonos3.cpp MIT): ~RTF 3-5 on this busy CPU, per-line emotion/pace/whisper, designed voices.
- Voices designed with VoxCPM2 from descriptions (never a real person): betaal, vikram, veer, kahani, chatur, raja.
- VoxCPM2 dropped for lines (RTF 45-90); Chatterbox (RTF ~40, no per-line control); Veena not downloaded (3B, 7.6 GB,
  4 fixed voices); Indic Parler-TTS/IndicF5 gated; XTTS/MMS non-commercial; Indic-Speak custom licence.
- Disk: VoxCPM2 deleted 23:00 (voice_setup.py design re-fetches it). 17 GB free.

## Plan
1. Inventory kit (voice, mix, captions, publish) and upload budget. DONE
2. Free disk, research TTS candidates and licences, bake-off with the same Betaal lines. DONE (scores finishing)
3. Engine + performance-script layer, mix checks, caption checks, RUNBOOK; touch factory/VOICE-READY. IN PROGRESS
4. Rebuild/replace 05, birbal-01, betaal-02, tenali-01.
5. Commit snapshot to hermes repo, REPORT.md, DONE.

## Coordination (agreed 23 Dec ~21:30)
- legacy:stories rebuilds/uploads betaal-02 and replaces birbal-01, tenali-01 after I touch factory/VOICE-READY (message them then).
  betaal-02 is NOT uploaded; fallback build in work/betaal-02/v1/ at 18:00 IST 24 Dec (keep publish.py able to upload it).
- I rebuild and replace 05 myself. legacy:agent uploads current 05 v3 only if VOICE-READY is missing at 09:00 IST 24 Dec
  (I can still replace until 11:00). 06 (builder) and 07 (legacy:agent) wait for VOICE-READY.
- Do not edit: their episode files without telling them. They will not edit kit voice/mix/caption code.
- hermes:agent freed 8 GB: 24 GB free at 21:30 (keep >= 12 GB for the factories).

## Facts found
- betaal-01 is public (21:00 on 23 Dec): not touched.
- Uploads in the last 24 h: ~10. Slots free about 21:50, 22:22, 22:58, 23:06, 23:25 tonight, then 09:14 (24 Dec).
