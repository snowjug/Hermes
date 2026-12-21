# Addendum: the repo README was restyled (21 Dec 2026)

`Hermes/README.md` was rebuilt in the style of the owner's Tailgate README: banner, nav, overview, a featured breaking-lane pair, a thumbnail gallery,
three mermaid diagrams, the factory, quality gates, learning loop, repository, roadmap, lessons. It was committed as cc88789 (through gitlock) with
`docs/assets/` (banner, divider, logo) and `docs/gallery/` (pictures). The old file is saved as `~/hermes-run/backups/README.md.pre-restyle-20261221-115647`.
Nothing was pushed. Everything the old README held (the Published rows, every per-piece look bullet, the theme list, the lessons, the October readings) is still there.

## 1. The contract (do not break it)

1. The heading stays exactly `## Published` (plain, no emoji, no suffix). The table below it keeps its header `| Date | Video | Short | Tool |` and its separator `|---|---|---|---|`.
   `bin/readme_publish.py` and `topic_claim._readme_tools` work unchanged (checked on the new file: the same 21 rows; a new row lands first; a second run is a no-op).
2. A new test, `daily/tests/test_readme_contract.py`, guards this and also checks that every `docs/...` picture the README links exists. The whole suite is green (315 tests).
   Keep it green: if you change the README layout, change the test in the same commit and say why in LOG.md.
3. Under the heading there is now a one-line note about rows dated in the future (the pair is private until its slot). Leave it.

## 2. What changed for the pair builders (this is the part to fix in RUNBOOK.md)

The per-piece "style gallery" bullets and the theme list no longer sit under a numbered step. They are inside the collapsed block

    <details> ... <summary><b>The look of every piece</b> ...

(search the README for `The look of every piece`). A pair builder, BEFORE the commit:

- adds ONE bullet for the video and ONE for the Short at the END of that bullet list, directly above the paragraph that starts
  `Every video and Short now ends with the channel's subscribe motion graphic`, in the same voice and length as the neighbouring bullets, nothing untrue,
  and with the same `([`main.ts`](Motion_as_kit/episodes/<episode>/scenes/main.ts))` link style;
- appends any NEW theme to the sentence that starts `Each episode picks a theme in` (the last paragraph of that block).

Builders must NOT touch the `## Gallery` section (the thumbnail grid is a snapshot as of 21 Dec), the banner, `docs/`, the diagrams or any other section.
The word "gallery" now appears in two places in the README, so RUNBOOK must name the block by its title, not by "gallery".

## 3. Your TODO (small; no new tools; no push)

a. Edit RUNBOOK.md: the `README rows` line in the tool table (near line 56) and the commit step (near lines 164-166, "one small edit of Hermes/README.md's style gallery")
   so they say exactly section 2 above. Keep every other word.
b. Run the whole suite (`cd ~/hermes-run/daily/tests && python3 -m unittest discover -s .`) and commit RUNBOOK.md (and this addendum if you copy it into the snapshot) with `bin/gitlock commit`.
c. Add a line to STATUS.md or LOG.md that the README was restyled; do not start anything else because of this note.
d. When the next pair publishes (Ladybird or SolidCraft), look at the README diff its builder made once: the Published row at the top of the table and two new bullets in the look block, nothing else.
