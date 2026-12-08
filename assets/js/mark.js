/* ==========================================================================
   mark.js — the hand-drawn marks that sit above page and post titles.

   Every mark is a few strokes of ink. Three things make it feel alive:
     1. draw-in   the strokes are drawn one after another when the mark first
                  comes into view (and again when the pointer enters it);
     2. boil      a few times a second every stroke is redrawn with a slightly
                  different hand, and the ink edge is re-grained, so the mark
                  wobbles like a looping pencil test;
     3. twinkle   small parts (a star, trail dots, bubbles) blink now and then;
                  legs, leaves and antennae sway.

   Usage
     <span class="mark" data-mark="chimera"></span>          auto-mounted
     Mark.mount(el, 'ant', { weight: 7, ghost: true })       by hand
     Mark.define('name', { box: [w, h], label, strokes })    a new mark

   Options (also as data-mark-weight / -jitter / -fps / -ghost / -still)
     weight  stroke width in box units (box height is ~120)      default 7
     jitter  how far the hand strays, box units                   default 1.1
     fps     boil rate                                            default 3.6
     bleed   ink-edge displacement                                default 2.2
     ghost   a second, lighter stroke behind the ink (the "pencil under-drawing");
             its colour is --mark-ghost, else currentColor at 30%
     still   no boil and no sway: draw in once, then rest

   A stroke
     { p: points, close, fill, w, tw, pop, swing: [cx, cy, deg, period, phase],
       bob: [dx, dy, period, phase] }
     p      from the helpers below: path(x,y, x,y, …) with corners, curve(x,y, …)
            through points, arc(cx, cy, rx, ry, fromDeg, toDeg)
     tw     twinkles; the number staggers its first blink (seconds)
     pop    also shrinks a little while it blinks (stars)
   The mark takes its colour from `color` and its size from the element's height.
   ========================================================================== */
