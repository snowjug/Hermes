#!/usr/bin/env bash
# Starts the autonomous Hermes video producer in this terminal (run it inside tmux session `hermes`, window `agent`).
# Same shape as the owner's Tailgate agent: autopilot, Claude Sonnet 5.6, max reasoning effort, 1M context.
cd "$HOME/hermes-run/Hermes" || exit 1
mkdir -p "$HOME/hermes-run/copilot-logs"
export PATH="$HOME/.local/bin:$PATH"
BRIEF="$HOME/hermes-run/BRIEF.md"
PROMPT="You are the autonomous producer for the Tool Man (@tooladay) channel on this VM. Read $BRIEF first: it holds the hard rules (the owner's Tailgate project shares this machine: never touch it), what is already done, the pipeline, the beat plan and the definition of done. Then read the repo README files it lists, run git status, check ~/hermes-run/PROGRESS.md if it exists and continue from whatever is on disk. Make the Fast Anything Short, queue it in ytauto behind the sign-in gate, install the cron tick, and write ~/hermes-run/HANDOFF.md. Do not stop to ask questions: if something is blocked, record it in PROGRESS.md and continue with the best fallback. Never type any password and never complete any Google verification."
exec copilot --autopilot --yolo --no-ask-user \
  --model "${AGENT_MODEL:-claude-sonnet-5.6}" \
  --reasoning-effort "${AGENT_EFFORT:-max}" \
  --context "${AGENT_CONTEXT:-long_context}" \
  --max-autopilot-continues "${MAX_CONTINUES:-200}" \
  --log-dir "$HOME/hermes-run/copilot-logs" \
  --deny-tool='shell(pkill:*)' --deny-tool='shell(killall:*)' \
  --deny-tool='shell(tmux kill-server:*)' --deny-tool='shell(tmux kill-session:*)' \
  --deny-tool='shell(reboot:*)' --deny-tool='shell(shutdown:*)' --deny-tool='shell(sudo reboot:*)' --deny-tool='shell(sudo shutdown:*)' \
  --deny-tool='shell(systemctl:*)' --deny-tool='shell(sudo systemctl:*)' \
  --deny-tool='write(~/Tailgate/**)' --deny-tool='write(~/Tailgate-bench-v2/**)' --deny-tool='write(~/.tailgate/**)' \
  --deny-tool='read(~/.tailgate/**)' --deny-tool='write(~/.ssh/**)' --deny-tool='read(~/.ssh/**)' \
  -i "$PROMPT"

