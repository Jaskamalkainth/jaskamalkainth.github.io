// Playable explainer for /blog_posts/diffie-hellman-key-exchange-explained.html.
//
// Cast: Alice (fox), Bob (bear), Eve (cat, only listens) and Mallory (raccoon, can change messages).
// Every figure runs the real arithmetic; nothing is a hand-placed result:
//   hero   - the paint version. A mix is the geometric mean of its parts, so order never matters
//   story  - scroll tour of the same exchange with p = 23, g = 5, a = 6, b = 15
//   ring   - powers of 5 on a 22-stop ring modulo 23
//   eve    - the reader breaks a 5-bit key by hand, then the browser brute-forces 16 to 26-bit primes
//   size   - work (log2) vs key size: Alice, number field sieve (o(1) = 0) and elliptic curves
//   mitm   - man in the middle with m = 13, with and without signatures
//   curve  - point hopping on y^2 = x^3 + 2x + 2 mod 17, G = (5, 1), order 19
//   kit    - remove one piece of a secure connection and see what breaks
//   hybrid - X25519 + ML-KEM: the key survives while either lock holds
//   time   - tappable history
//   real   - X25519 (RFC 7748) in BigInt, then HKDF + AES-GCM through WebCrypto. A demo, not a library
// Every <figure class="hv" data-hv="..."> keeps a text fallback for agents and no-JS readers.
(function () {
  'use strict';

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const reduced = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const sleep = (ms) => new Promise((r) => setTimeout(r, reduced() ? 0 : ms));
  const fmt = (n) => Math.round(n).toLocaleString('en-US');
  const powmod = (b, e, m) => { let r = 1; b %= m; while (e > 0) { if (e & 1) r = r * b % m; b = b * b % m; e = Math.floor(e / 2); } return r; };
  const $ = (el, s) => el.querySelector(s), $$ = (el, s) => [...el.querySelectorAll(s)];
  const sup = (n) => `<sup>${n}</sup>`;

  function onVisible(el, fn) {
    if (!('IntersectionObserver' in window)) { fn(); return; }
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { io.disconnect(); fn(); } }), { threshold: 0.3 });
    io.observe(el);
  }

  // ── faces ──────────────────────────────────────────────────────────────
  const EYES = '<circle class="f-ink" cx="30" cy="40" r="4"/><circle class="f-ink" cx="50" cy="40" r="4"/>';
  const face = (cls, label, inner) => `<svg class="face ${cls}" viewBox="0 0 80 80" role="img" aria-label="${label}">${inner}</svg>`;
  const FACES = {
    alice: () => face('alice', 'Alice, a fox', '<path class="f-b" d="M12 8l16 14h24L68 8l2 32q-4 20-30 34Q14 60 10 40z"/><path class="f-l" d="M12 42q14 2 28 30Q54 44 68 42q-4 18-28 32Q16 60 12 42z"/>' + EYES + '<circle class="f-ink" cx="40" cy="66" r="4"/>'),
    bob: () => face('bob', 'Bob, a bear', '<circle class="f-b" cx="17" cy="18" r="11"/><circle class="f-b" cx="63" cy="18" r="11"/><circle class="f-b" cx="40" cy="42" r="31"/><ellipse class="f-l" cx="40" cy="54" rx="14" ry="11"/>' + EYES + '<ellipse class="f-ink" cx="40" cy="50" rx="5" ry="3.5"/><path class="f-s" d="M33 58q7 6 14 0"/>'),
    eve: () => face('eve', 'Eve, a cat with headphones', '<path class="f-b" d="M14 10l14 12h24l14-12 3 34q-4 28-29 28T11 44z"/>' + EYES + '<path class="f-ink" d="M36 50h8l-4 5z"/><path class="f-s" d="M40 55v4m0 0q-5 4-9 0m9 0q5 4 9 0M8 50l14 1M8 58l14-3M72 50l-14 1M72 58l-14-3"/><path class="f-s thick" d="M9 42Q8 4 40 4t31 38"/><rect class="f-ink" x="4" y="34" width="9" height="17" rx="4"/><rect class="f-ink" x="67" y="34" width="9" height="17" rx="4"/>'),
    mallory: () => face('mallory', 'Mallory, a raccoon', '<path class="f-b" d="M12 12l16 10h24l16-10 2 32q-6 28-30 28T10 44z"/><path class="f-ink" d="M14 34q12-8 26 2 14-10 26-2-2 16-14 14-7-1-12-6-5 5-12 6-12 2-14-14z"/><circle fill="#fff" cx="29" cy="40" r="4"/><circle fill="#fff" cx="51" cy="40" r="4"/><ellipse class="f-ink" cx="40" cy="58" rx="5" ry="3.5"/><path class="f-s" d="M34 64q6 4 12 0"/>'),
  };
  const head = (who, name, sub) => `<div class="who ${who}">${FACES[who]()}<b>${name}</b><small>${sub}</small></div>`;

  // ── board: three people side by side, rows of cells, tokens that fly between cells ──
  // rows: [{label, cells: [html|null, html|null, html|null]}]
  function Board(heads, rows) {
    const el = document.createElement('div');
    el.className = 'board';
    el.innerHTML = '<div class="bd-heads">' + heads.join('') + '</div>' +
      rows.map((r, i) => `<div class="bd-row" data-r="${i}"><span class="bd-label">${r.label}</span>` +
        r.cells.map((c, j) => `<div class="bd-cell" data-c="${j}">${c == null ? '' : c}</div>`).join('') + '</div>').join('');
    const cell = (r, c) => $(el, `.bd-row[data-r="${r}"] .bd-cell[data-c="${c}"]`);
    const all = () => $$(el, '.bd-cell');
    const api = {
      el, cell,
      hide() { all().forEach((x) => x.classList.remove('on')); },
      show(r, c, html) { const x = cell(r, c); if (html != null) x.innerHTML = html; x.classList.add('on'); },
      // copy the contents of one cell through the air to another, then reveal the target
      async fly(r1, c1, r2, c2, html) {
        const a = cell(r1, c1), b = cell(r2, c2);
        if (!reduced() && el.animate && a.firstElementChild) {
          const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(), r0 = el.getBoundingClientRect();
          const t = document.createElement('div');
          t.className = 'bd-fly'; t.setAttribute('aria-hidden', 'true'); t.innerHTML = a.innerHTML;
          t.style.cssText = `left:${ra.left - r0.left}px;top:${ra.top - r0.top}px;width:${ra.width}px;height:${ra.height}px`;
          el.appendChild(t);
          const dx = rb.left - ra.left + (rb.width - ra.width) / 2, dy = rb.top - ra.top;
          const an = t.animate([{ transform: 'none' }, { transform: `translate(${dx / 2}px,${dy / 2 - 26}px) scale(1.12)` }, { transform: `translate(${dx}px,${dy}px)` }], { duration: 850, easing: 'ease-in-out' });
          await Promise.race([an.finished.catch(() => { }), sleep(1100)]);
          t.remove();
        }
        api.show(r2, c2, html);
      },
    };
    return api;
  }

  const builders = {};

  // ── 1. hero: paint ─────────────────────────────────────────────────────
  const PAINTS = [
    { c: [255, 225, 30], a: [40, 190, 255], b: [150, 70, 240] },
    { c: [255, 120, 190], a: [71, 249, 39], b: [62, 200, 230] },
    { c: [90, 235, 210], a: [251, 154, 42], b: [238, 38, 57] },
  ];
  const mix = (...cs) => [0, 1, 2].map((i) => Math.round(Math.exp(cs.reduce((s, c) => s + Math.log(Math.max(1, c[i])), 0) / cs.length)));
  const rgb = (c) => `rgb(${c.join(',')})`;
  const jar = (c, name) => `<div class="jar"><svg viewBox="0 0 60 56" role="img" aria-label="${esc(name)}"><path class="j-liq" style="fill:${rgb(c)}" d="M9 20q10-5 21 0t21 0v25q0 7-7 7H16q-7 0-7-7z"/><path class="j-gl" d="M9 8v37q0 7 7 7h28q7 0 7-7V8M5 8h50"/></svg><span>${name}</span></div>`;

  builders.hero = (host) => {
    host.innerHTML = '<div class="hero-stage"></div><p class="say" aria-live="polite"></p><div class="ctl"><button type="button" class="dh-btn primary" data-k="again">Play again</button><button type="button" class="dh-btn" data-k="new">New secret colors</button></div>';
    const stage = $(host, '.hero-stage'), say = $(host, '.say');
    let set = 0, run = 0;
    async function play() {
      const me = ++run, { c, a, b } = PAINTS[set];
      const A = mix(c, a), B = mix(c, b), K = mix(c, a, b), E = mix(c, a, c, b);
      const two = `<div class="pair">${jar(A, "Alice's mix")}${jar(B, "Bob's mix")}</div>`;
      const bd = Board([head('alice', 'Alice', 'wants a shared color'), head('eve', 'Eve', 'watches everything sent'), head('bob', 'Bob', 'wants the same color')], [
        { label: 'Public color', cells: [jar(c, 'public'), jar(c, 'public'), jar(c, 'public')] },
        { label: 'Secret color', cells: [jar(a, "Alice's secret"), '<div class="q">?</div>', jar(b, "Bob's secret")] },
        { label: 'Mix sent in the open', cells: [jar(A, 'public + secret'), two, jar(B, 'public + secret')] },
        { label: 'Final color', cells: [jar(K, 'shared secret'), jar(E, 'wrong color'), jar(K, 'shared secret')] },
      ]);
      stage.replaceChildren(bd.el); bd.hide();
      const ok = () => me === run;
      const step = async (txt, ms) => { if (ok()) { say.innerHTML = txt; await sleep(ms); } return ok(); };
      [0, 1, 2].forEach((i) => bd.show(0, i));
      if (!await step('<b>1.</b> Everyone agrees on one public color. Eve has it too.', 1700)) return;
      bd.show(1, 0); bd.show(1, 1); bd.show(1, 2);
      if (!await step('<b>2.</b> Alice and Bob each pick a secret color and never show it.', 1800)) return;
      await Promise.all([bd.fly(1, 0, 2, 0), bd.fly(1, 2, 2, 2)]);
      if (!await step('<b>3.</b> Each stirs the secret into the public color. Un-stirring paint is hard.', 1800)) return;
      say.innerHTML = '<b>4.</b> They swap mixes in the open. Eve keeps a copy of both.';
      await Promise.all([bd.fly(2, 0, 2, 1), bd.fly(2, 2, 2, 1)]);
      await sleep(1100); if (!ok()) return;
      await Promise.all([bd.fly(2, 0, 3, 2), bd.fly(2, 2, 3, 0)]);
      if (!await step("<b>5.</b> Each adds their own secret to the other's mix. Both pots hold the same three colors.", 1800)) return;
      bd.show(3, 1); bd.cell(3, 0).classList.add('win'); bd.cell(3, 2).classList.add('win'); bd.cell(3, 1).classList.add('lose');
      say.innerHTML = '<b>Alice and Bob match. Eve does not:</b> mixing the two mixes puts in a double dose of the public color.';
    }
    $(host, '[data-k=again]').onclick = play;
    $(host, '[data-k=new]').onclick = () => { set = (set + 1) % PAINTS.length; play(); };
    onVisible(host, play);
  };

  // ── 2. story: the same exchange with numbers ───────────────────────────
  const P = 23, G = 5, a0 = 6, b0 = 15, A0 = powmod(G, a0, P), B0 = powmod(G, b0, P), K0 = powmod(B0, a0, P);
  const num = (v, sub, cls) => `<div class="num ${cls || ''}"><b>${v}</b><span>${sub || ''}</span></div>`;
  builders.story = (host, fig) => {
    const bd = Board([head('alice', 'Alice', ''), head('eve', 'Eve', ''), head('bob', 'Bob', '')], [
      { label: 'Public numbers', cells: [num('5, 23', 'g and p'), num('5, 23', 'g and p'), num('5, 23', 'g and p')] },
      { label: 'Secret number', cells: [num(a0, 'a, private', 'sec'), '<div class="q">?</div>', num(b0, 'b, private', 'sec')] },
      { label: 'Sent in the open', cells: [num(A0, `5${sup(a0)} mod 23`), num(`${A0}, ${B0}`, 'copied'), num(B0, `5${sup(b0)} mod 23`)] },
      { label: 'Shared secret', cells: [num(K0, `${B0}${sup(a0)} mod 23`, 'key'), num(A0 * B0 % P, `${A0}×${B0} mod 23: wrong`, 'bad'), num(powmod(A0, b0, P), `${A0}${sup(b0)} mod 23`, 'key')] },
    ]);
    host.appendChild(bd.el);
    const steps = $$(fig, '.story-steps > li');
    const need = [[], [[0, 0], [0, 1], [0, 2]], [[1, 0], [1, 1], [1, 2]], [[2, 0], [2, 2]], [[2, 1]], [[3, 0], [3, 2]], [[3, 1]]];
    let cur = -1;
    function go(k) {
      if (k === cur) return;
      const fwd = k === cur + 1; cur = k;
      steps.forEach((s, i) => s.classList.toggle('on', i === k));
      need.forEach((cells, i) => cells.forEach(([r, c]) => { const x = bd.cell(r, c); if (i > k + 1) x.classList.remove('on'); else if (i < k + 1 || !fwd) x.classList.add('on'); }));
      if (!fwd) return;
      const at = k + 1;
      if (at === 4) { bd.fly(2, 0, 2, 1).then(() => cur < 3 && bd.cell(2, 1).classList.remove('on')); bd.fly(2, 2, 2, 1).then(() => cur < 3 && bd.cell(2, 1).classList.remove('on')); }
      else if (at === 5) { const un = (c) => () => cur < 4 && bd.cell(3, c).classList.remove('on'); bd.fly(2, 2, 3, 0).then(un(0)); bd.fly(2, 0, 3, 2).then(un(2)); }
      else need[at].forEach(([r, c]) => bd.show(r, c));
    }
    go(0);
    if (!('IntersectionObserver' in window)) { go(steps.length - 1); return; }
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) go(steps.indexOf(e.target)); }), { rootMargin: '-60% 0px -25% 0px' });
    steps.forEach((s) => io.observe(s));
  };

  // ── 3. ring: powers modulo 23 ──────────────────────────────────────────
  builders.ring = (host) => {
    const C = 170, R = 138, pos = (v) => { const t = (v - 1) / 22 * Math.PI * 2 - Math.PI / 2; return [C + R * Math.cos(t), C + R * Math.sin(t)]; };
    let s = '<svg viewBox="0 0 340 340" role="img" aria-label="Ring of the numbers 1 to 22; a path hops between the powers of 5 modulo 23">';
    s += '<g class="rg-path"></g>';
    for (let v = 1; v <= 22; v++) { const [x, y] = pos(v); s += `<g class="rg-n" data-v="${v}"><circle cx="${x}" cy="${y}" r="15"/><text x="${x}" y="${y + 5}" text-anchor="middle">${v}</text></g>`; }
    s += `<text class="rg-big" x="${C}" y="${C - 2}" text-anchor="middle"></text><text class="rg-sub" x="${C}" y="${C + 24}" text-anchor="middle"></text></svg>`;
    host.innerHTML = `<div class="ring-grid"><div class="ring">${s}</div><div><label class="sl">Secret exponent x = <b data-k="x"></b><input type="range" min="1" max="22" value="1" aria-label="Secret exponent x"></label>` +
      '<div class="tiles two"><div class="tile"><span>Ordinary 5<sup>x</sup></span><b data-k="plain"></b><small>always grows, easy to undo</small></div><div class="tile hot"><span>5<sup>x</sup> mod 23</span><b data-k="mod"></b><small>jumps around the ring</small></div></div>' +
      '<p class="say left" data-k="say"></p><button type="button" class="dh-btn primary" data-k="run">Hop through all 22</button></div></div>';
    const inp = $(host, 'input'), path = $(host, '.rg-path');
    let run = 0;
    function draw(x) {
      const v = powmod(5, x, 23), pts = Array.from({ length: x }, (_, i) => pos(powmod(5, i + 1, 23)));
      path.innerHTML = pts.slice(1).map((p, i) => `<line x1="${pts[i][0]}" y1="${pts[i][1]}" x2="${p[0]}" y2="${p[1]}" style="opacity:${i === x - 2 ? 1 : 0.28}"/>`).join('');
      $$(host, '.rg-n').forEach((g) => { const n = +g.dataset.v, seen = Array.from({ length: x }, (_, i) => powmod(5, i + 1, 23)).includes(n); g.classList.toggle('seen', seen); g.classList.toggle('now', n === v); });
      $(host, '.rg-big').textContent = v; $(host, '.rg-sub').textContent = `= 5^${x} mod 23`;
      $(host, '[data-k=x]').textContent = x; $(host, '[data-k=mod]').textContent = v;
      const pl = 5 ** x; $(host, '[data-k=plain]').textContent = pl < 1e7 ? fmt(pl) : pl.toExponential(1).replace('e+', ' × 10^');
      $(host, '[data-k=say]').innerHTML = x === 22 ? '<b>Every number from 1 to 22 was hit exactly once.</b> The next hop starts the same loop again.' : x < 3 ? 'Each step multiplies by 5 and wraps around at 23.' : `From ${powmod(5, x - 1, 23)} to ${v}. Could you have guessed x from the ${v} alone?`;
    }
    async function auto() { const me = ++run; for (let x = 1; x <= 22 && me === run; x++) { inp.value = x; draw(x); await sleep(230); } }
    inp.oninput = () => { run++; draw(+inp.value); };
    $(host, '[data-k=run]').onclick = auto;
    draw(1); onVisible(host, () => (reduced() ? (inp.value = 9, draw(9)) : auto()));
  };

  // ── 4. be Eve, then let the machine try ────────────────────────────────
  const PRIMES = [[16, 65267, 2], [18, 262127, 5], [20, 1048343, 5], [22, 4194287, 5], [24, 16776899, 2], [26, 67108187, 2]]; // safe primes, g a generator
  const fmtTime = (s) => {
    if (s < 1e-3) return (s * 1e6).toFixed(0) + ' µs'; if (s < 1) return (s * 1e3).toFixed(s < 0.01 ? 1 : 0) + ' ms'; if (s < 90) return s.toFixed(1) + ' s';
    if (s < 5400) return (s / 60).toFixed(0) + ' min'; if (s < 1.3e5) return (s / 3600).toFixed(0) + ' hours'; if (s < 3.15e7) return (s / 86400).toFixed(0) + ' days';
    const y = s / 3.156e7; return y < 1e4 ? fmt(y) + ' years' : '10^' + Math.round(Math.log10(y)) + ' years';
  };
  builders.eve = (host) => {
    host.innerHTML = '<div class="eve-grid"><div><h4>Round 1: you are Eve</h4><p class="say left" data-k="task"></p><div class="keys"></div><p class="say left" data-k="res" aria-live="polite"></p><button type="button" class="dh-btn" data-k="new">New secret</button></div>' +
      '<div><h4>Round 2: your device is Eve</h4><p class="say left">It tries <b>every</b> possible secret for bigger and bigger primes, for real.</p><button type="button" class="dh-btn primary" data-k="go">Break them</button><div class="eb"></div><p class="say left" data-k="ext" aria-live="polite"></p></div></div>';
    const keys = $(host, '.keys'), task = $(host, '[data-k=task]'), res = $(host, '[data-k=res]');
    let secret = 9, tries = 0, t0 = 0;
    keys.innerHTML = Array.from({ length: 22 }, (_, i) => `<button type="button" data-x="${i + 1}" aria-label="Try x = ${i + 1}">${i + 1}</button>`).join('');
    function fresh(s) {
      secret = s || 3 + Math.floor(Math.random() * 20); tries = 0; t0 = 0;
      task.innerHTML = `Alice sent <b class="pill">A = ${powmod(5, secret, 23)}</b>. Find the x with 5<sup>x</sup> mod 23 = ${powmod(5, secret, 23)}. Tap a guess.`;
      res.textContent = ''; $$(keys, 'button').forEach((b) => { b.disabled = false; b.className = ''; b.textContent = b.dataset.x; });
    }
    keys.onclick = (e) => {
      const b = e.target.closest('button'); if (!b || b.disabled) return;
      if (!t0) t0 = performance.now(); tries++;
      const x = +b.dataset.x, v = powmod(5, x, 23), hit = x === secret;
      b.disabled = true; b.className = hit ? 'hit' : 'miss'; b.innerHTML = `${x}<small>→${v}</small>`;
      if (hit) { $$(keys, 'button').forEach((q) => { q.disabled = true; }); res.innerHTML = `<b>Cracked: x = ${x}</b> after ${tries} ${tries === 1 ? 'try' : 'tries'}${tries > 1 ? ` in ${((performance.now() - t0) / 1000).toFixed(1)} s` : ''}. Only 22 secrets exist, so this key was hopeless.`; }
      else res.innerHTML = `5<sup>${x}</sup> mod 23 = ${v}. Not it, and being “close” tells you nothing. (${tries} so far)`;
    };
    $(host, '[data-k=new]').onclick = () => fresh();
    fresh(9);
    const eb = $(host, '.eb'), ext = $(host, '[data-k=ext]'), go = $(host, '[data-k=go]');
    const row = (bits, t, w) => `<div class="eb-r"><span>${bits}-bit</span><i style="width:${w}%"></i><b>${t}</b></div>`;
    eb.innerHTML = PRIMES.map(([b]) => row(b, '…', 0)).join('');
    go.onclick = async () => {
      go.disabled = true; const out = [];
      for (const [bits, p, g] of PRIMES) {
        await new Promise((r) => setTimeout(r, 30));
        const t = performance.now(); let v = 1, n = 0, x = 0;
        while (n < p - 1) { const end = Math.min(p - 1, n + 4e6); for (; n < end; n++) { v = v * g % p; if (v === 7) x = n + 1; } await new Promise((r) => setTimeout(r, 0)); }
        out.push([bits, (performance.now() - t) / 1000, x]);
        const mx = out[out.length - 1][1];
        eb.innerHTML = PRIMES.map(([b], i) => out[i] ? row(b, fmtTime(out[i][1]), Math.max(1.5, out[i][1] / mx * 62)) : row(b, '…', 0)).join('');
      }
      const last = out[out.length - 1][1];
      ext.innerHTML = `Two more bits means about 4× the work. At this speed a <b>64-bit</b> prime would take your device ${fmtTime(last * 2 ** 38)} and a <b>128-bit</b> one ${fmtTime(last * 2 ** 102)}. Real primes have 2,048 bits or more, though Eve also has smarter methods than this (next chapter).`;
      go.disabled = false; go.textContent = 'Measure again';
    };
  };

  // ── 5. size: work vs key length ────────────────────────────────────────
  const nfs = (n) => { const l = n * Math.LN2; return Math.cbrt(64 / 9) * Math.cbrt(l) * Math.pow(Math.log(l), 2 / 3) / Math.LN2; };
  builders.size = (host) => {
    const narrow = host.clientWidth < 520, W = narrow ? 350 : 640, H = narrow ? 280 : 320, L = 46, Rr = 20, T = 18, B = 42, X = (n) => L + n / 4096 * (W - L - Rr), Y = (v) => H - B - v / 160 * (H - T - B);
    const curve = (f, n0, n1) => { let d = ''; for (let n = n0; n <= n1; n += 8) { const v = f(n); if (v > 160) break; d += (d ? 'L' : 'M') + X(n).toFixed(1) + ' ' + Y(v).toFixed(1); } return d; };
    let g = '';
    for (let v = 0; v <= 160; v += 40) g += `<line class="gr" x1="${L}" x2="${W - Rr}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ax" x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">2^${v}</text>`;
    for (let n = 0; n <= 4096; n += narrow ? 2048 : 1024) g += `<text class="ax" x="${X(n)}" y="${H - 20}" text-anchor="middle">${fmt(n)}</text>`;
    const alice = (n) => Math.log2(2 * (n - 1));
    host.innerHTML = '<label class="sl">Key size: <b data-k="n"></b> bits<input type="range" min="128" max="4096" step="64" value="2048" aria-label="Key size in bits"></label>' +
      `<div class="sz-scroll"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Chart of work against key size on a log scale. Alice's work stays near 2^12, the number field sieve climbs slowly to about 2^117 at 2,048 bits, and elliptic curves reach 2^128 at only 256 bits.">${g}` +
      `<text class="ax" x="${(L + W) / 2}" y="${H - 4}" text-anchor="middle">key size in bits</text><path class="ln ec" d="${curve((n) => n / 2, 8, 4096)}"/><path class="ln ff" d="${curve(nfs, 128, 4096)}"/><path class="ln al" d="${curve(alice, 8, 4096)}"/>` +
      `<text class="lb ec" x="${X(360)}" y="${Y(150)}">Eve vs elliptic curves</text><text class="lb ff" x="${X(4096)}" y="${Y(narrow ? 84 : 96)}" text-anchor="end">Eve vs ordinary primes</text><text class="lb al" x="${X(4096)}" y="${Y(20)}" text-anchor="end">Alice's work</text><g class="cur"></g></svg></div>` +
      '<div class="tiles three"><div class="tile t-al"><span>Alice multiplies</span><b data-k="al"></b><small>at most, square-and-multiply</small></div><div class="tile t-ff"><span>Eve vs a prime this size</span><b data-k="ff"></b><small>operations, number field sieve</small></div><div class="tile t-ec"><span>Eve vs a curve this size</span><b data-k="ec"></b><small>operations, Pollard rho</small></div></div>';
    const inp = $(host, 'input'), cur = $(host, '.cur'), s = (k, v) => { $(host, `[data-k=${k}]`).innerHTML = v; };
    function draw() {
      const n = +inp.value, x = X(n), dot = (v, c) => v <= 160 ? `<circle class="dt ${c}" cx="${x}" cy="${Y(v)}" r="6"/>` : '';
      cur.innerHTML = `<line x1="${x}" x2="${x}" y1="${T}" y2="${H - B}"/>` + dot(alice(n), 'al') + dot(nfs(n), 'ff') + dot(n / 2, 'ec');
      s('n', fmt(n)); s('al', '≤ ' + fmt(2 * (n - 1))); s('ff', '≈ 2' + sup(Math.round(nfs(n)))); s('ec', '≈ 2' + sup(fmt(n / 2)));
    }
    inp.oninput = draw; draw();
  };

  // ── 6. man in the middle ───────────────────────────────────────────────
  builders.mitm = (host) => {
    const m = 13, M = powmod(G, m, P), ka = powmod(A0, m, P), kb = powmod(B0, m, P);
    host.innerHTML = '<div class="seg" role="group" aria-label="Protection"><button type="button" data-m="0" aria-pressed="true">No signatures</button><button type="button" data-m="1" aria-pressed="false">With signatures</button></div><div class="mm"></div><p class="say" aria-live="polite"></p>';
    const mm = $(host, '.mm'), say = $(host, '.say'); let run = 0;
    async function play(signed) {
      const me = ++run;
      $$(host, '.seg button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.m === signed)));
      const sg = signed ? ' ✍' : '';
      const bd = Board([head('alice', 'Alice', `secret ${a0}`), head('mallory', 'Mallory', `secret ${m}`), head('bob', 'Bob', `secret ${b0}`)], [
        { label: 'What they send', cells: [num(A0 + sg, signed ? 'signed by Alice' : 'to Bob'), num(M, signed ? 'not signed by either' : 'to both, as a fake', 'bad'), num(B0 + sg, signed ? 'signed by Bob' : 'to Alice')] },
        { label: 'What arrives', cells: [num(M, signed ? 'bad signature' : '“from Bob”', 'bad'), num(`${A0}, ${B0}`, 'intercepted'), num(M, signed ? 'bad signature' : '“from Alice”', 'bad')] },
        signed ? { label: 'Result', cells: [num('✋', 'Alice hangs up', 'key'), num('—', 'no key at all', 'bad'), num('✋', 'Bob hangs up', 'key')] }
          : { label: 'Keys', cells: [num(powmod(M, a0, P), `${M}${sup(a0)} mod 23`), num(`${ka}, ${kb}`, 'knows both keys', 'bad'), num(powmod(M, b0, P), `${M}${sup(b0)} mod 23`)] },
      ]);
      mm.replaceChildren(bd.el); bd.hide();
      const ok = () => me === run;
      bd.show(0, 0); bd.show(0, 2); say.innerHTML = signed ? `Alice and Bob sign what they send (✍), using keys the other can verify.` : 'Alice and Bob send their public numbers, trusting the wire.'; await sleep(1100); if (!ok()) return;
      await Promise.all([bd.fly(0, 0, 1, 1), bd.fly(0, 2, 1, 1)]); if (!ok()) return;
      say.innerHTML = `Mallory stops both messages and makes a fake: 5${sup(m)} mod 23 = ${M}.`; bd.show(0, 1); await sleep(1300); if (!ok()) return;
      await Promise.all([bd.fly(0, 1, 1, 0), bd.fly(0, 1, 1, 2)]); await sleep(500); if (!ok()) return;
      [0, 1, 2].forEach((i) => bd.show(2, i));
      say.innerHTML = signed ? '<b>The attack fails.</b> Mallory can send a number, but cannot forge the signature on it.' : `<b>Alice shares ${ka} with Mallory; Bob shares ${kb} with Mallory.</b> Mallory reads everything, re-encrypts it and passes it on. Nobody notices.`;
    }
    $(host, '.seg').onclick = (e) => { const b = e.target.closest('button'); if (b) play(+b.dataset.m); };
    onVisible(host, () => play(0));
  };

  // ── 7. elliptic curve hops ─────────────────────────────────────────────
  builders.curve = (host) => {
    const p = 17, ca = 2, cb = 2, Gp = [5, 1], n = 19;
    const inv = (x) => powmod(((x % p) + p) % p, p - 2, p), md = (x) => ((x % p) + p) % p;
    const add = (S, Q) => { if (!S) return Q; if (!Q) return S; if (S[0] === Q[0] && md(S[1] + Q[1]) === 0) return null; const l = S[0] === Q[0] ? md((3 * S[0] * S[0] + ca) * inv(2 * S[1])) : md(md(Q[1] - S[1]) * inv(Q[0] - S[0])); const x = md(l * l - S[0] - Q[0]); return [x, md(l * (S[0] - x) - S[1])]; };
    const mul = (k) => { let r = null; for (let i = 0; i < k; i++) r = add(r, Gp); return r; };
    const S = 20, X = (x) => 34 + x * S, Y = (y) => 340 - y * S;
    let g = '';
    for (let i = 0; i < p; i++) g += `<line class="gr" x1="${X(i)}" x2="${X(i)}" y1="${Y(0)}" y2="${Y(16)}"/><line class="gr" x1="${X(0)}" x2="${X(16)}" y1="${Y(i)}" y2="${Y(i)}"/>` + (i % 4 ? '' : `<text class="ax" x="${X(i)}" y="362" text-anchor="middle">${i}</text><text class="ax" x="22" y="${Y(i) + 4}" text-anchor="end">${i}</text>`);
    for (let x = 0; x < p; x++) for (let y = 0; y < p; y++) if (md(y * y - x * x * x - ca * x - cb) === 0) g += `<circle class="pt" cx="${X(x)}" cy="${Y(y)}" r="5"/>`;
    host.innerHTML = `<div class="ring-grid"><div class="ring"><svg viewBox="0 0 370 370" role="img" aria-label="The 18 points of the curve y squared = x cubed + 2x + 2 modulo 17, with a path hopping from the start point">${g}<g class="ho"></g></svg></div><div>` +
      '<label class="sl al">Alice\'s secret a = <b data-k="a"></b><input type="range" min="1" max="18" value="3" data-k="ia" aria-label="Alice\'s secret"></label><label class="sl bo">Bob\'s secret b = <b data-k="b"></b><input type="range" min="1" max="18" value="7" data-k="ib" aria-label="Bob\'s secret"></label>' +
      '<div class="tiles two"><div class="tile"><span>Alice sends aG</span><b data-k="pa"></b></div><div class="tile"><span>Bob sends bG</span><b data-k="pb"></b></div><div class="tile"><span>Alice: a × (bG)</span><b data-k="ka"></b></div><div class="tile"><span>Bob: b × (aG)</span><b data-k="kb"></b></div></div><p class="say left"><b class="ok">Same point, every time.</b> Move either slider. The line shows Alice hopping from G.</p></div></div>';
    const ia = $(host, '[data-k=ia]'), ib = $(host, '[data-k=ib]'), set = (k, v) => { $(host, `[data-k=${k}]`).textContent = v; };
    const str = (q) => q ? `(${q[0]}, ${q[1]})` : '∞';
    const times = (k, Q) => { let r = null; for (let i = 0; i < k; i++) r = add(r, Q); return r; };
    function draw() {
      const a = +ia.value, b = +ib.value, PA = mul(a), PB = mul(b), KA = times(a, PB), KB = times(b, PA);
      set('a', a); set('b', b); set('pa', str(PA)); set('pb', str(PB)); set('ka', str(KA)); set('kb', str(KB));
      const pts = Array.from({ length: a }, (_, i) => mul(i + 1)), q = (pt, c, t) => pt ? `<circle class="${c}" cx="${X(pt[0])}" cy="${Y(pt[1])}" r="9"/><text class="pl ${c}" x="${X(pt[0]) + (pt[0] > 13 ? -13 : 13)}" y="${Y(pt[1]) - 9}" text-anchor="${pt[0] > 13 ? 'end' : 'start'}">${t}</text>` : '';
      const marks = [[Gp, 'g0', 'G'], [PA, 'pa', 'aG'], [PB, 'pb', 'bG'], [KA, 'pk', 'shared']], by = {};
      marks.forEach(([pt, c, t]) => { if (!pt) return; const k = pt.join(); by[k] = by[k] ? [pt, c, by[k][2] + ' = ' + t] : [pt, c, t]; });
      $(host, '.ho').innerHTML = pts.slice(1).map((pt, i) => `<line class="hop" x1="${X(pts[i][0])}" y1="${Y(pts[i][1])}" x2="${X(pt[0])}" y2="${Y(pt[1])}"/>`).join('') + Object.values(by).map((v) => q(...v)).join('');
    }
    ia.oninput = ib.oninput = draw; draw();
  };

  // ── 8. kit: remove a piece ─────────────────────────────────────────────
  builders.kit = (host) => {
    const KIT = [
      ['🤝', 'Key exchange', 'X25519 + ML-KEM', 'Agree on a secret', 'You and the site would need a secret you already share. With billions of strangers, that is impossible to arrange in advance.'],
      ['♻️', 'Fresh keys', 'ephemeral keys', 'Forget old secrets', 'Someone records your traffic today, steals the server’s long-term key years later, and opens every old recording. Fresh, deleted keys prevent that: it is called forward secrecy.'],
      ['✍️', 'Signature', 'ECDSA or RSA + certificate', 'Prove who is talking', 'Mallory sits in the middle, does one key exchange with you and one with the site, and reads everything.'],
      ['🌀', 'Key derivation', 'HKDF with SHA-256', 'Turn a secret into keys', 'The raw result is not evenly random, and one key would be reused for every job. HKDF turns it into separate, clean keys for each direction.'],
      ['🔒', 'Locked messages', 'AES-GCM or ChaCha20-Poly1305', 'Hide and seal the data', 'Having a key protects nothing by itself. Without this step the page travels in the clear, and anyone on the way can read or change it.'],
    ];
    host.innerHTML = '<div class="kit">' + KIT.map(([e, t, r, j], i) => `<button type="button" aria-pressed="false" data-i="${i}"><span class="em" aria-hidden="true">${e}</span><b>${t}</b><span class="job">${j}</span><small>${r}</small></button>`).join('<i aria-hidden="true">→</i>') + '</div><div class="kit-out" aria-live="polite"></div>';
    const out = $(host, '.kit-out');
    const show = (k) => {
      $$(host, 'button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.i === k)));
      out.className = 'kit-out' + (k < 0 ? ' fine' : ' broken');
      out.innerHTML = k < 0 ? '<b>✓ Connection is safe.</b> All five pieces are in place. Tap one to remove it.' : `<b>✗ Without “${KIT[k][1].toLowerCase()}”:</b> ${KIT[k][4]}`;
    };
    let cur = -1;
    $(host, '.kit').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; const i = +b.dataset.i; cur = cur === i ? -1 : i; show(cur); };
    show(-1);
  };

  // ── 9. hybrid: two locks ───────────────────────────────────────────────
  builders.hybrid = (host) => {
    host.innerHTML = '<div class="hy"><div class="lock" data-l="0"><span class="em" aria-hidden="true"></span><b>X25519</b><small>Diffie-Hellman on a curve, 32-byte key</small><i></i></div><div class="plus">+</div><div class="lock" data-l="1"><span class="em" aria-hidden="true"></span><b>ML-KEM-768</b><small>lattice problem, 1,184-byte key</small><i></i></div><div class="plus">=</div><div class="lock res"><span class="em" aria-hidden="true"></span><b>Your key</b><small>both secrets fed into one key</small><i></i></div></div>' +
      '<div class="ctl"><button type="button" class="dh-btn" data-b="0" aria-pressed="false">A big quantum computer arrives</button><button type="button" class="dh-btn" data-b="1" aria-pressed="false">Someone finds a flaw in ML-KEM</button></div><p class="say" aria-live="polite"></p>';
    const br = [false, false], locks = $$(host, '.lock');
    const txt = ['<b>Both locks hold.</b> Eve must break both to get the key.', '<b>Diffie-Hellman falls, the key survives.</b> ML-KEM still hides its half.', '<b>ML-KEM falls, the key survives.</b> You are no worse off than with X25519 alone.', '<b>Both broken: the key is gone.</b> This is the only losing case.'];
    function draw() {
      const all = br[0] && br[1];
      [br[0], br[1], all].forEach((b, i) => { locks[i].classList.toggle('broken', b); $(locks[i], '.em').textContent = b ? '🔓' : '🔒'; $(locks[i], 'i').textContent = b ? 'broken' : 'holds'; });
      $$(host, '[data-b]').forEach((b) => b.setAttribute('aria-pressed', String(br[+b.dataset.b])));
      $(host, '.say').innerHTML = txt[(br[0] ? 1 : 0) + (br[1] ? 2 : 0)];
    }
    $(host, '.ctl').onclick = (e) => { const b = e.target.closest('[data-b]'); if (b) { br[+b.dataset.b] = !br[+b.dataset.b]; draw(); } };
    draw();
  };

  // ── 10. timeline ───────────────────────────────────────────────────────
  builders.time = (host) => {
    const EV = [
      ['1970', 'Ellis asks if it is possible', 'James Ellis at GCHQ, the British signals agency, argues that secret messages without a pre-shared key are possible. The work is classified.', 's'],
      ['1973–74', 'GCHQ finds the methods', 'Clifford Cocks describes what we now call RSA, and Malcolm Williamson what we now call Diffie-Hellman. Both stay secret.', 's'],
      ['1976', 'New Directions in Cryptography', 'Whitfield Diffie and Martin Hellman publish the key exchange in November 1976, building on Ralph Merkle’s idea of public key distribution.', ''],
      ['1977', 'RSA', 'Rivest, Shamir and Adleman find a practical public-key system that can also sign. Their paper appears in 1978.', ''],
      ['1985', 'Elliptic curves', 'Victor Miller and Neal Koblitz independently propose doing the same trick with points on a curve, which allows much smaller keys.', ''],
      ['1994', 'Shor’s algorithm', 'Peter Shor shows that a large quantum computer would solve discrete logarithms and factoring quickly.', 'q'],
      ['1997', 'GCHQ goes public', 'The British work is released, more than twenty years after it was done.', 's'],
      ['2015', 'Logjam', 'Researchers downgrade real connections to 512-bit Diffie-Hellman and break them. Small, shared primes are finished.', ''],
      ['2016', 'Turing Award', 'Diffie and Hellman receive the 2015 ACM A.M. Turing Award, announced in March 2016.', ''],
      ['2024', 'ML-KEM becomes a standard', 'NIST publishes FIPS 203 on August 13, 2024: a key-establishment method designed to resist quantum computers.', 'q'],
      ['2026', 'Hybrids become the norm', 'RFC 10024 standardizes X25519 combined with ML-KEM for TLS 1.3 in August 2026.', 'q'],
    ];
    host.innerHTML = '<ol class="tl">' + EV.map(([y, h, d, c], i) => `<li class="${c}"><button type="button" aria-expanded="${i === 2}"><span>${y}</span><b>${h}</b></button><p ${i === 2 ? '' : 'hidden'}>${d}</p></li>`).join('') + '</ol><p class="tl-key"><span class="s">secret at the time</span><span>public</span><span class="q">quantum era</span></p>';
    $(host, '.tl').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; const o = b.getAttribute('aria-expanded') === 'true'; b.setAttribute('aria-expanded', String(!o)); b.nextElementSibling.hidden = o; };
  };

  // ── 11. the real thing: X25519 (RFC 7748 section 5), HKDF, AES-GCM ─────
  const q = (1n << 255n) - 19n, mq = (x) => ((x % q) + q) % q;
  const le = (u) => { let r = 0n; for (let i = u.length - 1; i >= 0; i--) r = (r << 8n) | BigInt(u[i]); return r; };
  const toLe = (x) => { const u = new Uint8Array(32); for (let i = 0; i < 32; i++) { u[i] = Number(x & 255n); x >>= 8n; } return u; };
  const hex = (u) => [...u].map((b) => b.toString(16).padStart(2, '0')).join('');
  const powq = (b, e) => { let r = 1n; b = mq(b); while (e > 0n) { if (e & 1n) r = r * b % q; b = b * b % q; e >>= 1n; } return r; };
  function x25519(kb, ub) {
    const k0 = kb.slice(); k0[0] &= 248; k0[31] &= 127; k0[31] |= 64;
    const u0 = ub.slice(); u0[31] &= 127;
    const k = le(k0), x1 = mq(le(u0));
    let x2 = 1n, z2 = 0n, x3 = x1, z3 = 1n, sw = 0n;
    for (let t = 254n; t >= 0n; t--) {
      const kt = (k >> t) & 1n; sw ^= kt;
      if (sw) { [x2, x3] = [x3, x2]; [z2, z3] = [z3, z2]; } sw = kt;
      const A = x2 + z2, AA = A * A % q, B = mq(x2 - z2), BB = B * B % q, E = mq(AA - BB), C = x3 + z3, D = mq(x3 - z3), DA = D * A % q, CB = C * B % q;
      x3 = (DA + CB) ** 2n % q; z3 = x1 * (mq(DA - CB) ** 2n % q) % q; x2 = AA * BB % q; z2 = E * (AA + 121665n * E) % q;
    }
    if (sw) { [x2, x3] = [x3, x2]; [z2, z3] = [z3, z2]; }
    return toLe(x2 * powq(z2, q - 2n) % q);
  }
  const NINE = (() => { const u = new Uint8Array(32); u[0] = 9; return u; })();
  window.dhPost = { x25519, hex, NINE, nfs, powmod, mix };
  builders.real = (host) => {
    host.innerHTML = '<div class="ctl start"><button type="button" class="dh-btn primary" data-k="go">Make new keys</button><label class="msg">Message <input type="text" maxlength="60" value="Meet at 6, usual place"></label></div><dl class="rl">' +
      [['as', 'Alice’s private key', 'a'], ['ap', 'Alice’s public key (sent)', 'a'], ['bs', 'Bob’s private key', 'b'], ['bp', 'Bob’s public key (sent)', 'b'], ['k1', 'Alice computes', 'k'], ['k2', 'Bob computes', 'k'], ['ct', 'What Eve sees: encrypted message', 'e'], ['pt', 'Bob decrypts', 'b']].map(([k, t, c]) => `<div class="${c}"><dt>${t}</dt><dd data-k="${k}">…</dd></div>`).join('') + '</dl><p class="say left" aria-live="polite"></p>';
    const set = (k, v) => { $(host, `dd[data-k=${k}]`).textContent = v; }, inp = $(host, 'input'), say = $(host, '.say');
    let keyA = null, keyB = null, job = 0;
    const derive = async (raw) => { const s = crypto.subtle; const ik = await s.importKey('raw', raw, 'HKDF', false, ['deriveKey']); return s.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: new TextEncoder().encode('dh post demo') }, ik, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); };
    async function seal() {
      if (!keyA) { set('ct', 'this browser blocks WebCrypto here'); set('pt', '—'); return; }
      const me = ++job, iv = crypto.getRandomValues(new Uint8Array(12)), text = new TextEncoder().encode(inp.value);
      const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, keyA, text));
      const pt = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, keyB, ct));
      if (me === job) { set('ct', hex(ct)); set('pt', pt); }
    }
    async function go() {
      const t = performance.now(), as = crypto.getRandomValues(new Uint8Array(32)), bs = crypto.getRandomValues(new Uint8Array(32));
      const ap = x25519(as, NINE), bp = x25519(bs, NINE), k1 = x25519(as, bp), k2 = x25519(bs, ap), ms = performance.now() - t;
      set('as', hex(as)); set('ap', hex(ap)); set('bs', hex(bs)); set('bp', hex(bp)); set('k1', hex(k1)); set('k2', hex(k2));
      say.innerHTML = hex(k1) === hex(k2) ? `<b class="ok">The two secrets match.</b> Four X25519 operations took ${ms.toFixed(0)} ms in plain JavaScript on your device; nothing was sent anywhere.` : 'Mismatch: this should never happen.';
      try { keyA = await derive(k1); keyB = await derive(k2); } catch (e) { keyA = null; }
      seal();
    }
    $(host, '[data-k=go]').onclick = go; inp.oninput = seal;
    onVisible(host, go);
  };

  $$(document, 'figure.hv[data-hv]').forEach((fig) => {
    const build = builders[fig.dataset.hv], host = $(fig, '.hv-canvas');
    if (!build || !host) return;
    const old = host.innerHTML; host.innerHTML = '';
    try { build(host, fig); fig.classList.add('ready'); } catch (e) { host.innerHTML = old; console.error('dh figure', fig.dataset.hv, e); }
  });
})();
