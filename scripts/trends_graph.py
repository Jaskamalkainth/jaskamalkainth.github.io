#!/usr/bin/env python3
"""Build the Daily Trends knowledge graph: _data/trends_graph.json.

    python3 scripts/trends_graph.py            # rebuild the file
    python3 scripts/trends_graph.py --check    # validate; fail if the file is missing or out of date
    python3 scripts/trends_graph.py --items chip export   # list item ids whose text has all these words
    python3 scripts/trends_graph.py --suggest 2026-12-24  # that day's items that may continue a story,
                                                           # and those that may state a relationship

Inputs (edit these, never the output):
  blog_posts/daily-trends/<date>.md   every item, its text and its source links
  _data/trends_topics.yml             names to recognise (`topics:`) and their `kind`
  _data/trends_stories.yml            hand-kept: storylines, extra nodes, typed links

An item's id is "<date>#<slug>", with the same slug as the page's #item-<slug> anchor. Dates and
sources always come from the item, so a story or link only has to name the item that proves it.
Needs PyYAML (already used by trends_cover.py).
"""
import itertools
import json
import re
import sys
from datetime import date as Date
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
DAYS = ROOT / "blog_posts" / "daily-trends"
OUT = ROOT / "_data" / "trends_graph.json"
RELATIONS = {
    "released", "built_on", "beats", "funds", "acquires", "partners_with", "supplies",
    "regulates", "investigates", "sues", "restricts", "criticises", "evaluates",
}
KINDS = {"company", "model", "evaluator", "government", "topic"}
ACTIVE_DAYS = 7  # a story with no beat for longer than this is "quiet"
SKIP_SECTIONS = ("Worth a closer look",)  # repeats items from the sections above
# Wording that often states a relationship: --suggest shows these items, a person or agent decides.
RELATION_WORDS = re.compile(
    r"\b(?:acquir\w+|buys|bought|invest(?:s|ed|ment)|backed|participating|su(?:es|ed)|lawsuit|partner(?:s|ed|ing|ship)"
    r"|built (?:on|with)|based on|fine-tuned|supplies|pays|bans|banned|blocks|restricts|investigat\w+|interim order"
    r"|fined|settles|criticis\w+|criticiz\w+|audit\w*|evaluat\w+)\b", re.I)
MIN_TOGETHER = 3  # a "mentioned together" link needs this many items

MD_LINK = re.compile(r"\[([^\]]*)\]\((https?://[^)\s]+)\)")
LIST_ITEM = re.compile(r"^(?:[-*]|\d+\.)\s+(.*)")


def plain(md):
    return re.sub(r"[*`]", "", MD_LINK.sub(r"\1", md)).strip()


def slug(text):
    """Same as slug() in daily-trends-day.js."""
    return re.sub(r"^-|-$", "", re.sub(r"[^a-z0-9]+", "-", text.lower()))[:60]


def split_page(path):
    _, front, body = re.split(r"^---\s*$", path.read_text(encoding="utf-8"), maxsplit=2, flags=re.M)
    return yaml.safe_load(front), body


def parse_items(date, body):
    section, blocks = "", []
    for line in body.splitlines():
        if line.startswith("## "):
            section = line[3:].strip()
        elif section and not section.startswith(SKIP_SECTIONS):
            m = LIST_ITEM.match(line)
            if m:
                blocks.append([section, m.group(1), False])
            elif line.startswith("|") and not re.match(r"^\|[\s:|-]+\|$", line):
                blocks.append([section, line.strip().strip("|"), True])
            elif line.startswith("  ") and line.strip() and blocks and not blocks[-1][2]:
                blocks[-1][1] += " " + line.strip()
    items = []
    for section, md, row in blocks:
        links = MD_LINK.findall(md)
        if row:
            cells = [c.strip() for c in md.split("|")]
            if not links:
                continue  # header row
            title, text = plain(cells[0]), ". ".join(plain(c) for c in cells[1:])
        else:
            bold = re.match(r"\*\*(.+?)\*\*", md)
            title = plain(bold.group(1)) if bold else plain(md)
            # Drop the closing "([Source](url), via ...)"; sources are kept separately.
            rest = md[bold.end():] if bold else ""
            text = plain(re.sub(r"\s*\((?:via )?\[[^\]]*\]\(https?://[^)]*\)(?:[^()]|\([^)]*\))*\)\.?\s*$", "", rest))
        if not links:
            continue
        sources = []
        for name, url in links:
            if url not in [s["url"] for s in sources]:
                sources.append({"name": plain(name), "url": url})
        items.append({
            "id": f"{date}#{slug(title)}", "date": date, "section": section,
            "title": title.rstrip(".,"), "text": text.lstrip(" .,"), "sources": sources[:3],
        })
    return items


