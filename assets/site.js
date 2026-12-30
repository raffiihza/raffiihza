/* Plain JavaScript, no libraries. Every section works on its own, so one failing part never stops the rest. */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const part = (name, fn) => { try { fn(); } catch (e) { console.error(name, e); } };
const fill = r => r.style.setProperty('--p', (r.value - r.min) / (r.max - r.min));
document.addEventListener('input', e => { if (e.target.classList?.contains('range')) fill(e.target); });

$$('output').forEach(o => o.setAttribute('aria-live', 'off')); /* the slider already says its value */
/* moves a slider once by itself, the first time it is seen, unless someone touched it first */
const sweep = (r, from, to, ms) => { if (calm.matches) return; let stop = false; const quit = () => { stop = true; }; ['pointerdown', 'keydown', 'focus'].forEach(e => r.addEventListener(e, quit, { once: true })); r.value = from; r.dispatchEvent(new Event('input', { bubbles: true })); const home = r.closest('.demo,.gantt'), live = $$('[role=status]', home); const io = new IntersectionObserver(([e]) => { if (!e.isIntersecting) return; io.disconnect(); live.forEach(l => l.setAttribute('aria-live', 'off')); const t0 = performance.now() + 350, go = now => { if (!stop) { const k = clamp((now - t0) / ms), v = Math.round(mix(from, to, ease(k)) / (+r.step || 1)) * (+r.step || 1); if (+r.value !== v) { r.value = v; r.dispatchEvent(new Event('input', { bubbles: true })); } if (k < 1) return requestAnimationFrame(go); } live.forEach(l => l.removeAttribute('aria-live')); }; requestAnimationFrame(go); }, { threshold: .9 }); io.observe(r); };

/* small deterministic random, so the picture is the same on every visit */
const seeded = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/* ---------- hero: 1,600 cells turn into 620 dots ---------- */
part('hero', () => {
  const stage = $('#stage'), cv = $('canvas', stage), cx = cv.getContext('2d'), dial = $('[data-dial]'), count = $('[data-count]'), unit = $('[data-unit]');
  const N = 1600, K = 620, rnd = seeded(7), cells = Array.from({ length: N }, () => ({ x: rnd(), y: rnd(), r: rnd() * 6.3, a: rnd() * 6.3, s: rnd(), white: rnd() < .52 }));
  let W = 0, H = 0, D = 1, t = 1, want = 1, seen = true, raf = 0, grid = [];
  const size = () => {
    D = Math.min(devicePixelRatio || 1, 2); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * D; cv.height = H * D;
    const ideal = Math.max(12, Math.round(Math.sqrt(K * W / H))), gaps = n => Math.ceil(K / n) * n - K + Math.abs(n - ideal) * 2, cols = [-3, -2, -1, 0, 1, 2, 3].map(d => ideal + d).sort((a, b) => gaps(a) - gaps(b))[0], rows = Math.ceil(K / cols);
    grid = Array.from({ length: K }, (_, i) => [(i % cols + .5) / cols * W, ((i / cols | 0) + .5) / rows * H]); draw(performance.now());
  };
  const draw = now => {
    cx.setTransform(D, 0, 0, D, 0, 0); cx.clearRect(0, 0, W, H); const time = calm.matches ? 0 : now / 1000, big = clamp(W / 700, .72, 1.1);
    for (const white of [true, false]) {
      cx.fillStyle = white ? 'rgba(255,255,255,.95)' : 'rgba(107,29,48,.62)'; cx.beginPath();
      for (let i = 0; i < N; i++) {
        const c = cells[i]; if (c.white !== white) continue; const g = grid[i % K], p = ease(clamp(t * 1.7 - g[0] / W * .7)), extra = i >= K, m = 1 - p;
        const x = mix(c.x * W + Math.sin(time * .5 + c.a) * 7, g[0], p), y = mix(c.y * H + Math.cos(time * .43 + c.a * 2) * 7, g[1], p);
        const s = (extra ? mix(8 + c.s * 5, 0, p) : mix(8 + c.s * 5, 7.5, p)) * big; if (s < .4) continue;
        const h = s / 2, q = h * p * .98 + .6, a = (c.r + Math.sin(time * .3 + c.a) * .3) * m, co = Math.cos(a), si = Math.sin(a);
        if (p > .97) { cx.moveTo(x + h, y); cx.arc(x, y, h, 0, 6.2832); continue; }
        const P = (u, v) => [x + u * co - v * si, y + u * si + v * co], pts = [P(-h, -h), P(h, -h), P(h, h), P(-h, h)], mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], st = mid(pts[0], pts[1]);
        cx.moveTo(...st); for (let k = 1; k <= 4; k++) { const e = pts[k % 4], n = k === 4 ? st : mid(e, pts[(k + 1) % 4]); cx.arcTo(e[0], e[1], n[0], n[1], q); cx.lineTo(...n); }
      }
      cx.fill();
    }
  };
  const words = () => { const n = Math.round(mix(1600, 620, ease(clamp(t)))); count.textContent = n.toLocaleString('en'); unit.textContent = t > .97 ? 'taps do the same job' : t < .03 ? 'cells, typed one by one' : 'left to do'; };
  const loop = now => { raf = 0; t += (want - t) * .12; if (Math.abs(want - t) < .002) t = want; draw(now); words(); if (seen && !document.hidden && (t !== want || (t < .995 && !calm.matches))) kick(); };
  const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
  dial.addEventListener('input', () => { want = dial.value / 100; if (calm.matches) t = want; kick(); });
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) kick(); }).observe(stage);
  new ResizeObserver(size).observe(cv); size();
  if (!calm.matches) {
    t = want = 0; dial.value = 0; fill(dial); words(); kick(); let touched = false; dial.addEventListener('pointerdown', () => { touched = true; }, { once: true }); dial.addEventListener('keydown', () => { touched = true; }, { once: true });
    const from = performance.now() + 900, go = now => { if (touched) return; const k = clamp((now - from) / 2100); want = ease(k); dial.value = want * 100; fill(dial); kick(); if (k < 1) requestAnimationFrame(go); }; requestAnimationFrame(go);
  }
});

