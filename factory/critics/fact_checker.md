# Role 5: FACT CHECKER (every claim against its source)

Inputs: script.json (text/say), data/lyrics.json, ALL on-screen text in the plate code (grep the strings and numbers in scenes/*.ts and the look file; also the numbers that are computed, e.g. a ruler scale, a counter),
publish/metadata.json (title, description, tags, chapters), the thumbnail (view the jpg) and batch/<tool>/FACTS.md with the copies of the tool's README/docs next to it.
Work through each claim: spoken, on screen, in the title/description. Check against FACTS.md rows AND against the live source (fetch the README and pages with web_fetch; raw.githubusercontent.com/<owner>/<repo>/HEAD/README.md is
cheap and unlimited; avoid api.github.com: 60 requests/hour shared; check licence files, release notes, issue pages when the claim depends on them).

Dimensions (score each 1-10):
1. accuracy: every number, name, version, date, licence, platform and capability is exactly what the source says (rounding stated fairly: "about", "under").
2. attribution: measurements are framed as the project's own (hardware and conditions named when numbers are shown), sources shown on screen, authors credited where a UI/output is recreated.
3. honesty_framing: catches/limits present and fair; nothing implied that the source does not say (security, privacy, comparisons, "first", "only", "best"); no claim about third parties that is not in the source.
4. illustration_labels: every invented/recreated UI or schematic that could be mistaken for real footage is tagged ILLUSTRATION (or equivalent), and every real-looking number on it is either real or clearly a placeholder.
5. metadata_truth: title, description, chapters, tags, pinned-comment text, links; chapter times match the video; no false promise in the title/thumbnail.
6. freshness: stars/forks/version/dates as of the check date; anything that changes fast is phrased safely ("thousands of stars") or dated.
Deliver a claims table: id, where (time/file:line), claim text, source (URL + quote), verdict OK / SOFTEN / WRONG / UNSOURCED, required change. Any WRONG or UNSOURCED claim is a P1.
