---
title: "AI News Knowledge Graph: Who Connects to Whom"
description: "An interactive map of the companies, models, regulators and stories in my daily AI briefs. Pick a name, move through time, and open the source behind any link."
date: 2026-12-25
last_modified_at: 2026-12-27
keywords: [AI knowledge graph, AI news map, AI companies connections, OpenAI Anthropic Nvidia relationships, temporal knowledge graph]
image: "/img/daily-trends/2026-12-24.png"
related: ["/blog_posts/daily-trends.html", "/blog_posts/daily-trends-stories.html"]
parent_title: "Daily Trends"
parent_url: "/blog_posts/daily-trends.html"
updated_from: "blog_posts/daily-trends/"
homepage: false
wide: true
---

# AI news knowledge graph

> **In short:** This map connects the companies, models, regulators and running stories in my daily briefs. A solid arrow is a stated relationship, such as "investigates" or "built on", and a dashed line means two names keep appearing in the same news items. Select anything to see the dated items and sources behind it.

<link rel="stylesheet" href="/blog_posts/experiments/daily-trends/daily-trends.css">

{%- assign g = site.data.trends_graph %}

<div class="kg" id="kg" hidden>
  <div class="kg-bar">
    <div class="kg-find">
      <label for="kg-q">Find a name or story</label>
      <input type="text" id="kg-q" role="combobox" aria-expanded="false" aria-controls="kg-list" aria-autocomplete="list" autocomplete="off" spellcheck="false" placeholder="Try Nvidia, Claude or chips">
      <div class="kg-list" id="kg-list" role="listbox" aria-label="Names and storylines" hidden></div>
    </div>
    <div class="kg-time">
      <label for="kg-range">News up to <output id="kg-date"></output></label>
      <div><input type="range" id="kg-range" min="0" step="1"><button type="button" class="dt-page" id="kg-play">▶ Replay</button></div>
    </div>
  </div>
  <p class="kg-day" id="kg-day"></p>
  <div class="kg-main">
    <div class="kg-stage">
      <label class="kg-check"><input type="checkbox" id="kg-co" checked> Show “mentioned together” lines</label>
      <div id="kg-canvas"></div>
      <div class="kg-legend" id="kg-legend"></div>
    </div>
    <section class="kg-panel" id="kg-panel" aria-label="Details"></section>
  </div>
  <p class="kg-hint">Select a name to move the map there, or a line to see the news behind it.</p>
</div>

<details class="dt-fold"{% comment %} the map's text version, for agents and no-JS readers {% endcomment %}>
<summary><h2>Every stated relationship, as text</h2></summary>
<ul>
{%- for l in g.links %}{% if l.rel != "mentioned_with" %}
{%- assign a = g.nodes | where: "id", l.from | first %}{% assign b = g.nodes | where: "id", l.to | first %}{% assign it = g.items | where: "id", l.items[0] | first %}{% assign ref = l.items[0] | split: "#" %}
<li>{{ a.name }} <strong>{{ l.rel | replace: "_", " " }}</strong> {{ b.name }}: <a href="/blog_posts/daily-trends/{{ ref[0] }}.html#item-{{ ref[1] }}">{{ it.title }}</a> ({{ ref[0] | date: "%b %-d, %Y" }})</li>
{%- endif %}{% endfor %}
</ul>
</details>

{% include trends_note.html hub=true %}

<script defer src="/blog_posts/experiments/daily-trends/daily-trends-graph.js"></script>
