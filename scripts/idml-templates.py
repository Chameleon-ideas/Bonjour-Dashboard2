"""Page templates from an InDesign issue (IDML), for the Hub's print page editor.

  python3 -I scripts/idml-templates.py <paper> [--skip 10,11] <issue.idml> [<issue.idml> ...] > src/lib/printTemplates/<paper>.json

<paper> is the Hub's paper id (metropolitain, regional, rempart, laction). --skip leaves out pages that are fixed
features in the paper's design (Le Metropolitain: 10 = syndicated science page, 11 = puzzles and horoscope). In InDesign, File > Export > InDesign Markup
(IDML) makes the .idml from an .indd. Only the page geometry is read: where each story (headline, columns, photos,
captions) and each ad sits. No text, photo or ad from the issue is kept.

Units are the editor's (public/prod.js): text columns t/w (5 a page), ad columns x/w (10 a page) and agate rows y/h
(200 a page, 5.04 pt each, from the top of the live area). Built from Le Metropolitain's specs: 11 x 15 in page,
10.5 x 14 in live area at 18/36 pt, 5 text columns of 140 pt with 14 pt gutters.
How a file is recognised: placed PDF = ad, JPEG/TIFF/PNG = photo, EPS = puzzle (fixed feature, left out).
"""
import json, os, re, sys, tempfile, zipfile
import xml.etree.ElementTree as ET
from urllib.parse import unquote

LIVE_X, LIVE_Y, LIVE_W, LIVE_H = 18.0, 36.0, 756.0, 1008.0
TCOLS, COLS, LINES = 5, 10, 200
AGATE = LIVE_H / LINES
TPITCH = (LIVE_W + 14.0) / TCOLS      # 154 pt: one text column and its gutter
APITCH = (LIVE_W + 9.5) / COLS        # the rate card's ad column
HEADER_ROWS, MAST_ROWS = 5, 23        # page header band; masthead on page 1
MIN_PHOTO, MIN_TEXT = 40.0, 20.0


def mat(s):
    return [float(x) for x in (s or "1 0 0 1 0 0").split()]


def mul(m, n):
    a, b, c, d, e, f = m
    A, B, C, D, E, F = n
    return [a * A + b * C, a * B + b * D, c * A + d * C, c * B + d * D, e * A + f * C + E, e * B + f * D + F]


def app(m, x, y):
    a, b, c, d, e, f = m
    return a * x + c * y + e, b * x + d * y + f


def bbox(el, m):
    pts = [app(m, *[float(v) for v in pp.get("Anchor").split()]) for pp in el.iter("PathPointType")]
    if not pts:
        return None
    xs, ys = zip(*pts)
    return [min(xs), min(ys), max(xs), max(ys)]


def read_issue(path):
    """Pages with their frames, in page points (top-left of the page = 0,0)."""
    tmp = tempfile.mkdtemp()
    with zipfile.ZipFile(path) as z:
        names = [n for n in z.namelist() if n.startswith(("Spreads/", "Stories/")) and n.endswith(".xml") and ".." not in n]
        z.extractall(tmp, names)
    story_len = {}
    for f in os.listdir(os.path.join(tmp, "Stories")):
        sid = f[len("Story_"):-4]
        story_len[sid] = len("".join(c.text or "" for c in ET.parse(os.path.join(tmp, "Stories", f)).iter("Content")).strip())
    pages = []
    for f in sorted(os.listdir(os.path.join(tmp, "Spreads"))):
        spread = ET.parse(os.path.join(tmp, "Spreads", f)).getroot().find("Spread")
        sm = mat(spread.get("ItemTransform"))
        here = []
        for pg in spread.findall("Page"):
            gb = [float(v) for v in pg.get("GeometricBounds").split()]
            pm = mul(mat(pg.get("ItemTransform")), sm)
            x0, y0 = app(pm, gb[1], gb[0])
            x1, _ = app(pm, gb[3], gb[2])
            here.append({"n": int(pg.get("Name")), "x0": x0, "y0": y0, "x1": x1, "items": []})

        def walk(el, m):
            for ch in el:
                if ch.tag not in ("TextFrame", "Rectangle", "Group"):
                    continue
                cm = mul(mat(ch.get("ItemTransform")), m)
                if ch.tag == "Group":
                    walk(ch, cm)
                    continue
                bb = bbox(ch, cm)
                if not bb:
                    continue
                cx = (bb[0] + bb[2]) / 2
                p = next((p for p in here if p["x0"] - 1 <= cx <= p["x1"] + 1), None)
                if not p:
                    continue
                box = [bb[0] - p["x0"], bb[1] - p["y0"], bb[2] - p["x0"], bb[3] - p["y0"]]
                if ch.tag == "TextFrame":
                    sid = ch.get("ParentStory")
                    p["items"].append({"kind": "text", "box": box, "story": sid, "len": story_len.get(sid, 0)})
                else:
                    link = "".join(unquote(l.get("LinkResourceURI", "")).split("/")[-1] for l in ch.iter("Link")).lower()
                    kind = "ad" if link.endswith(".pdf") else "puzzle" if link.endswith(".eps") else "photo" if link else ""
                    if kind:
                        p["items"].append({"kind": kind, "box": box})
        walk(spread, sm)
        pages += here
    return sorted(pages, key=lambda p: p["n"])


