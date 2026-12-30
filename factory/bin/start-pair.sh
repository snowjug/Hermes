#!/usr/bin/env bash
# start-pair.sh RUNID: launches ONE daily pair builder in the CURRENT terminal (the supervisor runs it in the tmux window `pair-RUNID` of session `hermes`).
# Same flags and deny rules as start-agent2.sh (autopilot, claude-sonnet-5.6, max reasoning effort, 1M context) plus: a practically unlimited autopilot
# budget, the daily-factory deny rules (builders commit only through ~/hermes-run/bin/gitlock, never touch cron, the supervisor or the owner's projects).
# Env: PAIR_ATTEMPT (set by the supervisor), AGENT_MODEL / AGENT_EFFORT / AGENT_CONTEXT / MAX_CONTINUES to override.
RUNID="${1:?usage: start-pair.sh RUNID}"
cd "$HOME/hermes-run/Hermes" || exit 1
mkdir -p "$HOME/hermes-run/copilot-logs" "$HOME/hermes-run/daily/runs/$RUNID"
export PATH="$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin:$PATH"
export PAIR_RUNID="$RUNID" PAIR_ATTEMPT="${PAIR_ATTEMPT:-1}" PAIR_LANE="${PAIR_LANE:-}" PAIR_PRIORITY_ENTRY="${PAIR_PRIORITY_ENTRY:-}" PAIR_BRIEF="${PAIR_BRIEF:-}"
echo "- $(date -u +%Y-%m-%dT%H:%M:%S+00:00) launcher: starting copilot for $RUNID, attempt $PAIR_ATTEMPT${PAIR_LANE:+, lane $PAIR_LANE $PAIR_PRIORITY_ENTRY}" >> "$HOME/hermes-run/daily/runs/$RUNID/SUPERVISOR.log"
PROMPT="You are pair builder $RUNID for the Tool Man channel (attempt $PAIR_ATTEMPT). Read ~/hermes-run/daily/DAILY-SPEC.md and ~/hermes-run/daily/RUNBOOK.md and follow the runbook. Your run folder is ~/hermes-run/daily/runs/$RUNID. Continue from whatever is on disk. Never ask questions."
# What follows is appended AFTER the sentence above on purpose: the supervisor finds builders by "You are pair builder <RUNID> for the Tool Man" (MISTAKES M10: never change the strings a monitor matches on).
PROMPT="$PROMPT Before the topic, title and thumbnail stages read ~/hermes-run/daily/PLAYBOOK.md (rules with evidence; deviating from a SUPPORTED rule needs a one-line reason in LOG.md), and at the end of your run record every mistake you made or met with ~/hermes-run/bin/mistakes.py (RUNBOOK section 12)."
if [ "$PAIR_LANE" = "short" ]; then
  PROMPT="$PROMPT LANE: short. Build ONE Short of its own and NO video, under ~/hermes-run/daily/NEW-FORMAT.md (the owner's order of 29 Dec, wins over everything else): RUNBOOK section 20 lists what differs."
fi
if [ -n "$PAIR_BRIEF" ]; then
  PROMPT="$PROMPT LANE: long, a REWORK run. Read ~/hermes-run/$PAIR_BRIEF first and do exactly that; it wins over the lane text, DAILY-SPEC, the runbook and NEW-FORMAT where they differ."
elif [ "$PAIR_LANE" = "long" ]; then
  PROMPT="$PROMPT LANE: long. NEW FORMAT (~/hermes-run/daily/NEW-FORMAT.md, the owner's order of 29 Dec, wins over everything else): build ONE 8.5-11 minute video for people who are not developers and ONE Short cut from it, following RUNBOOK section 21. Quality over volume."
fi
if [ "$PAIR_LANE" = "breaking" ]; then
  PROMPT="$PROMPT LANE: breaking. Your topic is priority entry $PAIR_PRIORITY_ENTRY in ~/hermes-run/daily/PRIORITY-TOPICS.md: read it and ~/hermes-run/daily/DAILY-ADDENDUM-trend-formats.md (sections 5-7), claim it, build it. RUNBOOK section 15 lists what differs for the breaking lane."
