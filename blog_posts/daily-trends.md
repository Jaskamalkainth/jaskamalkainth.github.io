---
title: "Daily AI & Tech Trends: One Crisp Brief per Day"
description: "A daily brief of what launched and trended in AI and tech: top stories, model launches, GitHub repos, funding rounds and search papers, every item sourced."
date: 2026-11-29
last_modified_at: 2026-11-29
keywords: [daily AI news, tech trends today, AI launches, trending GitHub repos, AI startup funding, retrieval and search papers]
image: "/img/daily-trends/2026-11-28.png"
related: ["/blog_posts/hnsw-explained.html", "/blog_posts/elasticsearchNotes.html"]
wide: true
updated_from: "blog_posts/daily-trends/"
faq_fold: true
faq:
  - q: "How is the Daily AI & Tech Trends brief made?"
    a: "Each morning an AI agent searches Hacker News, Reddit, X coverage, tech news, GitHub, Hugging Face and arXiv for what launched or trended the previous day. It writes a short TL;DR and detailed sections, with a link on every item, and I review the page before it is published."
  - q: "What does each daily brief cover?"
    a: "Each day has a TL;DR, the top stories, big company launches, what technical people discussed on Reddit, X and Hacker News, rising GitHub repos, notable funding rounds, new papers with a focus on retrieval, search and agents, and two or three items worth a closer look."
  - q: "Why are some days thin on news?"
    a: "Some days are quiet, such as US holidays. The brief then widens to the last 48 hours and says so at the top, rather than padding the page with older or unverified items."
---

# Daily AI and Tech Trends

> **In short:** AI and tech, one brief a day. Every item links to its source.

<link rel="stylesheet" href="/blog_posts/experiments/daily-trends/daily-trends.css">

{%- assign days = site.pages | where_exp: "p", "p.path contains 'blog_posts/daily-trends/'" | sort: "trend_date" | reverse %}

{%- assign latest = days | first %}
{%- assign hl = latest.highlight %}
<article class="dt-hero">
  <p class="dt-date"><span class="dt-badge">latest</span> <time datetime="{{ latest.trend_date | date: '%F' }}">{{ latest.trend_date | date: "%A, %b %-d" }}</time></p>
  {%- if hl.stat %}
  <p class="dt-hero-stat">{{ hl.stat }}</p>
  {%- endif %}
  <h2><a href="{{ latest.url }}">{{ hl.title | default: latest.headline }}</a></h2>
  <p class="dt-hero-detail">{{ hl.detail }}{% if hl.url %} <a href="{{ hl.url }}">{{ hl.source | default: "Source" }} ↗</a>{% endif %}</p>
  <p class="dt-hero-also">Also that day</p>
  <ul>
    {%- for item in latest.tldr offset: 1 limit: 3 %}<li>{{ item | markdownify | remove: '<p>' | remove: '</p>' | strip }}</li>{% endfor %}
  </ul>
  <p class="dt-hero-foot"><a class="dt-hero-cta" href="{{ latest.url }}">Read the full day →</a></p>
</article>

{%- assign stories = site.data.trends_graph.stories | where: "status", "active" %}
{%- if stories.size > 0 %}
<section class="dt-running" aria-labelledby="running-stories">
  <h2 id="running-stories">Running stories</h2>
  <div class="dt-cards">
  {%- for s in stories limit: 4 %}{% assign b = s.beats | last %}
    <a class="dt-card" href="/blog_posts/daily-trends-stories.html#{{ s.id }}">
      <span class="dt-card-when"><b>{{ b.date | date: "%b %-d" }}</b> update {{ s.beats.size }}</span>
      <span class="dt-card-title">{{ s.title }}</span>
      <span class="dt-card-note">{{ b.note }}</span>
      {% include trends_lane.html s=s %}
    </a>
  {%- endfor %}
  </div>
  <p class="dt-viewlinks"><a href="/blog_posts/daily-trends-stories.html">All {{ site.data.trends_graph.stories.size }} storylines →</a> <a href="/blog_posts/daily-trends-graph.html">Knowledge graph →</a></p>
</section>
{%- endif %}

