#!/bin/bash
# Starts one foreman shift in tmux session "foreman" (cron: every 6 h and at reboot). Stop: touch ~/foreman/PAUSE
cd "$HOME/foreman" || exit 1
[ -f PAUSE ] && exit 0
tmux has-session -t foreman 2>/dev/null && exit 0
crontab -l > crontab.current 2>/dev/null
tmux new-session -d -s foreman -c "$HOME/foreman" "bash $HOME/foreman/shift.sh"