(() => {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const REDUCE = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const TAU = Math.PI * 2;
  let uid = 0;

  /* ---------- geometry: every helper returns a list of [x, y] ---------- */
  const seg = (x1, y1, x2, y2) => {
    const n = Math.max(2, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 7));
    return Array.from({ length: n + 1 }, (_, i) => [x1 + (x2 - x1) * i / n, y1 + (y2 - y1) * i / n]);
  };
  const path = (...c) => {
    const pts = [];
    for (let i = 0; i + 3 < c.length; i += 2) { const s = seg(c[i], c[i + 1], c[i + 2], c[i + 3]); if (i) s.shift(); pts.push(...s); }
    return pts;
  };
  const arc = (cx, cy, rx, ry, a0, a1) => {
    const n = Math.max(8, Math.ceil(Math.abs(a1 - a0) / 360 * TAU * Math.max(rx, ry) / 5));
    return Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
  };
  const curve = (...c) => {
    const k = [];
    for (let i = 0; i < c.length; i += 2) k.push([c[i], c[i + 1]]);
    const out = [];
    for (let i = 0; i < k.length - 1; i++) {
      const p0 = k[Math.max(0, i - 1)], p1 = k[i], p2 = k[i + 1], p3 = k[Math.min(k.length - 1, i + 2)];
      const n = Math.max(3, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 6));
      for (let j = i ? 1 : 0; j <= n; j++) {
        const t = j / n, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map((a) => 0.5 * (2 * p1[a] + (p2[a] - p0[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t2 + (3 * p1[a] - p0[a] - 3 * p2[a] + p3[a]) * t3)));
      }
    }
    return out;
  };
  // a four-point star, as a closed shape
  const star = (cx, cy, r) => { const q = r * 0.2; return [[cx, cy - r], [cx + q, cy - q], [cx + r, cy], [cx + q, cy + q], [cx, cy + r], [cx - q, cy + q], [cx - r, cy], [cx - q, cy - q]]; };

  /* ---------- noise ---------- */
  const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const vnoise = (x) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return (hash(i) * (1 - u) + hash(i + 1) * u) * 2 - 1; };

  const fx = (v) => v.toFixed(1);
  function toD(pts, closed, sharp) {
    const n = pts.length;
    if (n < 2) return '';
    if (sharp) return `M${pts.map((p) => `${fx(p[0])} ${fx(p[1])}`).join('L')}${closed ? 'Z' : ''}`;
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (closed) {
      const m0 = mid(pts[n - 1], pts[0]);
      let d = `M${fx(m0[0])} ${fx(m0[1])}`;
      for (let i = 0; i < n; i++) { const p = pts[i], m = mid(p, pts[(i + 1) % n]); d += `Q${fx(p[0])} ${fx(p[1])} ${fx(m[0])} ${fx(m[1])}`; }
      return `${d}Z`;
    }
    let d = `M${fx(pts[0][0])} ${fx(pts[0][1])}`;
    for (let i = 1; i < n - 1; i++) { const p = pts[i], m = mid(p, pts[i + 1]); d += `Q${fx(p[0])} ${fx(p[1])} ${fx(m[0])} ${fx(m[1])}`; }
    return `${d}L${fx(pts[n - 1][0])} ${fx(pts[n - 1][1])}`;
  }

  /* ---------- the marks ---------- */
  const glyphs = {};
  const define = (name, g) => { glyphs[name] = g; };

  // Chimera: a stream of tokens climbs the scaling ladder toward a star.
  define('chimera', {
    box: [200, 120], label: 'Three tokens at the foot of a staircase that climbs toward a star',
    strokes: [
      { p: arc(14, 100, 4.2, 4.2, 0, 360), close: 1, fill: 1, w: 0.4, tw: 0 },
      { p: arc(29, 100, 4.2, 4.2, 0, 360), close: 1, fill: 1, w: 0.4, tw: 0.35 },
      { p: arc(44, 100, 4.2, 4.2, 0, 360), close: 1, fill: 1, w: 0.4, tw: 0.7 },
      { p: path(58, 100, 86, 100, 86, 78, 114, 78, 114, 56, 142, 56, 142, 34, 168, 34), sharp: 1 },
      { p: star(183, 15, 13), close: 1, fill: 1, sharp: 1, w: 0.35, tw: 1.4, pop: 1 },
      { p: star(160, 12, 5.5), close: 1, fill: 1, sharp: 1, w: 0.25, tw: 2.3, pop: 1 }
    ]
  });

  // Ant colony search: an ant on a pheromone trail.
  define('ant', {
    box: [200, 120], label: 'An ant following a dotted trail',
    strokes: [
      { p: arc(60, 64, 22, 14.5, 0, 360), close: 1, fill: 1, w: 0.5 },
      { p: arc(94, 66, 9, 8, 0, 360), close: 1, fill: 1, w: 0.5 },
      { p: arc(116, 58, 11.5, 10.5, 0, 360), close: 1, fill: 1, w: 0.5 },
      { p: curve(121, 50, 130, 38, 144, 36), w: 0.6, swing: [121, 50, 7, 1.3, 0] },
      { p: curve(115, 48, 120, 32, 132, 26), w: 0.6, swing: [115, 48, 7, 1.3, 1.2] },
      { p: path(87, 72, 77, 88, 67, 102), w: 0.65, swing: [87, 72, 9, 0.8, 0] },
      { p: path(94, 74, 96, 90, 102, 103), w: 0.65, swing: [94, 74, 9, 0.8, Math.PI] },
      { p: path(101, 72, 113, 86, 123, 100), w: 0.65, swing: [101, 72, 9, 0.8, 0] },
      { p: arc(148, 101, 2.8, 2.8, 0, 360), close: 1, fill: 1, w: 0.4, tw: 0 },
      { p: arc(165, 94, 2.8, 2.8, 0, 360), close: 1, fill: 1, w: 0.4, tw: 0.45 },
      { p: arc(182, 85, 2.8, 2.8, 0, 360), close: 1, fill: 1, w: 0.4, tw: 0.9 }
    ]
  });

  // Blog: a pencil finishing a wavy line.
  define('blog', {
    box: [200, 120], label: 'A pencil finishing a wavy line',
    strokes: [
      { p: curve(24, 96, 42, 84, 58, 98, 76, 84, 92, 98, 112, 93) },
      { p: path(114, 92, 130, 85, 175, 37, 165, 27, 120, 75.5, 114, 92), close: 1, w: 0.9, bob: [1.4, -1.4, 2.6, 0] },
      { p: path(165.5, 47.5, 155, 37.5), w: 0.75, bob: [1.4, -1.4, 2.6, 0] },
      { p: star(150, 92, 7), close: 1, fill: 1, sharp: 1, w: 0.25, tw: 0.8, pop: 1 }
    ]
  });

  // Publications: a stack of papers.
  define('pubs', {
    box: [200, 120], label: 'A stack of papers',
    strokes: [
      { p: path(78, 28, 78, 16, 146, 16, 146, 94, 132, 94), w: 0.85 },
      { p: path(62, 30, 130, 30, 130, 108, 62, 108, 62, 30), close: 1 },
      { p: path(76, 50, 116, 50), w: 0.75 },
      { p: path(76, 66, 116, 66), w: 0.75 },
      { p: path(76, 82, 102, 82), w: 0.75 },
      { p: star(166, 36, 11), close: 1, fill: 1, sharp: 1, w: 0.3, tw: 0.6, pop: 1 }
    ]
  });

  // News: a paper plane.
  define('news', {
    box: [200, 120], label: 'A paper plane',
    strokes: [
      { p: path(172, 28, 64, 58, 104, 74, 172, 28), close: 1, bob: [0, -2.2, 3, 0] },
      { p: path(104, 74, 114, 100, 172, 28), bob: [0, -2.2, 3, 0] },
      { p: path(114, 100, 127, 81), w: 0.75, bob: [0, -2.2, 3, 0] },
      { p: path(86, 98, 74, 104), w: 0.75, tw: 0 },
      { p: path(60, 109, 47, 111), w: 0.75, tw: 0.4 },
      { p: path(33, 110, 21, 105), w: 0.75, tw: 0.8 }
    ]
  });

  // Experiments: a flask, bubbling.
  define('exps', {
    box: [200, 120], label: 'A flask with rising bubbles',
    strokes: [
      { p: path(83, 18, 117, 18), w: 0.9 },
      { p: path(90, 18, 90, 48, 63, 95, 69, 106, 131, 106, 137, 95, 110, 48, 110, 18) },
      { p: curve(73, 82, 86, 77, 100, 82, 114, 77, 127, 82), w: 0.75 },
      { p: arc(90, 94, 4, 4, 0, 360), close: 1, w: 0.5, bob: [0, -2.6, 1.8, 0] },
      { p: arc(109, 92, 3, 3, 0, 360), close: 1, w: 0.5, bob: [0, -2.6, 1.8, 1.5] },
      { p: arc(132, 30, 3.6, 3.6, 0, 360), close: 1, w: 0.5, tw: 0 },
      { p: arc(143, 13, 2.6, 2.6, 0, 360), close: 1, w: 0.5, tw: 0.6 }
    ]
  });

  // The site: a sprout.
  define('sprout', {
    box: [120, 120], label: 'A sprout with two leaves',
    strokes: [
      { p: curve(60, 110, 59, 92, 61, 76, 62, 62) },
      { p: curve(61, 78, 44, 74, 28, 58, 24, 42, 42, 44, 56, 58, 61, 78), close: 1, w: 0.9, swing: [61, 78, 4, 3.2, 0] },
      { p: curve(62, 62, 70, 42, 86, 30, 100, 26, 98, 42, 84, 56, 62, 62), close: 1, w: 0.9, swing: [62, 62, 4, 3.2, 1.6] },
      { p: path(40, 111, 82, 111), w: 0.85 }
    ]
  });

  // The site, as a monogram: C and G, interlocked.
  define('cg', {
    box: [140, 120], label: 'The letters C and G',
    strokes: [
      { p: arc(48, 60, 27, 27, 312, 48) },
      { p: arc(92, 60, 27, 27, 312, 0).concat(path(119, 60, 100, 60).slice(1)) }
    ]
  });

  /* ---------- one mounted mark ---------- */
  function mount(el, name, opts = {}) {
    const g = glyphs[name];
    if (!el || !g) return null;
    const d = el.dataset || {};
    const num = (v, f) => (v === undefined || v === '' || Number.isNaN(+v) ? f : +v);
    const weight = num(opts.weight ?? d.markWeight, 7);
    const jitter = num(opts.jitter ?? d.markJitter, 1.1);
    const fps = num(opts.fps ?? d.markFps, 3.6);
    const bleed = num(opts.bleed ?? d.markBleed, 2.2);
    const ghost = opts.ghost ?? ('markGhost' in d);
    const still = REDUCE || (opts.still ?? ('markStill' in d));
    const id = `mk${++uid}`;
    const [W, H] = g.box;

    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', opts.label || g.label || name);
    svg.style.cssText = 'display:block;height:100%;width:auto;overflow:visible';
    svg.innerHTML = `<defs><filter id="${id}" x="-12%" y="-18%" width="124%" height="136%"><feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="1"/><feDisplacementMap in="SourceGraphic" scale="${bleed}" xChannelSelector="R" yChannelSelector="G"/></filter></defs>`;
    const layer = (cls, filtered) => {
      const n = document.createElementNS(NS, 'g');
      n.setAttribute('class', cls);
      n.setAttribute('fill', 'none');
      n.setAttribute('stroke-linecap', 'round');
      n.setAttribute('stroke-linejoin', 'round');
      if (filtered && bleed > 0) n.setAttribute('filter', `url(#${id})`);
      svg.appendChild(n);
      return n;
    };
    const ghostG = ghost ? layer('mark-ghost', false) : null;
    const inkG = layer('mark-ink', true);
    if (ghostG) { ghostG.setAttribute('stroke', 'var(--mark-ghost, currentColor)'); if (!getComputedStyle(el).getPropertyValue('--mark-ghost').trim()) ghostG.setAttribute('opacity', '0.3'); }
    inkG.setAttribute('stroke', 'currentColor');
    const turb = svg.querySelector('feTurbulence');

    // strokes, with their length and their place in the draw-in
    let at = 0;
    const strokes = g.strokes.map((s, k) => {
      let pts = s.p.map((p) => [p[0], p[1]]);
      if (s.close && pts.length > 2) { const a = pts[0], b = pts[pts.length - 1]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01) pts = pts.slice(0, -1); }
      let len = 0;
      for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      const dur = Math.min(0.5, Math.max(0.16, len / 300));
      const start = at;
      at += dur * 0.7;
      const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
      const mk = (parent) => {
        const p = document.createElementNS(NS, 'path');
        p.setAttribute('stroke-width', (weight * (s.w || 1)).toFixed(2));
        p.setAttribute('pathLength', '1');
        if (s.fill) p.setAttribute('fill', parent === ghostG ? 'none' : 'currentColor');
        parent.appendChild(p);
        return p;
      };
      return { s, k, pts, dur, start, cx, cy, el: mk(inkG), gel: ghostG ? mk(ghostG) : null, next: 1.6 + (typeof s.tw === 'number' ? s.tw : 0) * 0.8, blink: -1 };
    });
    const total = at + 0.35;
    el.textContent = '';
    el.appendChild(svg);

    let t0 = -1, tEnter = 0, frame = -1, raf = 0, visible = false, inView = false, entered = false;
    const anyMotion = !still && strokes.some((o) => o.s.swing || o.s.bob);
    const out3 = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

    function shape(o, F, t, seed) {
      const { s, k } = o;
      let pts = o.pts;
      if (!still && s.swing) {
        const [cx, cy, deg, period, phase] = s.swing;
        const a = (deg * Math.PI / 180) * Math.sin(TAU * t / period + (phase || 0)), c = Math.cos(a), si = Math.sin(a);
        pts = pts.map((p) => [cx + (p[0] - cx) * c - (p[1] - cy) * si, cy + (p[0] - cx) * si + (p[1] - cy) * c]);
      }
      if (!still && s.bob) {
        const [dx, dy, period, phase] = s.bob, u = 0.5 - 0.5 * Math.cos(TAU * t / period + (phase || 0));
        pts = pts.map((p) => [p[0] + dx * u, p[1] + dy * u]);
      }
      const J = jitter * (s.fill ? 0.7 : 1), base = F * 7.77 + seed;
      const tx = vnoise(k * 3.1 + base * 0.9) * J * 0.5, ty = vnoise(k * 5.3 + base * 1.1 + 40) * J * 0.5;
      return pts.map((p, i) => [p[0] + tx + vnoise(i * 0.42 + k * 17.3 + base) * J, p[1] + ty + vnoise(i * 0.42 + k * 31.9 + base * 1.3 + 100) * J]);
    }

    function paint(now) {
      const t = (now - t0) / 1000, te = (now - tEnter) / 1000;
      const F = still ? 0 : Math.floor(t * fps);
      const entering = te < total;
      let blinking = false;
      strokes.forEach((o) => {
        const { s } = o;
        let op = 1, sc = 1;
        if (!still && s.tw !== undefined && !entering) {
          if (o.blink < 0 && t >= o.next) o.blink = t;
          if (o.blink >= 0) {
            const u = (t - o.blink) / 0.42;
            if (u >= 1) { o.blink = -1; o.next = t + 1.5 + hash(t * 13.7 + o.k) * 2.6; }
            else { op = u < 0.22 ? 0.12 : u < 0.5 ? 1 : u < 0.66 ? 0.4 : 1; blinking = true; }
          }
          if (s.pop) sc = 0.72 + 0.28 * op;
        }
        const prog = out3((te - o.start) / o.dur);
        const draw = (node, seed, off) => {
          let pts = shape(o, F, t, seed);
          if (sc !== 1) pts = pts.map((p) => [o.cx + (p[0] - o.cx) * sc, o.cy + (p[1] - o.cy) * sc]);
          if (off) pts = pts.map((p) => [p[0] + off[0], p[1] + off[1]]);
          node.setAttribute('d', toD(pts, s.close, s.sharp));
          if (prog >= 1) { node.removeAttribute('stroke-dasharray'); node.removeAttribute('stroke-dashoffset'); }
          else { node.setAttribute('stroke-dasharray', '1 1'); node.setAttribute('stroke-dashoffset', (1 - prog).toFixed(3)); }
          node.style.opacity = prog <= 0 ? 0 : op;
          if (s.fill && node.getAttribute('fill') !== 'none') node.setAttribute('fill-opacity', prog.toFixed(2));
        };
        draw(o.el, 0, null);
        if (o.gel) draw(o.gel, 57.3, [2.2, 1.7]);
      });
      if (F !== frame) { frame = F; turb.setAttribute('seed', String(1 + (F % 97))); }
      return entering || blinking;
    }

    let lastF = -2, busy = true;
    function tick(now) {
      raf = 0;
      if (!visible) return;
      if (t0 < 0) { t0 = now; tEnter = now; }
      const F = Math.floor(((now - t0) / 1000) * fps);
      const due = !still && strokes.some((o) => o.s.tw !== undefined && o.blink < 0 && (now - t0) / 1000 >= o.next);
      if (busy || anyMotion || F !== lastF || due) { lastF = F; busy = paint(now); }
      if (!still || busy) raf = requestAnimationFrame(tick);
    }
    const wake = () => { if (!raf && visible) raf = requestAnimationFrame(tick); };
    const replay = () => { if (REDUCE) return; tEnter = performance.now(); busy = true; wake(); };

    if (REDUCE) { t0 = 0; tEnter = -1e7; paint(0); }
    else {
      strokes.forEach((o) => { o.el.style.opacity = 0; if (o.gel) o.gel.style.opacity = 0; });
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(([e]) => {
          inView = e.isIntersecting;
          visible = inView && !document.hidden;
          if (visible && !entered) { entered = true; t0 = -1; busy = true; }
          wake();
        }, { threshold: 0.2 }).observe(el);
      } else { inView = visible = true; entered = true; wake(); }
      document.addEventListener('visibilitychange', () => { visible = inView && !document.hidden; wake(); });
      el.addEventListener('pointerenter', replay);
    }
    return { replay, el };
  }

  function auto(root = document) {
    root.querySelectorAll('[data-mark]').forEach((el) => { if (!el.dataset.markOn) { el.dataset.markOn = '1'; mount(el, el.dataset.mark); } });
  }

  window.Mark = { mount, define, auto, glyphs, path, curve, arc, star };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => auto()); else auto();
})();
