# ANALYTICS: how the channel's pieces did in their first 24-48 hours and at 7 days (read Sat 02 Jan 14:30 IST)

Read this BEFORE you choose a topic (RUNBOOK section 3). Source: the YouTube APIs, read-only through `bin/api_stats.py`: views since published; retention, traffic sources and search terms from the Analytics API, about 3 days late ("…" until a later refresh fills them in); stayed to watch = the Shorts feed's engaged views per view. Impressions and CTR of long videos come from Studio's Reach tab while the YouTube Reporting API is not enabled. Each piece is read once, 24-48 h after it went public, so the rows are comparable, and once more at 7 days (own table below; `bin/retro.py` writes daily/retros/ from both). The supervisor refreshes this file every day at 14:30 IST when no run is uploading (`bin/stats_digest.py`; the raw numbers are in `daily/analytics.json`).

**What the first numbers taught (owner, Mon 21 Dec 2026):** a video's reach is decided by how many people search the tool's name right now. So a tool that is trending THIS WEEK beats an evergreen one, the title starts with the exact tool name people type into search, and a trend loses value every day it waits. Studio shows no impressions for a Short: judge it by its views and by where they came from (Shorts feed or search).

## Readings at 24-48 h (newest first)

| published (IST) | piece | lane | format | impressions | CTR | views | search share | top search term | main source | age at reading | title |
|--|--|--|--|--|--|--|--|--|--|--|--|
| Thu 31 Dec 22:00 | GNM Head Short | trend | walkthrough | - | - | 1.3K | … | … | … | 40.5 h | Google GNM Head: Free 3D Head Model You Can Reshape |
| Wed 30 Dec 22:00 | Free My TV Short | evergreen | transformation | - | - | 338 | … | … | … | 40.5 h | Free My TV: Get the Ad Banner Off Your Google TV |
| Wed 30 Dec 20:00 | Free My TV video | evergreen | transformation | 329 | 0.9% | 7 | … | … | … | 42.5 h | How to Remove Ads From Google TV Home Screen (Free) |
| Tue 29 Dec 16:00 | DSH Go Short | breaking | other | - | - | 602 | 5.1% | dsh go (35.5%) | Shorts feed 85.4% | 46.5 h | DSH Go: Claude Code Waiting? Say Yes From Your Phone |
| Tue 29 Dec 14:00 | DSH Go video | breaking | other | 610 | 1.0% | 36 | 91.9% | claude code free (29.4%) | YouTube search 91.9% | 24.5 h | DSH Go: Control Claude Code and Codex From Your Phone (Free) |
| Mon 28 Dec 22:00 | WLED Short | evergreen | walkthrough | - | - | 284 | 61.2% | wled (9.1%) | YouTube search 61.2% | 40.5 h | WLED: Make Your LED Strip Count Down to New Year (Free) |
| Mon 28 Dec 20:00 | WLED video | evergreen | walkthrough | 818 | 2.7% | 85 | 31.0% | wled (22.2%) | Browse features 44.8% | 42.5 h | WLED: Free New Year Countdown for LED Strips, Then Fireworks |
| Mon 28 Dec 16:00 | TECHO5 Short | evergreen | transformation | - | - | 601 | 34.8% | techo5 (15.8%) | Shorts feed 60.1% | 46.5 h | TECHO5: Kill the Echo Show Ads You Can't Turn Off (Free) |
| Mon 28 Dec 14:00 | TECHO5 video | evergreen | transformation | 739 | 6.1% | 140 | 67.5% | techo5 (43.3%) | YouTube search 67.5% | 24.5 h | Echo Show Ads? TECHO5 Rips Out Amazon's Whole System (Free) |
| Sun 27 Dec 22:00 | Immich Short | evergreen | walkthrough | - | - | 87 | 54.5% | immich (18.8%) | YouTube search 54.5% | 40.5 h | Immich: Free Google Photos Alternative, Just Describe It |
| Sun 27 Dec 20:00 | Immich video | evergreen | walkthrough | 135 | 3.7% | 21 | 72.0% | immich 4.0 (11.1%) | YouTube search 72% | 42.5 h | Immich 4.0: Free Google Photos Alternative With Local AI Sea |
| Sun 27 Dec 16:00 | SolidCraft Short | evergreen | walkthrough | - | - | 1.6K | 32.8% | solidcraft (15.7%) | Shorts feed 64% | 46.5 h | SolidCraft: Free CAD, Change One Number and It Rebuilds |
| Sun 27 Dec 14:00 | SolidCraft video | evergreen | walkthrough | 1.0K | 0.8% | 74 | 32.4% | - | Browse features 52.7% | 24.5 h | SolidCraft: Free Open-Source CAD, One Number Rebuilds the Wh |
| Sat 26 Dec 22:00 | scrcpy Short | evergreen | walkthrough | - | - | 243 | 32.5% | scrcpy (11.4%) | Shorts feed 61.7% | 40.5 h | scrcpy: Answer Android Texts Without Touching Your Phone (Fr |
| Sat 26 Dec 20:00 | scrcpy video | evergreen | walkthrough | 678 | 3.7% | 80 | 72.5% | how to use scrcpy (3.8%) | YouTube search 72.5% | 42.5 h | scrcpy: Control Your Android Phone From PC or Mac (Free, No  |
| Sat 26 Dec 16:00 | NOCA Short | breaking | other | - | - | 508 | 19.3% | nvidia noca (38.1%) | Shorts feed 73% | 46.5 h | NVIDIA NOCA: An AI That Looks Before It Clicks |
| Sat 26 Dec 14:00 | NOCA video | breaking | other | 877 | 1.2% | 41 | 78.0% | - | YouTube search 78% | 24.5 h | NVIDIA NOCA: Open-Source AI Agents That Use 8 Desktops at On |
| Fri 25 Dec 22:00 | Hacker News Undocumented Short | breaking | transformation | - | - | 501 | 0.0% | - | Shorts feed 79.2% | 40.5 h | Hacker News Has Hidden Switches: 3 URLs to Try |
| Fri 25 Dec 20:00 | Hacker News Undocumented video | breaking | transformation | 80 | 5.0% | 12 | 25.0% | - | Browse features 50% | 42.5 h | Hacker News Undocumented: Why Posts Sink (Free List) |
| Fri 25 Dec 16:00 | Stellarium Short | evergreen | - | - | - | 298 | 8.0% | stellarium (7.7%) | Shorts feed 80.5% | 46.5 h | The North Star Won't Always Be North (Stellarium, a Free App |
| Fri 25 Dec 14:00 | Stellarium video | evergreen | - | 52 | 1.9% | 4 | 25.0% | - | Direct or unknown 50% | 24.5 h | Stellarium: Rewind the Sky to the Night You Were Born (Free) |
| Thu 24 Dec 22:00 | Blood Short | breaking | other | - | - | 1.3K | 32.2% | blood programming language (27%) | Shorts feed 59.4% | 40.5 h | Blood Programming Language: Fast to Check, Slow to Rebuild? |
| Thu 24 Dec 20:00 | Blood video | breaking | other | 3.8K | 2.9% | 528 | 70.6% | blood lang (29.1%) | YouTube search 70.6% | 42.5 h | Blood Programming Language: 0.2 s to Check 1 Changed Line in |
| Thu 24 Dec 16:00 | Ladybird Short | evergreen | other | - | - | 690 | 6.5% | ladybird (27%) | Shorts feed 80.3% | 46.5 h | Ladybird: What If a Website Attacks Your Browser? |
| Thu 24 Dec 14:00 | Ladybird video | evergreen | other | 389 | 1.5% | 31 | 22.6% | - | Browse features 61.3% | 25.3 h | Ladybird Browser Alpha: Free, Not Built on Chrome or Firefox |
| Wed 23 Dec 22:00 | Cloud Lab Short | batch | - | - | - | 389 | 8.0% | hueforge (9.1%) | Shorts feed 84.3% | 41.3 h | Cloud Lab: One Cloud, Seven Lights (Free WebGL Clouds) |
| Wed 23 Dec 20:00 | Cloud Lab video | batch | - | 275 | 1.8% | 12 | 33.3% | - | YouTube search 33.3% | 43.3 h | Cloud Lab: This Free Tool Draws Clouds From Almost 3 Million |
| Wed 23 Dec 16:00 | TableTop Beamer Short | evergreen | other | - | - | 477 | 3.6% | fog project (10%) | Shorts feed 82.6% | 47.3 h | Fog of War on a Real Table (TableTop Beamer, a Free App) |
| Wed 23 Dec 14:00 | TableTop Beamer video | evergreen | other | 234 | 1.3% | 10 | 20.0% | - | Direct or unknown 30% | 24.8 h | TableTop Beamer: Free App That Projects Fire onto Real Board |
| Tue 22 Dec 22:00 | Cinetic Short | breaking | other | - | - | 350 | 10.6% | cinetic (16.7%) | Shorts feed 75.1% | 40.8 h | Cinetic: This Painting Is Code (Free Claude Code Skill) |
| Tue 22 Dec 20:00 | Cinetic video | breaking | other | 615 | 7.3% | 133 | 73.7% | cinetic (17.6%) | YouTube search 73.7% | 42.8 h | Cinetic: Free Claude Code Skill to Make Launch Videos |
| Tue 22 Dec 16:00 | Meshtastic Short | evergreen | - | - | - | 548 | 10.6% | meshtastic (29.6%) | Shorts feed 78.3% | 46.8 h | Why Meshtastic® Messages Hop Only 3 Times by Default (Open S |
| Tue 22 Dec 14:00 | Meshtastic video | evergreen | - | 297 | 3.4% | 44 | 45.4% | - | YouTube search 45.4% | 24.5 h | Meshtastic®: Radios That Text With No Cell Service (354 km R |
| Mon 21 Dec 22:00 | Magnitude Short | breaking | other | - | - | 943 | 16.1% | magnitude ai (24.6%) | Shorts feed 76.7% | 40.5 h | Magnitude: A 44 GB AI Model on a 12 GB GPU? (Its Own Benchma |
| Mon 21 Dec 20:00 | Magnitude video | breaking | other | 573 | 3.8% | 123 | 55.3% | magnitude dev (28.6%) | YouTube search 55.3% | 42.5 h | Magnitude: Run AI Models Bigger Than Your GPU (Free, Open So |
| Mon 21 Dec 16:00 | Rattle (Anthropic) Short | breaking | transformation | - | - | 533 | 11.8% | rattle (36.6%) | Shorts feed 74.9% | 46.5 h | Anthropic's Rattle Language: This Function Has No Bounds Che |
| Mon 21 Dec 14:00 | Rattle (Anthropic) video | breaking | transformation | 972 | 0.3% | 29 | 20.7% | - | Suggested videos 41.4% | 24.8 h | Anthropic's Rattle: Out of Bounds? This Free Language Won't  |
| Sun 20 Dec 22:00 | Argus Short | batch | - | - | - | 180 | 6.7% | argus task manager (25%) | Shorts feed 82.2% | 40.8 h | Which Program Froze Your PC Yesterday? A Free Task Manager R |
| Sun 20 Dec 20:00 | Argus video | batch | - | 336 | 3.0% | 72 | 86.1% | argus task manager (47.1%) | YouTube search 86.1% | 42.8 h | Windows Task Manager Charts Stop at 60 Seconds. Argus Keeps  |
| Sun 20 Dec 16:00 | Liquid Glass UI Short | batch | - | - | - | 158 | 28.5% | react js (6.7%) | Shorts feed 56.3% | 46.8 h | Liquid Glass UI: a Free React Button With a Melting Arrow |
| Sun 20 Dec 14:00 | Liquid Glass UI video | batch | - | 111 | 0.9% | 3 | 66.7% | - | YouTube search 66.7% | 24.6 h | Liquid Glass UI: Free React Buttons That Bend Light |
| Sat 19 Dec 22:00 | DeskDive Short | batch | - | - | - | 471 | 18.3% | deskdive (43.5%) | Shorts feed 67.7% | 40.6 h | DeskDive's Departure Board: Four Steps, One Is Delayed (Free |
| Sat 19 Dec 20:00 | DeskDive video | batch | - | 9.0K | 5.0% | 1.3K | 85.1% | deskdive (59.9%) | YouTube search 85.1% | 42.6 h | DeskDive: The Free 17 MB AI Agent That Controls Your Desktop |
| Fri 18 Dec 18:55 | Fast Anything Short | batch | - | - | - | 262 | 4.2% | dum bum 2kg (14.3%) | Shorts feed 78.7% | 66.7 h | Fast Anything: A Free Tool That Speeds Up Slow Code |

## Shorts: did people stay? (24-48 h)

| published (IST) | Short | stayed to watch | average percentage viewed | views |
|--|--|--|--|--|
| Tue 29 Dec 16:00 | DSH Go | 45.7% | 45.2% | 602 |
| Mon 28 Dec 22:00 | WLED | 63.0% | 50.3% | 284 |
| Mon 28 Dec 16:00 | TECHO5 | 34.9% | 49.0% | 601 |
| Sun 27 Dec 22:00 | Immich | 22.2% | 41.7% | 87 |
| Sun 27 Dec 16:00 | SolidCraft | 57.4% | 41.8% | 1.6K |
| Sat 26 Dec 22:00 | scrcpy | 37.9% | 45.0% | 243 |
| Sat 26 Dec 16:00 | NOCA | 35.3% | 62.0% | 508 |
| Fri 25 Dec 22:00 | Hacker News Undocumented | 46.4% | 73.0% | 501 |
| Fri 25 Dec 16:00 | Stellarium | 48.5% | 67.0% | 298 |
| Thu 24 Dec 22:00 | Blood | 58.9% | 51.0% | 1.3K |
| Thu 24 Dec 16:00 | Ladybird | 48.5% | 46.0% | 690 |
| Wed 23 Dec 22:00 | Cloud Lab | 52.7% | 35.0% | 389 |
| Wed 23 Dec 16:00 | TableTop Beamer | 45.8% | 47.0% | 477 |
| Tue 22 Dec 22:00 | Cinetic | 42.4% | 36.0% | 350 |
| Tue 22 Dec 16:00 | Meshtastic | 53.5% | 48.0% | 548 |

## Readings at 7 days (the second reading of a piece, 7-12 days after it went public)

| published (IST) | piece | views at 24-48 h | views at 7 d | growth | impressions | CTR | search share | avg view duration | engaged views | age at reading |
|--|--|--|--|--|--|--|--|--|--|--|
| Sat 26 Dec 14:00 | NOCA video | 41 | 108 | x2.6 | … | … | … | … | - | 168.5 h |
| Fri 25 Dec 22:00 | Hacker News Undocumented Short | 501 | 541 | x1.1 | - | - | … | … | - | 184.5 h |
| Fri 25 Dec 20:00 | Hacker News Undocumented video | 12 | 20 | x1.7 | … | … | … | … | - | 186.5 h |
| Fri 25 Dec 16:00 | Stellarium Short | 298 | 343 | x1.2 | - | - | … | … | - | 190.5 h |
| Fri 25 Dec 14:00 | Stellarium video | 4 | 18 | x4.5 | 165 | 3.0% | … | … | - | 168.5 h |
| Thu 24 Dec 22:00 | Blood Short | 1.3K | 2.9K | x2.2 | - | - | … | … | - | 184.5 h |
| Thu 24 Dec 20:00 | Blood video | 528 | 1.6K | x2.9 | 7.5K | 3.7% | … | … | - | 186.5 h |
| Thu 24 Dec 16:00 | Ladybird Short | 690 | 705 | x1.0 | - | - | … | … | - | 190.5 h |
| Thu 24 Dec 14:00 | Ladybird video | 31 | 133 | x4.3 | 893 | 2.4% | 24.8% | 0:42 | - | 168.5 h |
| Wed 23 Dec 22:00 | Cloud Lab Short | 389 | 416 | x1.1 | - | - | 11.0% | 0:12 | - | 184.5 h |
| Wed 23 Dec 20:00 | Cloud Lab video | 12 | 24 | x2.0 | 322 | 2.5% | 50.0% | 0:37 | - | 186.5 h |
| Wed 23 Dec 16:00 | TableTop Beamer Short | 477 | 489 | x1.0 | - | - | 6.1% | 0:13 | - | 190.5 h |
| Wed 23 Dec 14:00 | TableTop Beamer video | 10 | 58 | x5.8 | 450 | 3.3% | 53.4% | 0:34 | - | 168.5 h |
| Tue 22 Dec 22:00 | Cinetic Short | 350 | 421 | x1.2 | - | - | 22.3% | 0:13 | - | 184.5 h |
| Tue 22 Dec 20:00 | Cinetic video | 133 | 446 | x3.4 | 1.3K | 13.6% | 86.8% | 0:35 | - | 186.5 h |
| Tue 22 Dec 16:00 | Meshtastic Short | 548 | 569 | x1.0 | - | - | 12.6% | 0:16 | - | 190.5 h |
| Tue 22 Dec 14:00 | Meshtastic video | 44 | 197 | x4.5 | 910 | 4.2% | 55.8% | 0:43 | - | 168.5 h |
| Mon 21 Dec 22:00 | Magnitude Short | 943 | 1.0K | x1.1 | - | - | 21.9% | 0:16 | - | 184.5 h |
| Mon 21 Dec 20:00 | Magnitude video | 123 | 481 | x3.9 | 1.5K | 6.6% | 59.7% | 0:31 | - | 186.5 h |
| Mon 21 Dec 16:00 | Rattle (Anthropic) Short | 533 | 548 | x1.0 | - | - | 14.8% | 0:35 | - | 190.5 h |
| Mon 21 Dec 14:00 | Rattle (Anthropic) video | 29 | 58 | x2.0 | 1.4K | 0.6% | 27.6% | 0:30 | 8 | 168.5 h |
| Sun 20 Dec 22:00 | Argus Short | 180 | 214 | x1.2 | - | - | 15.4% | - | - | 184.5 h |
| Sun 20 Dec 20:00 | Argus video | 72 | 212 | x2.9 | 767 | 4.4% | 82.5% | 0:39 | 31 | 186.5 h |
| Sun 20 Dec 16:00 | Liquid Glass UI Short | 158 | 196 | x1.2 | - | - | 41.8% | - | - | 190.5 h |
| Sun 20 Dec 14:00 | Liquid Glass UI video | 3 | 42 | x14.0 | 200 | 3.0% | 76.2% | 0:10 | 5 | 168.5 h |
| Sat 19 Dec 22:00 | DeskDive Short | 471 | 520 | x1.1 | - | - | 25.0% | - | - | 184.5 h |
| Sat 19 Dec 20:00 | DeskDive video | 1.3K | 4.1K | x3.2 | 14K | 9.4% | 84.1% | 0:45 | 1.2K | 186.5 h |
| Fri 18 Dec 18:55 | Fast Anything Short | 262 | 268 | x1.0 | - | - | 8.2% | - | - | 187.6 h |

## What the numbers say (small samples: read them as hints)

- videos read: 21; median impressions 573, median CTR 2.7%, median views 41, median search share 61.0%.
  - lane breaking (7): median impressions 615, CTR 2.9%, views 41, search share 70.6%
  - lane evergreen (10): median impressions 359, CTR 2.3%, views 37, search share 32.4%
  - lane batch (4): median impressions 305, CTR 2.4%, views 42, search share 75.9%
- the top YouTube search term is the tool's own name in 9 of 10 videos that have search terms.
- most impressions: DeskDive video, 9.0K (CTR 5.0%, search share 85.1%).
- Shorts read: 23; median views 477; main source: Shorts feed in 19, YouTube search in 2.
- Shorts with retention numbers: 15; median stayed to watch 46.4%, median average percentage viewed 47.0% (set the channel's own pass mark after 6).

Last run: ok, 5 read, 0 failed.
