"""chapter 6 of the storyboard (the AudioMass recording, captures/cap_audiomass.py); g = storyboard's globals."""


def audio_shots(g, I, am):
    L, W, END, frac, cam, hl, tag, screen, fr, TIMES, POS = (g[n] for n in ("L", "W", "END", "frac", "cam", "hl", "tag", "screen", "fr", "TIMES", "POS"))
    about = g["CAPS"]["about"]
    wave = am.marks["wave-box"]
    quiet = am.marks["quiet-box"]
    full = [720, 405, 1440]
    mid = [720, 420, 1280]
    menu = [330, 200, 660]
    dialog = [720, 430, 760]
    k = lambda n, w, nth=0: frac(W(n, w, nth), L(n), END(n))

    screen(L(69), "audiomass", [[0.0, am.index("loaded")]], cam(mid, [720, 420, 1150]), **I, cursor=False,
           caption="A quiet memo with a long gap", highlights=[hl(quiet, k(69, "silence"), 1.0)],
           tags=[tag("So quiet!", 1450, 200, k(69, "quiet"), 1.0, "yellow", 52)])
    screen(L(71), "audiomass", [[0.0, am.index("home")]], cam([720, 450, 900], [720, 450, 720]), **I, cursor=False,
           caption="AudioMass: a free sound editor", tags=[tag("Free and open code", 1500, 170, 0.2, 1.0, "green")])
    rec = am.marks["record-box"]
    screen(L("6rec"), "audiomass", [[0.0, am.index("loaded")]], cam([720, 405, 1440], [(rec[0] + rec[2]) / 2, rec[3] + 60, 640]), **I, cursor=False,
           highlights=[hl(rec, 0.3)], caption="Record: the red button, or press R")
    close = [230, 150, 460]  # the File menu, large enough to read
    screen(L(72), "audiomass", [[0.0, am.index("file-menu-target")], [k(72, "File") + 0.04, am.index("file-menu")],
                                [k(72, "Load"), am.index("load-target")], [k(72, "see"), am.index("loaded")]],
           cam((0.0, close), (k(72, "see") - 0.03, close), (k(72, "see") + 0.03, mid), (1.0, mid)), **I,
           caption="File, then Load from Computer",
           highlights=[hl([30, 60, 170, 84], k(72, "Load"), k(72, "see")),
                       hl([wave[0] + 8, wave[1] + 60, quiet[0] - 20, wave[3] - 60], k(72, "Tall"), k(72, "Flat")),
                       hl(quiet, k(72, "Flat"), 1.0)],
           tags=[tag("Loud", 420, 200, k(72, "Tall"), 1.0, "dark", 52), tag("Quiet", 960, 200, k(72, "Flat"), 1.0, "yellow", 52)])
    a = L(73)
    screen(a, "audiomass", [[0.0, am.index("select-start")]] + fr("audiomass", "selecting", "selected", u0=0.08, u1=k(73, "delete") - 0.04)
           + [[k(73, "delete"), am.index("deleted")]], cam(mid, [720, 420, 1150]), **I, caption="Select the gap, press Delete",
           tags=[tag("Delete", 960, 200, k(73, "delete"), 1.0, "red", 56)])
    u_norm = max(0.14, k(74, "Normalize"))
    screen(L(74), "audiomass", [[0.0, am.index("effects-target")], [0.12, am.index("effects")], [u_norm, am.index("normalize-item-target")],
                                [u_norm + 0.08, am.index("normalize-item")], [max(u_norm + 0.12, k(74, "quiet") - 0.04), am.index("apply-target")],
                                [k(74, "comes"), am.index("normalized")], [k(74, "full"), am.index("normalized-clear")]],
           cam((0.0, menu), (u_norm + 0.05, menu), (u_norm + 0.12, dialog), (max(u_norm + 0.14, k(74, "quiet")), dialog),
               (k(74, "comes"), mid), (1.0, mid)), **I, caption="Effects, then Normalize")
    a = L(75)
    after_at = TIMES[POS[75]][1] + 0.15 + 2.25  # demo_audio.py: the fixed memo starts here
    u_after = frac(after_at, a, END(75))
    screen(a, "audiomass", [[0.0, am.index("loaded")], [u_after, am.index("normalized-clear")]]
           + fr("audiomass", "playing", u0=u_after + 0.02, u1=0.98), cam(mid, mid), **I, cursor=False, caption="Before, then after",
           highlights=[hl(quiet, 0.05, u_after)],
           tags=[tag("BEFORE", 420, 200, 0.05, u_after, "dark", 56), tag("AFTER", 420, 200, u_after, 1.0, "green", 56)])
    screen(L(76), "audiomass", fr("audiomass", "playing", u0=0.0, u1=0.45) + [[k(76, "undo"), am.index("undo")], [k(76, "much"), am.index("redo")]],
           cam(mid, [720, 420, 1200]), **I, cursor=False, caption="Play it, and undo if needed",
           tags=[tag("Undo: Shift + Z", 1450, 200, k(76, "undo"), 1.0, "yellow", 48)])
    screen(L(77), "audiomass", [[0.0, am.index("effects2-target")], [0.15, am.index("effects2")], [0.45, am.index("noise-item")]],
           cam(menu, [360, 170, 560]), **I, caption="Noise reduction for voice")
    screen(L(79), "audiomass", [[0.0, am.index("file2-target")], [0.12, am.index("file2")], [0.3, am.index("export-dialog")],
                                [k(79, "kind"), am.index("export-target")], [0.85, am.index("exported")]],
           cam((0.0, menu), (0.25, menu), (0.35, dialog), (1.0, dialog)), **I, caption="Export as MP3")
    local, mobile = about.marks["am-local-box"], about.marks["am-mobile-box"]
    screen(L(80), "about", [[0.0, about.index("am-local")]], cam([320, 180, 640], [320, 185, 624]), **I, cursor=False,
           highlights=[hl(local, 0.15)], caption="The maker says: runs entirely in your browser")
    screen(L(81), "about", [[0.0, about.index("am-mobile")]], cam([320, 190, 640], [320, 195, 590]), **I, cursor=False,
           highlights=[hl(mobile, 0.15)], caption="The catch: not great on phones yet",
           tags=[tag("THE CATCH", 1620, 160, 0.0, 1.0, "red", 48)])