<script>document.documentElement.classList.add('dt-js');</script>
<section class="dt-tools" id="dt-tools" aria-label="Search and filter the daily briefs">
  <form class="dt-search" role="search">
    <input type="search" id="dt-q" autocomplete="off" spellcheck="false" placeholder="Search every day, e.g. openai ada" aria-label="Search every daily brief" />
  </form>
  <div class="dt-chips" id="dt-chips" role="group" aria-label="Filter by topic"></div>
  <p class="dt-status" id="dt-status" role="status"></p>
</section>
<div class="dt-results" id="dt-results" hidden></div>

<div class="dt-index" id="dt-index">
{%- for d in days offset: 1 %}
  {%- assign month = d.trend_date | date: "%B %Y" %}
  {%- if month != prev_month %}<h2 class="dt-month">{{ month }}</h2>{% assign prev_month = month %}{% endif %}
  <article class="dt-row">
    <time datetime="{{ d.trend_date | date: '%F' }}"><b>{{ d.trend_date | date: "%b %-d" }}</b> {{ d.trend_date | date: "%a" }}</time>
    <div>
      <h3><a href="{{ d.url }}">{{ d.headline }}</a></h3>
      <p>{{ d.highlight.detail | default: d.tldr[0] }}</p>
      {%- if d.tags %}<p class="dt-tags">{% for t in d.tags %}<a href="#topic-{{ t | slugify }}">#{{ t | replace: ' ', '-' }}</a>{% endfor %}</p>{% endif %}
    </div>
  </article>
{%- endfor %}
</div>
<nav class="dt-pager" id="dt-pager" aria-label="Pages of daily briefs" hidden></nav>

<details class="dt-fold" id="dt-timeline">
<summary><h2>Topic timeline</h2></summary>

{%- assign days_asc = days | reverse %}
{%- assign all_tags = "" | split: "" %}
{%- for d in days %}{% if d.tags %}{% assign all_tags = all_tags | concat: d.tags %}{% endif %}{% endfor %}
{%- assign keys = "" | split: "" %}
{%- assign uniq_tags = all_tags | uniq %}
{%- for t in uniq_tags %}
  {%- assign hits = days | where_exp: "p", "p.tags contains t" %}
  {%- assign rank = 1000 | minus: hits.size %}
  {%- capture key %}{{ rank }}|{{ t }}{% endcapture %}
  {%- assign keys = keys | push: key %}
{%- endfor %}
{%- assign keys = keys | sort_natural %}

<figure class="hv dt-timeline-fig">
<p class="dt-timeline-intro">Each row is a topic, each column a day; a dot means the topic made that day's brief. Topics that keep coming back rise to the top. Select a dot to open that day.</p>
<div class="dt-timeline-wrap">
<table class="dt-timeline">
  <thead><tr><th scope="col">Topic</th>{% for d in days_asc %}<th scope="col"><a href="{{ d.url }}" title="{{ d.headline | escape }}"><span class="dt-tl-m">{{ d.trend_date | date: "%b" }}</span>{{ d.trend_date | date: "%-d" }}</a></th>{% endfor %}<th scope="col">Days</th></tr></thead>
  <tbody>
  {%- for k in keys %}
    {%- assign t = k | split: "|" | last %}
    {%- assign hits = days | where_exp: "p", "p.tags contains t" %}
    <tr id="topic-{{ t | slugify }}"><th scope="row">#{{ t | replace: ' ', '-' }}</th>
      {%- for d in days_asc %}<td>{% if d.tags contains t %}<a class="dt-dot" href="{{ d.url }}" aria-label="#{{ t }} on {{ d.trend_date | date: '%B %-d, %Y' }}: {{ d.headline | escape }}"></a>{% else %}<span class="dt-gap" aria-hidden="true"></span>{% endif %}</td>{% endfor %}
      <td class="dt-tl-n">{{ hits.size }}</td></tr>
  {%- endfor %}
  </tbody>
</table>
</div>
<figcaption><strong>Recurring topics show what's actually trending, not just what was loud for a day.</strong> Built automatically from each day's tags.</figcaption>
</figure>
</details>

{% include trends_note.html hub=true %}

<script type="application/json" id="dt-topics">{{ site.data.trends_topics | jsonify }}</script>
<script defer src="/blog_posts/experiments/daily-trends/daily-trends.js" onerror="document.documentElement.classList.remove('dt-js')"></script>
