# Voice lab (owner order, Wed 23 Dec 2026 21:07 IST). Highest priority for Legacy Storia.

Friend's review of the Betaal #1 Short, passed on by the owner: "the music is louder than the narration. The animation is really good but the narration
is the worst: it sounded so AI-ish, no voice modulation, no stops; it should at least have a conversation or basic speaking intelligence, it was
monotonous. The captions at the top were distracting: I couldn't read and watch the animation."
The owner: "gather all the resources and intelligence and required things to work especially on this thing. Run it in a separate tmux session, later
push to GitHub."

## Measured by the owner's assistant (work/betaal-01)
- Voice over music while speaking: full band median 14 dB, but in the speech band 0.8-4 kHz median 11.8 dB, p10 2.7, p02 -4.2 (music LOUDER than the
  voice); the loudest music in pauses is only 1.6 dB under the voice there.
- Narration: Kokoro hf_beta, one flat voice for narrator, Vikram and Betaal. Captions at y=640 (top third).

## Goals (keep the animation; it is liked)
1. A voice that performs. Different voices for the narrator, Betaal (sly, teasing, low, whispery), Vikram (calm, deep) and story characters;
   emotion and pace per line; real pauses (before a reveal, after a question, a beat between speakers); conversational Hindi (short turns, "arre",
   "hmm", questions, a chuckle), never a list read aloud. Hinglish captions unchanged in meaning.
2. Candidates (all free and commercially usable; verify each license yourself): openbmb/VoxCPM2 (Apache-2.0, Hindi, voice design from a
   description, ~4.6 GB), Zyphra/ZONOS3-Mini (Apache-2.0, Hindi, emotion/pace down to words; download only what you need),
   ResembleAI/chatterbox multilingual (MIT, Hindi, exaggeration control), maya-research/Veena (Apache-2.0, conversational Hindi). Do your own search
   too. Never use gated models, non-commercial licenses or unofficial endpoints (for example edge-tts). Never clone a real person's voice: design
   voices, or use synthetic references you made.
3. Choose with evidence, since nobody can hear on this VM: the same Betaal lines through each; Whisper word accuracy (intelligibility), pitch range
   and variation (F0), pause structure, speaking-rate changes, and a naturalness predictor if one installs easily (e.g. UTMOS). State what each number
   can and cannot tell. Keep the 2-3 best samples plus the old Kokoro one in ~/legacystoria-run/voice-lab/samples/ for the owner.
4. A "performance script" layer in the kit: per line speaker, voice, delivery direction, pause_before/after; story writers must use it.
5. Mix: voice clearly on top everywhere. Speech band 0.8-4 kHz while speaking: median >= 18 dB over music, p10 >= 12 dB; in pauses the music stays
   >= 8 dB under the typical voice level there; no melody notes in 1-4 kHz while anyone speaks. Music still audible (the owner disliked silence too).
   Normalize each voice to the same loudness. Add these as build checks.
6. Captions: lower-middle (roughly 62-72 % of the height, above the Shorts UI), about 56-64 px, one line preferred, at most two, 3-5 words held
   at least 1.2 s, gentle (no bouncing), soft backing plate, never over a face; compose the action higher up. Apply to all series, add a check.

## Apply (IST; keep what is scheduled unless the new one is verified at least 1 h before its slot)
- 05 Manoj Pandey (24 Dec 12:00), birbal-01 (24 Dec 18:00), betaal-02 (24 Dec 21:00), tenali-01 (25 Dec 18:00), then later episodes.
  Do it yourself or with the owner of the episode (legacy:agent for heroes, legacy:stories for stories): coordinate by tmux send-keys.
- Replace uploads with kit/publish.py --replace (robot lock, channel check, old one set Private, never delete). YouTube allows about 10 uploads per
  24 h on this channel: check work/studio/studio.log before uploading. Do not touch public Shorts (betaal-01 is public).
- Tell the builders what changes: factory/RUNBOOK.md (they read it), and touch factory/VOICE-READY once the engine, checks and RUNBOOK are done.
  Builders that have not uploaded yet wait for VOICE-READY (the owner's assistant has told them), but never miss a slot: fall back to the old voice.

## Resources and limits
- Disk: about 17 GB free and the factories need 12+. Free space BEFORE downloading (pip cache purge; delete segments/ and video.mp4 of PUBLISHED
  episodes under work/; ask hermes:agent by tmux to prune its old render leftovers). Check `df -h ~` before every download; delete losing models.
- CPU: the VM is busy; use nice and at most 8 threads. A slow model is fine if a Short still builds in about an hour.
- Never touch Tailgate or Beekeeper. Never a password or verification.

## Finish
- Commit a snapshot of the Legacy voice, caption and mix code and these findings into ~/hermes-run/Hermes/legacystoria/ with
  ~/hermes-run/bin/gitlock (code and docs only: no media, no models, no YouTube Audio Library files, no secrets; no push, the owner's assistant
  pushes to GitHub). Then REPORT.md (plain words, under 25 lines: what was wrong, what you chose and why, what was rebuilt) and `touch DONE` in
  ~/legacystoria-run/voice-lab/. Keep STATUS.md there current.