/* ---------- menu, current section, copy ---------- */
part('menu', () => {
  $$('[data-open]').forEach(b => b.addEventListener('click', () => $('#' + b.dataset.open).showModal()));
  $$('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]') || (d.id === 'sheet' && e.target.closest('a'))) d.close(); }));
  const spy = (links, margin) => { const by = new Map(links.map(a => [$(a.getAttribute('href')), a])), io = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; links.forEach(a => a.removeAttribute('aria-current')); const a = by.get(e.target); a.setAttribute('aria-current', 'true'); const bar = a.parentElement; if (bar.scrollWidth > bar.clientWidth) bar.scrollTo({ left: a.offsetLeft - bar.clientWidth / 2 + a.clientWidth / 2, behavior: calm.matches ? 'auto' : 'smooth' }); }), { rootMargin: margin }); by.forEach((_, s) => s && io.observe(s)); };
  spy($$('.links a'), '-45% 0px -54% 0px'); spy($$('.rail a'), '-35% 0px -64% 0px');
  $$('[data-copy]').forEach(b => b.addEventListener('click', async () => { const s = $('span', b), old = s.textContent; try { await navigator.clipboard.writeText(b.dataset.copy); s.textContent = 'Copied'; } catch { s.textContent = 'Press and hold the address to copy it'; } setTimeout(() => { s.textContent = old; }, 2200); }));
});

