# Quality first (owner, 1 Jan 2027). Both channels. This wins over older rules about saving AI credits.

Owner: "…"

AI credits are no limit: run on claude-sonnet-5.6 with maximum reasoning and 1M context, generate as many images as a
scene needs, use fresh critics, redo weak parts. What still limits us: this VM (4 vCPU, 16 GB, one voice job at a
time), free-tool quotas, licences and upload times.

## Gate before every upload
1. Script: a fresh critic passes it (`~/story/PLAYBOOK.md` prompt).
2. Run `~/audit/video_qa.sh FINAL.mp4 captions.srt meta.json hi|en`, then read `qa/verdict.md`.
3. Aim 8/10 or more for hook, picture, consistency, captions and tension; fix the weakest points, up to 3 rounds.
4. Never ship: a wrong or garbled word (check the dry take when unsure), voice buried under music, drums, captions
   that are small or over faces, a first second where nothing happens, smeared or broken frames.
5. Sound: -14 to -15 LUFS integrated, true peak -1 dBTP or lower, voice 18 dB or more over music.
6. Captions large enough for a phone, lower-middle, clear of the Shorts title and buttons.
7. Smooth movement (owner, 1 Jan: people and some movements looked like 10 fps, which reads as fake). People,
   animals, objects and the camera move on every frame (30 fps): no held-then-jump poses, no "on twos/threes", no
   3 fps camera looks. Use real video motion or interpolate between close keyframes; if that looks bad, cut instead of
   showing the movement. `video_qa.sh` runs `~/audit/smooth_check.py`; never ship a stepped movement.
8. Thumbnails and covers: BLUR (owner's reference, @abhishek.designs_): **B**ig subject, seen first on a phone;
   **L**it subject on a darker background; **U**ncluttered (cut any logo, arrow or text that doesn't tell the story);
   **R**eadable in 1 s: 3-4 bold words at most. Check it at phone size (about 170 px wide) before upload.
9. Log the scores with the build.

## Keeping the schedule
Voice jobs for slots within 48 h go first. At a deadline, ship the best version that has none of the "never ship"
faults; if there is none, use another finished Short (Tool Man long videos: skip the slot).