def matcher(terms):
    # Case-sensitive whole words; a trailing number still counts ("Qwen4"), as on the hub.
    return re.compile(r"(?<![A-Za-z0-9])(?:" + "|".join(map(re.escape, terms)) + r")(?![A-Za-z])")


def build():
    errors = []
    topics = yaml.safe_load((ROOT / "_data/trends_topics.yml").read_text(encoding="utf-8"))["topics"]
    curated = yaml.safe_load((ROOT / "_data/trends_stories.yml").read_text(encoding="utf-8"))

    items, days = {}, []
    for path in sorted(DAYS.glob("20*.md")):
        front, body = split_page(path)
        date = path.stem
        days.append({"date": date, "headline": front.get("headline", "")})
        for item in parse_items(date, body):
            items.setdefault(item["id"], item)

    nodes, matchers = {}, {}
    for t in topics + (curated.get("nodes") or []):
        nid = slug(t["tag"])
        if nid in nodes:
            errors.append(f"node '{t['tag']}' is defined twice")
        if t.get("kind") not in KINDS:
            errors.append(f"'{t['tag']}': kind must be one of {', '.join(sorted(KINDS))}")
        nodes[nid] = {"id": nid, "name": t["tag"], "kind": t.get("kind")}
        # Other words that lead to this name, so the map's search finds Anthropic from "claude".
        aka = list({w.lower(): w for w in reversed(t["terms"]) if w.lower() != t["tag"].lower()}.values())[::-1]
        if aka:
            nodes[nid]["aka"] = aka
        matchers[nid] = matcher(t["terms"])

    pairs = {}
    for item in items.values():
        text = item["title"] + " " + item["text"]
        item["nodes"] = [n for n, rx in matchers.items() if rx.search(text)]
        # Named in the title: the item is about it, not just mentioning it.
        item["about"] = [n for n in item["nodes"] if matchers[n].search(item["title"])]
        for a, b in itertools.combinations(sorted(item["nodes"]), 2):
            pairs.setdefault((a, b), []).append(item["id"])

    def known_item(ref, where):
        if ref not in items:
            errors.append(f"{where}: no item '{ref}' (find ids with --items <words>)")
        return ref in items

    def known_node(name, where):
        if slug(name) not in nodes:
            errors.append(f"{where}: unknown name '{name}' (add it to `nodes:`)")
        return slug(name)

    links = []
    for i, l in enumerate(curated.get("links") or [], 1):
        where = f"link {i} ({l.get('from')} {l.get('rel')} {l.get('to')})"
        if l.get("rel") not in RELATIONS:
            errors.append(f"{where}: rel must be one of {', '.join(sorted(RELATIONS))}")
        a, b = known_node(l["from"], where), known_node(l["to"], where)
        if known_item(l["item"], where):
            links.append({"from": a, "rel": l["rel"], "to": b, "items": [l["item"]]})

    stories, seen = [], set()
    for s in curated.get("stories") or []:
        where = f"story '{s['id']}'"
        if s["id"] in seen:
            errors.append(f"{where} is defined twice")
        seen.add(s["id"])
        beats = [b for b in s["beats"] if known_item(b["item"], where)]
        beats.sort(key=lambda b: b["item"][:10])
        cast = [known_node(n, where) for n in s["cast"]]
        if not beats:
            errors.append(f"{where} has no beats")
            continue
        age = (Date.fromisoformat(days[-1]["date"]) - Date.fromisoformat(beats[-1]["item"][:10])).days
        status = "closed" if s.get("closed") else "active" if age <= ACTIVE_DAYS else "quiet"
        stories.append({
            "id": s["id"], "title": s["title"], "status": status, "summary": s["summary"],
            "cast": cast, "first": beats[0]["item"][:10], "last": beats[-1]["item"][:10],
            "days": sorted({b["item"][:10] for b in beats}),
            "beats": [{
                "date": b["item"][:10], "slug": b["item"][11:], "note": b["note"],
                "title": items[b["item"]]["title"], "sources": items[b["item"]]["sources"][:2],
            } for b in beats],
        })
    stories.sort(key=lambda s: (s["last"], len(s["beats"])), reverse=True)

    together = [{"from": a, "rel": "mentioned_with", "to": b, "items": ids}
                for (a, b), ids in sorted(pairs.items()) if len(ids) >= MIN_TOGETHER]

    used = {n for i in items.values() for n in i["nodes"]} | {n for s in stories for n in s["cast"]}
    used |= {n for l in links for n in (l["from"], l["to"])}
    linked = {i for l in links for i in l["items"]}
    graph = {
        "days": days,
        "nodes": [n for n in nodes.values() if n["id"] in used],
        "links": links + together,
        "stories": stories,
        "items": [{k: i[k] for k in ("id", "title", "text", "sources", "nodes", "about")}
                  for i in items.values() if i["nodes"] or i["id"] in linked],
    }
    return graph, items, errors


