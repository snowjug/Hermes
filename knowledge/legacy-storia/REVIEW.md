# Daily review (supervisor, 10:00 IST). Finish in 45 minutes. The owner is asleep: decide, do not ask.

Rules: BRIEF.md. **No Studio at all (lead, 28 Dec: Google flagged an automated request from this browser):** never run
kit/studio_session.py or open studio.youtube.com; the numbers come from the official APIs (section 2). Never edit, upload
or delete anything on Tool Man. Never delete anything, never reply to anyone, post no comments (section 3 is stopped). No
sub-for-sub, bots or bought views. Never type a password or pass a verification or captcha: if one appears, write
factory/NEEDS-OWNER and stop. Do not edit RUNBOOK.md, queue.json, schedule.json or the kit.

## 1. Read first
- Once, after 23 Dec: if slots.json "days" has "wed", set "days" to {} (it only protected 23 Dec).
- Read ~/growth/DECISIONS.md first (growth engine: its hook, title and time rules win; never change GROWTH.md or
  RUNBOOK.md against them).
- Read GROWTH.md, LEARNINGS.md, STATS.md, schedule.json, reviews/history.csv and reviews/pinned.json (create the last
  two if missing). "Public" = has a url and its slot time has passed.

## 2. The numbers: official API data only (no browser)
The growth engine collects them; only read (never run its collectors).
- `~/growth/NOW.md` and `~/growth/data/metrics.db` (every 15 min): views, likes, comments per video (`video_stats`;
  `videos.channel='legacy'`; UTC), subscribers (`channel_stats`). For the 48 h and 7-day values take the reading nearest
  publish + 48 h and + 7 days.
- `~/growth/DEEP.md` and `~/growth/data/deep.db` (YouTube Analytics, written 09:00 and 21:00 IST, about 3 days behind):
  engaged views, average percentage viewed (`avp`) and duration (`avd`), subscribers, shares (table `video`), traffic
  sources (`source`: SHORTS = feed, YT_SEARCH = search, SUBSCRIBER = browse), search terms, and thumbnail impressions
  and CTR (`reach`, from about 30 Dec).
