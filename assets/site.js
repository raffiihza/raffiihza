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

/* The dots are drawn by the graphics chip: the page only sends a few numbers per frame, so scrolling stays free. Without WebGL 2 each part falls back to plain canvas. */
const chip = (cv, vertex, names) => {
  const gl = cv.getContext('webgl2', { alpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' }); if (!gl) return null; const at = {};
  const build = () => {
    const pr = gl.createProgram(); [[gl.VERTEX_SHADER, '#version 300 es\nprecision highp float;uniform vec2 box;uniform float dense;out vec2 p;flat out float half_;flat out float round_;flat out vec4 ink;void put(vec2 c,float h,float r,float turn,vec4 i){vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;p=k*(h+1.);half_=h;round_=r;ink=i;float s=sin(turn),o=cos(turn);vec2 q=c+mat2(o,s,-s,o)*p;gl_Position=vec4(q/box*vec2(2,-2)+vec2(-1,1),0,1);}\n' + vertex], [gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float;uniform float dense;in vec2 p;flat in float half_;flat in float round_;flat in vec4 ink;out vec4 c;void main(){vec2 q=abs(p)-(half_-round_);float d=length(max(q,0.))+min(max(q.x,q.y),0.)-round_;c=ink*clamp(.5-d*dense,0.,1.);}']].forEach(([type, code]) => { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(pr, s); });
    gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { if (gl.isContextLost()) return; throw new Error(gl.getProgramInfoLog(pr)); } gl.useProgram(pr); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); ['box', 'dense', ...names].forEach(n => { at[n] = gl.getUniformLocation(pr, n); });
  };
  build(); cv.addEventListener('webglcontextlost', e => e.preventDefault());
  return { gl, set: (n, ...v) => gl['uniform' + v.length + 'f'](at[n], ...v), draw: n => { gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); }, again: f => cv.addEventListener('webglcontextrestored', () => { build(); f(); }) };
};
/* sharpness that suits the screen, but never more than about 2.4 million pixels to fill */
const density = (w, h) => Math.max(1, Math.min(devicePixelRatio || 1, 2, Math.sqrt(2.4e6 / (w * h || 1))));

/* ---------- hero: 1,600 cells turn into 620 dots, and make room for the pointer ---------- */
part('hero', () => {
  const stage = $('#stage'), cv = $('canvas', stage), dial = $('[data-dial]'), count = $('[data-count]'), unit = $('[data-unit]');
  const N = 1600, K = 620, rnd = seeded(7), cell = new Float32Array(N * 4), look = new Float32Array(N * 4); /* x, y, turn, phase, then home x, home y, width, colour */
  for (let i = 0; i < N; i++) { cell[i * 4] = rnd(); cell[i * 4 + 1] = rnd(); cell[i * 4 + 2] = rnd() * 6.3; cell[i * 4 + 3] = rnd() * 6.3; look[i * 4 + 2] = (8 + rnd() * 5) * (i < K ? 1 : -1); look[i * 4 + 3] = rnd() < .52 ? 1 : 0; }
  let W = 0, H = 0, D = 1, big = 1, t = 1, want = 1, seen = true, raf = 0, skip = false, mx = 0, my = 0, tx = 0, ty = 0, push = 0;
  const g = chip(cv, `layout(location=0) in vec4 cell;layout(location=1) in vec4 look;uniform vec4 now;uniform vec3 hand;uniform float tall;
void main(){vec2 home=look.xy*box;float w=abs(look.z),t=now.x,p=clamp(t*1.7-look.x*.7,0.,1.);p=p*p*(3.-2.*p);
vec2 c=mix(cell.xy*box+7.*vec2(sin(now.y*.5+cell.w),cos(now.y*.43+cell.w*2.)),home,p);float s=mix(w,look.z>0.?7.5:0.,p)*now.z;
vec2 d=c-hand.xy;float l=max(length(d),.01);c+=d/l*pow(max(1.-l/130.,0.),2.)*46.*hand.z;
float a=clamp(tall>.5?c.y/(box.y*.14):c.x/(box.x*.2),0.,1.);vec3 k=look.w>.5?vec3(.992,.996,.996):vec3(.588,.406,.452);
put(c,s<.4?-1.:s*.5,max(.6,s*.5*p),(cell.z+sin(now.y*.3+cell.w)*.3)*(1.-p),vec4(k*a,a));}`, ['now', 'hand', 'tall']);
  const cx = g ? null : cv.getContext('2d');
  const size = () => {
    W = cv.clientWidth; H = cv.clientHeight; if (!W || !H) return; D = density(W, H); cv.width = Math.round(W * D); cv.height = Math.round(H * D); big = clamp(W / 700, .72, 1.1);
    const ideal = Math.max(12, Math.round(Math.sqrt(K * W / H))), gaps = n => Math.ceil(K / n) * n - K + Math.abs(n - ideal) * 2, cols = [-3, -2, -1, 0, 1, 2, 3].map(d => ideal + d).sort((a, b) => gaps(a) - gaps(b))[0], rows = Math.ceil(K / cols);
    for (let i = 0; i < N; i++) { const k = i % K; look[i * 4] = (k % cols + .5) / cols; look[i * 4 + 1] = ((k / cols | 0) + .5) / rows; }
    if (g) { const gl = g.gl; [cell, look].forEach((data, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, bufs[i] ||= gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(i, 1); }); gl.viewport(0, 0, cv.width, cv.height); g.set('box', W, H); g.set('dense', D); g.set('tall', innerWidth <= 820 ? 1 : 0); }
    draw(performance.now());
  };
  let bufs = []; g?.again(() => { bufs = []; size(); });
  const draw = now => {
    const time = calm.matches ? 0 : now / 1000 % 3600; if (g) { g.set('now', t, time, big, 0); g.set('hand', mx, my, push); return g.draw(t >= 1 ? K : N); }
    cx.setTransform(D, 0, 0, D, 0, 0); cx.clearRect(0, 0, W, H); const tall = innerWidth <= 820;
    for (let i = 0; i < (t >= 1 ? K : N); i++) { const j = i * 4, gx = look[j] * W, gy = look[j + 1] * H, p = ease(clamp(t * 1.7 - look[j] * .7)), s = mix(Math.abs(look[j + 2]), look[j + 2] > 0 ? 7.5 : 0, p) * big; if (s < .4) continue; const x = mix(cell[j] * W, gx, p), y = mix(cell[j + 1] * H, gy, p); cx.globalAlpha = clamp(tall ? y / (H * .14) : x / (W * .2)); cx.fillStyle = look[j + 3] ? '#fdfefe' : '#966873'; if (p < .6) cx.fillRect(x - s / 2, y - s / 2, s, s); else { cx.beginPath(); cx.arc(x, y, s / 2, 0, 6.2832); cx.fill(); } }
  };
  let shown = '', said = ''; const words = () => { const n = Math.round(mix(1600, 620, ease(clamp(t)))).toLocaleString('en'), u = t > .97 ? 'taps do the same job' : t < .03 ? 'cells, typed one by one' : 'left to do'; if (n === shown && u === said) return; count.textContent = shown = n; unit.textContent = said = u; dial.setAttribute('aria-valuetext', `${n} ${u}`); };
  let inside = false; const loop = now => {
    raf = 0; const moving = t !== want, pull = inside ? 1 : 0, nudged = Math.abs(push - pull) > .01 || (push > .01 && Math.hypot(tx - mx, ty - my) > .3); skip = !moving && !nudged && !skip; /* at rest, half the frames are enough for a slow drift */
    t += (want - t) * .12; if (Math.abs(want - t) < .002) t = want; push += (pull - push) * .1; if (push < .01 && !inside) push = 0; mx += (tx - mx) * .2; my += (ty - my) * .2; if (!skip) { draw(now); words(); }
    if (seen && !document.hidden && (moving || nudged || (t < .995 && !calm.matches))) kick();
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
  dial.addEventListener('input', () => { want = dial.value / 100; if (calm.matches) t = want; kick(); });
  if (!calm.matches && g) { const box = stage.closest('.hero'); let rect = null; const stale = () => { rect = null; }; addEventListener('scroll', stale, { passive: true }); addEventListener('resize', stale);
    box.addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; rect ||= cv.getBoundingClientRect(); tx = e.clientX - rect.left; ty = e.clientY - rect.top; if (push < .01) { mx = tx; my = ty; } inside = tx > -60 && ty > 0 && ty < rect.height; kick(); }, { passive: true }); box.addEventListener('pointerleave', () => { inside = false; kick(); }); }
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) kick(); }).observe(stage); document.addEventListener('visibilitychange', () => { if (!document.hidden && seen) kick(); });
  new ResizeObserver(size).observe(cv); size(); words();
  if (!calm.matches) {
    t = want = 0; dial.value = 0; fill(dial); words(); kick(); let touched = false; ['pointerdown', 'keydown'].forEach(n => dial.addEventListener(n, () => { touched = true; }, { once: true }));
    const from = performance.now() + 900, go = now => { if (touched) return; const k = clamp((now - from) / 2100); want = ease(k); dial.value = want * 100; fill(dial); kick(); if (k < 1) requestAnimationFrame(go); }; requestAnimationFrame(go);
  }
});