/* ---------- picture strips and the large view ---------- */
part('strips', () => {
  const box = $('#box'), big = $('img', box), cap = $('p', box), at = $('[data-at]', box); let set = [], k = 0;
  const show = i => { k = (i + set.length) % set.length; const f = set[k], im = $('img', f); big.src = im.currentSrc || im.src; big.alt = im.alt; cap.textContent = $('figcaption', f).textContent; at.textContent = set.length > 1 ? `${k + 1} of ${set.length}` : ''; $$('[data-go]', box).forEach(b => { b.hidden = set.length < 2; }); };
  $$('[data-go]', box).forEach(b => b.addEventListener('click', () => show(k + +b.dataset.go)));
  box.addEventListener('keydown', e => { if (e.key === 'ArrowRight') show(k + 1); if (e.key === 'ArrowLeft') show(k - 1); });
  let sx = 0; box.addEventListener('pointerdown', e => { sx = e.clientX; }); box.addEventListener('pointerup', e => { const d = e.clientX - sx; if (Math.abs(d) > 60 && set.length > 1) show(k + (d < 0 ? 1 : -1)); });
  $$('[data-strip]').forEach(strip => {
    const track = $('.track', strip), figs = $$('figure', track); let moved = false;
    figs.forEach((f, i) => { const b = $('button', f); b.setAttribute('aria-label', 'Enlarge: ' + $('img', b).alt); b.addEventListener('click', () => { if (moved) return; set = figs; show(i); box.showModal(); }); });
    if (figs.length < 2) return;
    const icon = n => `<svg class="i"><use href="#${n}"/></svg>`, range = el('input', { type: 'range', className: 'range', min: 0, max: 1000, value: 0 }), back = el('button', { type: 'button', className: 'sq', innerHTML: icon('prev') }), fwd = el('button', { type: 'button', className: 'sq', innerHTML: icon('next') }), no = el('span', { className: 'num' });
    range.setAttribute('aria-label', 'Slide through the pictures'); back.setAttribute('aria-label', 'Previous picture'); fwd.setAttribute('aria-label', 'Next picture'); strip.append(el('div', { className: 'ctl' }, range, back, fwd, no));
    const max = () => track.scrollWidth - track.clientWidth, spot = i => Math.min(max(), figs[i].offsetLeft - figs[0].offsetLeft), now = () => { let b = 0, d = 1e9; figs.forEach((_, i) => { const q = Math.abs(spot(i) - track.scrollLeft); if (q < d - 1) { d = q; b = i; } }); return max() - track.scrollLeft < 3 ? figs.length - 1 : b; };
    let hold = false; const sync = () => { if (!hold) { range.value = max() ? track.scrollLeft / max() * 1000 : 0; fill(range); } const i = now(); no.textContent = `${i + 1} of ${figs.length}`; back.disabled = i === 0; fwd.disabled = i === figs.length - 1; };
    const go = i => track.scrollTo({ left: spot(clamp(i, 0, figs.length - 1)), behavior: calm.matches ? 'auto' : 'smooth' });
    back.addEventListener('click', () => go(now() - 1)); fwd.addEventListener('click', () => go(now() + 1)); track.addEventListener('scroll', sync, { passive: true }); new ResizeObserver(sync).observe(track);
    range.addEventListener('input', () => { hold = true; track.style.scrollSnapType = 'none'; track.scrollLeft = range.value / 1000 * max(); });
    range.addEventListener('change', () => { hold = false; const i = now(); track.style.scrollSnapType = ''; go(i); });
    let x0 = 0, s0 = 0, down = false; /* mouse drag; touch already scrolls by itself */
    track.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.button) return; down = true; moved = false; x0 = e.clientX; s0 = track.scrollLeft; });
    addEventListener('pointermove', e => { if (!down) return; const d = e.clientX - x0; if (Math.abs(d) > 6) { moved = true; track.classList.add('drag'); } if (moved) track.scrollLeft = s0 - d; });
    addEventListener('pointerup', e => { if (!down) return; down = false; if (!moved) return; const d = e.clientX - x0, i = now(), start = figs.findIndex((_, j) => Math.abs(spot(j) - s0) < 4); track.classList.remove('drag'); go(i === start && Math.abs(d) > 40 ? i + (d < 0 ? 1 : -1) : i); setTimeout(() => { moved = false; }, 0); });
    track.addEventListener('dragstart', e => e.preventDefault()); sync();
  });
});

/* ---------- RefundRoute ---------- */
part('refund', () => {
  const d = $('[data-demo=refund]'), coins = $('.coins', d), range = $('.range', d), say = $('.say', d), send = $('[data-send]', d), again = $('[data-again]', d), pots = $('.pots', d); let back = 0, last = null;
  const list = Array.from({ length: 100 }, () => coins.appendChild(el('b')));
  const place = () => { const base = pots.getBoundingClientRect(); [['[data-from]', 0], ['[data-to]', 1]].forEach(([q, side]) => { const r = $(q, d).getBoundingClientRect(), step = r.width / 10, s = step * .8; list.forEach((c, i) => { if ((i < back) !== !!side) return; const col = i % 10, row = i / 10 | 0; c.style.width = c.style.height = s + 'px'; c.style.transform = `translate(${r.left - base.left + col * step + step * .1}px,${r.top - base.top + (side ? 9 - row : row) * step + step * .1}px)`; c.classList.toggle('back', !!side); }); }); $('[data-held]', d).textContent = 100 - back; $('[data-back]', d).textContent = back; };
  const label = () => { $('[data-amt]', d).textContent = range.value; send.textContent = 'Refund ' + range.value; };
  const refuse = t => { say.textContent = t; pots.classList.remove('nope'); void pots.offsetWidth; pots.classList.add('nope'); };
  range.addEventListener('input', label);
  send.addEventListener('click', () => { const n = +range.value, left = 100 - back; last = n; again.disabled = false; if (!left) return refuse('Refused. Everything has already gone back to the buyer.'); if (n > left) { last = null; again.disabled = true; return refuse(`Refused. Only ${left} is left, so ${n} can't be sent. Nothing moved.`); } list.forEach((c, i) => { c.style.transitionDelay = i >= back && i < back + n ? (i - back) * 9 + 'ms' : '0ms'; }); back += n; place(); say.textContent = back === 100 ? `${n} sent back. The buyer has all 100 again.` : `${n} sent back to the wallet that paid. ${100 - back} is still held.`; });
  again.addEventListener('click', () => { if (last) refuse('Same request, same receipt. No coins moved the second time.'); });
  $('[data-reset]', d).addEventListener('click', () => { back = 0; last = null; again.disabled = true; range.value = 70; fill(range); label(); list.forEach(c => { c.style.transitionDelay = '0ms'; }); place(); say.textContent = 'The buyer is waiting.'; });
  new ResizeObserver(place).observe(pots); place();
});