- Retention second by second beside the script (reads deep.db only): `~/growth/deep.py --show <video id>`.
- The API has no "Stayed to watch". Use feed engaged/views (DEEP.md's "~" figures) and viewers at 0:10 / 0:03; do not
  mix them with the older Studio readings.
- Which Shorts: public for under 8 days, plus a last reading at 28 days. "When your viewers are on YouTube" is Studio
  only: skip it.


## 4. Record and compare
- Append one row per Short per reading to reviews/history.csv:
  read_at,id,slot,weekday,hook,dated,age_h,views,engaged,stayed_pct,avg_viewed_pct,avg_view_s,likes,comments,shares,subs,feed_pct,search_pct,music,words_per_s,scenes,sfx,music_under_db,caption_px
  views, likes, comments: metrics.db at read_at. engaged, avg_viewed_pct, avg_view_s, shares, subs, feed_pct,
  search_pct: deep.db (as of its data-through date, so never divide them by the fresh views; blank until it covers the
  Short). Leave stayed_pct blank: deep.py reads it as Studio's "Stayed to watch".
  hook: from runs/<id>/STATUS.md ("music: ..." line: an Audio Library file name with "phonk" or "hard", or original;
  01 and 02 are original hardstyle); dated: the hero has air_date in queue.json.
  Style, from the build that was uploaded (work/<id>/, or its v<N>/ backup if an older version went live): check.json
  "style" gives words_per_s, scenes, sfx and music_under_db (= music_under_voice_db median); caption_px is the usual
  "size" in pages.json. Rows without views (not public yet) only hold style: leave them out of comparisons.
- Sweet spot: at the same age, set feed engaged/views and avg_viewed_pct against words_per_s, sfx and music_under_db
  across all Shorts, and report it in the day's review. Change style advice on this data, not on one comment; while these
  values move together, say that their effects cannot be told apart.
- Compare at the same age (48 h, 7 days): slot (12:00 against 19:00, leaving out dated or news-driven Shorts and 23 Dec),
  weekday, hook type, dated against undated, phonk against hardstyle. Judge the hook by 0:10 / 0:03 and feed
  engaged/views, the story (and the music) by average viewed, timing by views.
- Series and slots: factory/PLAN.md (rotating pairs at 18:00 and 22:00, slots.json). history.csv gets a
  last column "series" (heroes, betaal, birbal, tenali; add it to the header once). Stories run 60-110 s (one a week 90-170 s,
  "long: true" in its STATUS.md: compare its average viewed % and 0:10 / 0:03 with the others): compare them
  with heroes by 0:10 / 0:03 and average percentage viewed (not seconds), and the four series and three slots by
  views at the same age. Series and slot are tied, so say when their effects cannot be told apart. For stories, hook =
  "story", music = "original"; style numbers from work/<id>/check.json "style" as usual.
- Loop-chain test (study, 23 Dec): compare 0:10 / 0:03 of Shorts whose uploaded build has "loopcheck: PASS" in
  runs/<id>/STATUS.md with the earlier ones; HYPOTHESIS until 3 of each.
- Retention shapes (PLAYBOOK section 7): `python3 ~/audit/retention_shapes.py` (read only); note each new Legacy Short's
  shape and its fix in the review (a plunge at the end: cut the outro, CTA in the description).
- Write reviews/YYYY-MM-DD.md (under 30 lines) and update factory/LEARNINGS.md: "HYPOTHESIS (n=k): ..." until 3 or more
  Shorts agree, then "SUPPORTED (n=k): ...". Mark a disproved line, do not remove it. Builders read this file.

## 5. Slots
The times and the series rotation are the owner's plan (factory/PLAN.md, slots.json): do not change them. Note timing
evidence in the review and GROWTH.md; never move a Short already claimed or scheduled.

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
- Competitor searches use the official tool only, not scraping (owner, 1 Jan; 60 searches a day shared by all agents).
- Run it only when the last one is over 40 h old (a missing file means never):
  `[ -n "$(find ~/research/data/refresh.md -mmin -2400 2>/dev/null)" ] || { ~/audit/yt_search.py "विक्रम बेताल कहानी" --days 7 --length short --lang hi --max 15; ~/audit/yt_search.py "भारतीय सैनिक की कहानी" --days 7 --length short --lang hi --max 15; ~/audit/yt_search.py "free android app" --days 7 --region US --lang en --max 15; } > ~/research/data/refresh.md 2>&1`
- Look at any new winner's opening frame: `python3 ~/research/niche.py sheet <ID> ...` writes /tmp/nr/sheet.jpg
  (preview images only).
- Only if a winner adds or contradicts a pattern in ~/research/PLAYBOOK.md: add one dated HYPOTHESIS line there and in
  factory/LEARNINGS.md. A useful "tools:" winner: send hermes:agent one line with tmux send-keys (you cannot write its files).
  Never copy footage, scripts, titles or thumbnails.

## 9. Long Ramayan episodes (foreman, 26 Dec: sections 2 and 4 read only Shorts)
- From the same API data (2 minutes), read one long episode: the newest public youtu.be episode in ~/epics/STATUS.md
  that Analytics already covers.
- Read: impressions and CTR (blank until reach reports arrive), views, average view duration, average percentage viewed,
  viewers left at 0:30 and 1:00, where the curve falls fastest and what is said or on screen there
  (`~/growth/deep.py --show <video id>`), traffic sources (browse = SUBSCRIBER), top search terms.
- Append one row to reviews/long.csv (create it with this header):
  read_at,id,episode,version,age_h,impressions,ctr,views,avg_view_s,avg_viewed_pct,pct_30s,pct_60s,search_pct,browse_pct,top_term
- One HYPOTHESIS line in LEARNINGS.md ("Ramayan long-form"). If it says where viewers leave and the next episode is not
  rendered yet, send it to the builder: tmux send-keys -t epics "<one line with the numbers>" Enter.
  Under 100 views: record the row and draw no conclusion.
- Judge: Ep 2's viewers left at 0:30 against Ep 1's at about the same age.

## 10. Topic list (weekly; added by the research agent, 31 Dec; at most 5 minutes)
- ~/research/TOPICS.md (20 long-video topics, 30 Shorts, length/thumbnail/first-line rules) is the owner's topic list:
  take queue additions from it. The research session refreshes it on Fridays.
- Fallback only if that run was missed (nothing new for 8 days):
  `[ -n "$(find ~/research/data/topics-refresh.md -mtime -8 2>/dev/null)" ] || timeout 900 python3 ~/research/topics.py refresh`
  Official search only (15 of the shared 60 a day). New winners land in ~/research/data/topics-refresh.md.
