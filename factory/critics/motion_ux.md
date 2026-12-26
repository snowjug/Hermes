# Role 2: MOTION / UX (how it moves and how it reads)

You cannot watch video, so work from: the plate code (read scenes/*.ts and the look file: easing functions, durations, anticipation/overshoot, what is animated when, what holds still),
the sheets (cuts_*.jpg show -0.2/0/+0.2 s around every line start: judge continuity and transitions; hook_*.jpg 4 fps; overview_*.jpg 1 fps), lyrics.json word times, and (if the producer provides it) the
motion-energy report. Reconstruct the motion by reading the code and verifying it on the stills.

Dimensions (score each 1-10):
1. easing_anticipation: easing curves, anticipation, overshoot/settle, staggering, no linear or abrupt motion except where intended.
2. micro_animation: nothing static for more than ~1 s (find every hold > 1 s: list time ranges and what, if anything, moves), camera life, ambient motion that does not distract.
3. transitions: match-cuts and story-driven transitions vs generic wipes/fades; continuity of eye position / object across cuts; cuts on the beat.
4. legibility_timing: every on-screen text/number readable for long enough (>= ~0.3 s per short word, ~0.7 s for a number plus its label; estimate reading time = words/3.3 per second + 0.4 s), nothing too small
   (min ~34 px caps at 1080p, ~44 px on Shorts), contrast, safe areas, no overlap between captions and graphics, caption timing equals speech. Measure each payoff or title on stills at 0.25 s steps: count only the
   seconds it is complete and sharp (not typing in, fading or covered), not its word times; under 1 s for a payoff is a P1 (MISTAKES M144, M156).
5. sync: visual events land on the narration word / the beat they illustrate (use word times in lyrics.json and the plate's take() keys); reveals not early or late; risers/impacts have a visual partner.
6. pacing_rhythm: variety of rhythm, no monotony, pattern interrupts at ~30 s and ~60 s (video) / every ~6-8 s (Short), a clear "wow" at 20-30%, payoff and loop (Short: last frame feeds the first).
7. technical_jank: pop-in/pop-out, jumps, flicker, aliasing/shimmer risk (thin lines, small text with motion blur), frame-time hot spots or visible loading, discontinuities between panes/beats, safe use of motion blur.
8. ux_clarity: can the viewer follow the explanation visually without the voice (does the picture teach the tool?), one idea at a time, cognitive load.
Deliver the list of "dead" stretches, the list of too-fast texts, and the ten most valuable motion upgrades with exact code locations and numbers (durations, easing names).
