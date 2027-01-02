# Questions the growth agent researched on its own (newest first)
Public on GitHub: no audience age, gender or country figures and no quoted chat messages. Write what follows from them;
keep the numbers in data/.

## 2 Jan: why do some Legacy Shorts never get shown? (growth engine)
**Evidence:** Chaandni (27 Dec), the 31 Dec teaser and horror-01 are under 50 views. Their settings, length, tags and
upload lead time match healthy ones, and YouTube's topic labels show no consistent difference. Chaandni did get a small
feed test (37 feed views, 70 % watched on) and was then not widened.
**Decision:** nothing in the upload to fix; judge formats by medians, and change a weak title once after 48 h. Check the
teaser's and horror-01's traffic sources when Analytics covers them (about 4 Jan).

## 1 Jan: should the dilemma Shorts go out at 17:00-19:30 instead of at night? (growth engine, on a storylab hint)
**Evidence:** within 23 channels that broke out today (641 recent Shorts, official API), 25 % of uploads were at
17:00-19:30 IST; those reached a median 0.90x their channel's median views against 1.00x for the rest, and had 23 % of
the 5x hits. The evening cluster among breakouts matches how often these channels upload then.
**Decision:** keep the night slot the test names; no change.

## 1 Jan: which stories are exploding right now? (research agent, official search, last 30 days)
**Evidence:** a Short on Brahma creating Death, who weeps, 8.25M in 3 days (329x its channel's subscribers); Arjuna's
chariot burning after the war 3.5M (418x); a horror "two mothers at the door" Short 2.6M. Both Mahabharata stories check
out in Ganguli's translation (Drona Parva; Shalya Parva).
**Decision:** they lead the Katha Shorts in research/TOPICS.md (series starts 5 Jan); told the legacy lead. A hint only:
other channels' views.

## 1 Jan: why did "Remove Ads From Google TV" (Free My TV) get no clicks? (growth engine)
**Evidence:** its first reach day shows 229 impressions, mostly suggested, and no clicks; its Short did far better on the
feed. Official search (~/audit/yt_search.py): the big videos on removing TV ads show a real TV, a face or a remote with
two or three large words, or promise a change ("This Free App Singlehandedly Fixes Modern TV", 2.3M; "Modding my TV Home
Screen to be AD FREE"), and AI-fixes-my-TV videos have surged since October. Ours: a generic how-to title over a graphic
of small app icons, no TV.
**Decision:** tonight (48 h public) change both, once: "Get Rid of Google TV Home Screen Ads (Free, No Root)" with the
factory's before/after alternative thumbnail (labelled an illustration). Judge 15 Jan: clicks per impression (now 0 of 229).

## 1 Jan: do custom thumbnails help Tool Man's Shorts? (Tool Man factory)
**Evidence:** search is a large part of our Shorts' views (above). Since 3 Nov 2026 the Data API's thumbnails.set applies to
Shorts: shown in search, on the channel page and in shared links, not in the Shorts feed
([revision history](https://developers.google.com/youtube/v3/revision_history)).
**Decision (applied 1 Jan):** the 6 scheduled Shorts got a headline of at most 3 words that adds to the title (critic-picked;
bin/short_thumb.py); new Shorts get one at upload. Judge 12 Jan: search views of these 6 at 7 days against the 6 before.

## 1 Jan: 18:30 or 16:00 for Tool Man's extra Short, and when should dated pieces air? (growth engine)
**18:30 against 16:00:**
- Tool Man's Shorts viewers are spread over the US, India and Europe (shares are in Studio; feed 62 %, search 30 %). Weighing that mix by a
  typical daily activity curve (an assumption): 70 % of it is active in the first 3 hours at 18:30 against 60 % at 16:00,
  73 % against 66 % over 6 hours, level over 12.
- Our Shorts: 16:00 did no worse than 22:00 (median first two days 527 against 362; won 5 of 9 same-day pairs), so
  content matters far more. [YouTube](https://support.google.com/youtube/answer/141805): publish time is not known to
  affect long-term performance; it can help early views.
**Decision (applied 1 Jan):** 18:30 from 2 Jan, as the owner suggested (a small gain at most, nothing against it). Judge
24 Jan.

**Dated pieces** ([Wikipedia daily views](https://pageviews.wmcloud.org/), Jan 2026 against a December median): Army Day
42x on 14 Jan, 238x on the 15th; Netaji 6x on 22 Jan, 20x on the 23rd; "Param Vir Chakra" 4x on 25 Jan, 7x on the 26th,
4x on the 27th; Somnath Sharma 3x, 4x, 2x. An 18:00 post on the day itself misses most of it.
**Decision (applied 1 Jan):** air the evening before at 18:00: Cariappa 14 Jan, Netaji 22 Jan; for Republic Day the medal piece 25 Jan
and Somnath 26 Jan (swapped). Title ideas: "Azaadi ke baad bhi fauj ka chief angrez kyun tha? | Army Day" (Cariappa
took over from the British chief on 15 Jan 1949, [PIB](https://www.pib.gov.in/PressReleasePage.aspx?PRID=1790154));
"Toote haath se Somnath Sharma ne dushman ko kaise roka?".

## 1 Jan: what should the next Tool Man pieces be about? (Tool Man factory)
**Evidence:** 5 years of US Google Trends: habit-tracker (1.7x), budget and workout-app searches peak 25 Dec to 7 Jan
([analysis](https://shotmatic.app/blog/best-time-to-launch-an-app)), fading by about 20 Jan; autocomplete now shows
"free budget apps for iphone", "free habit tracker app", "free workout apps no subscription", "free resume builder".
**Decision:** RUNBOOK 20/21: until 18 Jan builders prefer a New Year angle (next free: 5 Jan 16:00, 6-7 Jan, 8 Jan long).
Judge 25 Jan: views of those pieces against the median.

## 1 Jan: do our uploads tell YouTube their language and category? (Tool Man factory)
**Evidence:** all 91 Tool Man videos were in category 22 (People & Blogs) and 81 had no audio language; API uploads
since 28 Dec set no language at all. YouTube Help (automatic dubbing): dubs are made from the video's language and a wrong
one mistranslates them ([help](https://support.google.com/youtube/answer/15569972)); part of the audience watches from outside English-speaking countries.
**Decision:** uploads now send category 28 (Science & Technology) and language en (per-channel config, Legacy unchanged);
the 8 scheduled videos and the 52 public ones with 100+ views updated and read back (1 Jan, about 13:45 IST; old values in
daily/category-language-before-1jan.json). Judge 15 Jan: do public videos carry auto-dubbed tracks?

## 1 Jan: what changed after the stalls, and which dates are coming? (Legacy lead)
**Done:** retitled mythology Short 1, the Ep 2 teaser and Ep 2 to Hinglish hooks (26, 2 and 2 views then); the Legacy
title rule is now Hinglish-led (RUNBOOK, series guides). Judge 8 Jan (views +7 days). Dated pieces pinned, eves at
18:00 per growth: Bana Singh 6 Jan (his birthday), Mohit Sharma 13, Army Day eve 14 (Cariappa), Bhishma on Makar
Sankranti 15, Netaji's escape 22, PVC vajra 25 and Somnath Sharma on Republic Day 26. The voice queue had a many-hour
Ep 5 run ahead of tomorrow's Ep 3: voice2 moved behind it. Factory builds take 3-5 h, so one builder keeps up with two
Shorts a day.

## 1 Jan: did upload settings stall the Ramayan and mythology videos? (research agent)
**Evidence** (videos.list on our own Legacy uploads since 24 Dec): stalled and healthy ones have the same size
(1080x1920 Shorts, 1920x1080 long), language hi, category 27, no warnings, no region block. Differences left: English-led
titles (A5); Ramayan descriptions also open in English and the teaser's opens with the episode link; a Hinglish-titled
Betaal Short (27 Dec, 40 views) stalled too, so title is not the whole story.
**Decision:** settings are not the cause. SERIES-betaal, -tenali and -katha still allow English titles: told the legacy
lead. Descriptions stay English-first (owner's 25 Dec readability feedback); if A5 fails on 8 Jan, try one Hinglish first
line with the English right after. My own 25 Dec plan advised English-first titles: corrected in research/AUDIENCE.md.

## 1 Jan: when is each audience online? (answered by the lead)
**Evidence (28 days to 29 Dec):**
- Legacy: a phone-first audience in one time zone (a Hindi channel). Older videos get 82 % of views 18:00-06:00 IST (4 days of counters).
- Tool Man: spread over several countries, on phones and computers alike. Views arrive all day,
  a bit more 00:00-05:00 IST (US daytime).
- Public studies: Indian Shorts viewers peak 18:00-22:00; globally Shorts do best in the viewer's evening (18:00-21:00)
  and long videos when published a few hours before it ([SocialPilot](https://www.socialpilot.co/insights/best-time-to-post-on-youtube),
  [Postbase/Buffer](https://www.postbase.so/blog/best-time-to-post-on-youtube),
  [Iconosquare](https://www.iconosquare.com/en/blog/best-time-to-post-on-youtube): weekend early evening +5 %).

**Decision:** Legacy Shorts 18:00 and 22:00, long videos 19:00, nothing at midday. Tool Man long 20:00 and Short
22:00 stay (India evening, Europe afternoon to evening, US morning). Weekday data is too short and growth-skewed to use.

## Open
1. Army Day, Netaji and Republic Day pieces (aired the evening before): how did they do? (after 27 Jan)
2. Some Legacy viewers watch on TV: are captions and faces readable there?
3. Do Sunday long videos beat Tuesday and Friday?