/* ---------- menu, current section, copy ---------- */
part('menu', () => {
  $$('[data-open]').forEach(b => b.addEventListener('click', () => $('#' + b.dataset.open).showModal()));
  $$('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]') || (d.id === 'sheet' && e.target.closest('a'))) d.close(); }));
  /* the link of the section in view is marked; above the first section none is */
  const spy = (links, margin) => {
    const marks = links.map(a => ({ a, s: $(a.getAttribute('href')), on: false })).filter(m => m.s), bar = links[0].parentElement; let now = null;
    const io = new IntersectionObserver(es => {
      es.forEach(e => { marks.find(m => m.s === e.target).on = e.isIntersecting; }); const next = marks.findLast(m => m.on) || (marks[0].s.getBoundingClientRect().top > 0 ? null : now); if (next === now) return;
      now?.a.removeAttribute('aria-current'); next?.a.setAttribute('aria-current', 'true'); now = next;
      if (bar.scrollWidth > bar.clientWidth) bar.scrollTo({ left: next ? next.a.offsetLeft - bar.clientWidth / 2 + next.a.clientWidth / 2 : 0, behavior: calm.matches ? 'auto' : 'smooth' });
    }, { rootMargin: margin }); marks.forEach(m => io.observe(m.s));
  };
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
    let hold = false; const sync = () => { if (!hold) { range.value = max() ? track.scrollLeft / max() * 1000 : 0; fill(range); } const i = now(); no.textContent = `${i + 1} of ${figs.length}`; range.setAttribute('aria-valuetext', 'Picture ' + no.textContent); back.disabled = i === 0; fwd.disabled = i === figs.length - 1; };
    const go = i => track.scrollTo({ left: spot(clamp(i, 0, figs.length - 1)), behavior: calm.matches ? 'auto' : 'smooth' });
    back.addEventListener('click', () => go(now() - 1)); fwd.addEventListener('click', () => go(now() + 1)); track.addEventListener('scroll', sync, { passive: true }); new ResizeObserver(sync).observe(track);
    range.addEventListener('input', () => { hold = true; track.style.scrollSnapType = 'none'; track.scrollLeft = range.value / 1000 * max(); });
    range.addEventListener('change', () => { hold = false; const i = now(); track.style.scrollSnapType = ''; go(i); });
    let x0 = 0, s0 = 0, down = false; /* mouse drag; touch already scrolls by itself */
    track.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.button) return; down = true; moved = false; x0 = e.clientX; s0 = track.scrollLeft; });
    addEventListener('pointermove', e => { if (!down) return; const d = e.clientX - x0; if (Math.abs(d) > 6) { moved = true; track.classList.add('drag'); } if (moved) track.scrollLeft = s0 - d; });
    addEventListener('pointerup', e => { if (!down) return; down = false; if (!moved) return; const d = e.clientX - x0, i = now(), start = figs.findIndex((_, j) => Math.abs(spot(j) - s0) < 4); track.classList.remove('drag'); go(i === start && Math.abs(d) > 40 ? i + (d < 0 ? 1 : -1) : i); setTimeout(() => { moved = false; }, 0); });
    figs.forEach((f, i) => $('button', f).addEventListener('focus', e => { if (e.target.matches(':focus-visible')) go(i); })); /* the Tab key brings a half hidden picture into view */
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
  const d = $('[data-demo=nyampe]'), a = $('#na'), day = $('#nd'), weeks = $('.weeks', d), bands = $$('.bands span', d), DAY = 864e5, style = o => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...o }), full = style({ weekday: 'long', day: 'numeric', month: 'long' }), brief = style({ weekday: 'long', day: 'numeric', month: 'short' }), short = style({ day: 'numeric', month: 'short' });
  const today = new Date(), mon = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) - (today.getDay() + 6) % 7 * DAY - 49 * DAY;
  for (let w = 0; w < 8; w++) weeks.append(el('span', {}, ...Array.from({ length: 7 }, () => el('i'))));
  const cols = $$('span', weeks), days = $$('i', weeks), set = (q, t) => { $(q, d).textContent = t; }, move = (list, was, now, c) => { if (was === now) return; list[was]?.classList.remove(c); list[now].classList.add(c); }; let B = -1, C = -1, N = -1;
  const paint = () => { const v = +a.value, n = +day.value, t = mon + n * DAY, w = n / 7 | 0, b = v < 20 ? 0 : v < 100 ? 1 : v <= 500 ? 2 : 3; set('[data-a]', '$' + v); a.setAttribute('aria-valuetext', '$' + v); set('[data-d]', full.format(t)); day.setAttribute('aria-valuetext', full.format(t)); move(bands, B, b, 'on'); move(cols, C, w, 'on'); move(days, N, n, 'me-day'); B = b; C = w; N = n; set('[data-you]', `$${v} on ${brief.format(t)}`); set('[data-board]', `${bands[b].textContent}, week of ${short.format(mon + w * 7 * DAY)}`); };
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
  const paint = () => { const n = +r.value; r.setAttribute('aria-valuetext', `${n} of 5 steps`); li.forEach((x, i) => { x.classList.toggle('on', i < n); const [a, b] = x.children; a.setAttribute('aria-hidden', i < n); b.setAttribute('aria-hidden', i >= n); }); say.textContent = words[n]; };
  r.addEventListener('input', paint); paint(); sweep(r, 0, 5, 3600);
});