fi
exec copilot --autopilot --yolo --no-ask-user \
  --model "${AGENT_MODEL:-claude-sonnet-5.6}" \
  --reasoning-effort "${AGENT_EFFORT:-max}" \
  --context "${AGENT_CONTEXT:-long_context}" \
  --max-autopilot-continues "${MAX_CONTINUES:-1000000}" \
  --log-dir "$HOME/hermes-run/copilot-logs" \
  --deny-tool='shell(pkill:*)' --deny-tool='shell(killall:*)' \
  --deny-tool='shell(tmux kill-server:*)' --deny-tool='shell(tmux kill-session:*)' \
  --deny-tool='shell(reboot:*)' --deny-tool='shell(shutdown:*)' --deny-tool='shell(sudo reboot:*)' --deny-tool='shell(sudo shutdown:*)' \
  --deny-tool='shell(systemctl:*)' --deny-tool='shell(sudo systemctl:*)' \
  --deny-tool='shell(git push)' --deny-tool='shell(git push:*)' --deny-tool='shell(crontab:*)' \
  --deny-tool='shell(git add:*)' --deny-tool='shell(git commit:*)' --deny-tool='shell(git checkout:*)' --deny-tool='shell(git switch:*)' \
  --deny-tool='shell(git reset:*)' --deny-tool='shell(git clean:*)' --deny-tool='shell(git stash:*)' --deny-tool='shell(git rebase:*)' \
  --deny-tool='shell(git merge:*)' --deny-tool='shell(git restore:*)' --deny-tool='shell(git rm:*)' --deny-tool='shell(git remote:*)' \
  --deny-tool='shell(git config:*)' --deny-tool='shell(git cherry-pick:*)' --deny-tool='shell(git am:*)' --deny-tool='shell(git apply:*)' \
  --deny-tool='write(~/Tailgate/**)' --deny-tool='write(~/Tailgate-bench-v2/**)' --deny-tool='write(~/.tailgate/**)' --deny-tool='read(~/.tailgate/**)' \
  --deny-tool='write(~/Beekeeper/**)' --deny-tool='write(~/beekeeper-run/**)' --deny-tool='read(~/beekeeper-run/**)' \
  --deny-tool='write(~/.ssh/**)' --deny-tool='read(~/.ssh/**)' \
  --deny-tool='write(~/hermes-run/bin/daily_supervisor.py)' --deny-tool='write(~/hermes-run/bin/start-pair.sh)' --deny-tool='write(~/hermes-run/bin/gitlock)' \
  --deny-tool='write(~/hermes-run/daily/DAILY-SPEC.md)' --deny-tool='write(~/hermes-run/daily/DAILY-ADDENDUM-trend-formats.md)' --deny-tool='write(~/hermes-run/daily/PAUSE)' --deny-tool='write(~/hermes-run/daily/STOP)' \
  --deny-tool='write(~/hermes-run/daily/NO-BUMP)' --deny-tool='write(~/hermes-run/daily/NO-TREND-AUTO)' --deny-tool='write(~/hermes-run/daily/PRIORITY-TOPICS.md)' --deny-tool='write(~/hermes-run/bin/priority.py)' \
  --deny-tool='write(~/hermes-run/bin/bump_slot.py)' --deny-tool='write(~/hermes-run/bin/lint_format.py)' --deny-tool='write(~/hermes-run/bin/short_craft.py)' --deny-tool='write(~/hermes-run/bin/final_gate.sh)' --deny-tool='write(~/hermes-run/bin/gate_report.py)' \
  --deny-tool='write(~/hermes-run/Hermes/yt-automation/state.db)' --deny-tool='write(~/hermes-run/Hermes/yt-automation/browser-profile/**)' \
  --deny-tool='read(~/.copilot/config.json)' --deny-tool='read(~/.config/gh/**)' \
  --deny-tool='read(~/hermes-run/secrets/**)' --deny-tool='shell(cat ~/hermes-run/secrets/*)' --deny-tool='write(~/hermes-run/secrets/**)' \
  --deny-tool='write(~/hermes-run/bin/vidiq.py)' --deny-tool='write(~/hermes-run/bin/vidiq_digest.py)' --deny-tool='write(~/hermes-run/daily/vidiq/**)' \
  --deny-tool='write(~/hermes-run/daily/DAILY-ADDENDUM-learning.md)' --deny-tool='write(~/hermes-run/daily/PLAYBOOK.md)' --deny-tool='write(~/hermes-run/daily/MISTAKES.md)' \
  --deny-tool='write(~/hermes-run/daily/ANALYTICS.md)' --deny-tool='write(~/hermes-run/daily/WEEKLY.md)' --deny-tool='write(~/hermes-run/daily/retros/**)' \
  --deny-tool='write(~/hermes-run/daily/NO-ANALYTICS)' --deny-tool='write(~/hermes-run/daily/NO-CHORES)' \
  --deny-tool='write(~/hermes-run/bin/lint_publish.py)' --deny-tool='write(~/hermes-run/bin/mistakes.py)' --deny-tool='write(~/hermes-run/bin/retro.py)' \
  --deny-tool='write(~/hermes-run/bin/stats_digest.py)' --deny-tool='write(~/hermes-run/bin/studio_stats.py)' --deny-tool='write(~/hermes-run/bin/studio_chores.py)' \
  --deny-tool='write(~/hermes-run/daily/SOUND-READY)' --deny-tool='write(~/hermes-run/daily/SOUND-REMIX.md)' --deny-tool='write(~/hermes-run/daily/DAILY-ADDENDUM-sound.md)' \
  --deny-tool='write(~/hermes-run/daily/replace.json)' --deny-tool='write(~/hermes-run/daily/retire.json)' --deny-tool='write(~/hermes-run/daily/NO-REPLACE)' \
  --deny-tool='write(~/hermes-run/bin/upload_piece.py)' --deny-tool='write(~/hermes-run/bin/studio_retire.py)' --deny-tool='write(~/hermes-run/bin/sound_replace.py)' \
  --deny-tool='write(~/hermes-run/bin/ytid.py)' --deny-tool='write(~/hermes-run/bin/bed_compare.py)' --deny-tool='write(~/hermes-run/bin/studio_schedule.py)' --deny-tool='write(~/hermes-run/bin/studio_read.py)' --deny-tool='write(~/hermes-run/bin/rq)' \
  --deny-tool='shell(python3 ~/hermes-run/bin/studio_retire.py:*)' --deny-tool='shell(~/hermes-run/bin/studio_retire.py:*)' --deny-tool='shell(python3 ~/hermes-run/bin/sound_replace.py:*)' --deny-tool='shell(~/hermes-run/bin/sound_replace.py:*)' \
  --deny-tool='write(~/hermes-run/Hermes/Motion_as_kit/analysis/sfx_sparse.py)' --deny-tool='write(~/hermes-run/Hermes/Motion_as_kit/analysis/sfx_mix.py)' --deny-tool='write(~/hermes-run/Hermes/Motion_as_kit/analysis/qa_audio.py)' \
  --deny-tool='write(~/hermes-run/Hermes/Motion_as_kit/analysis/cues_lib.py)' --deny-tool='write(~/hermes-run/Hermes/Motion_as_kit/analysis/sfx_catalog.json)' \
  --deny-tool='write(~/hermes-run/Hermes/Motion_as_kit/analysis/music_policy.py)' \
  -i "$PROMPT"