/* ---------- Nyampe ---------- */
part('nyampe', () => {
  const d = $('[data-demo=nyampe]'), a = $('#na'), day = $('#nd'), weeks = $('.weeks', d), bands = $$('.bands span', d), DAY = 864e5;
  const today = new Date(), mon = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) - (today.getDay() + 6) % 7 * DAY - 49 * DAY, f = (t, o) => new Date(t).toLocaleDateString('en-GB', { timeZone: 'UTC', ...o });
  for (let w = 0; w < 8; w++) weeks.append(el('span', {}, ...Array.from({ length: 7 }, () => el('i'))));
  const cols = $$('span', weeks), days = $$('i', weeks);
  const paint = () => { const v = +a.value, n = +day.value, t = mon + n * DAY, w = n / 7 | 0, b = v < 20 ? 0 : v < 100 ? 1 : v <= 500 ? 2 : 3; $('[data-a]', d).textContent = '$' + v; $('[data-d]', d).textContent = f(t, { weekday: 'long', day: 'numeric', month: 'long' }); day.setAttribute('aria-valuetext', $('[data-d]', d).textContent); bands.forEach((s, i) => s.classList.toggle('on', i === b)); cols.forEach((s, i) => s.classList.toggle('on', i === w)); days.forEach((s, i) => s.classList.toggle('me-day', i === n)); $('[data-you]', d).textContent = `$${v} on ${f(t, { weekday: 'long', day: 'numeric', month: 'short' })}`; $('[data-board]', d).textContent = `${bands[b].textContent}, week of ${f(mon + w * 7 * DAY, { day: 'numeric', month: 'short' })}`; };
  a.addEventListener('input', paint); day.addEventListener('input', paint); paint(); sweep(day, 9, 46, 1800);
});

/* ---------- AKPD ---------- */
part('akpd', () => {
  const d = $('[data-demo=akpd]'), box = $('.dots50', d), field = $('#ak'), on = new Set();
  const keys = Array.from({ length: 50 }, (_, i) => box.appendChild(el('button', { type: 'button', textContent: i + 1 })));
  const paint = () => { keys.forEach((b, i) => b.setAttribute('aria-pressed', on.has(i + 1))); $('[data-taps]', d).textContent = on.size + (on.size === 1 ? ' tap' : ' taps'); $('[data-bar]', d).style.setProperty('--v', on.size / 50); };
  const read = () => { on.clear(); for (const m of field.value.matchAll(/(\d+)(?:\s*-\s*(\d+))?/g)) { const p = +m[1], q = m[2] ? +m[2] : p; for (let i = Math.max(1, Math.min(p, q)); i <= Math.min(50, Math.max(p, q)); i++) on.add(i); } paint(); };
  const write = () => { const s = [...on].sort((x, y) => x - y), out = []; for (let i = 0; i < s.length; i++) { let j = i; while (s[j + 1] === s[j] + 1) j++; out.push(j - i > 1 ? `${s[i]}-${s[j]}` : s.slice(i, j + 1).join(' ')); i = j; } field.value = out.join(' '); };
  keys.forEach((b, i) => b.addEventListener('click', () => { on.has(i + 1) ? on.delete(i + 1) : on.add(i + 1); write(); paint(); })); field.addEventListener('input', read); read();
});

