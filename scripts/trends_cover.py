#!/usr/bin/env python3
"""Draw the 1200x630 cover image for a Daily Trends day page.

Usage:  python3 scripts/trends_cover.py blog_posts/daily-trends/2026-11-28.md
Writes: img/daily-trends/<trend_date>.png  (the path the page's `image:` front matter points to)

Everything on the cover comes from the page's own front matter, so the picture always matches
the text: `trend_date`, `headline`, `tags` (up to 5, as pills) and `highlight` (the one story of
the day: `title`, `detail`, `source`, drawn as a card on the right). The background hue rotates with the day of the year, so every day looks a little different.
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

    # tag pills: up to 5, wrapping onto a second row
    tag_f, x, y = font(MONO, 21), L, max(y + 24, 380)
    rows = 1
    for t in (fm.get("tags") or [])[:5]:
        label = "#" + str(t).replace(" ", "-")
        tw = d.textlength(label, font=tag_f)
        if x + tw + 28 > 700:
            if rows == 2:
                break
            rows, x, y = 2, L, y + 54
        d.rounded_rectangle([x, y, x + tw + 28, y + 42], radius=21, outline=accent2, width=2)
        d.text((x + 14, y + 9), label, font=tag_f, fill=accent2)
        x += tw + 40

    # "highlight of the day": the one story that mattered most, with its source
    hl = fm.get("highlight") or {}
    if hl.get("title"):
        cx, cy, cw, ch = 744, 64, 392, 474
        panel = tuple(max(0, c - 18) for c in bottom)
        d.rounded_rectangle([cx, cy, cx + cw, cy + ch], radius=22, fill=panel, outline=accent2, width=2)
        d.rounded_rectangle([cx, cy, cx + 8, cy + ch], radius=4, fill=accent)
        px0, inner = cx + 34, cw - 60
        d.text((px0, cy + 30), "★ HIGHLIGHT OF THE DAY", font=font(MONO, 20), fill=accent)
        det_f = font(REG, 22)
        for size in (31, 28, 25):            # shrink the title until it fits in 4 lines
            title_f = font(BOLD, size)
            lines = wrap(d, str(hl["title"]), title_f, inner, 99)
            if len(lines) <= 4:
                break
        yy = cy + 74
        for ln in wrap(d, str(hl["title"]), title_f, inner, 4):
            d.text((px0, yy), ln, font=title_f, fill=white)
            yy += int(size * 1.3)
        yy += 16
        room = max(1, (cy + ch - 70 - yy) // 30)
        for ln in wrap(d, str(hl.get("detail", "")), det_f, inner, min(5, room)):
            d.text((px0, yy), ln, font=det_f, fill=soft)
            yy += 30
        if hl.get("source"):
            src_f = font(MONO, 17)
            src = wrap(d, "Source: " + str(hl["source"]), src_f, inner, 2)
            for i, ln in enumerate(src):
                d.text((px0, cy + ch - 24 - 24 * (len(src) - i)), ln, font=src_f, fill=accent2)

    d.line([(L, H - 74), (W - L, H - 74)], fill=tuple(min(255, c + 40) for c in top), width=1)
    d.text((L, H - 56), "jaskamalkainth.github.io · daily trends", font=font(MONO, 22), fill=soft)
    d.text((W - L, H - 56), "AI-generated · every source linked", font=font(MONO, 22), fill=soft, anchor="ra")

    out_dir = os.path.join(ROOT, "img", "daily-trends")
    os.makedirs(out_dir, exist_ok=True)
    out = os.path.join(out_dir, f"{day.isoformat()}.png")
    img.save(out, optimize=True)
    print(os.path.relpath(out, ROOT))


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