def dump(graph):
    """One record per line, so a day's change is a readable diff."""
    parts = []
    for key, rows in graph.items():
        body = ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in rows)
        parts.append(f'"{key}":[\n{body}\n]')
    return "{\n" + ",\n".join(parts) + "\n}\n"


def main(argv):
    sys.stdout.reconfigure(encoding="utf-8")
    graph, items, errors = build()
    if argv[:1] == ["--items"]:
        words = [w.lower() for w in argv[1:]]
        for i in items.values():
            if all(w in (i["title"] + " " + i["text"]).lower() for w in words):
                print(f"{i['id']}\n    {i['title']}. {i['text'][:230]}")
        return 0
    if argv[:1] == ["--suggest"]:
        for s in graph["stories"]:
            told = {f"{b['date']}#{b['slug']}" for b in s["beats"]}
            for i in items.values():
                if i["date"] == argv[1] and i["id"] not in told and len(set(i["nodes"]) & set(s["cast"])) >= 2:
                    print(f"{s['id']}?  {i['id']}\n    {i['title']}. {i['text'][:230]}")
        linked = {i for l in graph["links"] if l["rel"] != "mentioned_with" for i in l["items"]}
        for i in items.values():
            words = RELATION_WORDS.search(i["title"] + ". " + i["text"])
            if i["date"] == argv[1] and i["nodes"] and i["id"] not in linked and words:
                print(f"link? ({words.group(0)})  {i['id']}\n    {i['title']}. {i['text'][:230]}")
        return 0
    for e in errors:
        print("ERROR", e)
    if errors:
        return 1
    text = dump(graph)
    if argv[:1] == ["--check"]:
        if not OUT.exists() or OUT.read_text(encoding="utf-8") != text:
            print("ERROR _data/trends_graph.json is out of date: run python3 scripts/trends_graph.py")
            return 1
    else:
        OUT.write_text(text, encoding="utf-8", newline="\n")
    typed = sum(l["rel"] != "mentioned_with" for l in graph["links"])
    print(f"{len(graph['days'])} days, {len(items)} items, {len(graph['nodes'])} names, "
          f"{typed} typed + {len(graph['links']) - typed} co-mention links, {len(graph['stories'])} stories")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
