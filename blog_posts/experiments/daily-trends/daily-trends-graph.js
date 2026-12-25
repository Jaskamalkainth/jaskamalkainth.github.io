/* Daily Trends knowledge graph (blog_posts/daily-trends-graph.md). Data: graph.json, built by
   scripts/trends_graph.py. It always shows one name or story with its neighbours, so it stays
   readable however much data there is. No libraries. */
(function () {
  'use strict';
  var root = document.getElementById('kg');
  if (!root) return;
  var $ = function (id) { return document.getElementById(id); };
  var select = $('kg-focus'), range = $('kg-range'), dateOut = $('kg-date'), play = $('kg-play'),
      co = $('kg-co'), canvas = $('kg-canvas'), panel = $('kg-panel'), legend = $('kg-legend');
  var NS = 'http://www.w3.org/2000/svg', MAX_CO = 8, PAGE = 8, STORY = 'story-';
  var data, nodes = {}, items = {}, stories = {}, scene = null, focus = '', picked = null, timer = null;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function svg(tag, attrs, parent) {
    var n = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(n);
    return n;
  }
  function day(id) { return id.slice(0, 10); }
  function until() { return data.days[+range.value].date; }
  function shown(ids) { return ids.filter(function (id) { return day(id) <= until(); }); }
  function fmt(iso) { return new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }); }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function rel(l) { return l.rel.replace(/_/g, ' '); }
  function pageUrl(id) { return '/blog_posts/daily-trends/' + day(id) + '.html#item-' + id.slice(11); }

  /* ---------- what to show around the focus ---------- */
  function neighbourhood(id) {
    var keep = {}, links = [];
    function typed(l) { return l.rel !== 'mentioned_with'; }
    keep[id] = true;
    if (stories[id]) stories[id].cast.forEach(function (n) { keep[n] = true; });
    else {
      data.links.filter(typed).forEach(function (l) { if (l.from === id || l.to === id) keep[l.from] = keep[l.to] = true; });
      data.links.filter(function (l) { return !typed(l) && (l.from === id || l.to === id); })
        .sort(function (a, b) { return b.items.length - a.items.length; }).slice(0, MAX_CO)
        .forEach(function (l) { keep[l.from] = keep[l.to] = true; });
      data.stories.forEach(function (s) { if (s.cast.indexOf(id) >= 0) keep[STORY + s.id] = true; });
    }
    data.links.forEach(function (l) {
      if (!keep[l.from] || !keep[l.to]) return;
      // Around a name, only its own co-mentions; the rest would be a hairball.
      if (!typed(l) && !stories[id] && l.from !== id && l.to !== id) return;
      // One line per pair: a stated relationship says more than "mentioned together".
      if (!typed(l) && data.links.some(function (t) { return typed(t) && ((t.from === l.from && t.to === l.to) || (t.from === l.to && t.to === l.from)); })) return;
      links.push(l);
    });
    Object.keys(keep).forEach(function (k) {
      if (!stories[k]) return;
      stories[k].cast.forEach(function (n) {
        if (keep[n] && (k === id || n === id)) links.push({ from: k, to: n, rel: 'in_story', items: stories[k].items });
      });
    });
    return { ids: Object.keys(keep), links: links };
  }

  /* ---------- layout: a small, repeatable force simulation ---------- */
  function wrap(text, max) {
    var lines = [''];
    text.split(' ').forEach(function (w) {
      var i = lines.length - 1;
      if (lines[i] && (lines[i] + ' ' + w).length > max) lines.push(w);
      else lines[i] += (lines[i] ? ' ' : '') + w;
    });
    return lines;
  }
  function layout(ids, links, W, H) {
    var P = ids.map(function (id, i) {
      var s = stories[id], n = s || nodes[id], lines = wrap(n.title || n.name, s ? 19 : 16);
      var len = Math.max.apply(null, lines.map(function (l) { return l.length; }));
      var r = s ? 0 : 9 + Math.min(17, Math.sqrt(n.items.length) * 2.2);
      var a = i * 2.399963, d = id === focus ? 0 : 90 + 14 * i; // golden angle: evenly spread start
      return { id: id, lines: lines, r: r, story: !!s, x: W / 2 + Math.cos(a) * d, y: H / 2 + Math.sin(a) * d,
               w: Math.max(len * 7.9 + (s ? 26 : 6), 2 * r), h: s ? lines.length * 17 + 18 : 2 * r + 6 + lines.length * 16 };
    });
    var by = {};
    P.forEach(function (p) { by[p.id] = p; });
    var want = Math.min(W, H) * (ids.length > 9 ? .4 : .36);
    for (var k = 0; k < 500; k++) {
      var heat = 1 - k / 500;
      P.forEach(function (p, i) {
        for (var j = i + 1; j < P.length; j++) {
          var q = P[j], dx = q.x - p.x || .1, dy = q.y - p.y || .1, d = Math.hypot(dx, dy), f = 5200 / (d * d) * heat * 2.2;
          p.x -= dx / d * f; p.y -= dy / d * f; q.x += dx / d * f; q.y += dy / d * f;
        }
        p.x += (W / 2 - p.x) * .012 * heat; p.y += (H / 2 - p.y) * .012 * heat;
      });
      links.forEach(function (l) {
        var a = by[l.from], b = by[l.to], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, f = (d - want) * .035 * heat;
        a.x += dx / d * f; a.y += dy / d * f; b.x -= dx / d * f; b.y -= dy / d * f;
      });
      separate();
    }
    // Spread the result over the whole box, then settle any overlaps again.
    ['x', 'y'].forEach(function (k) {
      var half = k === 'x' ? 'w' : 'h', size = k === 'x' ? W : H;
      var lo = Math.min.apply(null, P.map(function (p) { return p[k] - p[half] / 2; }));
      var hi = Math.max.apply(null, P.map(function (p) { return p[k] + p[half] / 2; }));
      var f = Math.min(2.2, (size - 30) / (hi - lo));
      P.forEach(function (p) { p[k] = size / 2 + (p[k] - (lo + hi) / 2) * f; });
    });
    for (k = 0; k < 200; k++) separate();
    function separate() { // boxes, labels included, never overlap
      P.forEach(function (p, i) {
        for (var j = i + 1; j < P.length; j++) {
          var q = P[j], ox = (p.w + q.w) / 2 + 16 - Math.abs(p.x - q.x), oy = (p.h + q.h) / 2 + 14 - Math.abs(p.y - q.y);
          if (ox <= 0 || oy <= 0) continue;
          if (ox < oy) { var sx = (p.x < q.x ? -1 : 1) * ox / 2; p.x += sx; q.x -= sx; }
          else { var sy = (p.y < q.y ? -1 : 1) * oy / 2; p.y += sy; q.y -= sy; }
        }
        p.x = Math.max(p.w / 2 + 6, Math.min(W - p.w / 2 - 6, p.x));
        p.y = Math.max(p.h / 2 + 6, Math.min(H - p.h / 2 - 6, p.y));
      });
    }
    return by;
  }

  /* ---------- draw ---------- */
  function edgePoint(p, q) { // where the line from p's centre to q leaves p
    var cx = p.x, cy = p.story ? p.y : p.y - p.h / 2 + p.r + 2, tx = q.x, ty = q.story ? q.y : q.y - q.h / 2 + q.r + 2;
    var dx = tx - cx, dy = ty - cy, d = Math.hypot(dx, dy) || 1;
    var t = p.story ? Math.min(p.w / 2 / Math.abs(dx || .01), p.h / 2 / Math.abs(dy || .01)) + 4 / d : (p.r + 4) / d;
    return [cx + dx * t, cy + dy * t];
  }
  // Put a relationship label where it covers no name and no other label.
  function placeLabel(text, a, b, taken) {
    var w = text.length * 7 + 8, best = null, least = Infinity;
    [.5, .42, .58, .34, .66, .26, .74].forEach(function (t) {
      var box = { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, w: w, h: 16 }, hit = 0;
      taken.forEach(function (o) {
        hit += Math.max(0, (o.w + w) / 2 - Math.abs(o.x - box.x)) * Math.max(0, (o.h + 16) / 2 - Math.abs(o.y - box.y));
      });
      if (hit < least) { least = hit; best = box; }
    });
    taken.push(best);
    return best;
  }
  function activate(g, label, fn) {
    g.setAttribute('role', 'button');
    g.setAttribute('tabindex', '0');
    g.setAttribute('aria-label', label);
    g.addEventListener('click', fn);
    g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } });
  }
  function draw() {
    var box = canvas.clientWidth || 700, W = Math.max(box, 340), H = W < 560 ? 520 : 600;
    var hood = neighbourhood(focus);
    if (W < 560) H = Math.max(H, 46 * hood.ids.length);
    var at = layout(hood.ids, hood.links, W, H);
    canvas.textContent = '';
    var s = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'group', 'aria-label': 'Connections around ' + name(focus) }, canvas);
    var defs = svg('defs', {}, s), mk = svg('marker', { id: 'kg-arrow', viewBox: '0 0 8 8', refX: 7, refY: 4, markerWidth: 7, markerHeight: 7, orient: 'auto' }, defs);
    svg('path', { d: 'M0 0L8 4L0 8z' }, mk);
    scene = { width: box, nodes: [], links: [] };
    var taken = hood.ids.map(function (id) { return at[id]; });
    function label(g, text, a, b) {
      var p = placeLabel(text, a, b, taken);
      svg('text', { x: p.x, y: p.y + 4 }, g).textContent = text;
    }
    hood.links.forEach(function (l) {
      var type = l.rel === 'mentioned_with' ? 'kg-co' : l.rel === 'in_story' ? 'kg-in' : 'kg-typed';
      var a = edgePoint(at[l.from], at[l.to]), b = edgePoint(at[l.to], at[l.from]), d = 'M' + a + 'L' + b;
      var g = svg('g', { 'class': 'kg-link ' + type }, s);
      svg('path', type === 'kg-typed' ? { d: d, 'marker-end': 'url(#kg-arrow)' } : { d: d }, g);
      if (type !== 'kg-in') {
        svg('path', { d: d, 'class': 'kg-hit' }, g);
        activate(g, name(l.from) + ' ' + rel(l) + ' ' + name(l.to), function () { picked = l; mark(); showLink(l); });
      }
      if (type === 'kg-typed') label(g, rel(l), a, b);
      scene.links.push({ link: l, g: g });
    });
    hood.ids.forEach(function (id) {
      var p = at[id], g = svg('g', { 'class': 'kg-node' + (p.story ? ' kg-story' : '') }, s), top;
      if (p.story) {
        svg('rect', { x: p.x - p.w / 2, y: p.y - p.h / 2, width: p.w, height: p.h, rx: 10 }, g);
        top = p.y - p.h / 2 + 22;
      } else {
        svg('circle', { cx: p.x, cy: p.y - p.h / 2 + p.r + 2, r: p.r, 'class': 'kg-' + nodes[id].kind }, g);
        top = p.y - p.h / 2 + 2 * p.r + 18;
      }
      p.lines.forEach(function (line, i) { svg('text', { x: p.x, y: top + i * 16 }, g).textContent = line; });
      activate(g, 'Show ' + name(id), function () { setFocus(id); });
      scene.nodes.push({ id: id, g: g });
    });
    var kinds = {};
    hood.ids.forEach(function (id) { if (nodes[id]) kinds[nodes[id].kind] = true; });
    legend.textContent = '';
    Object.keys(kinds).sort().forEach(function (k) {
      var sp = el('span', '', k);
      sp.insertBefore(el('i', 'kg-' + k), sp.firstChild);
      legend.appendChild(sp);
    });
    legend.appendChild(el('span', '', 'Bigger circle: more news items. Box: storyline.'));
  }
  function mark() {
    scene.links.forEach(function (x) {
      var visible = x.link.rel === 'in_story' ? shown(x.link.items).length > 0
        : shown(x.link.items).length > 0 && (co.checked || x.link.rel !== 'mentioned_with');
      x.g.classList.toggle('kg-off', !visible);
      if (x.link.rel !== 'in_story') x.g.setAttribute('tabindex', visible ? 0 : -1);
      x.g.classList.toggle('on', x.link === picked);
    });
    scene.nodes.forEach(function (x) {
      var visible = x.id === focus || shown((stories[x.id] || nodes[x.id]).items).length > 0;
      x.g.classList.toggle('kg-off', !visible);
      x.g.setAttribute('tabindex', visible ? 0 : -1);
      x.g.classList.toggle('on', x.id === focus);
    });
  }

  /* ---------- side panel ---------- */
  function name(id) { return stories[id] ? stories[id].title : nodes[id].name; }
  function itemList(ids, notes) {
    var ul = el('ul'), rest = ids.slice().sort().reverse();
    function more() {
      rest.splice(0, PAGE).forEach(function (id) {
        var it = items[id], li = el('li'), a = el('a', '', (notes && notes[id]) || it.title);
        a.href = pageUrl(id);
        li.appendChild(el('time', '', fmt(day(id))));
        li.appendChild(a);
        if (it && it.sources[0]) {
          var src = el('span', 'dt-item-src', 'Source: '), sa = el('a', '', it.sources[0].name);
          sa.href = it.sources[0].url;
          src.appendChild(sa);
          li.appendChild(src);
        }
        ul.appendChild(li);
      });
      btn.hidden = !rest.length;
      btn.textContent = 'Show ' + rest.length + ' older';
    }
    var btn = el('button', 'dt-hits-more');
    btn.type = 'button';
    btn.addEventListener('click', more);
    more();
    panel.appendChild(ul);
    panel.appendChild(btn);
  }
  function showLink(l) {
    var ids = shown(l.items);
    panel.textContent = '';
    if (l.rel === 'mentioned_with') {
      panel.appendChild(el('h2', '', name(l.from) + ' and ' + name(l.to)));
      panel.appendChild(el('p', 'kg-kind', 'mentioned together in ' + plural(ids.length, 'item')));
    } else {
      panel.appendChild(el('h2', '', name(l.from) + ' ' + rel(l) + ' ' + name(l.to)));
      panel.appendChild(el('p', 'kg-kind', 'stated relationship'));
      ids.forEach(function (id) { panel.appendChild(el('p', '', items[id].text)); });
    }
    itemList(ids);
    var back = el('button', 'dt-hits-more', '← Back to ' + name(focus));
    back.type = 'button';
    back.addEventListener('click', function () { picked = null; mark(); showFocus(); });
    panel.appendChild(back);
  }
  function showFocus() {
    var s = stories[focus], n = s || nodes[focus], ids = shown(n.items);
    panel.textContent = '';
    panel.appendChild(el('h2', '', name(focus)));
    if (s) {
      panel.appendChild(el('p', 'kg-kind', 'storyline · ' + plural(ids.length, 'update') + ' so far'));
      panel.appendChild(el('p', '', s.summary));
      var a = el('a', '', 'Read it as a timeline →'), p = el('p');
      a.href = '/blog_posts/daily-trends-stories.html#' + s.id;
      p.appendChild(a);
      panel.appendChild(p);
    } else {
      var days = {};
      ids.forEach(function (id) { days[day(id)] = 1; });
      panel.appendChild(el('p', 'kg-kind', n.kind + ' · ' + plural(ids.length, 'item') + ' on ' + plural(Object.keys(days).length, 'day')));
      var typed = data.links.filter(function (l) { return l.rel !== 'mentioned_with' && (l.from === focus || l.to === focus) && shown(l.items).length; });
      if (typed.length) {
        panel.appendChild(el('h3', '', 'Relationships'));
        var ul = el('ul');
        typed.forEach(function (l) {
          var li = el('li'), link = el('a', '', name(l.from) + ' ' + rel(l) + ' ' + name(l.to));
          link.href = pageUrl(l.items[0]);
          li.appendChild(el('time', '', fmt(day(l.items[0]))));
          li.appendChild(link);
          ul.appendChild(li);
        });
        panel.appendChild(ul);
      }
      panel.appendChild(el('h3', '', 'In the news'));
    }
    itemList(ids, s && s.notes);
  }

  /* ---------- controls ---------- */
  function refresh() {
    dateOut.textContent = fmt(until());
    mark();
    if (picked && shown(picked.items).length) showLink(picked);
    else { picked = null; mark(); showFocus(); }
  }
  function setFocus(id, keepHash) {
    focus = id;
    picked = null;
    select.value = id;
    if (!keepHash) history.replaceState(null, '', '#' + id);
    draw();
    refresh();
  }
  function stop() { clearInterval(timer); timer = null; play.textContent = '▶ Replay'; }
  function fromHash() {
    var id = decodeURIComponent(location.hash.slice(1));
    return stories[id] || nodes[id] ? id : '';
  }

  fetch('/blog_posts/experiments/daily-trends/graph.json').then(function (r) {
    if (!r.ok) throw new Error(r.status);
    return r.json();
  }).then(function (d) {
    data = d;
    d.nodes.forEach(function (n) { n.items = []; nodes[n.id] = n; });
    d.items.forEach(function (i) { items[i.id] = i; i.nodes.forEach(function (n) { nodes[n].items.push(i.id); }); });
    // A name can be tied to an item by a link or story without its text matching.
    d.links.forEach(function (l) { [l.from, l.to].forEach(function (n) { l.items.forEach(function (i) { if (nodes[n].items.indexOf(i) < 0) nodes[n].items.push(i); }); }); });
    d.stories.forEach(function (s) {
      s.notes = {};
      s.items = s.beats.map(function (b) {
        var id = b.date + '#' + b.slug;
        s.notes[id] = b.note;
        if (!items[id]) items[id] = { title: b.title, text: '', sources: b.sources, nodes: [] };
        return id;
      });
      stories[STORY + s.id] = s;
    });
    [['Storylines', d.stories.map(function (s) { return [STORY + s.id, s.title]; })],
     ['Names', d.nodes.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).map(function (n) { return [n.id, n.name + ' (' + n.items.length + ')']; })]
    ].forEach(function (grp) {
      var og = el('optgroup');
      og.label = grp[0];
      grp[1].forEach(function (o) { var op = el('option', '', o[1]); op.value = o[0]; og.appendChild(op); });
      select.appendChild(og);
    });
    range.max = d.days.length - 1;
    range.value = range.max;
    root.hidden = false;
    setFocus(fromHash() || STORY + d.stories[0].id, true);

    select.addEventListener('change', function () { setFocus(select.value); });
    range.addEventListener('input', function () { stop(); refresh(); });
    co.addEventListener('change', refresh);
    play.addEventListener('click', function () {
      if (timer) { stop(); return; }
      range.value = 0;
      refresh();
      play.textContent = '❚❚ Pause';
      timer = setInterval(function () {
        range.value = +range.value + 1;
        refresh();
        if (range.value === range.max) stop();
      }, 450);
    });
    window.addEventListener('hashchange', function () { var id = fromHash(); if (id && id !== focus) setFocus(id, true); });
    window.addEventListener('resize', function () { if (scene && canvas.clientWidth !== scene.width) { draw(); mark(); } });
  }).catch(function () { root.hidden = true; }); // the text list below still has every relationship
})();