/* ---------- rclone paper ---------- */
part('rclone', () => {
  const d = $('[data-demo=rclone]'), gb = $('#gb'), mb = $('#mb'), sizes = [.5, 1, 5], g = $('[data-packets]', d), wires = ['wA', 'wB', 'wC', 'wD'].map(i => $('#' + i)); let cloud = false, seen = false, runs = [];
  /* the path is worked out once, then the browser moves the packets by itself */
  const spots = pair => pair.flatMap((w, half) => { const L = w.getTotalLength(), n = 14; return Array.from({ length: n + 1 }, (_, i) => { const p = w.getPointAtLength(L * i / n), at = v => (v / 4.4).toFixed(3) + 'cqw'; return { offset: (half + i / n) / 2, transform: `translate(${at(p.x - 7)},${at(p.y - 5.5)})` }; }); });
  const start = () => { runs.forEach(r => r.cancel()); const n = cloud ? 4 : 9, time = cloud ? 1800 : 5200, path = spots(wires.slice(cloud ? 2 : 0, cloud ? 4 : 2)); g.replaceChildren(...Array.from({ length: n }, () => el('i'))); runs = [...g.children].map((c, i) => { const r = c.animate(path, { duration: time, iterations: Infinity, delay: -time * i / n }); if (!seen || calm.matches) r.pause(); return r; }); };
  const span = s => s < 90 ? Math.round(s) + ' sec' : s < 5400 ? Math.round(s / 60) + ' min' : (s / 3600).toFixed(1).replace('.0', '') + ' hours';
  const paint = () => { const s = sizes[gb.value], v = +mb.value, was = cloud; cloud = $('input[name=rt]:checked', d).value === 'cloud'; $('[data-gb]', d).textContent = s + ' GB'; gb.setAttribute('aria-valuetext', s + ' GB'); $('[data-mb]', d).textContent = v + ' Mbps'; mb.setAttribute('aria-valuetext', v + ' Mbps');
    $('[data-t]', d).textContent = cloud ? '15 min' : span(s * 8000 / v * 2); $('[data-tn]', d).textContent = cloud ? 'or less for 5 GB in our tests, on any home speed' : 'at best, down and then up at the same speed'; $('[data-q]', d).textContent = cloud ? '0 GB' : s * 2 + ' GB';
    if (was === cloud && runs.length) return; wires.forEach((w, i) => w.classList.toggle('on', cloud === i > 1)); $('[data-nb]', d).setAttribute('class', cloud ? 'hot' : 'cool'); $('[data-lp]', d).setAttribute('class', cloud ? 'cool' : 'hot'); $$('[data-nbt]', d).forEach(t => { t.style.fill = cloud ? '#fff' : ''; }); $('[data-lpt]', d).style.fill = cloud ? '' : '#fff'; start(); };
  d.addEventListener('input', paint); new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (!calm.matches) runs.forEach(r => seen ? r.play() : r.pause()); }).observe(d); paint();
});

