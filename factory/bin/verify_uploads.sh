#!/bin/bash
# Run `ytauto verify` the way cron does: inside the project, under Xvfb, at low priority.
# Extra arguments go to ytauto: --dry-run (only look), --job <id>, --all.
# It takes the tick's lock, so it waits its turn quietly (exit 0) while a tick or an upload is running.
cd "$HOME/hermes-run/Hermes/yt-automation" || exit 2
exec env PATH="$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin" nice -n 10 /usr/bin/xvfb-run -a .venv/bin/ytauto verify "$@"