/* ---------- thesis ---------- */
part('thesis', () => {
  const d = $('[data-demo=thesis]'), r = $('.range', d), li = $$('.flips li', d), say = $('.say', d), words = ["Every step still happens on the student's laptop.", 'One step moved. Nothing left to install.', 'Two steps moved. Nobody debugs a laptop in class.', 'Three steps moved. An old laptop is enough.', 'Four steps moved. The result has its own address.', 'All five moved. This is the setup the thesis recommends.'];
  const paint = () => { const n = +r.value; li.forEach((x, i) => { x.classList.toggle('on', i < n); const [a, b] = x.children; a.setAttribute('aria-hidden', i < n); b.setAttribute('aria-hidden', i >= n); }); say.textContent = words[n]; };
  r.addEventListener('input', paint); paint(); sweep(r, 0, 5, 3600);
});

/* ---------- rclone paper ---------- */
part('rclone', () => {
  const d = $('[data-demo=rclone]'), gb = $('#gb'), mb = $('#mb'), sizes = [.5, 1, 5], g = $('[data-packets]', d), NS = 'http://www.w3.org/2000/svg', wires = ['wA', 'wB', 'wC', 'wD'].map(i => $('#' + i)), len = wires.map(w => w.getTotalLength());
  const dots = Array.from({ length: 9 }, () => { const c = document.createElementNS(NS, 'rect'); c.setAttribute('width', 14); c.setAttribute('height', 11); c.setAttribute('rx', 3); c.setAttribute('fill', '#e0762f'); g.append(c); return c; }); let cloud = false, seen = false, raf = 0;
  const put = now => { const n = cloud ? 4 : dots.length; dots.forEach((c, i) => { c.style.display = i < n ? '' : 'none'; if (i >= n) return; const q = (now / (cloud ? 1800 : 5200) + i / n) % 1, [a, b] = cloud ? [2, 3] : [0, 1], half = q < .5 ? 0 : 1, w = half ? b : a, p = wires[w].getPointAtLength((q * 2 - half) * len[w]); c.setAttribute('x', p.x - 7); c.setAttribute('y', p.y - 5.5); }); };
  const loop = now => { raf = 0; put(now); if (seen && !document.hidden && !calm.matches) raf = requestAnimationFrame(loop); };
  const span = s => s < 90 ? Math.round(s) + ' sec' : s < 5400 ? Math.round(s / 60) + ' min' : (s / 3600).toFixed(1).replace('.0', '') + ' hours';
  const paint = () => { const s = sizes[gb.value], v = +mb.value; cloud = $('input[name=rt]:checked', d).value === 'cloud'; $('[data-gb]', d).textContent = s + ' GB'; gb.setAttribute('aria-valuetext', s + ' GB'); $('[data-mb]', d).textContent = v + ' Mbps';
    $('[data-t]', d).textContent = cloud ? '15 min' : span(s * 8000 / v * 2); $('[data-tn]', d).textContent = cloud ? 'or less for 5 GB in our tests, on any home speed' : 'at best, down and then up at the same speed'; $('[data-q]', d).textContent = cloud ? '0 GB' : s * 2 + ' GB';
    wires.forEach((w, i) => w.classList.toggle('on', cloud === i > 1)); const nb = $('[data-nb]', d), lp = $('[data-lp]', d); nb.setAttribute('class', cloud ? 'hot' : 'cool'); lp.setAttribute('class', cloud ? 'cool' : 'hot'); $$('[data-nbt]', d).forEach(t => { t.style.fill = cloud ? '#fff' : ''; }); $('[data-lpt]', d).style.fill = cloud ? '' : '#fff'; put(performance.now()); };
  d.addEventListener('input', paint); new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && !raf) raf = requestAnimationFrame(loop); }).observe(d); paint();
});

/* ---------- subnet ---------- */
part('subnet', () => {
  const d = $('[data-demo=subnet]'), wrap = $('.bits', d), r = $('#cd'); let ip = (10 << 24 | 24 << 16 | 7 << 8 | 130) >>> 0;
  const name = n => [24, 16, 8, 0].map(s => n >>> s & 255).join('.'), legends = [], bits = [];
  for (let o = 0; o < 4; o++) { const l = el('legend'), f = el('fieldset', {}, l); legends.push(l); for (let b = 0; b < 8; b++) { const i = o * 8 + b, k = el('button', { type: 'button' }); k.addEventListener('click', () => { ip = (ip ^ 1 << 31 - i) >>> 0; k.classList.toggle('spin'); paint(); }); bits.push(k); f.append(k); } wrap.append(f); }
  const paint = () => { const p = +r.value, mask = p ? ~0 << 32 - p >>> 0 : 0, net = (ip & mask) >>> 0, end = (net | ~mask) >>> 0; legends.forEach((l, o) => { l.textContent = ip >>> 24 - o * 8 & 255; }); bits.forEach((b, i) => { const v = ip >>> 31 - i & 1; b.textContent = v; b.classList.toggle('net', i < p); b.setAttribute('aria-label', `Bit ${i + 1}, ${v}, ${i < p ? 'network' : 'host'}`); }); $('[data-pre]', d).textContent = '/' + p; $('[data-net]', d).textContent = `${name(net)}/${p}`; $('[data-mask]', d).textContent = name(mask); $('[data-range]', d).textContent = `${name(net + 1)} to ${name(end - 1)}`; $('[data-hosts]', d).textContent = (2 ** (32 - p) - 2).toLocaleString('en') + ' devices'; };
  r.addEventListener('input', paint); paint(); sweep(r, 8, 20, 1600);
});

