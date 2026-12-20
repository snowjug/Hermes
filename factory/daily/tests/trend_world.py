"""An offline world for bin/trend_scan.py (TREND_OFFLINE_DIR layout): Hacker News, github.com/trending, GitHub search, repo data, READMEs.  Everything is relative to `now`,
so the same world works for a fixed test clock and for the real clock.

  build_world(dir, now)  ->  writes hn.json, trending_daily.html, trending_weekly.html, search_new.json, search_orgs.json, lobsters.json, repos/*.json, readmes/*.md
Cast (what each repo is there to prove):
  alpha/breaker   HN 722 points 55 h ago, created 3.2 days ago, 6,719 stars, MIT, 3 images        -> BREAKING twice (HN and stars within 5 days), the top candidate
  beta/blog       an HN story whose URL is a blog                                                  -> ignored (not a repo)
  gamma/showhn    a Show HN without URL whose text names the repo, 180 points                      -> found through the story text
  delta/trendy    trending daily #2 with +1,800 stars today, 400 days old                          -> BREAKING by trending
  eps/nolicense   trending #1, no licence                                                          -> excluded (licence)
  zeta/archived   archived                                                                         -> excluded
  eta/adultthing  description says nsfw                                                            -> excluded (refuse list)
  theta/covered   in the topic registry of the sandbox                                             -> excluded (covered) when the registry says so
  iota/noreadme   no README                                                                        -> excluded
  kappa/plain     trending weekly only, MIT, a 100-character README without images                -> penalties
  lambda/fresh    from the search: created 1.7 days ago, 1,996 stars, MIT                          -> a candidate
  mu/spam         from the search: no licence                                                      -> excluded
"""
import json
from datetime import timedelta
from pathlib import Path


def article(repo, desc, lang, stars, gain=None, word="today"):
    g = f'<span class="d-inline-block float-sm-right"> {gain:,} stars {word} </span>' if gain else ""
    owner, name = repo.split("/")
    return (f'<article class="Box-row"> <h2 class="h3 lh-condensed"> <a href="/{repo}" data-view-component="true"> <span class="text-normal"> {owner} / </span> {name} </a> </h2> '
            f'<p class="col-9 color-fg-muted my-1 pr-4"> {desc} </p> <div class="f6 color-fg-muted mt-2"> <span class="d-inline-block ml-0 mr-3"> '
            f'<span itemprop="programmingLanguage"> {lang} </span> </span> <a href="/{repo}/stargazers" class="Link Link--muted d-inline-block mr-3"> <svg></svg> {stars:,} </a> {g} </div> </article>')


def search_item(repo, stars, created, spdx, desc="", lang="Rust", archived=False, fork=False, topics=(), homepage=""):
    return {"full_name": repo, "stargazers_count": stars, "created_at": created.isoformat().replace("+00:00", "Z"), "description": desc, "language": lang,
            "license": ({"spdx_id": spdx} if spdx else None), "archived": archived, "fork": fork, "topics": list(topics), "homepage": homepage, "pushed_at": created.isoformat().replace("+00:00", "Z")}


IMG = "![demo](docs/demo.gif) ![shot](docs/a.png) <img src=\"docs/b.png\"> "
LONG = "# {n}\n\n" + ("A longer README that explains what the tool does, how to install it and how to run it, with enough text to count as documentation. " * 6) + "\n\n"


