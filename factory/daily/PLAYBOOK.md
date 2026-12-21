# PLAYBOOK: what the channel has learned, as rules with their evidence (v1, Mon 21 Dec 2026)
Read this BEFORE the topic, title and thumbnail stages (RUNBOOK sections 1 and 3). Every rule: id, the rule, the evidence (piece ids and numbers), n (pieces or incidents), a confidence label and the date.
Labels: HYPOTHESIS = n below 3 (a hint, not a law); SUPPORTED = n of 3 or more, all in the same direction; RETIRED = contradicted twice (kept for the record). Deviating from a SUPPORTED rule needs a one-line reason in LOG.md.
This channel is tiny: one piece is an anecdote, a reading is not a proof, and a number that is only measured on the piece it explains is circular. Never overfit; the daily review (bin/retro.py, daily/retros/) adds
evidence, promotes or retires a rule only on the evidence and writes every change into the CHANGELOG at the bottom. Facts for a video still come from primary sources, never from this file.
Sources: Studio Reach tab through bin/stats_digest.py (daily/ANALYTICS.md, "since published", read 24-48 h after a piece went public), the first batch's numbers quoted in RUNBOOK sections 3, 5 and 16, the owner's readings of Mon 21 Dec 13:10 IST.
Video ids: DeskDive video WF1TVUDHgpE, DeskDive Short EUnqUbk78wI, Argus video kpBlz_A8zZ8, Liquid Glass video Z3p5r17VLKU, Fast Anything Short 8r3flTXRBBY.

## TOPICS
| id | rule | evidence | n | confidence | date |
|--|--|--|--|--|--|
| TOP-1 | A tool that many people search for RIGHT NOW (going viral this week, or a name with real search volume) reaches far more people than an evergreen tool nobody is looking for; choose by what is searched today | DeskDive video WF1TVUDHgpE: 9.0K impressions, CTR 5.0 %, 1.3K views, 85 % from YouTube search, top search term "deskdive" 59.9 %; Argus video kpBlz_A8zZ8: 248 impressions, CTR 2.4 %, 43 views; Liquid Glass video Z3p5r17VLKU: 111 impressions, CTR 0.9 %, 3-4 views. Caution: the demand is inferred from the reach itself (circular); vidIQ search volume read BEFORE publishing is the independent test | 3 | HYPOTHESIS | 2026-12-21 |
| TOP-2 | Spectacle and tangible results beat abstract or productivity-only topics | ArtCraft 5.9k views, Text to CAD 5k, God's Eye View 4.1k, openGym Short 1.2k, AnyPS5 Short 3k against the abstract and productivity pieces and every POV piece (12 to 181 views); numbers as quoted in RUNBOOK section 3, first batch | 5 | SUPPORTED | 2026-12-21 |
| TOP-3 | The breaking / trend lane (a tool that went viral in the last days) is worth its priority: confirm with the first breaking pair before building more rules on it | Rattle video (breaking lane, public Mon 14:00) is read at 24 h on Tue 14:30, its Short (16:00) at 46 h on Wed 14:30: HIT means views at least 1.5 times the median of the last 8 videos | 0 | HYPOTHESIS | 2026-12-21 |

