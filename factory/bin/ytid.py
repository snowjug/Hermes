"""ytid.py: YouTube video ids may START WITH '-' (the alphabet is base64url) and argparse reads such an id as an option (MISTAKES M22: upload_piece.py failed for -KoOo8d6u10).

    from ytid import dash_ids
    args = ap.parse_args(dash_ids(sys.argv[1:], ap))

dash_ids() rewrites an argument list so that every bare token that looks like a video id (a '-' and ten of A-Z a-z 0-9 _ -) and is not one of the parser's own options is read as a VALUE:
the value of the option before it when that option takes exactly one ('--reset -KoOo8d6u10' -> '--reset=-KoOo8d6u10'), else a positional behind a '--'. Tokens after an explicit '--' are left alone.
"""
import re

ID = re.compile(r"-[A-Za-z0-9_-]{10}")


def dash_ids(argv, parser=None):
    actions = getattr(parser, "_option_string_actions", {}) or {}
    out, ids, after_dd = [], [], False
    for t in argv:
        if after_dd:
            out.append(t)
        elif t == "--":
            after_dd = True
            out.append(t)
        elif ID.fullmatch(t) and t not in actions:
            act = actions.get(out[-1]) if out else None
            if act is not None and act.nargs is None:  # an option that takes exactly one value: '--reset -KoOo8d6u10'
                out[-1] = f"{out[-1]}={t}"
            else:
                ids.append(t)
        else:
            out.append(t)
    if ids:
        if "--" not in out:
            out.append("--")
        out.extend(ids)
    return out