/* ---------- Canon chords ---------- */
part('canon', () => {
  const keys = $('.keys'), play = $('[data-loop]'), C = [['D', 38, [62, 66, 69]], ['A', 33, [61, 64, 69]], ['Bm', 35, [62, 66, 71]], ['F♯m', 30, [61, 66, 69]], ['G', 31, [59, 62, 67]], ['D', 26, [57, 62, 66]], ['G', 31, [59, 62, 67]], ['A', 33, [61, 64, 69]]]; let ac, out, timer = 0, i = 0;
  const hz = m => 440 * 2 ** ((m - 69) / 12), note = (m, at, len, vol) => { [[1, 1], [2, .28], [3, .1]].forEach(([h, v]) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = h === 1 ? 'triangle' : 'sine'; o.frequency.value = hz(m) * h; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol * v, at + .012); g.gain.exponentialRampToValueAtTime(.0001, at + len / h ** .5); o.connect(g).connect(out); o.start(at); o.stop(at + len + .05); }); };
  const strike = k => { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createDynamicsCompressor(); const v = ac.createGain(); v.gain.value = .55; out.connect(v).connect(ac.destination); } ac.resume(); const t = ac.currentTime + .02, [, bass, tri] = C[k]; note(bass + 12, t, 2.6, .34); [...tri, tri[0] + 12].forEach((m, j) => note(m, t + j * .16, 1.9, .17)); const b = btn[k]; b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 420); };
  const btn = C.map(([n], k) => { const b = keys.appendChild(el('button', { type: 'button', textContent: n })); b.setAttribute('aria-label', n.replace('♯', ' sharp').replace(/m$/, ' minor') + ' chord'); b.addEventListener('pointerdown', () => strike(k)); b.addEventListener('click', e => { if (!e.detail) strike(k); }); return b; });
  const stop = () => { clearInterval(timer); timer = 0; $('span', play).textContent = 'Play the loop'; $('use', play).setAttribute('href', '#play'); };
  play.addEventListener('click', () => { if (timer) return stop(); i = 0; strike(i++); timer = setInterval(() => strike(i++ % 8), 1150); $('span', play).textContent = 'Stop'; $('use', play).setAttribute('href', '#stop'); }); document.addEventListener('visibilitychange', () => { if (document.hidden && timer) stop(); });
});

