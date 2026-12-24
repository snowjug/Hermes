# Long-form episode pipeline

One Hindi mythology episode (8-12 min, 1920x1080, 30 fps) from a checked script to a scheduled video. Scripts live
in `episodes/<id>/episode.json`; working files in `work/<id>/` (not published).

## Steps
| # | Step | Command (from `~/epics`) | Output |
|---|---|---|---|
| 1 | Fetch the source texts, check every claim | `pipeline/fetch_sources.sh` | `src/` |
| 2 | Narration (Maya 2, casting, flow and Whisper checks) | `python pipeline/voice.py <id>` | `vo.wav`, `vo.json` |
| 3 | Look at stills (also writes the real timeline) | `python pipeline/render.py <id> --sheet t1,t2,...` | `sheet.jpg`, `timeline.json` |
| 4 | Score, effects, mix | `python pipeline/audio.py <id>` | `mix.wav`, `mix_report.json` |
| 5 | Picture | `python pipeline/render.py <id> --video --workers 4` | `video.mp4` |
| 6 | Mux picture and mix | `ffmpeg -i video.mp4 -i mix.wav -c:v copy -c:a aac -b:a 320k -movflags +faststart final.mp4` | `final.mp4` |
| 7 | Subtitles, description and chapters | `python pipeline/subs.py <id>` and `python pipeline/meta.py <id>` | `captions.*.srt`, `publish.json` |
| 8 | Upload (private, scheduled), playlist and subtitles | `xvfb-run -a python pipeline/studio.py upload <id>` then `finish <id>` | `upload.json` |

Python is the narration/upload virtualenv of the Shorts factory (it has Playwright, Whisper, numpy, scipy).

## How it is built
- **Picture:** our own Canvas engine in headless Chrome (`pipeline/render/`), a Pahari miniature folio: red ruled
  frame, cartouche labels for kanda and sarga, profile figures, stylised trees, water, birds. Scenes read the word
  times from the narration, so actions land on the words.
- **Sound:** everything is synthesised (tanpura drone, bansuri, santoor, drums, effects), so the audio is free to use
  anywhere. The mix is -14 LUFS, true peak -1.5 dBTP, the score about 17 dB under the voice while it speaks, with its
  speech band carved away under the words. Effects are sparse: only for things the viewer sees happen.
- **Narration:** a storyteller cast (narrator and characters), connected sentences with short pauses; a line that lost
  words or broke up is recorded again. Sanskrit verses get several takes, the one heard closest wins.

## Rules learned
- Open on the strangest moment; no background talk in the first 12 seconds.
- Say which edition a claim comes from, and label later tradition as later tradition.
- Chapters: first stamp 0:00, every chapter at least 10 seconds, or YouTube shows none.
- YouTube Studio: playlists are made from the Content list's "Create" menu; the daily upload limit counts re-uploads.
