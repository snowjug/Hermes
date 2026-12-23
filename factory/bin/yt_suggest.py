#!/usr/bin/env python3
"""yt_suggest.py NAME: what people type into YouTube search around NAME (YouTube's public suggestion endpoint; no key, nothing sent but the name).
The free fallback when vidIQ has no credits (RUNBOOK section 3): copy the lines into LOG.md; if none is about this tool, nobody is looking for it yet."""
import json, sys, urllib.parse, urllib.request

URL = "https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&hl=en&gl=US&q="


def parse(text):
    return [s for s in json.loads(text)[1] if isinstance(s, str)]


def main(argv=None):
    name = " ".join(sys.argv[1:] if argv is None else argv).strip()
    if not name:
        print(__doc__)
        return 2
    try:
        with urllib.request.urlopen(URL + urllib.parse.quote(name), timeout=15) as r:
            got = parse(r.read().decode("utf-8", "replace"))
    except (OSError, ValueError, IndexError, KeyError, TypeError) as e:
        print(f"yt_suggest: no answer ({type(e).__name__}): carry on without it")
        return 1
    print("\n".join(got[:10]) or "(no suggestions: nobody types this name yet)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
