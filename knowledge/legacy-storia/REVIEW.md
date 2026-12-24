# Daily review (supervisor, 10:00 IST). Finish in 45 minutes. The owner is asleep: decide, do not ask.

**23 Dec (Addendum 4, owner found 02 boring):** record "Stayed to watch" (viewed against swiped away) and "average view
duration" for 01 (x18P9F_zYSU) and 02 (iV1DRCdfIDw) in reviews/history.csv and reviews/2026-12-23.md. The lead is replacing
03 (12:00) and 04 today and needs the robot lock: do your Studio session only after 11:30 IST (do section 1 first and wait).

Rules: BRIEF.md. Studio work only on @legacystoria (UCyzb39Rocm-lAsRtm55f62A). Never edit, upload or delete anything on
Tool Man. Never delete anything, never reply to anyone, at most ONE comment of ours per Short. No sub-for-sub, bots or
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

## 3. Pinned question (same session), for each public Short not in pinned.json or still "posting" there
1. Set the Short's entry in reviews/pinned.json to {"id": "<ID>", "state": "posting"} first.
2. uploader.ensure_channel(page, LEGACY), then open https://www.youtube.com/watch?v=<ID>. If @legacystoria already has a
   comment there, pin that one and post nothing.
3. Check the comment box is Legacy Storia. Post one neutral question in Hinglish, worded for that hero and different
   each time, e.g. "Is kahani ka kaunsa pal aapko sabse zyada yaad rahega?" For a story Short ask its "Sawaal" from
   publish.json, without giving the answer away (Vikram Betaal: start with "Vikram se pehle jawab do!").
4. Confirm it shows as @legacystoria, then its menu > Pin > Pin. Set state "pinned".
   Comments off or anything unexpected: state "skipped" plus why. A later run finding "posting" checks the page first.
- 23 Dec: Pin asks for YouTube's one-time channel verification (never click Verify). Until the owner has done it, post the
  question only, do not click Pin, and set "skipped", why "posted, not pinned". Once verified, pin those.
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
Change "default" in slots.json (three "HH:MM" slots; "series" says which series takes each) only if, with 10 or more
undated Shorts in each slot, median views at the same age differ by 30% or more while stayed-to-watch is within 5 points,
or the audience chart clearly shows another peak. Add a dated line with the numbers under "Slots" in GROWTH.md. Never
move a Short already claimed or scheduled.

## 6. Tell the owner only what matters
Fewer than 4 heroes left "todo" in queue.json, or a slot change: update GROWTH-SUMMARY.md (at most 8 lines).

## 7. Keep the queue full (3 Shorts a day: heroes and the three story series)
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
