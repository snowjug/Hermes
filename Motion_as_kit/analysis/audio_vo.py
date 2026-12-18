"""data/audio.json for the voiceover: the engine's audio API (envelopes, onsets, a beat grid). The envelopes are the voice's
loudness (rms, vocal) and three bands; the 'vocal' onsets are the word starts from data/lyrics.json.

Before anything else the voice is mastered (master_vo.py: high-pass, presence, de-ess, 3:1 compression, -1.5 dBTP limiter; no change in
timing, so data/lyrics.json stays valid): audio/voiceover.wav/.mp3 are replaced by the mastered voice and the TTS take is kept as
audio/voiceover.raw.wav; a second run changes nothing. episode.json "voice": {"master": false} skips it (and puts the unmastered take back if the
voice was mastered before), {"master": {"presence_db": 3}} sets options; an episode with an "edit" block (edit_vo.py's own chain) is not
mastered unless "master" is set explicitly.

The beat grid, in order of preference:
  1. audio/music_meta.json (written by make_music.py): its beats, downbeats, sections, bpm and drop_at are used as they are;
  2. episode.json "music": {"bpm": 100, "downbeat_offset": 0.25}: beat 0 at downbeat_offset (default: voice.lead), a beat every
     60/bpm seconds, a downbeat every 4 beats, over the whole duration (tts_kokoro.py's voice.snap puts the lines on this grid);
  3. a nominal 120 BPM grid (the scenes time everything from the words, the grid only feeds generic helpers).
With 1 or 2 the 'kick' onsets are the downbeats and the 'snare' onsets beats 2 and 4, so a.kick / a.snare pulses follow the grid; with 3
'kick' stays the line starts. The 'line' onsets (line starts) and the per-line `line_sections` are always written; `sections` is the
music's section list when there is one, else the per-line list.

    python -m uv run --no-project --with numpy python analysis/audio_vo.py
"""
import json, subprocess, sys
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
from ep import EP, CONFIG  # noqa: E402

_voice_master = (CONFIG.get("voice") or {}).get("master")
_master = ("edit" not in CONFIG) if _voice_master is None else _voice_master
if _master or _voice_master is False:
    import master_vo  # noqa: E402

    if _master:
        master_vo.master_episode(EP, _master if isinstance(_master, dict) else True, log=lambda m: print(m, flush=True))
    else:
        master_vo.restore_episode(EP, log=lambda m: print(m, flush=True))
SR, FPS = 16000, 100
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(EP / "audio" / "voiceover.mp3"), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
y = np.frombuffer(raw, dtype=np.float32)
dur = len(y) / SR
hop = SR // FPS
n = int(np.ceil(dur * FPS))
win = np.hanning(2 * hop)
pad = np.concatenate([np.zeros(hop), y, np.zeros(3 * hop)])
spec = np.abs(np.fft.rfft(np.stack([pad[i * hop: i * hop + 2 * hop] * win for i in range(n)]), axis=1))
freqs = np.fft.rfftfreq(2 * hop, 1 / SR)


def norm(x):
    x = np.convolve(x, np.ones(3) / 3, mode="same")
    p = np.percentile(x, 99.5)
    return np.clip(x / (p + 1e-9), 0, 1)


rms = norm(np.sqrt((spec ** 2).mean(1)))
bands = {k: norm(spec[:, (freqs >= a) & (freqs < b)].mean(1)) for k, (a, b) in {"low": (60, 300), "mid": (300, 2000), "high": (2000, 8000)}.items()}
lyr = json.loads((EP / "data" / "lyrics.json").read_text(encoding="utf-8"))
words = [w for l in lyr["lines"] for w in l["words"] if w["end"] > w["start"]]
vocal_on = [[round(w["start"], 3), round(float(rms[min(n - 1, int(w["start"] * FPS) + 3)]), 3)] for w in words]
line_on = [[round(l["start"], 3), 1.0] for l in lyr["lines"]]
line_sections = [{"name": f"l{i}", "start": l["start"], "end": l["end"]} for i, l in enumerate(lyr["lines"])]

# ---- the beat grid: the music's own, else the one episode.json declares, else a nominal 120 BPM
mus = CONFIG.get("music") or {}
meta_file = EP / "audio" / "music_meta.json"
meta = json.loads(meta_file.read_text(encoding="utf-8")) if meta_file.exists() else {}
sections, more = line_sections, {}
if meta.get("beats"):
    source = "audio/music_meta.json"
    beats = meta["beats"]
    downbeats = meta.get("downbeats") or beats[::4]
    period = float(np.median(np.diff(beats))) if len(beats) > 1 else 60.0 / float(meta.get("bpm", 120.0))
    bpm = float(meta.get("bpm") or 60.0 / period)
    sections = meta.get("sections") or line_sections
    more = {k: meta[k] for k in ("drop_at",) if k in meta}
elif mus.get("bpm"):
    source = "episode.json music.bpm"
    bpm = float(mus["bpm"])
    period = 60.0 / bpm
    first = float(mus.get("downbeat_offset", (CONFIG.get("voice") or {}).get("lead", 0.25)))  # beat 0
    beats = [round(first + i * period, 3) for i in range(max(1, int((dur - first) / period) + 1))]
    downbeats = beats[::4]
    more = {"downbeat_offset": first}
else:
    source, bpm, period = "nominal", 120.0, 0.5
    beats = [round(i * period, 3) for i in range(int(dur / period) + 1)]
    downbeats = beats[::4]
sig = int(meta.get("time_signature", 4)) if meta else 4
if source == "nominal":
    kick, snare = line_on, []
else:  # the downbeats are the kicks, beats 2 and 4 of every bar the snares
    b = np.asarray(beats, float)
    i0 = int(np.argmin(np.abs(b - downbeats[0]))) if len(downbeats) else 0  # the bar count starts at the first downbeat
    backbeat = {2: (1,), 3: (1,), 4: (1, 3), 6: (1, 4)}.get(sig, (1,))
    kick = [[round(float(t), 3), 1.0] for t in downbeats]
    snare = [[round(float(b[i]), 3), 0.8] for i in range(len(b)) if (i - i0) % sig in backbeat]
out = {
    "duration": round(dur, 3), "bpm": round(bpm, 3), "beat_period": round(period, 4), "time_signature": sig, "grid_source": source,
    "beats": beats, "downbeats": downbeats,
    "sections": sections, "line_sections": line_sections,
    "fps": FPS,
    "rms": rms.round(4).tolist(), "vocal": rms.round(4).tolist(),
    "low": bands["low"].round(4).tolist(), "mid": bands["mid"].round(4).tolist(), "high": bands["high"].round(4).tolist(),
    "drums": [0.0] * n, "bass": [0.0] * n, "other": [0.0] * n,
    "onsets": {"vocal": vocal_on, "kick": kick, "snare": snare, "hat": [], "line": line_on},
    **more,
    "notes": ("Voiceover only (no music). 'kick' onsets are line starts; 'vocal' onsets are word starts; the beat grid is nominal." if source == "nominal" else
              f"Voiceover envelopes; beat grid from {source} ({bpm:.1f} BPM). 'kick' onsets are the downbeats, 'snare' onsets beats 2 and 4, "
              "'vocal' onsets are word starts, 'line' onsets are line starts; 'sections' are the music's, 'line_sections' one per line."),
}
(EP / "data" / "audio.json").write_text(json.dumps(out), encoding="utf-8")
print(f"duration {dur:.2f}s, {n} frames, {len(vocal_on)} word onsets, {len(beats)} beats ({source}, {bpm:.1f} bpm), {len(kick)} kicks, {len(snare)} snares")
