/* Daily Trends hub: paging, topic filters and text search over every day's items.
   Without JS the page still lists every day; this only narrows what is shown. */
(function () {
  'use strict';
  var PAGE = 7, RESULT_PAGE = 8, ITEMS_PER_DAY = 3, TOP_CHIPS = 12;
  var $ = function (id) { return document.getElementById(id); };
  var grid = $('dt-index'), results = $('dt-results'), pager = $('dt-pager'), chips = $('dt-chips'),
      status = $('dt-status'), input = $('dt-q'), tools = $('dt-tools');
  if (!grid || !input) return;

  var config = JSON.parse($('dt-topics').textContent);
  var cards = [].slice.call(grid.querySelectorAll('.dt-row'));
  var months = [].slice.call(grid.querySelectorAll('.dt-month'));
  var state = { q: '', topic: '', page: 1 };
  var days = null, topics = [], loading = null, showAllChips = false;

  /* ---------- small helpers ---------- */
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function slugify(s) { return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function fmtDate(iso, long) {
    return new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US',
      long ? { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }
           : { month: 'short', day: 'numeric', timeZone: 'UTC' });
  }
  // Whole words, case-sensitive; a trailing number is allowed ("Qwen" matches "Qwen4").
  function termsRe(terms) { return new RegExp('(^|[^A-Za-z0-9])(' + terms.map(esc).join('|') + ')(?![A-Za-z])'); }
  // Every typed word must start a word in the item, in any case and order.
  function words(q) { return q.toLowerCase().split(/\s+/).map(function (w) { return w.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, ''); }).filter(Boolean); }
  function wordRe(w) { return new RegExp('(^|[^a-z0-9])' + esc(w), 'i'); }

  /* ---------- index: Markdown body -> items ---------- */
  function plain(md) {
    return md.replace(/\[([^\]]*)\]\([^)\s]*\)/g, '$1').replace(/\*\*|`/g, '').replace(/(^|\W)\*([^*]+)\*/g, '$1$2').replace(/\s+/g, ' ').trim();
  }
  function parseItem(line, section) {
    var row = /^\|\s*\[/.test(line), m = line.match(/^(?:- |\d+\. )(.*)$/);
    if (!row && !m) return null;
    var body = row ? line : m[1], sources = [], title, text;
    if (row) {
      var cells = body.replace(/^\||\|\s*$/g, '').split(/\s\|\s/);
      title = plain(cells[0]);
      text = cells.slice(1).map(plain).join(' · ');
      sources = links(cells[0]);
    } else {
      // The trailing "([Source](url), ...)" is attribution, not content: link it, don't search it.
      var tail = body.match(/\s*\(((?:via )?\[[^\]]*\]\([^)\s]*\)(?:(?!\]\().)*(?:\[[^\]]*\]\([^)\s]*\)(?:(?!\]\().)*)*)\)\.?\s*$/);
      if (tail) { sources = links(tail[1]); body = body.slice(0, tail.index); }
      else sources = links(body).slice(0, 1);
      var bold = body.match(/^\*\*(.+?)\*\*/);
      title = bold ? plain(bold[1]).replace(/\.$/, '') : '';
      text = plain(bold ? body.slice(bold[0].length) : body).replace(/^[.:]\s*/, '');
    }
    return { title: title, text: text, all: title + ' ' + text, section: section, sources: sources };
  }
  function links(md) {
    var out = [], re = /\[([^\]]*)\]\((https?:[^)\s]*)\)/g, m;
    while ((m = re.exec(md))) out.push({ name: plain(m[1]), url: m[2] });
    return out;
  }
  function parseDay(d) {
    var section = '';
    d.items = [];
    d.md.split('\n').forEach(function (line) {
      var h = line.match(/^##\s+(.*)/);
      if (h) { section = h[1]; return; }
      // The picks repeat items from the sections above.
      if (section === 'Worth a closer look') return;
      var it = parseItem(line, section);
      if (it) d.items.push(it);
    });
    d.tags = d.tags || [];
    delete d.md;
    return d;
  }
  function load() {
    if (!loading) {
      loading = fetch('/blog_posts/experiments/daily-trends/search-index.json')
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (data) { days = data.map(parseDay); buildTopics(); })
        .catch(function (e) { loading = null; throw e; });
    }
    return loading;
  }

  /* ---------- topics ---------- */
  function buildTopics() {
    var tags = [];
    days.forEach(function (d) { d.tags.forEach(function (t) { if (tags.indexOf(t) < 0) tags.push(t); }); });
    topics = tags.map(function (t) {
      return { name: t, tag: t, re: termsRe((config.themes || {})[t] || [t]) };
    }).concat((config.topics || []).map(function (t) { return { name: t.tag, re: termsRe(t.terms) }; }));
    topics.forEach(function (t) {
      t.slug = slugify(t.name);
      t.days = days.filter(function (d) {
        return t.tag ? d.tags.indexOf(t.tag) >= 0 : d.items.some(function (i) { return t.re.test(i.all); });
      }).length;
    });
    topics = topics.filter(function (t) { return t.days; }).sort(function (a, b) { return b.days - a.days || a.name.localeCompare(b.name); });
  }
  function currentTopic() { return topics.filter(function (t) { return t.slug === state.topic; })[0]; }

  function renderChips() {
    chips.textContent = '';
    chips.classList.toggle('dt-all', showAllChips);
    topics.forEach(function (t, i) {
      var on = t.slug === state.topic;
      if (!showAllChips && i >= TOP_CHIPS && !on) return;
      var b = el('button', 'dt-chip', '#' + t.name.replace(/ /g, '-'));
      b.type = 'button';
      b.dataset.topic = t.slug;
      b.setAttribute('aria-pressed', on);
      b.setAttribute('aria-label', t.name + ', ' + plural(t.days, 'day'));
      b.appendChild(el('span', '', t.days));
      chips.appendChild(b);
    });
    if (topics.length > TOP_CHIPS) {
      var more = el('button', 'dt-chip dt-chip-more', showAllChips ? 'Fewer topics' : 'All ' + topics.length + ' topics');
      more.type = 'button';
      more.setAttribute('aria-expanded', showAllChips);
      chips.appendChild(more);
    }
  }

  /* ---------- search ---------- */
  function search() {
    var topic = currentTopic(), res = words(state.q).map(wordRe), out = [];
    days.forEach(function (d) {
      if (topic && topic.tag && d.tags.indexOf(topic.tag) < 0) return;
      var hits = d.items.filter(function (i) {
        if (!res.every(function (r) { return r.test(i.all); })) return false;
        // A day tag already picked the day, so a typed query isn't narrowed to the tag's terms.
        return !topic || (topic.tag && res.length) || topic.re.test(i.all);
      });
      if (!hits.length && !(topic && topic.tag && !res.length)) return;
      // Items that name it in the title first; otherwise keep the brief's own order.
      var inTitle = function (i) {
        return (res.length ? res.every(function (r) { return r.test(i.title); }) : topic.re.test(i.title)) ? 0 : 1;
      };
      hits = hits.map(function (i, n) { return [inTitle(i), n, i]; })
        .sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).map(function (x) { return x[2]; });
      out.push({ day: d, hits: hits });
    });
    return out;
  }

  function mark(node, text, re) {
    var last = 0, m;
    re.lastIndex = 0;
    while ((m = re.exec(text))) {
      var start = m.index + m[1].length;
      node.appendChild(document.createTextNode(text.slice(last, start)));
      node.appendChild(el('mark', '', m[2]));
      last = re.lastIndex = start + m[2].length;
    }
    node.appendChild(document.createTextNode(text.slice(last)));
    return node;
  }
  function snippet(text, re) {
    var MAX = 220;
    if (text.length <= MAX) return text;
    re.lastIndex = 0;
    var m = re.exec(text), from = m ? Math.max(0, m.index - 80) : 0;
    if (from) from = text.indexOf(' ', from) + 1;
    var to = text.length;
    if (from + MAX < to) to = Math.max(text.lastIndexOf(' ', from + MAX), m ? m.index + m[0].length : 0);
    return (from ? '… ' : '') + text.slice(from, to) + (to < text.length ? ' …' : '');
  }
  // daily-trends-day.js finds the item by this slug, opens its fold and scrolls to it.
  function itemUrl(day, item) {
    return day.url + '#item-' + slugify(item.title || item.text).slice(0, 60);
  }

  function renderItem(day, item, re) {
    var li = el('li', 'dt-hit'), p = el('p', 'dt-hit-title'), a = el('a');
    a.href = itemUrl(day, item);
    mark(a, item.title || snippet(item.text, re), re);
    p.appendChild(a);
    li.appendChild(p);
    if (item.title && item.text) li.appendChild(mark(el('p', 'dt-hit-text'), snippet(item.text, re), re));
    var meta = el('p', 'dt-hit-meta', item.section);
    item.sources.slice(0, 2).forEach(function (s) {
      meta.appendChild(document.createTextNode(' · '));
      var l = el('a', '', s.name + ' ↗');
      l.href = s.url;
      meta.appendChild(l);
    });
    li.appendChild(meta);
    return li;
  }
  function renderResults(found) {
    var topic = currentTopic(), ws = words(state.q);
    var re = ws.length ? new RegExp('(^|[^a-z0-9])(' + ws.map(esc).sort(function (a, b) { return b.length - a.length; }).join('|') + ')', 'gi')
                       : new RegExp(topic.re.source, 'g');
    results.textContent = '';
    found.slice((state.page - 1) * RESULT_PAGE, state.page * RESULT_PAGE).forEach(function (r) {
      var box = el('article', 'dt-day'), head = el('h2', 'dt-day-head'), a = el('a', '', r.day.headline), time = el('time', '', fmtDate(r.day.date, true));
      time.dateTime = r.day.date;
      a.href = r.day.url;
      head.appendChild(time);
      head.appendChild(a);
      box.appendChild(head);
      if (!r.hits.length) box.appendChild(el('p', 'dt-hit-text', r.day.highlight || ''));
      var ul = el('ul', 'dt-hits');
      r.hits.forEach(function (i, n) {
        var li = renderItem(r.day, i, re);
        li.hidden = n >= ITEMS_PER_DAY;
        ul.appendChild(li);
      });
      box.appendChild(ul);
      if (r.hits.length > ITEMS_PER_DAY) {
        var more = el('button', 'dt-hits-more', 'Show ' + (r.hits.length - ITEMS_PER_DAY) + ' more from this day');
        more.type = 'button';
        more.addEventListener('click', function () {
          var first = ul.querySelector('[hidden]');
          [].forEach.call(ul.children, function (li) { li.hidden = false; });
          more.remove();
          first.querySelector('a').focus();
        });
        box.appendChild(more);
      }
      results.appendChild(box);
    });
  }

  /* ---------- paging ---------- */
  function renderPager(total) {
    pager.textContent = '';
    pager.hidden = total < 2;
    if (total < 2) return;
    function btn(label, page, aria) {
      var b = el('button', 'dt-page', label);
      b.type = 'button';
      b.dataset.page = page;
      if (aria) b.setAttribute('aria-label', aria);
      b.disabled = page < 1 || page > total;
      if (page === state.page && !b.disabled) b.setAttribute('aria-current', 'page');
      pager.appendChild(b);
    }
    btn('← Newer', state.page - 1);
    var shown = 0;
    for (var p = 1; p <= total; p++) {
      if (p !== 1 && p !== total && Math.abs(p - state.page) > 1) continue;
      if (p - shown > 1) pager.appendChild(el('span', 'dt-page-gap', '…'));
      btn(String(p), p, 'Page ' + p);
      shown = p;
    }
    btn('Older →', state.page + 1);
  }
  function renderCards() {
    var from = (state.page - 1) * PAGE;
    cards.forEach(function (c, i) { c.hidden = i < from || i >= from + PAGE; });
    months.forEach(function (h) {
      var any = false;
      for (var n = h.nextElementSibling; n && !n.classList.contains('dt-month'); n = n.nextElementSibling) any = any || !n.hidden;
      h.hidden = !any;
    });
    grid.dataset.ready = '';
  }

  function setStatus(text, clear) {
    status.textContent = text;
    if (!clear) return;
    var b = el('button', 'dt-clear', 'Clear');
    b.type = 'button';
    b.addEventListener('click', function () { update({ q: '', topic: '' }); input.focus(); });
    status.appendChild(document.createTextNode(' '));
    status.appendChild(b);
  }
  function clamp(total) { state.page = Math.min(Math.max(1, state.page), Math.max(1, total)); }

  function render() {
    var active = !!(words(state.q).length || state.topic);
    if (active && !days) {
      setStatus('Searching…');
      load().then(render, function () { state.topic = ''; state.q = ''; render(); setStatus('Search could not load. Reload the page to try again.'); });
      return;
    }
    if (days) {
      if (state.topic && !currentTopic()) { state.topic = ''; active = !!words(state.q).length; }
      renderChips();
    }
    grid.hidden = active;
    results.hidden = !active;
    var total;
    if (active) {
      var found = search(), n = found.reduce(function (s, r) { return s + r.hits.length; }, 0), t = currentTopic();
      total = Math.ceil(found.length / RESULT_PAGE);
      clamp(total);
      renderResults(found);
      var what = [state.q.trim() && '“' + state.q.trim() + '”', t && '#' + t.name.replace(/ /g, '-')].filter(Boolean).join(' in ');
      setStatus(found.length
        ? what + ': ' + plural(n, 'item') + ' on ' + plural(found.length, 'day') + ', ' +
          (found.length > 1 ? 'first on ' + fmtDate(found[found.length - 1].day.date) + ', latest on ' + fmtDate(found[0].day.date) : fmtDate(found[0].day.date)) + '.'
        : 'Nothing found for ' + what + '. Try fewer or shorter words.', true);
    } else {
      total = Math.ceil(cards.length / PAGE);
      clamp(total);
      renderCards();
      setStatus('Earlier days ' + ((state.page - 1) * PAGE + 1) + '–' + Math.min(cards.length, state.page * PAGE) + ' of ' + cards.length + ', newest first.');
    }
    renderPager(total);
  }

  /* ---------- state <-> URL ---------- */
  function readUrl() {
    var p = new URLSearchParams(location.search), h = location.hash.match(/^#topic-(.+)/);
    state.q = p.get('q') || '';
    state.topic = (h && h[1]) || p.get('topic') || '';
    state.page = parseInt(p.get('page'), 10) || 1;
    input.value = state.q;
  }
  function update(change, push) {
    state.page = 1;
    Object.keys(change).forEach(function (k) { state[k] = change[k]; });
    if (input.value !== state.q) input.value = state.q;
    render();
    var p = new URLSearchParams(location.search);
    [['q', state.q.trim()], ['topic', state.topic], ['page', state.page > 1 ? state.page : '']].forEach(function (kv) {
      if (kv[1]) p.set(kv[0], kv[1]); else p.delete(kv[0]);
    });
    var s = p.toString();
    history[push ? 'pushState' : 'replaceState'](null, '', location.pathname + (s ? '?' + s : ''));
  }

  var timer;
  input.addEventListener('focus', function () { load().catch(function () {}); });
  input.addEventListener('input', function () {
    clearTimeout(timer);
    timer = setTimeout(function () { update({ q: input.value }); }, 120);
  });
  input.form.addEventListener('submit', function (e) { e.preventDefault(); clearTimeout(timer); update({ q: input.value }); });
  chips.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    var slug = b.dataset.topic;
    if (slug) update({ topic: slug === state.topic ? '' : slug }, true);
    else { showAllChips = !showAllChips; renderChips(); }
    // The chips were redrawn: keep keyboard focus where it was.
    var again = slug ? chips.querySelector('[data-topic="' + slug + '"]') : chips.querySelector('.dt-chip-more');
    if (again) { again.focus({ preventScroll: true }); again.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  });
  pager.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b || b.disabled) return;
    update({ page: +b.dataset.page }, true);
    tools.scrollIntoView();
    status.tabIndex = -1;
    status.focus({ preventScroll: true });
  });
  // A card's hashtags filter in place instead of jumping down to the timeline.
  grid.addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="#topic-"]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    update({ topic: a.getAttribute('href').slice(7), q: '' }, true);
    tools.scrollIntoView();
  });
  window.addEventListener('popstate', function () { readUrl(); render(); });

  readUrl();
  render();
  if (state.q || state.topic) {
    // Arrived from a day page's hashtag or a shared link: start at the results, below the hero.
    if (location.hash) update({ topic: state.topic });
    tools.scrollIntoView();
  }
  // Chip counts need the index; fetch it once the page has settled.
  function idle() { load().then(function () { if (!chips.children.length) renderChips(); }, function () {}); }
  if (document.readyState === 'complete') idle(); else window.addEventListener('load', idle);

  var fold = $('dt-timeline'), wrap = document.querySelector('.dt-timeline-wrap');
  if (fold) fold.addEventListener('toggle', function () { wrap.scrollLeft = wrap.scrollWidth; }); // newest days are on the right

  var upd = $('hub-updated');
  if (upd) {
    var now = new Date(), age = Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.parse(upd.dateTime)) / 864e5);
    if (age === 0 || age === 1) upd.textContent = age ? 'yesterday' : 'today';
  }
})();
