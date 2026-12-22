# factory: the Tool Man daily factory (source snapshot)

A snapshot of the SOURCE of the daily factory (2 videos + 2 Shorts a day on @tooladay), taken from `~/hermes-run/{bin,daily}` on the production VM by `bin/factory_snapshot.py`.
It lives there, not here, because cron, the builders' deny rules and every path in the RUNBOOK use those locations; this copy only gives it a history on the local branch `daily` (never pushed).

- `bin/`    the supervisor (`daily_supervisor.py`, run by cron every 10 minutes), the topic / priority / trend / slot / bump tools, the render queue `rq`, the gates (`final_gate.sh`, `gate_report.py`, `lint_publish.py`, `lint_format.py`, `short_craft.py`), the uploader, `gitlock`, `start-pair.sh` ...
- `daily/`  the owner's documents (README, DAILY-SPEC, the addenda), the builders' RUNBOOK and the test suite (`daily/tests`, run with `python3 -m unittest discover -s ~/hermes-run/daily/tests`).
- `critics/` the rubrics of the independent critics (`~/hermes-run/batch/critics/*.md`).

Not here: state (topic registry, runs, status pages, caches, logs). To refresh this copy after changing the live files: `python3 ~/hermes-run/bin/factory_snapshot.py --commit`.
