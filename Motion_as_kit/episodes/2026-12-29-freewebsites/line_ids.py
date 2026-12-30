"""Shots, demo sounds and chapters address script lines by their first-draft numbers: script["ids_removed"] lists the
lines cut since, and a line added later carries its own "id"."""


def positions(script):
    """{line id: index in script["lines"]}"""
    removed = set(script.get("ids_removed", []))
    out, n = {}, 0
    for k, line in enumerate(script["lines"]):
        if "id" in line:
            out[line["id"]] = k
            continue
        n += 1
        while n in removed:
            n += 1
        out[n] = k
    return out
