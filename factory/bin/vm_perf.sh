#!/usr/bin/env bash
# render speed test on the GPU-less VM: one still, then 30 frames at 1 and 4 motion-blur samples
cd ~/hermes-run/Hermes/Motion_as_kit/app || exit 1
export EPISODE=2026-10-16-diagramdesign-short
export PATH="$HOME/.local/bin:$PATH"
echo "--- load before: $(cut -d' ' -f1-3 /proc/loadavg)"
echo "--- still at t=8 (software WebGL)"
/usr/bin/time -f "wall %es" nice -n 10 node scripts/render-node.mjs stills --t 8 --out /tmp/vm_still 2>&1 | tail -8
ls -l /tmp/vm_still 2>&1
echo "--- perf, 1 sample"
/usr/bin/time -f "wall %es" nice -n 10 node scripts/render-node.mjs perf --from 8 --to 9 --samples 1 2>&1 | tail -6
echo "--- perf, 4 samples"
/usr/bin/time -f "wall %es" nice -n 10 node scripts/render-node.mjs perf --from 8 --to 9 --samples 4 2>&1 | tail -6
echo "--- load after: $(cut -d' ' -f1-3 /proc/loadavg)"

