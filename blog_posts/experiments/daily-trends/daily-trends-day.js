/* Daily Trends day pages: fold items to title + source, label table cells for phone cards, gather the
   "couldn't read X" notes at the end, open the item a search result links to, swipe between days.
   Everything stays in the HTML; without JS the page simply shows it all. */
(function () {
  'use strict';
  var root = document.querySelector('.post-content'), note = document.getElementById('about-this-brief');
  if (!root || !note) return;
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function slug(s) { return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60); } // same as daily-trends.js
  var all = [].slice, items = [], folds = [];

  /* ---------- fold list items ---------- */
  function sourceNames(box) {
    // The links inside the closing "(Source, via Other)".
    var names = [];
    for (var n = box.lastChild; n; n = n.previousSibling) {
      if (n.nodeName === 'A') names.unshift(n.textContent);
      else if (n.nodeType !== 3) break;
      else if (n.textContent.indexOf('(') >= 0) return names.slice(0, 2).join(', ');
    }
    return '';
  }
  all.call(root.querySelectorAll(':scope > ul > li, :scope > ol > li')).forEach(function (li) {
    var box = li.children.length === 1 && li.firstElementChild.tagName === 'P' ? li.firstElementChild : li;
    var first = box.firstChild;
    while (first && first.nodeType === 3 && !first.textContent.trim()) first = first.nextSibling;
    if (!first) return;
    var titled = first.nodeName === 'STRONG';
    items.push({ node: li, slug: slug(titled ? first.textContent : li.textContent) });
    if (!titled || first.querySelector('a')) return;
    var names = sourceNames(box), d = el('details', 'dt-item'), s = el('summary'), body = el('div', 'dt-item-body');
    s.appendChild(first);
    if (names) s.appendChild(el('span', 'dt-item-src', names));
    while (box.firstChild) body.appendChild(box.firstChild);
    d.appendChild(s);
    d.appendChild(body);
    li.textContent = '';
    li.appendChild(d);
    li.className = 'dt-folded';
    li.parentNode.classList.add('dt-item-list');
    folds.push(d);
  });
  var firstHead = root.querySelector(':scope > h2');
  if (folds.length && firstHead) {
    var bar = el('p', 'dt-foldbar', 'Tap a story to read it. '), btn = el('button', 'dt-clear', 'Expand all');
    btn.type = 'button';
    btn.addEventListener('click', function () {
      var open = btn.textContent === 'Expand all';
      folds.forEach(function (d) { d.open = open; });
      btn.textContent = open ? 'Collapse all' : 'Expand all';
    });
    bar.appendChild(btn);
    root.insertBefore(bar, firstHead);
  }

  /* ---------- tables: cards on phones (CSS reads data-label) ---------- */
  all.call(root.querySelectorAll(':scope > table')).forEach(function (t) {
    var heads = all.call(t.querySelectorAll('thead th')).map(function (h) { return h.textContent.trim(); });
    all.call(t.querySelectorAll('tbody tr')).forEach(function (tr) {
      all.call(tr.cells).forEach(function (c, i) { c.dataset.label = heads[i] || ''; });
      items.push({ node: tr, slug: slug(tr.cells[0].textContent) });
    });
    t.classList.add('dt-table');
  });

  /* ---------- notes about what the run couldn't read go to the end ---------- */
  var notes = [];
  all.call(root.querySelectorAll(':scope > h2 + p, :scope > h3 + p')).forEach(function (p) {
    if (!/(could|were)n[’']t|title-level|as captured/i.test(p.textContent)) return;
    var h = p.previousElementSibling;
    notes.push([h.textContent, p]);
  });
  if (notes.length) {
    var d = el('details', 'dt-note'), ul = el('ul');
    d.appendChild(el('summary', '', 'Notes on sources'));
    notes.forEach(function (n) {
      var li = el('li'), b = el('strong', '', n[0] + ': ');
      li.appendChild(b);
      while (n[1].firstChild) li.appendChild(n[1].firstChild);
      n[1].remove();
      ul.appendChild(li);
    });
    d.appendChild(ul);
    note.parentNode.insertBefore(d, note);
  }

  /* ---------- deep links ---------- */
  function openHash() {
    if (location.hash === '#about-this-brief') { note.open = true; return; }
    var m = location.hash.match(/^#item-(.+)/);
    var hit = m && items.filter(function (i) { return i.slug === m[1]; })[0];
    if (!hit) return;
    all.call(root.querySelectorAll('.dt-target')).forEach(function (n) { n.classList.remove('dt-target'); });
    var fold = hit.node.querySelector('details');
    if (fold) fold.open = true;
    hit.node.classList.add('dt-target');
    hit.node.scrollIntoView({ block: 'center' });
  }
  openHash();
  window.addEventListener('load', openHash);
  window.addEventListener('hashchange', openHash);

  /* ---------- swipe: right for the older day, left for the newer one ---------- */
  var from = null;
  document.addEventListener('touchstart', function (e) {
    var t = e.touches[0];
    // Leave the screen edges to the browser's own back gesture.
    from = e.touches.length === 1 && t.clientX > 30 && t.clientX < innerWidth - 30 ? { x: t.clientX, y: t.clientY, at: Date.now() } : null;
  }, { passive: true });
  document.addEventListener('touchend', function (e) {
    if (!from || String(getSelection())) return;
    var t = e.changedTouches[0], dx = t.clientX - from.x, dy = t.clientY - from.y;
    if (Math.abs(dx) < 90 || Math.abs(dy) > 45 || Date.now() - from.at > 600) return;
    var a = document.querySelector('.dt-daynav a[rel="' + (dx > 0 ? 'prev' : 'next') + '"]');
    if (a) location.href = a.href;
  }, { passive: true });
})();
