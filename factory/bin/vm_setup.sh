#!/usr/bin/env bash
# One-time VM setup for the Hermes video pipeline. Idempotent. Everything lives under ~/hermes-run except the
# Google Chrome package (needed for rendering and for the YouTube upload robot) and x11vnc/noVNC (for the one-time
# Google sign-in through an SSH tunnel). Heavy steps run at low priority so the Tailgate processes are not starved.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
export PIP_DISABLE_PIP_VERSION_CHECK=1
H=~/hermes-run
REPO=$H/Hermes
APP=$REPO/Motion_as_kit/app
MODELS=$REPO/Motion_as_kit/analysis/models
step() { echo; echo "=== $(date +%T) $*"; }

step "1/7 Google Chrome (official .deb) + noVNC tools"
if ! command -v google-chrome >/dev/null 2>&1; then
  curl -fsSL -o /tmp/google-chrome-stable_current_amd64.deb https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb
  sudo -n apt-get update -y -qq
  sudo -n apt-get install -y -qq /tmp/google-chrome-stable_current_amd64.deb
  rm -f /tmp/google-chrome-stable_current_amd64.deb
fi
google-chrome --version
sudo -n apt-get install -y -qq x11vnc novnc websockify fonts-liberation fonts-noto-color-emoji >/dev/null
mkdir -p ~/.local/bin
ln -sf /usr/bin/google-chrome ~/.local/bin/chrome   # ytauto looks for a `chrome` executable on PATH

step "2/7 Node dependencies of the render app"
cd "$APP"
nice -n 10 npm install --no-audit --no-fund --loglevel=error
node -e "for (const m of ['three','vite','playwright-core','opentype.js']) console.log(m, require('./node_modules/'+m+'/package.json').version)"

step "3/7 Python venv for voice / alignment / audio"
[ -x $H/venv-media/bin/python ] || python3 -m venv $H/venv-media
nice -n 10 $H/venv-media/bin/pip install -q numpy scipy soundfile pillow onnxruntime kokoro-onnx faster-whisper
$H/venv-media/bin/pip list --format=freeze | grep -iE '^(numpy|scipy|soundfile|pillow|onnxruntime|kokoro-onnx|faster-whisper|ctranslate2|espeakng-loader)==' || true

step "4/7 Models (Kokoro TTS, wav2vec2 aligner)"
mkdir -p "$MODELS"
dl() { [ -s "$2" ] || curl -fL --retry 3 --retry-delay 3 -o "$2" "$1"; ls -l "$2" | awk '{print $5, $9}'; }
dl https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx "$MODELS/kokoro-v1.0.onnx"
dl https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin "$MODELS/voices-v1.0.bin"
dl https://huggingface.co/Xenova/wav2vec2-base-960h/resolve/main/onnx/model_quantized.onnx "$MODELS/w2v2_base_960h_q.onnx"
dl https://huggingface.co/facebook/wav2vec2-base-960h/resolve/main/vocab.json "$MODELS/vocab.json"

step "5/7 faster-whisper base.en (voice check)"
nice -n 10 $H/venv-media/bin/python -c "
from faster_whisper import WhisperModel
WhisperModel('base.en', device='cpu', compute_type='int8'); print('base.en ready')"

step "6/7 ytauto venv (the upload robot)"
cd $REPO/yt-automation
[ -x .venv/bin/python ] || python3 -m venv .venv
nice -n 10 .venv/bin/pip install -q -e '.[dev]'
.venv/bin/ytauto -h | head -3

step "7/7 summary"
free -h | head -2; df -h ~ | tail -1; ffmpeg -version | head -1; node -v; python3 -V; google-chrome --version
echo "SETUP_DONE"
