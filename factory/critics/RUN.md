# How to run a critic round (templates). Used by the main agent AND by builders that have a `task` tool.

A round for ONE piece = up to 6 independent sub-agents (fresh context, they did not build the piece), launched in the background (timeout 0), each writing
/home/tgdev/hermes-run/batch/<tool>/reviews/r<N>-<piece>-<role>.md  (piece = video | short). Roles and their rubric files are in /home/tgdev/hermes-run/batch/critics/:
art_director, motion_ux, script_hook, sound_engineer, fact_checker, click_through (+ COMMON.md that every critic must read first).
Gate: `python3 ~/hermes-run/bin/gate.py <tool> <N>` prints the table; SHIP only when every dimension >= 8 and no open P1/P2.

## Round 1 (animatic stills, BEFORE the final render): roles art_director, motion_ux, script_hook, fact_checker (+ click_through when title/thumbnail exist)
1. Make the sheets (CPU slots are shared: this takes 8-20 minutes, run it in the background with `~/hermes-run/bin/tw <window> ...` and poll):
   `~/hermes-run/venv-media/bin/python ~/hermes-run/bin/critic_sheets.py <episode-folder> ~/hermes-run/batch/<tool>/reviews/r<N>/<video|short> --samples 2`
   (samples 2 is enough for review; add `--groups hook,cuts,overview,end,detail` to limit; for a cheap pass use `--groups hook,overview,detail`.)
2. Launch the critics (task tool, agent_type general-purpose, timeout 0). Prompt skeleton (fill the <>):
   "You are an independent <ROLE> critic (round <N>) for the <TOOL> <VIDEO|SHORT> of the Tool Man (@tooladay) YouTube channel. You did not build it. The owner demands OUTSTANDING work and there is a hard
    deadline: be fast, concrete, prioritised (ranked fix list within ~25 minutes). FIRST read completely and follow /home/tgdev/hermes-run/batch/critics/COMMON.md and /home/tgdev/hermes-run/batch/critics/<role>.md.
    The piece: /home/tgdev/hermes-run/Hermes/Motion_as_kit/episodes/<episode> (<format>, <seconds> s; one-line description of the look and the beats). Sheets: <path of r<N> sheet folder> (read index.md).
    Tool facts: /home/tgdev/hermes-run/batch/<tool>/FACTS.md (+ README/docs copies and UI references in that folder). Benchmarks of the channel's best: /home/tgdev/hermes-run/batch/benchmark/<episode>/bench.jpg.
    Write your review to /home/tgdev/hermes-run/batch/<tool>/reviews/r<N>-<piece>-<role>.md (JSON header first, per COMMON.md). The producer will cut SCOPE under deadline pressure: in top_fixes mark each fix with a cost
    (S <= 20 min, M <= 1 h, L > 1 h) and value (H/M/L), ordered by value per cost; separate MUST-fix-before-render from can-wait-for-a-partial-re-render. Final answer <= 250 words."
3. When the reviews are in: `python3 ~/hermes-run/bin/gate.py <tool> <N>`; fix every P1 and every cheap/high-value P2; record what you chose NOT to fix and why in batch/<tool>/PROGRESS.md.

## Round 2 (final render): roles art_director, motion_ux (on contact sheets of the RENDERED picture), sound_engineer (on the final mix), click_through, fact_checker (final text + metadata)
Contact sheets of the rendered mp4 (cheap, no browser): `ffmpeg -i out/final.mp4 -vf "fps=1,scale=480:-1,tile=6x5" ...` or use `critic_sheets.py` only if a plate changed.
Re-render only affected parts: `rq add <episode> --adopt --redo "<seconds ranges>"` (see bin/rq). P3s never block.