/* ---------- experience ---------- */
part('experience', () => {
  const M = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' '), LONG = 'January February March April May June July August September October November December'.split(' '), idx = (y, m) => (y - 2023) * 12 + m - 9, T = 40; /* Sep 2023 to Dec 2026 */
  const J = [
    [[2025, 9], [2026, 12], 'System Administrator, Prodev Division', 'PT. Adhikari Inovasi Indonesia', ['Looked after the dedicated development servers used by the Prodev Division, from administration to upkeep.']],
    [[2025, 8], [2025, 9], 'Google Scholar Data Verification, intern', 'PPM Telkom University', ["Verified lecturers' publications from Google Scholar for internal and external reports.", 'Built my own tools to save time: CSV export, filtering across publishers, task automation, and scraping of SCImago journal quartiles.']],
    [[2025, 2], [2025, 8], 'Ticketing and IT Support Staff', 'TOSS, Telkom University', ['Answered tickets and solved IT problems in the TOSS application.', 'Managed its server, and fixed problems with mail delivery and deployment.', 'Improved and updated the existing website.']],
    [[2025, 2], [2025, 6], 'Practicum Assistant, Information System Security', 'SISJAR, Telkom University', ['Taught steganography, encryption and operating system vulnerabilities.', 'Guided hands-on work with Kali Linux, VulnOS v2, Nmap, VirtualBox and SQLDump.']],
    [[2024, 9], [2025, 1], 'Practicum Assistant, Operating Systems', 'SISJAR, Telkom University', ['Taught basic Linux commands, containers, Bash scripting, web servers, DNS and a basic mail server.', 'Helped students with VMware Workstation, Rocky Linux, Docker, Nginx and Thunderbird.']],
    [[2024, 6], [2024, 8], 'Data Management and Web Developer, intern', 'PPM Telkom University', ["Collected and filtered lecturers' profiles and citation data from Google Scholar through SerpAPI.", 'Built a web dashboard that shows the data and its graphs.']],
    [[2024, 1], [2025, 2], 'IT Staff', 'Efika Creative', ['Took care of the technical side of day-to-day work.', 'Built and deployed small administration tools, including the PDF Invoice Generator, and internal websites.']],
    [[2024, 1], [2025, 5], 'Human Resources Staff', 'Al-Fath Gen 11, Telkom University', ['Worked on the human resources team of a campus organisation.'], 1],
    [[2024, 3], [2024, 3], 'Chief Committee, "Meraih Beasiswa, Pasti Bisa"', 'Webinar PSDM', ['Led the committee of a webinar on scholarships in Indonesia and abroad.'], 1],
    [[2023, 9], [2023, 9], 'Chief Committee, ECAFEST 2.0', 'Unlocking Path to Scholarships', ['Led the committee of a scholarship event for students.'], 1]];
  const g = $('#gantt'), list = $('.jobs', g), r = $('[data-scrub]', g), say = ([y, m]) => `${M[m - 1]} ${y}`;
  const rows = J.map(([a, b, title, org, pts, club], n) => { const s = idx(...a), e = idx(...b) + 1, li = el('li', { className: club ? 'org' : '' }), lane = el('span', { className: 'lane' }, el('i')); lane.style.cssText = `--s:${s / T};--w:${(e - s) / T}`; const when = s + 1 === e ? say(a) : `${say(a)} to ${say(b)}`; li.append(el('details', { open: n === 0 }, el('summary', {}, el('div', {}, el('h3', {}, el('span', { className: 'plus' }), title), el('p', { textContent: `${org}. ${when}` })), lane), el('div', { className: 'more-in' }, el('ul', {}, ...pts.map(t => el('li', { textContent: t })))))); list.append(li); return { li, s, e, club }; });
  const years = $('.years', g); [[2024, 4], [2025, 16], [2026, 28]].forEach(([y, m]) => { const s = el('span', { textContent: y }); s.style.left = m / T * 100 + '%'; years.append(s); });
  const paint = () => { const m = +r.value, k = m + 8, name = `${LONG[k % 12]} ${2023 + (k / 12 | 0)}`; g.style.setProperty('--m', (m + .5) / T); const live = rows.filter(x => { const on = m >= x.s && m < x.e; x.li.classList.toggle('live', on); return on; }), jobs = live.filter(x => !x.club).length, clubs = live.length - jobs; $('[data-month]', g).textContent = name; r.setAttribute('aria-valuetext', name); $('[data-count2]', g).textContent = [jobs && `${jobs} ${jobs > 1 ? 'jobs' : 'job'}`, clubs && `${clubs} student ${clubs > 1 ? 'roles' : 'role'}`].filter(Boolean).join(' and ') || 'Studying at Telkom University'; };
  r.addEventListener('input', paint); paint(); sweep(r, 0, 18, 2600); const all = $('[data-all]', g), ds = $$('details', list); all.addEventListener('click', () => { const o = !ds.every(x => x.open); ds.forEach(x => { x.open = o; }); }); ds.forEach(x => x.addEventListener('toggle', () => { all.textContent = ds.every(y => y.open) ? 'Close every row' : 'Open every row'; }));
});