/* ---------- subnet ---------- */
part('subnet', () => {
  const d = $('[data-demo=subnet]'), wrap = $('.bits', d), r = $('#cd'); let ip = (10 << 24 | 24 << 16 | 7 << 8 | 130) >>> 0;
  const name = n => [24, 16, 8, 0].map(s => n >>> s & 255).join('.'), legends = [], bits = [], was = [];
  for (let o = 0; o < 4; o++) { const l = el('legend'), f = el('fieldset', {}, l); legends.push(l); for (let b = 0; b < 8; b++) { const i = o * 8 + b, k = el('button', { type: 'button' }); k.addEventListener('click', () => { ip = (ip ^ 1 << 31 - i) >>> 0; k.classList.toggle('spin'); paint(); }); bits.push(k); f.append(k); } wrap.append(f); }
  const set = (q, t) => { $(q, d).textContent = t; };
  const paint = () => { const p = +r.value, mask = p ? ~0 << 32 - p >>> 0 : 0, net = (ip & mask) >>> 0, end = (net | ~mask) >>> 0; legends.forEach((l, o) => { const v = String(ip >>> 24 - o * 8 & 255); if (l.textContent !== v) l.textContent = v; }); bits.forEach((b, i) => { const v = ip >>> 31 - i & 1, key = v + (i < p ? 2 : 0); if (was[i] === key) return; was[i] = key; b.textContent = v; b.classList.toggle('net', i < p); b.setAttribute('aria-label', `Bit ${i + 1}, ${v}, ${i < p ? 'network' : 'host'}`); }); set('[data-pre]', '/' + p); set('[data-net]', `${name(net)}/${p}`); set('[data-mask]', name(mask)); set('[data-range]', `${name(net + 1)} to ${name(end - 1)}`); const room = (2 ** (32 - p) - 2).toLocaleString('en') + ' devices'; set('[data-hosts]', room); r.setAttribute('aria-valuetext', `slash ${p}, ${room}`); };
  r.addEventListener('input', paint); paint(); sweep(r, 8, 20, 1600);
});

