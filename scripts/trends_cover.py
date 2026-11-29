#!/usr/bin/env python3
"""Draw the 1200x630 cover image for a Daily Trends day page.

Usage:  python3 scripts/trends_cover.py blog_posts/daily-trends/2026-11-28.md
Writes: img/daily-trends/<trend_date>.png  (the path the page's `image:` front matter points to)

Everything on the cover comes from the page's own front matter, so the picture always matches
the text: `trend_date`, `headline`, `tags` (first 3) and `stats` (counts per section, drawn as
bars). The background hue rotates with the day of the year, so every day looks a little different.
Needs Pillow and PyYAML; uses Inter / JetBrains Mono when installed, DejaVu otherwise.
"""
import colorsys
import datetime as dt
import os
import sys

import yaml
from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 630
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

FONT_DIRS = ["/usr/share/fonts", "/usr/local/share/fonts", os.path.expanduser("~/.fonts"),
             "/Library/Fonts", "/System/Library/Fonts"]


def find_font(names):
    for d in FONT_DIRS:
        for dirpath, _, files in os.walk(d):
            for n in names:
                if n in files:
                    return os.path.join(dirpath, n)
    return None


BOLD = find_font(["Inter-Bold.otf", "Inter-Bold.ttf", "InterDisplay-Bold.otf", "DejaVuSans-Bold.ttf"])
SEMI = find_font(["Inter-SemiBold.otf", "Inter-SemiBold.ttf", "DejaVuSans-Bold.ttf"])
REG = find_font(["Inter-Regular.otf", "Inter-Regular.ttf", "DejaVuSans.ttf"])
MONO = find_font(["JetBrainsMono-Medium.ttf", "JetBrainsMono-Regular.ttf", "DejaVuSansMono.ttf"])


def font(path, size):
    return ImageFont.truetype(path, size) if path else ImageFont.load_default()


def front_matter(path):
    text = open(path, encoding="utf-8").read()
    if not text.startswith("---"):
        sys.exit(f"{path}: no front matter")
    return yaml.safe_load(text.split("---", 2)[1])


def wrap(draw, text, fnt, width, max_lines):
    words, lines, cur = text.split(), [], ""
    for w in words:
        trial = (cur + " " + w).strip()
        if draw.textlength(trial, font=fnt) <= width:
            cur = trial
        else:
            lines.append(cur)
            cur = w
    lines.append(cur)
    if len(lines) > max_lines:
        lines = lines[:max_lines]
        while draw.textlength(lines[-1] + "…", font=fnt) > width:
            lines[-1] = lines[-1].rsplit(" ", 1)[0]
        lines[-1] += "…"
    return lines


def rgb(h, s, v):
    return tuple(int(c * 255) for c in colorsys.hsv_to_rgb(h % 1, s, v))


def main(path):
    fm = front_matter(path)
    day = fm["trend_date"]
    if isinstance(day, str):
        day = dt.date.fromisoformat(day)
    hue = (day.timetuple().tm_yday * 37 % 360) / 360  # a different, stable hue per day

    img = Image.new("RGB", (W, H))
    px = img.load()
    top, bottom = rgb(hue, .55, .22), rgb(hue + .08, .65, .09)
    for y in range(H):
        u = y / (H - 1)
        row = tuple(int(top[i] + (bottom[i] - top[i]) * u) for i in range(3))
        for x in range(W):
            px[x, y] = row
    d = ImageDraw.Draw(img)
    accent = rgb(hue + .5, .45, 1.0)       # complementary, bright: readable on the dark background
    accent2 = rgb(hue + .5, .35, .85)
    white, soft = (245, 247, 252), (200, 208, 226)

    # faint grid, like the site's "graph" background
    for x in range(0, W, 40):
        d.line([(x, 0), (x, H)], fill=tuple(min(255, c + 10) for c in top), width=1)
    for y in range(0, H, 40):
        d.line([(0, y), (W, y)], fill=tuple(min(255, c + 10) for c in top), width=1)

    L = 64
    d.text((L, 56), "DAILY TRENDS · AI & TECH", font=font(MONO, 24), fill=accent)
    d.text((L, 96), day.strftime("%b %-d, %Y"), font=font(BOLD, 64), fill=white)

    head_f = font(SEMI, 44)
    y = 196
    for ln in wrap(d, fm.get("headline", ""), head_f, 640, 3):
        d.text((L, y), ln, font=head_f, fill=white)
        y += 56

    # tag pills
    tag_f, x, y = font(MONO, 22), L, max(y + 24, 400)
    for t in (fm.get("tags") or [])[:3]:
        label = "#" + str(t).replace(" ", "-")
        tw = d.textlength(label, font=tag_f)
        if x + tw + 32 > 720:
            break
        d.rounded_rectangle([x, y, x + tw + 28, y + 42], radius=21, outline=accent2, width=2)
        d.text((x + 14, y + 8), label, font=tag_f, fill=accent2)
        x += tw + 44

    # "the day in numbers": one bar per section, length = item count from front matter `stats`
    stats = fm.get("stats") or {}
    labels = {"stories": "top stories", "launches": "launches", "discussions": "discussions",
              "repos": "repos", "rounds": "funding rounds", "papers": "papers"}
    items = [(labels.get(k, k), int(v)) for k, v in stats.items()][:6]
    if items:
        bx, by, bw = 780, 92, 340
        d.text((bx, by - 36), "the day in numbers", font=font(MONO, 22), fill=soft)
        mx = max(v for _, v in items) or 1
        lab_f, num_f = font(REG, 22), font(BOLD, 26)
        row = min(64, 400 // len(items))
        for i, (lab, v) in enumerate(items):
            yy = by + i * row
            d.text((bx, yy), lab, font=lab_f, fill=soft)
            barw = max(6, int((bw - 50) * v / mx))
            d.rounded_rectangle([bx, yy + 30, bx + barw, yy + 44], radius=7, fill=accent)
            d.text((bx + barw + 12, yy + 22), str(v), font=num_f, fill=white)

    d.line([(L, H - 74), (W - L, H - 74)], fill=tuple(min(255, c + 40) for c in top), width=1)
    d.text((L, H - 56), "jaskamalkainth.github.io/blog_posts/daily-trends", font=font(MONO, 22), fill=soft)
    d.text((W - L, H - 56), "every source linked", font=font(MONO, 22), fill=soft, anchor="ra")

    out_dir = os.path.join(ROOT, "img", "daily-trends")
    os.makedirs(out_dir, exist_ok=True)
    out = os.path.join(out_dir, f"{day.isoformat()}.png")
    img.save(out, optimize=True)
    print(os.path.relpath(out, ROOT))


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