/* ---------- skills ---------- */
part('skills', () => {
  const S = [
    ['Programming', '#c65a4a', ['Python', 'PHP', 'Java', 'JavaScript', 'TypeScript', 'HTML', 'Bash'], [['Sixteen tools for Xenkio', '#xenkio'], ['AKPD web', '#akpd'], ['Publication data scripts at PPM', '#experience']]],
    ['Backend frameworks', '#a33b4f', ['Laravel', 'Flask', 'Django'], [['Aplikasi Absensi SMA, in Django', '#absensi'], ['The Laravel module in PHP Practicum Base', '#thesis']]],
    ['Databases', '#6b1d30', ['MySQL', 'PostgreSQL', 'MongoDB'], [['MariaDB in PHP Practicum Base', '#thesis'], ['SQLite and optional MySQL in Absensi SMA', '#absensi']]],
    ['DevOps and infrastructure', '#4d6f73', ['Docker', 'VMware', 'VirtualBox', 'PaaS', 'IaaS', 'CDE', 'CI tooling'], [['Eight cloud platforms compared for my thesis', '#thesis'], ['Containers in the Operating Systems practicum', '#experience']]],
    ['Linux and system administration', '#2c5258', ['Linux', 'Rocky Linux', 'Nginx', 'DNS', 'Mail server'], [['Development servers at PT. Adhikari Inovasi Indonesia', '#experience'], ['The TOSS application server', '#experience'], ['Teaching Operating Systems', '#experience']]],
    ['Cloud and security', '#1b373c', ['Azure', 'Alibaba Cloud', 'Kali Linux', 'Nmap', 'Encryption'], [['The IEEE paper on cloud transfers', '#rclone'], ['Teaching Information System Security', '#experience'], ['Three Azure certificates', '#education']]]];
  const box = $('#stack'), pick = $('.pick', box), iso = $('.iso', box), has = $('.has', box); const slabs = [], panes = [];
  S.forEach(([n, c, tools, used], i) => { const dot = el('i'), input = el('input', { type: 'radio', name: 'layer', value: i, checked: i === 4 }), l = el('label', {}, input, dot, n); l.style.setProperty('--lc', c); pick.append(l); const s = el('div'); s.style.setProperty('--lc', c); s.style.setProperty('--n', i - 2.5); s.style.zIndex = 9 - i; s.addEventListener('click', () => { input.checked = true; paint(); }); iso.append(s); slabs.push(s); const p = el('div', {}, el('h3', { textContent: n }), el('p', { className: 'tools' }, ...tools.map(t => el('span', { textContent: t }))), el('h4', { textContent: 'Where I used it' }), el('ul', { className: 'used' }, ...used.map(([t, h]) => el('li', {}, el('a', { href: h, textContent: t }))))); has.append(p); panes.push(p); });
  const paint = () => { const k = +$('input:checked', pick).value; slabs.forEach((s, i) => { s.style.setProperty('--gap', i < k ? '-34px' : i > k ? '34px' : '0px'); s.classList.toggle('dim', i !== k); }); panes.forEach((p, i) => { p.hidden = i !== k; }); };
  pick.addEventListener('change', paint); paint();
});

/* ---------- hello ---------- */
part('hello', () => { const h = $('[data-hello]'), W = [['id', 'Halo!'], ['jv', 'Sugeng rawuh!'], ['en', 'Hello!'], ['ja', 'こんにちは！']]; $$('input[name=hl]').forEach(i => i.addEventListener('change', () => { [h.lang, h.textContent] = W[i.value]; if (!calm.matches) h.animate([{ transform: 'translateY(14px)' }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' }); })); });

/* ---------- contact: the same dots, moving away from the pointer ---------- */
part('wave', () => {
  const cv = $('#wave'), cx = cv.getContext('2d'); let W, H, D, px = -999, py = -999, seen = false, raf = 0;
  const draw = now => { const t = calm.matches ? 0 : now / 1000; cx.setTransform(D, 0, 0, D, 0, 0); cx.clearRect(0, 0, W, H); const g = 27; for (let y = g / 2, r = 0; y < H; y += g, r++) for (let x = g / 2, c = 0; x < W; x += g, c++) { const w = Math.sin(c * .42 + r * .3 + t * 1.3) * .5 + .5, dx = x - px, dy = y - py, d = Math.hypot(dx, dy) || 1, f = clamp(1 - d / 110) * 22; cx.globalAlpha = .16 + w * .6; cx.fillStyle = (c * 7 + r * 13) % 11 ? '#fff' : '#f3a9b6'; cx.beginPath(); cx.arc(x + dx / d * f, y + dy / d * f, 2.6 + w * 2.8, 0, 6.2832); cx.fill(); } };
  const loop = now => { raf = 0; draw(now); if (seen && !calm.matches && !document.hidden) raf = requestAnimationFrame(loop); }, size = () => { D = Math.min(devicePixelRatio || 1, 2); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * D; cv.height = H * D; draw(performance.now()); };
  cv.addEventListener('pointermove', e => { const b = cv.getBoundingClientRect(); px = e.clientX - b.left; py = e.clientY - b.top; if (calm.matches) draw(0); }); cv.addEventListener('pointerleave', () => { px = py = -999; if (calm.matches) draw(0); });
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && !raf) raf = requestAnimationFrame(loop); }).observe(cv); new ResizeObserver(size).observe(cv); size();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) dispatchEvent(new Event('resize')); });
})();