def build_world(d, now):
    d = Path(d)
    (d / "repos").mkdir(parents=True, exist_ok=True)
    (d / "readmes").mkdir(parents=True, exist_ok=True)
    ago = lambda **kw: now - timedelta(**kw)
    ts = lambda **kw: int(ago(**kw).timestamp())
    hn = {"hits": [
        {"title": "Alpha Breaker: a thing", "url": "https://github.com/alpha/breaker", "points": 722, "num_comments": 301, "objectID": "1", "created_at_i": ts(hours=55)},
        {"title": "A blog post that is not a repo", "url": "https://blog.example.com/post", "points": 900, "num_comments": 10, "objectID": "2", "created_at_i": ts(hours=10)},
        {"title": "Show HN: Gamma", "url": None, "story_text": "I built it, the code is at https://github.com/gamma/showhn and it is small.", "points": 180, "num_comments": 40,
         "objectID": "3", "created_at_i": ts(hours=20)},
        {"title": "A profile link", "url": "https://github.com/someone", "points": 300, "num_comments": 3, "objectID": "4", "created_at_i": ts(hours=5)},
    ]}
    (d / "hn.json").write_text(json.dumps(hn))
    (d / "trending_daily.html").write_text("<html><body>" + article("eps/nolicense", "free money", "Go", 9000, 2500) + article("delta/trendy", "a trendy tool", "TypeScript", 5000, 1800)
                                           + article("theta/covered", "already covered tool", "Rust", 700, 400) + "</body></html>")
    (d / "trending_weekly.html").write_text("<html><body>" + article("kappa/plain", "a plain tool", "Python", 800, 900, "this week") + article("delta/trendy", "a trendy tool", "TypeScript", 5000, 4000, "this week")
                                            + article("iota/noreadme", "no docs", "C", 400, 300, "this week") + "</body></html>")
    new = [search_item("alpha/breaker", 6719, ago(days=3.2), "MIT", "Alpha breaker, 3D visualiser", "Rust", topics=["3d"]), search_item("lambda/fresh", 1996, ago(days=1.7), "MIT", "A fresh 3D tool", "TypeScript"),
           search_item("mu/spam", 5000, ago(days=2), None, "best uncensored free generator"), search_item("zeta/archived", 3000, ago(days=4), "MIT", "dead", archived=True),
           search_item("eta/adultthing", 2500, ago(days=3), "MIT", "a nsfw generator")]
    (d / "search_new.json").write_text(json.dumps({"total_count": len(new), "items": new}))
    (d / "search_orgs.json").write_text(json.dumps({"total_count": 1, "items": [search_item("anthropics/zed", 800, ago(days=2), "Apache-2.0", "an editor", "Rust")]}))
    (d / "lobsters.json").write_text(json.dumps([{"url": "https://github.com/gamma/showhn", "score": 60, "title": "Gamma"}, {"url": "https://example.com/x", "score": 99, "title": "x"}]))
    repos = {"gamma/showhn": ("Apache-2.0", ago(days=30), 900), "delta/trendy": ("MIT", ago(days=400), 5000), "eps/nolicense": (None, ago(days=100), 9000),
             "theta/covered": ("MIT", ago(days=50), 700), "kappa/plain": ("MIT", ago(days=200), 800), "iota/noreadme": ("MIT", ago(days=90), 400)}
    for repo, (spdx, created, stars) in repos.items():
        it = search_item(repo, stars, created, spdx, f"{repo} description")
        it["archived"] = False
        (d / "repos" / f"{repo.replace('/', '__')}.json").write_text(json.dumps(it))
    readmes = {"alpha/breaker": LONG.format(n="alpha") + IMG, "lambda/fresh": LONG.format(n="lambda") + IMG, "gamma/showhn": LONG.format(n="gamma") + "![one](one.png)",
               "delta/trendy": LONG.format(n="delta") + IMG, "eps/nolicense": LONG.format(n="eps"), "theta/covered": LONG.format(n="theta") + IMG, "kappa/plain": "A tiny readme, no images, 100 chars " + "x" * 60,
               "mu/spam": LONG.format(n="mu"), "zeta/archived": LONG.format(n="zeta"), "eta/adultthing": LONG.format(n="eta"), "anthropics/zed": LONG.format(n="zed") + IMG}
    for repo, text in readmes.items():
        (d / "readmes" / f"{repo.replace('/', '__')}.md").write_text(text)
    return d