/* ---------- invoice: a real PDF, written by hand, without a library ---------- */
part('invoice', () => {
  const d = $('[data-demo=invoice]'), who = $('#iv'), cut = $('#ic'), list = $('[data-items]', d), bill = $('.bill', d), say = $('.say', d), rp = n => 'Rp ' + Math.round(n).toLocaleString('id-ID');
  const items = [['Server health check', 250000, 1], ['Boring task, automated', 400000, 2], ['Coffee', 25000, 3]].map(([name, price, n]) => ({ name, price, n }));
  items.forEach(x => { const less = el('button', { type: 'button', textContent: '−' }), more = el('button', { type: 'button', textContent: '+' }), many = el('b'), cost = el('span'); less.setAttribute('aria-label', 'One less: ' + x.name); more.setAttribute('aria-label', 'One more: ' + x.name); const step = k => { x.n = clamp(x.n + k, 0, 20); paint(); }; less.addEventListener('click', () => step(-1)); more.addEventListener('click', () => step(1)); x.show = () => { many.textContent = x.n; cost.textContent = rp(x.n * x.price); less.disabled = !x.n; }; list.append(el('li', {}, el('span', { textContent: x.name }), el('span', { className: 'step' }, less, many, more), cost)); });
  const sums = () => { const sub = items.reduce((s, x) => s + x.n * x.price, 0), off = sub * cut.value / 100; return { off, total: sub - off }; };
  const paint = () => { items.forEach(x => x.show()); const { off, total } = sums(); $('[data-pct]', d).textContent = cut.value + '%'; cut.setAttribute('aria-valuetext', cut.value + ' percent'); $('[data-off]', d).textContent = off ? '− ' + rp(off) : rp(0); $('[data-total]', d).textContent = rp(total); say.textContent = ''; };
  cut.addEventListener('input', paint); who.addEventListener('input', () => { say.textContent = ''; }); paint();
  /* Helvetica letter widths, only for what stands on the right edge */
  const wide = (s, size) => [...s].reduce((w, c) => w + (/[\d]/.test(c) ? 556 : c === 'R' ? 667 : c === 'p' ? 556 : c === '-' ? 333 : 278), 0) / 1000 * size;
  const safe = s => [...s].map(c => c.charCodeAt(0) < 256 && c.length === 1 ? c : '?').join('').replace(/[\\()]/g, '\\$&');
  const write = () => {
    const out = [], text = (x, y, size, s, bold, ink = '.14 .08 .1') => out.push(`BT ${ink} rg /F${bold ? 2 : 1} ${size} Tf ${x.toFixed(1)} ${y} Td (${safe(s)}) Tj ET`), right = (y, size, s, bold) => text(547 - wide(s, size), y, size, s, bold), line = (y, w = .7) => out.push(`.78 .72 .62 RG ${w} w 48 ${y} m 547 ${y} l S`), box = (x, y, w, h, ink) => out.push(`${ink} rg ${x} ${y} ${w} ${h} re f`);
    box(0, 742, 595, 100, '.43 .26 .07'); for (let r = 0; r < 5; r++) for (let c = 0; c < 9; c++) box(440 + c * 13, 766 + r * 13, 7, 7, (r * 9 + c * 5) % 4 ? '.56 .39 .2' : '.94 .89 .81');
    text(48, 782, 30, 'Invoice', 1, '1 1 1'); text(48, 762, 10.5, 'Sample from about.ihza.eu.org', 0, '.94 .89 .81');
    text(48, 700, 10.5, 'Bill to', 0, '.42 .34 .3'); text(48, 682, 15, who.value.trim() || 'Nobody yet', 1); text(400, 700, 10.5, 'Date', 0, '.42 .34 .3'); text(400, 682, 13, new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), 0);
    let y = 636; text(48, y, 10.5, 'Item', 0, '.42 .34 .3'); text(360, y, 10.5, 'Number', 0, '.42 .34 .3'); text(547 - 36.7, y, 10.5, 'Amount', 0, '.42 .34 .3'); line(y - 10, 1.4);
    items.filter(x => x.n).forEach(x => { y -= 32; text(48, y, 12.5, x.name); text(360, y, 12.5, String(x.n)); right(y, 12.5, rp(x.n * x.price)); line(y - 11); });
    const { off, total } = sums(); y -= 36; text(360, y, 12.5, `Discount ${cut.value}%`); right(y, 12.5, (off ? '- ' : '') + rp(off)); y -= 30; text(360, y, 16, 'Total', 1); right(y, 16, rp(total), 1);
    text(48, 60, 10, 'Made in your browser. Not a real invoice, so please do not pay it.', 0, '.42 .34 .3');
    const body = out.join('\n'), font = n => `<</Type/Font/Subtype/Type1/BaseFont/${n}/Encoding/WinAnsiEncoding>>`, parts = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 5 0 R/F2 6 0 R>>>>/Contents 4 0 R>>', `<</Length ${body.length}>>stream\n${body}\nendstream`, font('Helvetica'), font('Helvetica-Bold')];
    let file = '%PDF-1.4\n'; const at = parts.map((p, i) => { const k = file.length; file += `${i + 1} 0 obj${p}\nendobj\n`; return k; }), x = file.length;
    file += `xref\n0 7\n0000000000 65535 f \n${at.map(k => String(k).padStart(10, '0') + ' 00000 n \n').join('')}trailer<</Size 7/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`; return Uint8Array.from(file, c => c.charCodeAt(0));
  };
  $('[data-save]', d).addEventListener('click', () => { if (!items.some(x => x.n)) { say.textContent = 'Nothing to bill yet. Add a coffee first.'; return; } const data = write(), url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' })), a = el('a', { href: url, download: 'sample-invoice.pdf' }); a.click(); setTimeout(() => URL.revokeObjectURL(url), 2000); say.textContent = `sample-invoice.pdf, ${(data.length / 1000).toFixed(1)} KB, written on your device.`; if (!calm.matches) { bill.classList.remove('feed'); void bill.offsetWidth; bill.classList.add('feed'); } });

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
  const LONG = 'January February March April May June July August September October November December'.split(' '), T = 40; /* month 0 is September 2023, month 39 is December 2026 */
  const g = $('#gantt'), list = $('.jobs', g), r = $('[data-scrub]', g), name = $('[data-month]', g), tally = $('[data-count2]', g), rows = $$(':scope>li', list).map(li => ({ li, s: +li.dataset.from, e: +li.dataset.to, club: li.classList.contains('org'), on: null }));
  const years = $('.years', g); [[2024, 4], [2025, 16], [2026, 28]].forEach(([y, m]) => { const s = el('span', { textContent: y }); s.style.left = m / T * 100 + '%'; years.append(s); });
  const paint = () => { const m = +r.value, k = m + 8, label = `${LONG[k % 12]} ${2023 + (k / 12 | 0)}`; let jobs = 0, clubs = 0; rows.forEach(x => { const on = m >= x.s && m < x.e; if (on) x.club ? clubs++ : jobs++; if (on !== x.on) x.li.classList.toggle('live', x.on = on); }); g.style.setProperty('--m', (m + .5) / T); name.textContent = label; tally.textContent = [jobs && `${jobs} ${jobs > 1 ? 'jobs' : 'job'}`, clubs && `${clubs} student ${clubs > 1 ? 'roles' : 'role'}`].filter(Boolean).join(' and ') || 'Studying at Telkom University'; r.setAttribute('aria-valuetext', `${label}, ${tally.textContent}`); };
  r.addEventListener('input', paint); paint(); sweep(r, 0, 18, 2600); const all = $('[data-all]', g), ds = $$('details', list); all.addEventListener('click', () => { const o = !ds.every(x => x.open); ds.forEach(x => { x.open = o; }); }); ds.forEach(x => x.addEventListener('toggle', () => { all.textContent = ds.every(y => y.open) ? 'Close every row' : 'Open every row'; }));
});

/* ---------- skills ---------- */
part('skills', () => {
  const box = $('#stack'), pick = $('.pick', box), iso = $('.iso', box), inputs = $$('input', pick), panes = $$('.has>div', box);
  const slabs = inputs.map((input, i) => { const s = el('div'); s.style.setProperty('--lc', input.parentElement.style.getPropertyValue('--lc')); s.style.setProperty('--n', i - 2.5); s.style.zIndex = 9 - i; s.addEventListener('click', () => { input.checked = true; paint(); }); iso.append(s); return s; });
  const paint = () => { const k = inputs.findIndex(x => x.checked); slabs.forEach((s, i) => { s.style.setProperty('--gap', i < k ? '-34px' : i > k ? '34px' : '0px'); s.classList.toggle('dim', i !== k); }); panes.forEach((p, i) => { p.hidden = i !== k; }); };
  pick.addEventListener('change', paint); paint();
});

/* ---------- hello ---------- */
part('hello', () => { const h = $('[data-hello]'), W = [['id', 'Halo!'], ['jv', 'Sugeng rawuh!'], ['en', 'Hello!'], ['ja', 'こんにちは！']]; $$('input[name=hl]').forEach(i => i.addEventListener('change', () => { [h.lang, h.textContent] = W[i.value]; if (!calm.matches) h.animate([{ transform: 'translateY(14px)' }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' }); })); });

/* ---------- contact: the same dots, moving away from the pointer ---------- */
part('wave', () => {
  const cv = $('#wave'), G = 27; let W = 0, H = 0, D = 1, cols = 0, rows = 0, px = -999, py = -999, seen = false, raf = 0, odd = false, near = 0;
  const g = chip(cv, `uniform vec4 now;void main(){float n=float(gl_InstanceID),c=mod(n,now.w),r=floor(n/now.w),w=sin(c*.42+r*.3+now.x*1.3)*.5+.5;vec2 q=(vec2(c,r)+.5)*${G}.,d=q-now.yz;float l=max(length(d),.01),a=.16+w*.6,s=2.6+w*2.8;q+=d/l*max(1.-l/110.,0.)*22.;put(q,s,s,0.,vec4(mod(c*7.+r*13.,11.)<.5?vec3(.953,.663,.714):vec3(1),1)*a);}`, ['now']), cx = g ? null : cv.getContext('2d');
  const size = () => { W = cv.clientWidth; H = cv.clientHeight; if (!W || !H) return; D = density(W, H); cv.width = Math.round(W * D); cv.height = Math.round(H * D); cols = Math.ceil(W / G); rows = Math.ceil(H / G); if (g) { g.gl.viewport(0, 0, cv.width, cv.height); g.set('box', W, H); g.set('dense', D); } draw(performance.now()); };
  const draw = now => { const t = calm.matches ? 0 : now / 1000 % 3600; if (g) { g.set('now', t, px, py, cols); return g.draw(cols * rows); } cx.setTransform(D, 0, 0, D, 0, 0); cx.clearRect(0, 0, W, H); for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const w = Math.sin(c * .42 + r * .3 + t * 1.3) * .5 + .5; cx.globalAlpha = .16 + w * .6; cx.fillStyle = (c * 7 + r * 13) % 11 ? '#fff' : '#f3a9b6'; cx.beginPath(); cx.arc((c + .5) * G, (r + .5) * G, 2.6 + w * 2.8, 0, 6.2832); cx.fill(); } };
  /* a slow wave needs half the frames; the full rate comes back while the pointer plays with it */
  const loop = now => { raf = 0; odd = !odd; if (odd || now < near) draw(now); if (seen && !calm.matches && !document.hidden) raf = requestAnimationFrame(loop); };
  cv.addEventListener('pointermove', e => { px = e.offsetX; py = e.offsetY; near = performance.now() + 300; if (calm.matches) draw(0); }, { passive: true }); cv.addEventListener('pointerleave', () => { px = py = -999; if (calm.matches) draw(0); });
  g?.again(size); new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && !raf) raf = requestAnimationFrame(loop); }).observe(cv); new ResizeObserver(size).observe(cv); size();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && seen && !raf) raf = requestAnimationFrame(loop); });
});

/* ---------- scrolling with a touchpad or a mouse wheel: slower, and it glides ----------
   Change how scrolling feels here:
   speed   how far the page goes, as a share of the browser's own distance. Lower is slower, 1 is the browser's speed.
   follow  milliseconds the page needs to catch up with fingers on a touchpad. Higher is softer, lower is tighter.
   glide   milliseconds one single notch of a wheel takes to come to rest.
   Phones, keys, the scrollbar, menu links and visitors who ask for less motion keep the browser's own scrolling. */
const SCROLL = { speed: .6, follow: 260, glide: 650 };
part('scroll', () => {
  const root = document.documentElement; let pos = 0, goal = 0, pace = 0, wrote = 0, last = 0, raf = 0, soft = 1, seen = -1e9, ours = false;
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  /* a spring without bounce, solved for any frame length, so it feels the same at 60 and 144 Hz */
  const move = now => {
    raf = 0; if (Math.abs(scrollY - wrote) > 2) return; /* a link, a key, the scrollbar or a search moved the page: let it */
    const dt = (last ? clamp(now - last, 0, 50) : 16.7) / 1000, w = 5800 / soft, off = pos - goal, push = (pace + w * off) * dt, fade = Math.exp(-w * dt); last = now;
    pos = goal + (off + push) * fade; pace = (pace - w * push) * fade; if (Math.abs(pos - goal) < .5 && Math.abs(pace) < 10) pos = goal;
    scrollTo({ top: pos, behavior: 'instant' }); wrote = scrollY; if (pos !== goal) raf = requestAnimationFrame(move);
  };
  addEventListener('wheel', e => {
    const unit = [1, 100 / 3, innerHeight * .9][e.deltaMode], x = Math.abs(e.deltaX * unit), y = Math.abs(e.deltaY * unit), gap = e.timeStamp - seen; seen = e.timeStamp; if (gap > 200) ours = false;
    /* sideways swipes belong to the picture rows and to the browser's back gesture; pinch and Ctrl belong to zoom */
    const sideways = x > 3 && (ours ? x > y * 2 && e.target.closest?.('.track,.rail') : x > y);
    if (sideways || !e.cancelable || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || calm.matches || window.visualViewport?.scale > 1.01 || $('dialog[open]')) { ours = false; return stop(); }
    e.preventDefault(); const first = !ours, by = e.deltaY * unit * SCROLL.speed; ours = true;
    if (!raf) { pos = goal = wrote = scrollY; pace = last = 0; } else if ((goal - pos) * by < 0 && Math.abs(by) > 2) { goal = pos; pace = 0; } /* turning round answers at once */
    goal = clamp(goal + by, 0, root.scrollHeight - root.clientHeight);
    /* a touchpad sends many small steps close together and brings its own momentum, so the page only follows; far apart steps need the longer glide */
    const want = first ? (y > 50 ? SCROLL.glide : SCROLL.follow) : mix(SCROLL.follow, SCROLL.glide, clamp((gap - 16) / 100)); soft = first || !raf ? want : mix(soft, want, .3);
    if (goal !== pos) raf ||= requestAnimationFrame(move);
  }, { passive: false });
  ['keydown', 'pointerdown', 'touchstart', 'hashchange'].forEach(n => addEventListener(n, stop, { passive: true }));
});

/* ---------- things settle into place once, when they come into view, and then cost nothing ---------- */
part('motion', () => {
  const dots = $$('.brand circle'), root = document.documentElement; let end = 1, lit = -1, asked = false;
  const light = () => { asked = false; const n = Math.round(clamp(scrollY / end) * dots.length); if (n !== lit) { lit = n; dots.forEach((d, i) => d.classList.toggle('lit', i < n)); } };
  new ResizeObserver(() => { end = Math.max(1, root.scrollHeight - innerHeight); light(); }).observe(document.body); addEventListener('scroll', () => { if (!asked) { asked = true; requestAnimationFrame(light); } }, { passive: true });
  if (calm.matches) return;
  const kinds = [['.shelf .canon,.case h3,.demo,.list li,.certs>div,.jobs>li,.glance a', 'up'], ['.track', 'deal'], ['.head h2,.end h2', 'wide'], ['.lane i', 'grow'], ['.gpa i', 'fill']], tall = innerHeight;
  const owner = new WeakMap(), io = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; io.unobserve(e.target); const n = owner.get(e.target); n.classList.add('go-in'); n.classList.remove('wait'); setTimeout(() => n.classList.remove('go-in'), 1100); }), { rootMargin: '0px 0px -5% 0px' });
  const found = kinds.flatMap(([q, k]) => $$(q).map(n => [n, k, n.getBoundingClientRect().top])); /* read everything first, then write */
  found.forEach(([n, k, top]) => { if (top < tall) return; n.classList.add('m-' + k, 'wait'); const mark = k === 'grow' ? n.parentElement : n; owner.set(mark, n); io.observe(mark); });
});
})();