def rows(y0, y1):
    a = max(0, round((y0 - LIVE_Y) / AGATE))
    b = min(LINES, round((min(y1, LIVE_Y + LIVE_H) - LIVE_Y) / AGATE))
    return a, b


def tcols(x0, x1):
    a = max(0, round((x0 - LIVE_X) / TPITCH))
    b = min(TCOLS, max(a + 1, round((x1 - LIVE_X + 14.0) / TPITCH)))
    return a, b


def acols(x0, x1):
    a = max(0, round((x0 - LIVE_X) / APITCH))
    b = min(COLS, max(a + 1, round((x1 - LIVE_X + 9.5) / APITCH)))
    return a, b


def gap(a, b):
    """Vertical distance between two boxes that share some width; None if they do not."""
    if min(a[2], b[2]) - max(a[0], b[0]) <= 4:
        return None
    return max(0.0, b[1] - a[3], a[1] - b[3])


def template(page, issue_tag):
    n, items = page["n"], page["items"]
    top = MAST_ROWS if n == 1 else HEADER_ROWS
    # Stories: threaded text that is long enough to be an article (headlines, captions and bylines are short).
    bodies = {}
    for i in items:
        if i["kind"] == "text" and i["len"] >= 300 and (i["box"][2] - i["box"][0]) >= MIN_TEXT:
            bodies.setdefault(i["story"], []).append(i["box"])
    if not bodies:
        return None
    parts = {sid: list(bs) for sid, bs in bodies.items()}
    # Headlines, captions, short texts and photos join the nearest story that shares their width. In passes, so a
    # photo above a headline reaches the story through the headline.
    loose = [i for i in items if (i["kind"] == "photo" and min(i["box"][2] - i["box"][0], i["box"][3] - i["box"][1]) >= MIN_PHOTO)
             or (i["kind"] == "text" and i["story"] not in bodies)]
    for _ in range(4):
        left = []
        for i in loose:
            best = None
            for sid, bs in parts.items():
                for b in bs:
                    g = gap(i["box"], b)
                    if g is None:
                        continue
                    key = (g, 0 if b[1] >= i["box"][1] - 4 else 1)  # a headline sits above its story
                    if best is None or key < best[0]:
                        best = (key, sid)
            if best and best[0][0] < 60:
                parts[best[1]].append(i["box"])
            else:
                left.append(i)
        if len(left) == len(loose):
            break
        loose = left

    # Grid of text columns x agate rows: ads first, then stories (biggest first) take what is still free.
    grid = [[None] * LINES for _ in range(TCOLS)]
    ads = []
    for i in items:
        if i["kind"] != "ad":
            continue
        x0, x1 = acols(i["box"][0], i["box"][2])
        y0, y1 = rows(i["box"][1], i["box"][3])
        y0 = max(y0, top)
        if y1 - y0 < 8:
            continue
        ads.append({"kind": "ad", "x": x0, "w": x1 - x0, "y": y0, "h": y1 - y0})
        for t in range(x0 // 2, (x1 + 1) // 2):
            for r in range(y0, y1):
                grid[t][r] = "ad"

    def area(sid):
        return sum((b[2] - b[0]) * (b[3] - b[1]) for b in parts[sid])

    stories = []
    for k, sid in enumerate(sorted(parts, key=area, reverse=True)):
        for b in parts[sid]:
            t0, t1 = tcols(b[0], b[2])
            y0, y1 = rows(b[1], b[3])
            for t in range(t0, t1):
                for r in range(max(y0, top), y1):
                    if grid[t][r] is None:
                        grid[t][r] = k
        # Each column: from its first to its last cell of this story, without crossing anything else's.
        runs = []
        for t in range(TCOLS):
            mine = [r for r in range(LINES) if grid[t][r] == k]
            if not mine:
                runs.append(None)
                continue
            best, s0 = None, None
            for r in range(mine[0], mine[-1] + 2):
                free = r <= mine[-1] and grid[t][r] in (k, None)
                if free and s0 is None:
                    s0 = r
                if not free and s0 is not None:
                    seg = [x for x in range(s0, r) if grid[t][x] == k]
                    if seg and (best is None or len(seg) > best[2]):
                        best = (seg[0], seg[-1] + 1, len(seg))
                    s0 = None
            runs.append(best[:2] if best else None)
        for t, run in enumerate(runs):
            if run:
                for r in range(run[0], run[1]):
                    grid[t][r] = k
        # Neighbouring columns within a few lines of each other line up, when the space is free.
        for t in range(1, TCOLS):
            a, b = runs[t - 1], runs[t]
            if a and b and abs(a[0] - b[0]) <= 6 and abs(a[1] - b[1]) <= 6:
                u = (min(a[0], b[0]), max(a[1], b[1]))
                if all(grid[c][r] in (k, None) for c in (t - 1, t) for r in range(*u)):
                    runs[t - 1] = runs[t] = u
                    for c in (t - 1, t):
                        for r in range(*u):
                            grid[c][r] = k
        frames = []
        for t, run in enumerate(runs):
            if not run or run[1] - run[0] < 12:
                continue
            if frames and frames[-1]["t"] + frames[-1]["w"] == t and (frames[-1]["y"], frames[-1]["y"] + frames[-1]["h"]) == run:
                frames[-1]["w"] += 1
            else:
                frames.append({"t": t, "w": 1, "y": run[0], "h": run[1] - run[0]})
        if frames:
            # The frame that starts highest (then leftmost) carries the headline: it goes first.
            frames.sort(key=lambda f: (f["y"], f["t"]))
            stories.append({"kind": "story", "frames": frames})
    if not stories:
        return None
    photos = sum(1 for i in items if i["kind"] == "photo" and min(i["box"][2] - i["box"][0], i["box"][3] - i["box"][1]) >= MIN_PHOTO)
    desc = [f"{len(stories)} {'story' if len(stories) == 1 else 'stories'}"]
    if ads:
        desc.append(f"{len(ads)} {'ad' if len(ads) == 1 else 'ads'}")
    if photos:
        desc.append(f"{photos} {'photo' if photos == 1 else 'photos'}")
    return {
        "id": f"{issue_tag}-p{n}",
        "name": f"{'Front page' if n == 1 else 'Page ' + str(n)} · {issue_tag[-5:-3]}/{issue_tag[-2:]} · {', '.join(desc)}",
        "front": n == 1,
        "source": f"InDesign, page {n}",
        "slots": stories + ads,
    }


def main():
    args = sys.argv[1:]
    skip = set()
    if "--skip" in args:
        k = args.index("--skip")
        skip = {int(v) for v in args[k + 1].split(",")}
        del args[k:k + 2]
    paper, files = (args[0], args[1:]) if args else ("", [])
    if not re.fullmatch(r"[a-z]+", paper) or not files:
        sys.exit(__doc__)
    out = []
    for f in files:
        m = re.search(r"(20\d\d)(\d\d)(\d\d)", os.path.basename(f))
        tag = f"{paper}-{m.group(1)}-{m.group(2)}-{m.group(3)}" if m else paper
        pages = read_issue(f)
        for p in pages:
            if p["n"] in skip:
                continue
            t = template(p, tag)
            if t:
                out.append(t)
    json.dump({"paper": paper, "templates": out}, sys.stdout, ensure_ascii=False, indent=1)
    sys.stdout.write("\n")
    print(f"{len(out)} templates", file=sys.stderr)


if __name__ == "__main__":
    main()
