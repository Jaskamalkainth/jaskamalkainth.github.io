/* Daily Trends knowledge graph (blog_posts/daily-trends-graph.md). Data: graph.json, built by
   scripts/trends_graph.py. It always shows one name or story with its neighbours, so it stays
   readable however much data there is. No libraries. */
(function () {
  'use strict';
  var root = document.getElementById('kg');
  if (!root) return;
  var $ = function (id) { return document.getElementById(id); };
  var find = $('kg-q'), list = $('kg-list'), headline = $('kg-day'), range = $('kg-range'), dateOut = $('kg-date'), play = $('kg-play'),
      co = $('kg-co'), canvas = $('kg-canvas'), panel = $('kg-panel'), legend = $('kg-legend');
  var NS = 'http://www.w3.org/2000/svg', MAX_CO = 8, PAGE = 8, STORY = 'story-';
  var data, nodes = {}, items = {}, stories = {}, scene = null, focus = '', picked = null, timer = null, options = [], active = -1;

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
        .sort(function (a, b) { return b.items.length - a.items.length; }).slice(0, canvas.clientWidth < 560 ? 3 : MAX_CO) // the panel lists the rest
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
  // The focus sits in the middle and everything else on a ring around it, so its own lines never cross.
  function layout(ids, links, W, H) {
    var by = {}, cx = W / 2, cy = H / 2;
    ids.forEach(function (id) {
      var s = stories[id], n = s || nodes[id], lines = wrap(n.title || n.name, s ? 19 : 16);
      var len = Math.max.apply(null, lines.map(function (l) { return l.length; }));
      var r = s ? 0 : 9 + Math.min(17, Math.sqrt(n.items.length) * 2.2);
      by[id] = { id: id, lines: lines, r: r, story: !!s, x: cx, y: cy, lw: len * 7.6,
                 w: Math.max(len * 7.9 + (s ? 26 : 6), 2 * r), h: s ? lines.length * 17 + 18 : 2 * r + 6 + lines.length * 16 };
    });
    var ring = order(ids.filter(function (id) { return id !== focus; }), links), n = ring.length;
    var narrow = W < 560, turn = narrow && n > 2 ? .5 : 0; // on a phone, keep the space beside the focus free
    ring.forEach(function (id, i) {
      var p = by[id], a = -Math.PI / 2 + 2 * Math.PI * (i + turn) / n, far = n > 11 && i % 2 ? .62 : 1;
      p.x = cx + Math.cos(a) * (W / 2 - p.w / 2 - 10) * far;
      p.y = cy + Math.sin(a) * (H / 2 - p.h / 2 - 10) * far;
    });
    var P = ids.map(function (id) { return by[id]; });
    for (var k = 0; k < 300; k++) { // boxes, labels included, never overlap
      P.forEach(function (p, i) {
        for (var j = i + 1; j < P.length; j++) {
          var q = P[j], ox = (p.w + q.w) / 2 + 14 - Math.abs(p.x - q.x), oy = (p.h + q.h) / 2 + 12 - Math.abs(p.y - q.y);
          if (ox <= 0 || oy <= 0) continue;
          // The focus stays put; the other one takes the whole push.
          var pf = p.id === focus ? 0 : q.id === focus ? 1 : .5;
          if (ox < oy && !narrow) { var sx = (p.x < q.x ? -1 : 1) * ox; p.x += sx * pf; q.x -= sx * (1 - pf); }
          else { var sy = (p.y < q.y ? -1 : 1) * oy; p.y += sy * pf; q.y -= sy * (1 - pf); }
        }
        p.x = Math.max(p.w / 2 + 6, Math.min(W - p.w / 2 - 6, p.x));
        p.y = Math.max(p.h / 2 + 6, Math.min(H - p.h / 2 - 6, p.y));
      });
    }
    return by;
  }
  // Seat linked neighbours next to each other: swap pairs while that shortens the lines between them.
  function order(ring, links) {
    var n = ring.length, seat = {}, pairs = links.filter(function (l) { return l.from !== focus && l.to !== focus; });
    ring.forEach(function (id, i) { seat[id] = i; });
    function cost() {
      return pairs.reduce(function (sum, l) { var d = Math.abs(seat[l.from] - seat[l.to]); d = Math.min(d, n - d); return sum + d * d; }, 0);
    }
    for (var best = cost(), better = true, pass = 0; better && pass < 20; pass++) {
      better = false;
      for (var i = 0; i < n; i++) for (var j = i + 1; j < n; j++) {
        var a = ring[i], b = ring[j];
        seat[a] = j; seat[b] = i;
        var c = cost();
        if (c < best) { best = c; ring[i] = b; ring[j] = a; better = true; }
        else { seat[a] = i; seat[b] = j; }
      }
    }
    return ring;
  }

  /* ---------- draw ---------- */
  function hub(p) { return p.story ? [p.x, p.y] : [p.x, p.y - p.h / 2 + p.r + 2]; }
  function edgePoint(p, to) { // where the line from p towards a point leaves p and its label
    var c = hub(p), dx = to[0] - c[0], dy = to[1] - c[1], d = Math.hypot(dx, dy) || 1, t;
    if (p.story) t = Math.min(p.w / 2 / Math.abs(dx || .01), p.h / 2 / Math.abs(dy || .01)) + 4 / d;
    else {
      t = (p.r + 4) / d;
      if (dy > 0) {
        var side = (p.lw / 2 + 4) / Math.abs(dx || .01), bottom = (p.y + p.h / 2 + 2 - c[1]) / dy, out = Math.min(side, bottom);
        if (out === bottom || dy * side > p.r) t = Math.max(t, out);
      }
    }
    t = Math.min(t, .8);
    return [c[0] + dx * t, c[1] + dy * t];
  }
  // Lines between two neighbours bend around the focus instead of running through it.
  function bend(p, q, W, H) {
    var a = hub(p), b = hub(q), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    if (p.id === focus || q.id === focus) return [mx, my];
    var len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, vx = (b[1] - a[1]) / len, vy = (a[0] - b[0]) / len;
    var gap = (mx - W / 2) * vx + (my - H / 2) * vy; // how far the straight line passes from the middle
    if (gap < 0) { vx = -vx; vy = -vy; gap = -gap; }
    var push = Math.max(0, Math.abs(vx) * 110 + Math.abs(vy) * 70 - gap) * 2; // names are wider than tall
    return [mx + vx * push, my + vy * push];
  }
  // Put a relationship label where it covers no name and no other label.
  function placeLabel(text, a, c, b, taken) {
    var w = text.length * 7 + 8, best = null, least = Infinity;
    [.5, .42, .58, .34, .66, .26, .74, .18, .82, .1, .9].forEach(function (t) {
      var u = 1 - t, hit = 0;
      var box = { x: u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], y: u * u * a[1] + 2 * u * t * c[1] + t * t * b[1], w: w, h: 16 };
      taken.forEach(function (o) {
        hit += Math.max(0, (o.w + w) / 2 - Math.abs(o.x - box.x)) * Math.max(0, (o.h + 16) / 2 - Math.abs(o.y - box.y));
      });
      if (hit < least) { least = hit; best = box; }
    });
    if (least > 40) best.tight = true; // no free spot: shown only while its line is selected
    else taken.push(best);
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
    var box = canvas.clientWidth || 700, W = Math.max(box, 330), H = W < 560 ? 480 : 580;
    var hood = neighbourhood(focus), before = scene && scene.width === box ? scene.at : {};
    if (W < 560) H = Math.max(H, 50 * hood.ids.length);
    var at = layout(hood.ids, hood.links, W, H);
    canvas.textContent = '';
    var s = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'group', 'aria-label': 'Connections around ' + name(focus) }, canvas);
    var defs = svg('defs', {}, s), mk = svg('marker', { id: 'kg-arrow', viewBox: '0 0 8 8', refX: 7, refY: 4, markerWidth: 7, markerHeight: 7, orient: 'auto', markerUnits: 'userSpaceOnUse' }, defs);
    svg('path', { d: 'M0 0L8 4L0 8z' }, mk);
    scene = { width: box, at: at, nodes: [], links: [] };
    var taken = hood.ids.map(function (id) { return at[id]; });
    hood.links.forEach(function (l) {
      var type = l.rel === 'mentioned_with' ? 'kg-co' : l.rel === 'in_story' ? 'kg-in' : 'kg-typed';
      var c = bend(at[l.from], at[l.to], W, H), a = edgePoint(at[l.from], c), b = edgePoint(at[l.to], c), d = 'M' + a + 'Q' + c + ' ' + b;
      var g = svg('g', { 'class': 'kg-link ' + type }, s), line = svg('path', { d: d }, g);
      if (type === 'kg-typed') line.setAttribute('marker-end', 'url(#kg-arrow)');
      if (type === 'kg-co') line.style.strokeWidth = Math.min(5, 1 + l.items.length / 6) + 'px';
      if (type !== 'kg-in') {
        svg('path', { d: d, 'class': 'kg-hit' }, g);
        activate(g, name(l.from) + ' ' + rel(l) + ' ' + name(l.to), function () { picked = l; mark(); showLink(l); });
      }
      if (type === 'kg-typed') {
        var p = placeLabel(rel(l), a, c, b, taken);
        svg('text', { x: p.x, y: p.y + 4, 'class': p.tight ? 'kg-tight' : '' }, g).textContent = rel(l);
      }
      scene.links.push({ link: l, g: g });
    });
    hood.ids.forEach(function (id) {
      var p = at[id], from = before[id] || at[focus], g = svg('g', { 'class': 'kg-node' + (p.story ? ' kg-story' : '') }, s), top;
      if (p.story) {
        svg('rect', { x: -p.w / 2, y: -p.h / 2, width: p.w, height: p.h, rx: 10 }, g);
        top = 22 - p.h / 2;
      } else {
        svg('circle', { cx: 0, cy: p.r + 2 - p.h / 2, r: p.r, 'class': 'kg-' + nodes[id].kind }, g);
        top = 2 * p.r + 18 - p.h / 2;
      }
      p.lines.forEach(function (line, i) { svg('text', { x: 0, y: top + i * 16 }, g).textContent = line; });
      activate(g, 'Show ' + name(id), function () { setFocus(id); });
      ['mouseenter', 'focus'].forEach(function (e) { g.addEventListener(e, function () { spotlight(id); }); });
      ['mouseleave', 'blur'].forEach(function (e) { g.addEventListener(e, function () { spotlight(''); }); });
      // Names already on the map glide to their new place, so moving the focus doesn't lose the reader.
      g.style.transform = 'translate(' + from.x + 'px,' + from.y + 'px)';
      scene.nodes.push({ id: id, g: g });
    });
    s.getBoundingClientRect(); // apply the start positions first
    scene.nodes.forEach(function (x) { x.g.style.transform = 'translate(' + at[x.id].x + 'px,' + at[x.id].y + 'px)'; });

    var kinds = {};
    hood.ids.forEach(function (id) { if (nodes[id]) kinds[nodes[id].kind] = true; });
    legend.textContent = '';
    Object.keys(kinds).sort().map(function (k) { return [k, 'kg-' + k]; })
      .concat([['storyline', 'kg-key-story'], ['stated relationship', 'kg-key-typed'], ['mentioned together', 'kg-key-co']])
      .forEach(function (k) {
        var sp = el('span', '', k[0]);
        sp.insertBefore(el('i', k[1]), sp.firstChild);
        legend.appendChild(sp);
      });
  }
  function spotlight(id) { // fade everything the hovered name isn't connected to
    var near = {};
    near[id] = true;
    scene.links.forEach(function (x) {
      var mine = x.link.from === id || x.link.to === id;
      if (mine && !x.g.classList.contains('kg-off')) near[x.link.from] = near[x.link.to] = true;
      x.g.classList.toggle('kg-dim', !!id && !mine);
    });
    scene.nodes.forEach(function (x) { x.g.classList.toggle('kg-dim', !!id && !near[x.id]); });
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
  function chips(title, list) { // [id, label, count]: other places to move the map to
    if (!list.length) return;
    panel.appendChild(el('h3', '', title));
    var p = el('p', 'kg-chips');
    list.forEach(function (c) {
      var b = el('button', 'dt-chip', c[1] || name(c[0]));
      b.type = 'button';
      if (c[2]) b.appendChild(el('span', '', c[2]));
      b.addEventListener('click', function () { setFocus(c[0]); });
      p.appendChild(b);
    });
    panel.appendChild(p);
  }
  function showLink(l) {
    var ids = shown(l.items);
    panel.textContent = '';
    panel.scrollTop = 0;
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
    panel.scrollTop = 0;
    panel.appendChild(el('h2', '', name(focus)));
    if (s) {
      panel.appendChild(el('p', 'kg-kind', 'storyline · ' + plural(ids.length, 'update') + ' so far'));
      panel.appendChild(el('p', '', s.summary));
      var a = el('a', '', 'Read it as a timeline →'), p = el('p');
      a.href = '/blog_posts/daily-trends-stories.html#' + s.id;
      p.appendChild(a);
      panel.appendChild(p);
      panel.appendChild(el('h3', '', 'Updates'));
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
      chips('Storylines', data.stories.filter(function (t) { return t.cast.indexOf(focus) >= 0 && shown(t.items).length; })
        .map(function (t) { return [STORY + t.id, t.title]; }));
      chips('Often mentioned with', data.links.filter(function (l) { return l.rel === 'mentioned_with' && (l.from === focus || l.to === focus); })
        .map(function (l) { return [l.from === focus ? l.to : l.from, null, shown(l.items).length]; })
        .filter(function (c) { return c[2]; }).sort(function (a, b) { return b[2] - a[2]; }).slice(0, MAX_CO));
      var about = ids.filter(function (id) { return items[id].about.indexOf(focus) >= 0; });
      if (about.length) { panel.appendChild(el('h3', '', 'In the headlines')); itemList(about); }
      ids = ids.filter(function (id) { return about.indexOf(id) < 0; });
      if (!ids.length) return;
      panel.appendChild(el('h3', '', about.length ? 'Also mentioned in' : 'Mentioned in'));
    }
    itemList(ids, s && s.notes);
  }

  /* ---------- controls ---------- */
  function refresh() {
    var d = data.days[+range.value], a = el('a', '', d.headline);
    dateOut.textContent = fmt(d.date);
    range.setAttribute('aria-valuetext', fmt(d.date));
    a.href = '/blog_posts/daily-trends/' + d.date + '.html';
    headline.textContent = 'That day: ';
    headline.appendChild(a);
    mark();
    if (picked && shown(picked.items).length) showLink(picked);
    else { picked = null; mark(); showFocus(); }
  }
  function setFocus(id, keepHash) {
    focus = id;
    picked = null;
    find.value = name(id);
    if (!keepHash) history.pushState(null, '', '#' + id); // the browser's Back button returns to the last name
    draw();
    refresh();
  }
  function stop() { clearInterval(timer); timer = null; play.textContent = '▶ Replay'; }

  /* ---------- finding a name: type, or open the list and pick ---------- */
  function matches(q) {
    var all = data.stories.map(function (s) { return { id: STORY + s.id, label: s.title, note: plural(s.beats.length, 'update'), group: 'Storylines', aka: [] }; })
      .concat(data.nodes.slice().sort(function (a, b) { return b.items.length - a.items.length; })
        .map(function (n) { return { id: n.id, label: n.name, note: plural(n.items.length, 'item'), group: 'Names', kind: n.kind, aka: n.aka || [] }; }));
    q = q.trim().toLowerCase();
    if (!q) return all;
    function starts(t) { return (' ' + t.toLowerCase()).search(new RegExp('[^a-z0-9]' + q.replace(/[^a-z0-9]/g, '\\$&'))) >= 0; }
    return all.filter(function (o) {
      o.via = o.aka.filter(starts)[0];
      if (starts(o.label)) { o.rank = o.label.toLowerCase().indexOf(q) === 0 ? 0 : 2; o.via = ''; } else if (o.via) o.rank = 1;
      else if (o.id.indexOf(STORY) === 0 && stories[o.id].cast.some(function (c) { return starts(nodes[c].name); })) o.rank = 3;
      else return false;
      return true;
    }).sort(function (a, b) { return a.rank - b.rank; });
  }
  function openList(q) {
    var group = '';
    options = matches(q);
    active = q.trim() && options.length ? 0 : -1;
    list.textContent = '';
    options.forEach(function (o, i) {
      if (!q.trim() && o.group !== group) { group = o.group; var h = el('p', 'kg-group', group); h.setAttribute('role', 'presentation'); list.appendChild(h); }
      var row = el('div', 'kg-opt'), dot = el('i', o.kind ? 'kg-' + o.kind : 'kg-key-story');
      row.id = 'kg-opt-' + i;
      row.setAttribute('role', 'option');
      row.appendChild(dot);
      row.appendChild(el('span', '', o.label + (o.via ? ' (' + o.via + ')' : '')));
      row.appendChild(el('small', '', o.note));
      row.addEventListener('mousedown', function (e) { e.preventDefault(); choose(i); }); // before the input's blur
      list.appendChild(row);
    });
    if (!options.length) {
      var p = el('p', 'kg-none', 'Not on the map. '), a = el('a', '', 'Search every brief for “' + q.trim() + '”');
      a.href = '/blog_posts/daily-trends.html?q=' + encodeURIComponent(q.trim());
      a.addEventListener('mousedown', function (e) { e.preventDefault(); });
      p.appendChild(a);
      list.appendChild(p);
    }
    list.hidden = false;
    list.scrollTop = 0;
    find.setAttribute('aria-expanded', 'true');
    highlight();
  }
  function highlight() {
    options.forEach(function (o, i) {
      var row = $('kg-opt-' + i);
      row.setAttribute('aria-selected', i === active);
      if (i !== active) return;
      if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
      else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
    });
    if (active < 0) find.removeAttribute('aria-activedescendant');
    else find.setAttribute('aria-activedescendant', 'kg-opt-' + active);
  }
  function closeList() {
    list.hidden = true;
    find.setAttribute('aria-expanded', 'false');
    find.removeAttribute('aria-activedescendant');
  }
  function choose(i) { closeList(); if (options[i].id === focus) find.value = name(focus); else setFocus(options[i].id); find.select(); }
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
        if (!items[id]) items[id] = { title: b.title, text: '', sources: b.sources, nodes: [], about: [] };
        return id;
      });
      stories[STORY + s.id] = s;
    });
    range.max = d.days.length - 1;
    range.value = range.max;
    root.hidden = false;
    var first = STORY + d.stories[0].id;
    setFocus(fromHash() || first, true);

    find.addEventListener('focus', function () { find.select(); });
    find.addEventListener('click', function () { if (list.hidden) openList(''); });
    find.addEventListener('input', function () { openList(find.value); });
    find.addEventListener('blur', function () { closeList(); find.value = name(focus); });
    find.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (list.hidden) { openList(''); return; }
        if (!options.length) return;
        active = e.key === 'ArrowDown' ? (active + 1) % options.length : (active <= 0 ? options.length : active) - 1;
        highlight();
      } else if (e.key === 'Enter' && !list.hidden && active >= 0) { e.preventDefault(); choose(active); }
      else if (e.key === 'Escape' && !list.hidden) { e.preventDefault(); closeList(); find.value = name(focus); }
    });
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
    window.addEventListener('popstate', function () {
      var id = fromHash() || (location.hash ? '' : first);
      if (id && id !== focus) setFocus(id, true);
    });
    window.addEventListener('resize', function () { if (scene && canvas.clientWidth !== scene.width) { draw(); mark(); } });
  }).catch(function () { root.hidden = true; }); // the text list below still has every relationship
})();
