---
title: "AI News Storylines: How the Big Stories Unfolded"
description: "Running AI and tech stories told as timelines, from chip export curbs to AI-assisted attacks. Every step is dated and links to the daily brief and its source."
date: 2026-12-25
last_modified_at: 2026-12-25
keywords: [AI news timeline, AI chip export controls timeline, AI cyberattacks December 2026, post-quantum encryption AI, open-weight model regulation, AI shopping agents]
image: "/img/daily-trends/2026-12-24.png"
related: ["/blog_posts/daily-trends.html", "/blog_posts/daily-trends-graph.html"]
parent_title: "Daily Trends"
parent_url: "/blog_posts/daily-trends.html"
updated_from: "blog_posts/daily-trends/"
homepage: false
wide: true
---

# AI news storylines

> **In short:** A daily brief shows what happened today; this page shows how it got there. Each storyline joins items from separate days into one dated timeline, and every step links back to the brief it came from and to the original source.

<link rel="stylesheet" href="/blog_posts/experiments/daily-trends/daily-trends.css">

{%- assign g = site.data.trends_graph %}
{%- assign last_day = g.days | last %}
{%- assign from = g.days.size | minus: 30 %}{% if from < 0 %}{% assign from = 0 %}{% endif %}

<nav class="dt-storynav" aria-label="Storylines">
{%- for s in g.stories %}
  <a href="#{{ s.id }}">{{ s.title }}<span>{{ s.beats.size }} updates · last {{ s.last | date: "%b %-d" }}</span></a>
{%- endfor %}
</nav>
<p class="dt-viewlinks"><a href="/blog_posts/daily-trends-graph.html">See how the names connect →</a></p>

{%- for s in g.stories %}
<section class="dt-story" aria-labelledby="{{ s.id }}">
  <p class="dt-story-state"><span class="dt-state dt-state-{{ s.status }}">{{ s.status }}</span> {{ s.first | date: "%b %-d" }} to {{ s.last | date: "%b %-d, %Y" }}</p>
  <h2 id="{{ s.id }}">{{ s.title }}</h2>
  <p class="dt-story-sum">{{ s.summary }}</p>
  <div class="dt-strip" aria-hidden="true">
    {%- for d in g.days offset: from %}<i{% if s.days contains d.date %} class="on" title="{{ d.date | date: '%b %-d' }}"{% endif %}></i>{% endfor -%}
  </div>
  {%- assign older = s.beats.size | minus: 4 %}
  {%- if older > 0 %}
  <details class="dt-older"><summary>Show how it started ({{ older }} earlier updates)</summary>
  <ol class="dt-beats">
    {%- for b in s.beats limit: older %}
    {% include trends_beat.html b=b %}
    {%- endfor %}
  </ol></details>
  {%- else %}{% assign older = 0 %}{% endif %}
  <ol class="dt-beats">
    {%- for b in s.beats offset: older %}
    {% include trends_beat.html b=b %}
    {%- endfor %}
  </ol>
  <p class="dt-tags">{% for c in s.cast %}{% assign n = g.nodes | where: "id", c | first %}<a href="/blog_posts/daily-trends-graph.html#{{ c }}">{{ n.name }}</a>{% endfor %}<a href="/blog_posts/daily-trends-graph.html#story-{{ s.id }}">Open on the map</a></p>
</section>
{%- endfor %}

{% include trends_note.html hub=true %}