## TITLES
| id | rule | evidence | n | confidence | date |
|--|--|--|--|--|--|
| TIT-1 | Never start a title with "POV:" | all 6 pieces with a POV title in the topic registry (Diagram Design, ArtCraft, Jev, PPT Master, God's Eye View, text-to-cad) got 12 to 181 views (RUNBOOK section 16); lint_publish and lint_format FAIL it (MISTAKES M3) | 6 | SUPPORTED | 2026-12-21 |
| TIT-2 | The tool's exact name stands within the first 4 words of the title (people type the name); enforced by lint_publish since Mon 21 Dec | DeskDive "DeskDive: The Free 17 MB AI Agent..." has the name first and its top search term is the name (59.9 % of views); Liquid Glass UI also has the name first and still got 111 impressions (nobody searched it), Argus has the name last (248 impressions): necessary, not sufficient | 3 | HYPOTHESIS | 2026-12-21 |
| TIT-3 | Video title shape: "<Tool>: <Free / Open-Source ...> <vivid true payoff>", at most 70 characters | RUNBOOK section 5, "the title shape that won", and 69 % of the channel's views come from YouTube search (first batch, not re-measured by the digest) | 9 | SUPPORTED | 2026-12-21 |
| TIT-4 | A transformation video states the pain first: "<pain statement>. This Free <thing> Fixes <it>" | the owner's reference video youtu.be/9ayq4Xw5MFs (addendum section 5); our own first transformation pair (Rattle) is not read yet | 0 | HYPOTHESIS | 2026-12-21 |

## THUMBNAILS
| id | rule | evidence | n | confidence | date |
|--|--|--|--|--|--|
| THU-1 | Put the tool's name on screen from frame 0, so the first 3 seconds match the thumbnail the viewer clicked | the click-through critic's finding on the Ladybird video (a hook that defines the word the title promises, script_hook 6 to 7 in round 1); no reach data on it yet | 1 | HYPOTHESIS | 2026-12-21 |

## HOOKS AND RETENTION
| id | rule | evidence | n | confidence | date |
|--|--|--|--|--|--|
| HOK-1 | Open with a typed headline or a number that moves within 2 seconds, never a title card (SHORT CRAFT a) | the owner's reference reel (analysis only); the Rattle Short was built to it (20 visual events, longest stretch 2.3 s) and is read on Wed 14:30; the effect on views is untested | 0 | HYPOTHESIS | 2026-12-21 |
| HOK-2 | Say the hook in words a stranger knows, in three short beats (no jargon in the first sentence) | Ladybird video: "Chromium, Gecko or WebKit" became "Chrome. Firefox. Safari. Each runs on its own engine..." and script_hook rose from 6 to 7 (a critic's score, not viewers) | 1 | HYPOTHESIS | 2026-12-21 |
| HOK-3 | Baseline to beat: a 90 second video holds about half of its length | DeskDive video: average view duration 0:47 of 1:35 (49 %), engaged views from impressions 170 of 5.8K shown | 1 | HYPOTHESIS | 2026-12-21 |

## SHORTS
| id | rule | evidence | n | confidence | date |
|--|--|--|--|--|--|
| SHO-1 | Judge a Short by its views and where they came from, not by impressions or search: 68 to 84 % of a Short's views come from the Shorts feed whatever the topic | DeskDive Short EUnqUbk78wI 471 views, 67.7 % Shorts feed, 18.3 % search; Fast Anything Short 8r3flTXRBBY 262 views, 78.7 % feed, 4.2 % search; the owner's reading of all public Shorts on Mon 21 Dec 13:10: 97 to 470 views, 68 to 84 % feed | 4 | SUPPORTED | 2026-12-21 |
| SHO-2 | SHORT CRAFT pace: a new visual at least every 3.5 s, motion in the first 2 s, no silence over 0.4 s | a gate since Sun 20 Dec (lint_format --craft-only, final_gate step 4b) from the owner's reel; the Shorts built to it have not been read yet, so the effect on views is untested | 0 | HYPOTHESIS | 2026-12-21 |

## TIMING
| id | rule | evidence | n | confidence | date |
|--|--|--|--|--|--|
| TIM-1 | A trend loses value every day it waits: the breaking lane has a 14 h box and a time-box on purpose | the owner's lesson of Mon 21 Dec; nothing measured yet (Rattle, HN 805 points on Sun, public Mon 14:00, is the first test) | 0 | HYPOTHESIS | 2026-12-21 |
| TIM-2 | Slots: pair A video 14:00 + Short 16:00 IST, pair B video 20:00 + Short 22:00 IST; no evidence yet that one slot is better | DeskDive video (20:00 slot) 9.0K impressions against Liquid Glass video (14:00 slot) 111, but the topics differ completely: no conclusion; compare impressions by slot after at least 8 videos per slot | 0 | HYPOTHESIS | 2026-12-21 |

## PROCESS
| id | rule | evidence | n | confidence | date |
|--|--|--|--|--|--|
| PRO-1 | Read PLAYBOOK.md, TRENDS.md and ANALYTICS.md before choosing a topic; write the reason into LOG.md when you deviate from a SUPPORTED rule | MISTAKES M4 (a topic chosen without looking at what people search) | 1 | HYPOTHESIS | 2026-12-21 |
| PRO-2 | Never trust a robot's "done": read it back (Studio visibility card, description, the video the reading belongs to) | MISTAKES M1 (a draft reported as scheduled), M2 (a description cut without a word), M11 (a Reach page of another video) | 3 | SUPPORTED | 2026-12-21 |
| PRO-3 | A radio or spectrum project is covered only with the authorisation sentence and no steps or settings for transmitting; otherwise SKIP it | owner rule of Mon 21 Dec 13:30 (RUNBOOK section 3 step 3a, addendum section 7); NoModem was the first case | 1 | HYPOTHESIS | 2026-12-21 |

## CHANGELOG
- 2026-12-21 14:50 IST v1 written by the producer: TOP-1 to PRO-3 from the first readings, RUNBOOK sections 3, 5, 16 and the owner's lesson; nothing retired.
