# knowledge/: what the factories have learned

This folder is rebuilt from the live machine several times a day. It holds notes, numbers and skills, not the factory
code. Start with [BUILD.md](BUILD.md) if you want to build something like this yourself.

## What is in here

| Folder or file | What it holds |
|---|---|
| `BUILD.md` | Architecture, setup steps, safety gates, the official-API uploads, the growth agent, costs, what worked and what failed |
| `autonomy/` | The "foreman" that runs the whole operation in 6-hour shifts (brief and launch scripts) and the publisher that fills this folder |
| `tool-man/` | Analytics of the Tool Man channel: impressions, click-through, views, retention, lessons |
| `legacy-storia/` | Learnings, growth plan, anniversary calendar, daily review instructions and results, public view counts, music and voice licences |
| `voice/` | How the Hindi voice was chosen and measured |
| `research/` | What wins in the two niches: playbook, report and the scan script, and a plan from a study of audiences and of why the leading story channel wins (`AUDIENCE.md`) |
| `study/` | A study of two well-made reels and what each factory took from it |
| `storytelling/` | The daily storytelling study: the playbook both channels follow, what each reference reel taught, the change log and the [list of sources](storytelling/RESOURCES.md) |
| `quality/` | The pre-upload check every video passes: contact sheets, loudness, speech recognition, a smooth-motion check and a strict vision critic |
| `horror/` | Series guide for the night horror Shorts |
| `mytho/` | Series guide for the mythology Shorts made with a felt-puppet engine |
| `growth/` | The growth agent's decisions (rules the factories read) and its experiments with their results |
| `epics/` | The long-form Ramayana line: the episode pipeline and its rules, episode ideas and a study of a reference channel |
| `skills/` | Copilot skills for YouTube work (hooks, scripts, packaging, retention, SEO, planning) with their licence |
| `agents/` | A custom agent: a YouTube strategist that uses those skills |

## Where the factory code is in this repository

| Path | What it is |
|---|---|
| `factory/` | Tool Man daily factory: supervisor, builder launcher, render queue, quality gates, upload wrappers, analytics and review tools, runbook, playbook, mistakes register, tests |
| `Motion_as_kit/` | The animation engine: every frame drawn by code, plus voice, sound, music and render scripts and the published episodes |
| `yt-automation/` | `ytauto`, the uploader: queue, the official YouTube Data API module, the Studio robot kept as a fallback, read-back verifier |
| `legacystoria/` | A part of the Legacy Storia kit: performed voice, music mix, captions, scene rendering, series guides and the voice lab. Its supervisor, builder launcher and uploader are not in this repository; BUILD.md describes their rules |
| `tech-daily/` | An earlier laptop version of the daily pipeline, kept for history |
| `docs/` | Images and notes for the main README |

The growth agent's code (`~/growth/` on the machine) is not in this repository yet; BUILD.md section 10 describes it.

Numbers in these files come from the factories' logs, from YouTube Studio and from YouTube's APIs. The channels are small and young, so read
every rule as early evidence, not as a law.
