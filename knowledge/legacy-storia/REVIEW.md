# Daily review (supervisor, 10:00 IST). Finish in 45 minutes. The owner is asleep: decide, do not ask.

**23 Dec (Addendum 4, owner found 02 boring):** record "Stayed to watch" (viewed against swiped away) and "average view
duration" for 01 (x18P9F_zYSU) and 02 (iV1DRCdfIDw) in reviews/history.csv and reviews/2026-12-23.md. The lead is replacing
03 (12:00) and 04 today and needs the robot lock: do your Studio session only after 11:30 IST (do section 1 first and wait).

Rules: BRIEF.md. Studio work only on @legacystoria (UCyzb39Rocm-lAsRtm55f62A). Never edit, upload or delete anything on
Tool Man. Never delete anything, never reply to anyone, post no comments (section 3 is stopped). No sub-for-sub, bots or
bought views. Never type a password or pass a verification or captcha: if one appears, write factory/NEEDS-OWNER and stop.
Do not edit RUNBOOK.md, queue.json, schedule.json or the kit.

## 1. Before Studio
- Once, after 23 Dec: if slots.json "days" has "wed", set "days" to {} (it only protected 23 Dec).
- Read GROWTH.md, LEARNINGS.md, STATS.md, schedule.json, reviews/history.csv and reviews/pinned.json (create the last
  two if missing). "Public" = has a url and its slot time has passed.
- Fresh public views: python3 -c "import sys;sys.path.insert(0,'factory');import supervisor as s;print(s.views('<ID>'))"

## 2. One Studio session (keep it under 10 minutes; it holds the factory's robot lock)
- If work/studio/out/ready exists, another agent has a session: wait for it to go.
- Start (async): xvfb-run -a .venv/bin/python kit/studio_session.py --idle 240 --max 900
  It switches to Legacy Storia under the lock and switches back to Tool Man when it ends.
- After work/studio/out/ready appears, write commands as work/studio/cmd/001.py, 002.py ... They get page, uploader,
  shot, texts, check, LEGACY. Output: work/studio/out/001.txt and .png. Example:
      page.goto("https://studio.youtube.com/video/<ID>/analytics/tab-overview/period-default")
      uploader.check_page_channel(page, LEGACY); page.wait_for_timeout(8000)
      shot("<ID>-overview", full=True); print(texts("body", 6000))
  Repeat with tab-reach_viewers and tab-interest_viewers. Look at the screenshots.
- Which Shorts: public for under 8 days, plus a last reading at 28 days.
- Read: views, engaged views, "Stayed to watch" (viewed against swiped away), average percentage viewed, average view
  duration, traffic sources (Shorts feed, search, other), likes, comments, shares, subscribers gained.
- Also open https://studio.youtube.com/channel/UCyzb39Rocm-lAsRtm55f62A/analytics/tab-build_audience/period-default:
  if "When your viewers are on YouTube" has data, save it. It is our own best timing evidence.

- Finish: write work/studio/cmd/quit.py (any content). Check work/studio/studio.log ends with
  "active channel confirmed: @tooladay" and "robot lock released".

## 4. Record and compare
- Append one row per Short per reading to reviews/history.csv:
  read_at,id,slot,weekday,hook,dated,age_h,views,engaged,stayed_pct,avg_viewed_pct,avg_view_s,likes,comments,shares,subs,feed_pct,search_pct,music,words_per_s,scenes,sfx,music_under_db,caption_px
  hook: from runs/<id>/STATUS.md ("music: ..." line: an Audio Library file name with "phonk" or "hard", or original;
  01 and 02 are original hardstyle); dated: the hero has air_date in queue.json.
  Style, from the build that was uploaded (work/<id>/, or its v<N>/ backup if an older version went live): check.json
  "style" gives words_per_s, scenes, sfx and music_under_db (= music_under_voice_db median); caption_px is the usual
  "size" in pages.json. Rows without views (not public yet) only hold style: leave them out of comparisons.
- Sweet spot: at the same age, set stayed_pct and avg_viewed_pct against words_per_s, sfx and music_under_db across
  all Shorts, and report it in the day's review. Change style advice on this data, not on one comment; while these
  values move together, say that their effects cannot be told apart.
- Compare at the same age (48 h, 7 days): slot (12:00 against 19:00, leaving out dated or news-driven Shorts and 23 Dec),
  weekday, hook type, dated against undated, phonk against hardstyle. Judge the hook by stayed-to-watch, the story (and
  the music) by average viewed, timing by views.
- Series (owner, 23 Dec): heroes 12:00, Akbar Birbal or Tenali Rama 18:00, Vikram Betaal 21:00. history.csv gets a
  last column "series" (heroes, betaal, birbal, tenali; add it to the header once). Stories run 60-110 s: compare them
  with heroes by stayed-to-watch and average percentage viewed (not seconds), and the four series and three slots by
  views at the same age. Series and slot are tied, so say when their effects cannot be told apart. For stories, hook =
  "story", music = "original"; style numbers from work/<id>/check.json "style" as usual.
- Loop-chain test (study, 23 Dec): compare stayed-to-watch of Shorts whose uploaded build has "loopcheck: PASS" in
  runs/<id>/STATUS.md with the earlier ones; HYPOTHESIS until 3 of each.
- Write reviews/YYYY-MM-DD.md (under 30 lines) and update factory/LEARNINGS.md: "HYPOTHESIS (n=k): ..." until 3 or more
  Shorts agree, then "SUPPORTED (n=k): ...". Mark a disproved line, do not remove it. Builders read this file.

## 5. Slot changes (only on evidence)
**Off since 26 Dec: the owner set one Short a day at 18:00 IST. Do not change slots.json.**
Change "default" in slots.json (three "HH:MM" slots; "series" says which series takes each) only if, with 10 or more
undated Shorts in each slot, median views at the same age differ by 30% or more while stayed-to-watch is within 5 points,
or the audience chart clearly shows another peak. Add a dated line with the numbers under "Slots" in GROWTH.md. Never
move a Short already claimed or scheduled.

## 6. Tell the owner only what matters
Fewer than 4 heroes left "todo" in queue.json, or a slot change: update GROWTH-SUMMARY.md (at most 8 lines).

## 7. Keep the queue full (one Short a day, shared by heroes and the three story series; add at the end only)
Every ready story series (factory/READY-<series> exists) needs at least 5 stories "todo" in queue.json. Top up with the
next id, naming a tale from the sources in factory/SERIES-<series>.md: python3 factory/supervisor.py add-story birbal
birbal-13 "Akbar Birbal: ..." (betaal, birbal or tenali).
If fewer than 10 undated heroes are "todo", add 10 more with documented gallantry (Maha Vir Chakra, Ashoka Chakra and other
official awards), preferring upcoming anniversaries and high search interest; the builder verifies the facts:
python3 factory/supervisor.py add-hero 27-mohammad-usman "Brigadier Mohammad Usman" "Maha Vir Chakra" "Naushera 1948"
(ids continue from the highest number in queue.json), then set-air-date where a date applies.

## 8. Niche refresh (every second day; added by the niche research agent, 24 Dec; at most 5 minutes, no Studio)
- Run it only when the last one is over 40 h old (a missing file means never):
  `[ -n "$(find ~/research/data/refresh.md -mmin -2400 2>/dev/null)" ] || timeout 600 python3 ~/research/niche.py refresh`
  It reads public listings only, writes ~/research/data/refresh.md (new winners, Legacy and tool niches) and stops by
  itself if YouTube asks for a sign-in: never work around that.
- Look at any new winner's opening frame: `python3 ~/research/niche.py sheet <ID> ...` writes /tmp/nr/sheet.jpg.
- Only if a winner adds or contradicts a pattern in ~/research/PLAYBOOK.md: add one dated HYPOTHESIS line there and in
  factory/LEARNINGS.md. A useful "tools:" winner: send hermes:agent one line with tmux send-keys (you cannot write its files).
  Never copy footage, scripts, titles or thumbnails.

## 9. Long Ramayan episodes (foreman, 26 Dec: sections 2 and 4 read only Shorts)
- In the same Studio session (read only, 2 minutes), read one long episode: on 27 Dec exuISt3g8W8 (Ep 1 v2), before v3
  replaces it at 19:00; after that the newest public youtu.be episode in ~/epics/STATUS.md that is 12 h to 7 days old.
- Read: impressions, CTR, views, average view duration, average percentage viewed, viewers left at 0:30 and 1:00, where
  the curve falls fastest and what is on screen there, traffic sources, top search terms.
- Append one row to reviews/long.csv (create it with this header):
  read_at,id,episode,version,age_h,impressions,ctr,views,avg_view_s,avg_viewed_pct,pct_30s,pct_60s,search_pct,browse_pct,top_term
- One HYPOTHESIS line in LEARNINGS.md ("Ramayan long-form"). If it says where viewers leave and the next episode is not
  rendered yet, send it to the builder: tmux send-keys -t epics "<one line with the numbers>" Enter.
  Under 100 views: record the row and draw no conclusion.
- Judge: Ep 2's viewers left at 0:30 against Ep 1's at about the same age.

## 10. 28 Dec only (foreman): why did betaal-05 get no reach? Same Studio session, before quit.py
- Public count: 26 views at 9 h (~/foreman/reach.csv). For scale: birbal-03 had 1,300 at 6 h, and the earlier 21:00
  Betaal Shorts 1,400-1,700 when first counted at 2-4 days. It replaced an earlier upload of 05 on 26 Dec (voice), as
  Ekka and birbal-03 did, and those two did normally. It is public on oEmbed; only Studio can say if it is limited.
- Look (read only): the Restrictions and Visibility columns of the Shorts list, and
  https://studio.youtube.com/video/aRI5NVAgTRA/analytics/tab-reach_viewers ("Shown in feed", traffic sources).
- Put what you saw in today's review in two lines. A new warning, strike or restriction: add it under its own heading in
  ~/foreman/NEEDS-OWNER.md and change nothing else (no appeal, no edit, no re-upload).
