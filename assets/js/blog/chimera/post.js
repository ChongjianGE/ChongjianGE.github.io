/* ==========================================================================
   Post interactions and figures.
   Every chart is drawn from numbers reported in the paper; the scan in
   Figure 4 is a schematic.
   ========================================================================== */
(() => {
  'use strict';
  document.documentElement.classList.add('js');

  const NS = 'http://www.w3.org/2000/svg';
  const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const C = {
    ink: '#171816', ink2: '#4A4C45', ink3: '#777870', ink4: '#A9AAA2', ink5: '#D5D3CC',
    rule: '#E2E0DA', wash: '#EEEDE8', seen: '#D9D7CF',
    acc: '#5E7A45', accMid: '#C2CFB1', accSoft: '#E9EEE0'
  };
  const IMG = '../assets/img/blog/chimera/';

  /* ======================================================================
     Language: EN / 中文. Every text block exists twice (data-l="en|zh");
     CSS shows one. JS strings go through T(en, zh). The choice is kept.
     ====================================================================== */
  const lang = () => (document.documentElement.dataset.lang === 'zh' ? 'zh' : 'en');
  const T = (en, zh) => (lang() === 'zh' ? zh : en);
  function setLang(l, save = true) {
    l = l === 'zh' ? 'zh' : 'en';
    const html = document.documentElement;
    html.dataset.lang = l;
    html.lang = l === 'zh' ? 'zh-CN' : 'en';
    document.title = document.body.dataset[l === 'zh' ? 'titleZh' : 'titleEn'] || document.title;
    document.querySelectorAll('[data-set-lang]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.setLang === l)));
    if (save) { try { localStorage.setItem('lang', l); } catch (e) { /* private mode */ } }
    document.dispatchEvent(new CustomEvent('langchange', { detail: { lang: l } }));
  }
  document.querySelectorAll('[data-set-lang]').forEach(b => b.addEventListener('click', () => setLang(b.dataset.setLang)));

  /* ---------- SVG helpers ---------- */
  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function tx(parent, x, y, str, cls, anchor) {
    const t = el('text', { x, y, class: cls || 't-mono' }, parent);
    if (anchor) t.setAttribute('text-anchor', anchor);
    t.textContent = str;
    return t;
  }
  function svgIn(host, w, h) {
    host.innerHTML = '';
    return el('svg', { width: w, height: h, viewBox: `0 0 ${w} ${h}`, 'aria-hidden': 'true' }, host);
  }
  const bar = (s, x, y, w, h, fill) => el('rect', { x, y, width: Math.max(0, w), height: h, rx: Math.min(4, h / 2), fill }, s);

  /* ---------- Readout: the fixed line above a plot (DESIGN.md §7) ----------
     A chart wraps each of its marks in pt(). Pointing at a mark, or tapping it,
     writes its numbers on that line and dims the other marks; leaving the plot
     puts the hint back. Nothing ever covers the plot itself. */
  const roOf = host => { const p = host.previousElementSibling; return p && p.classList.contains('card-ro') ? p : null; };
  function roIdle(host, hint) {
    const ro = roOf(host);
    if (hint) host._hint = hint;
    host.classList.remove('hov');
    host.querySelectorAll('.pt.on').forEach(o => o.classList.remove('on'));
    if (ro) { ro.classList.remove('live'); ro.textContent = host._hint || ''; }
  }
  function roShow(host, html) {
    const ro = roOf(host);
    if (ro) { ro.innerHTML = html; ro.classList.add('live'); }
  }
  function pt(host, s, html, box) {
    const g = el('g', { class: 'pt' }, s);
    if (box) el('rect', { x: box[0], y: box[1], width: Math.max(0, box[2]), height: box[3], fill: 'transparent' }, g);
    const on = () => {
      host.querySelectorAll('.pt.on').forEach(o => o.classList.remove('on'));
      g.classList.add('on'); host.classList.add('hov');
      roShow(host, html);
    };
    g.addEventListener('mouseenter', on);
    g.addEventListener('click', on);
    return g;
  }
  /* call once a chart is drawn: sets the hint and clears the readout when the pointer leaves */
  function roArm(host, s, hint) {
    roIdle(host, hint || T('Point at a mark to read its numbers', '把鼠标移到图形上，或点一下，查看数值'));
    s.addEventListener('mouseleave', () => roIdle(host));
  }
  const sci = v => { const e = Math.floor(Math.log10(v)); return (v / 10 ** e).toFixed(1) + ' × 10<sup>' + e + '</sup>'; };

  /* ======================================================================
     CHARTS
     ====================================================================== */
  const charts = {

    /* Figure 2 — sequence-length ruler */
    tokens(host) {
      const W = host.clientWidth, H = 168;
      const s = svgIn(host, W, H);
      const y0 = 86, lo = Math.log10(2.2e3), hi = Math.log10(3.1e5);
      const x = v => 6 + (Math.log10(v) - lo) / (hi - lo) * (W - 12);
      el('line', { x1: 0, x2: W, y1: y0, y2: y0, stroke: C.ink5, 'stroke-width': 2 }, s);
      for (let k = 3; k <= 5; k++) {
        const v = 10 ** k; if (v < 2.2e3) continue;
        tx(s, x(v) + 4, y0 + 16, k === 4 ? '10K' : '100K', 't-num');
        el('line', { x1: x(v), x2: x(v), y1: y0 - 3, y2: y0 + 3, stroke: C.ink4 }, s);
      }
      const pairs = v => `<span>${sci(v * v)} ${T('token pairs in one full-attention layer', '个 token 对（每层全注意力）')}</span>`;
      const video = [[10.6e3, '5 s', '11K'], [61e3, '30 s', '61K'], [122e3, '60 s', '122K'], [255e3, '126 s', '255K']];
      video.forEach(([v, a, b], i) => {
        const X = x(v), last = i === video.length - 1;
        const g = pt(host, s, `<b>${T(a + ' of video', a.replace(' s', ' 秒') + '视频')}</b><span>${b} tokens</span>${pairs(v)}`, [X - (last ? 22 : 17), y0 - 62, last ? 40 : 34, 74]);
        el('line', { x1: X, x2: X, y1: y0, y2: y0 - 26, stroke: C.accMid }, g);
        el('circle', { cx: X, cy: y0, r: 4.5, fill: C.acc }, g);
        // the last label ends a little right of its dot, so it clears its neighbour on a phone
        tx(g, last ? X + 15 : X, y0 - 48, a, 't-sans-b t-acc', last ? 'end' : 'middle');
        tx(g, last ? X + 15 : X, y0 - 33, b, 't-num', last ? 'end' : 'middle');
      });
      tx(s, 0, 12, T('Video, 448 × 288 at 16 fps', '视频，448 × 288，16 fps'), 't-mono');
      [[4096, T('1024² image', '1024² 图像'), '4K'], [65536, T('4096² image', '4096² 图像'), '65K']].forEach(([v, a, b], i) => {
        const X = x(v);
        const g = pt(host, s, `<b>${a}</b><span>${b} tokens</span>${pairs(v)}`, [X - (i === 0 ? 10 : 44), y0 - 12, 88, 78]);
        el('line', { x1: X, x2: X, y1: y0, y2: y0 + 28, stroke: C.ink5 }, g);
        el('circle', { cx: X, cy: y0, r: 4.5, fill: C.ink2 }, g);
        tx(g, X, y0 + 46, a, 't-sans-b', i === 0 ? 'start' : 'middle');
        tx(g, X, y0 + 61, b, 't-num', i === 0 ? 'start' : 'middle');
      });
      roArm(host, s, T('Point at a dot to see what full attention pays at that length', '把鼠标移到圆点上，看全注意力在这个长度要付出多少'));
    },

    /* Figure 5 left — best learning rate across scale */
    lr(host) {
      const W = host.clientWidth, H = 200, narrow = W < 480;
      const s = svgIn(host, W, H);
      const lo = Math.log10(5e-5), hi = Math.log10(3e-3);
      const x = v => 4 + (Math.log10(v) - lo) / (hi - lo) * (W - 8);
      const yA = 54, yB = 128, yAx = 172;
      el('line', { x1: x(1e-3), x2: x(1e-3), y1: yA, y2: yAx, stroke: C.accMid, 'stroke-dasharray': '2 3' }, s);

      const gA = pt(host, s, `<b>HeteroP</b><span>${T('best rate ≈ 10<sup>−3</sup> at every size', '各尺寸最优学习率均 ≈ 10<sup>−3</sup>')}</span>`, [0, yA - 44, W, 62]);
      tx(gA, 0, yA - 30, 'HeteroP', 't-sans-b t-acc');
      tx(gA, 0, yA - 16, T('20M → 1.12B, 4 → 32 layers', '2000 万 → 11.2 亿参数，4 → 32 层'), 't-mono-s');
      el('line', { x1: 0, x2: W, y1: yA, y2: yA, stroke: C.rule }, gA);
      el('circle', { cx: x(1e-3), cy: yA, r: 11, fill: C.accSoft }, gA);
      el('circle', { cx: x(1e-3), cy: yA, r: 5.5, fill: C.acc }, gA);
      const atEvery = T('≈ 10⁻³ at every scale', '各尺度均 ≈ 10⁻³');
      if (narrow) tx(gA, x(1e-3) - 18, yA + 4, atEvery, 't-mono t-acc', 'end');
      else tx(gA, x(1e-3) + 18, yA + 4, atEvery, 't-mono t-acc');

      const gB = pt(host, s, `<b>${T('Standard', '标准参数化')}</b><span>${T('best rate 10<sup>−4</sup> → 6 · 10<sup>−4</sup>', '最优学习率 10<sup>−4</sup> → 6 · 10<sup>−4</sup>')}</span>`, [0, yB - 44, W, 70]);
      tx(gB, 0, yB - 30, T('Standard parameterization', '标准参数化'), 't-sans-b');
      tx(gB, 0, yB - 16, T('same models, global learning rate', '同一批模型，全局学习率'), 't-mono-s');
      el('line', { x1: 0, x2: W, y1: yB, y2: yB, stroke: C.rule }, gB);
      bar(gB, x(1e-4), yB - 3, x(6e-4) - x(1e-4), 6, C.ink5);
      el('circle', { cx: x(1e-4), cy: yB, r: 4.5, fill: C.ink2 }, gB);
      el('circle', { cx: x(6e-4), cy: yB, r: 4.5, fill: C.ink2 }, gB);
      tx(gB, x(1e-4), yB + 19, T('smallest', '最小'), 't-mono-s', 'middle');
      tx(gB, x(6e-4), yB + 19, T('larger', '更大'), 't-mono-s', 'middle');
      tx(gB, (x(1e-4) + x(6e-4)) / 2, yB + 19, T('6× drift', '漂移 6 倍'), 't-mono t-ink', 'middle');

      el('line', { x1: 0, x2: W, y1: yAx, y2: yAx, stroke: C.ink4 }, s);
      [[1e-4, '10⁻⁴'], [3e-4, '3·10⁻⁴'], [1e-3, '10⁻³'], [3e-3, '3·10⁻³']].forEach(([v, l], i, a) => {
        el('line', { x1: x(v), x2: x(v), y1: yAx, y2: yAx + 4, stroke: C.ink4 }, s);
        tx(s, x(v), yAx + 18, l, 't-mono-s', i === a.length - 1 ? 'end' : 'middle');
      });
      roArm(host, s, T('Point at a row', '把鼠标移到某一行上'));
    },

    /* Figure 5 right — exponent drift without HeteroP */
    drift(host) {
      const W = host.clientWidth, H = 200;
      const s = svgIn(host, W, H);
      const pl = 34, pr = 52, top = 18, bot = 172;
      const x = d => pl + d / 3 * (W - pl - pr);
      const y = l => bot - l / 1.85 * (bot - top);
      const a = 0.505, b = 0.588;
      [[0, '1×'], [1, '10×'], [Math.log10(50), '50×']].forEach(([l, lab]) => {
        el('line', { x1: pl, x2: W - pr, y1: y(l), y2: y(l), stroke: C.rule }, s);
        tx(s, pl - 8, y(l) + 4, lab, 't-num', 'end');
      });
      const N = 40; let d = `M${x(0)},${y(0)}`;
      for (let i = 1; i <= N; i++) d += ` L${x(3 * i / N)},${y(b * 3 * i / N)}`;
      for (let i = N; i >= 0; i--) d += ` L${x(3 * i / N)},${y(a * 3 * i / N)}`;
      el('path', { d: d + 'Z', fill: C.accSoft }, s);
      el('line', { x1: x(0), y1: y(0), x2: x(3), y2: y(b * 3), stroke: C.ink3, 'stroke-width': 1.75, 'stroke-dasharray': '4 3' }, s);
      el('line', { x1: x(0), y1: y(0), x2: x(3), y2: y(a * 3), stroke: C.acc, 'stroke-width': 2 }, s);
      el('circle', { cx: x(3), cy: y(b * 3), r: 3.5, fill: C.ink3 }, s);
      el('circle', { cx: x(3), cy: y(a * 3), r: 3.5, fill: C.acc }, s);
      const lab = (xx, yy, name, e, cls, anchor) => {
        const t = tx(s, xx, yy, name + ' · C', cls, anchor);
        const sp = el('tspan', { dy: -5, 'font-size': 9 }, t); sp.textContent = e;
      };
      lab(x(1.5), y(b * 1.5) - 12, T('Standard', '标准'), '0.588', 't-mono t-ink', 'end');
      lab(x(1.55), y(a * 1.55) + 24, 'HeteroP', '0.505', 't-mono t-acc', 'start');
      tx(s, x(3) + 8, (y(b * 3) + y(a * 3)) / 2 + 6, '1.8×', 't-big');
      el('line', { x1: pl, x2: W - pr, y1: bot, y2: bot, stroke: C.ink4 }, s);
      [T('fit edge', '拟合边界'), '+1', '+2', T('+3 dec.', '+3 个量级')].forEach((l, i) => {
        el('line', { x1: x(i), x2: x(i), y1: bot, y2: bot + 4, stroke: C.ink4 }, s);
        tx(s, x(i), bot + 18, l, 't-mono-s', i === 0 ? 'start' : 'middle');
      });
      /* hairline: a thin vertical line with a dot on each law; the numbers go to the readout above */
      const hair = el('g', { opacity: 0, 'pointer-events': 'none' }, s);
      const hl = el('line', { y1: top - 4, y2: bot, stroke: C.ink4, 'stroke-width': 1 }, hair);
      const dB = el('circle', { r: 4, fill: C.ink3, stroke: '#fff', 'stroke-width': 1.5 }, hair);
      const dA = el('circle', { r: 4, fill: C.acc, stroke: '#fff', 'stroke-width': 1.5 }, hair);
      const hit = el('rect', { x: pl, y: top - 8, width: W - pl - pr, height: bot - top + 16, fill: 'transparent', style: 'cursor: crosshair; touch-action: pan-y' }, s);
      const mul = v => '×' + (v < 10 ? v.toFixed(1) : String(Math.round(v)));
      const move = e => {
        const dd = Math.max(0, Math.min(3, (e.clientX - s.getBoundingClientRect().left - pl) / (W - pl - pr) * 3));
        hl.setAttribute('x1', x(dd)); hl.setAttribute('x2', x(dd));
        dA.setAttribute('cx', x(dd)); dA.setAttribute('cy', y(a * dd));
        dB.setAttribute('cx', x(dd)); dB.setAttribute('cy', y(b * dd));
        hair.setAttribute('opacity', 1);
        roShow(host, `<b>${T('compute', '算力')} ×${dd < 1 ? (10 ** dd).toFixed(1) : Math.round(10 ** dd)}</b><span><i class="sw-dot" style="background:${C.acc}"></i>HeteroP ${mul(10 ** (a * dd))}</span><span><i class="sw-dot" style="background:${C.ink3}"></i>${T('Standard', '标准')} ${mul(10 ** (b * dd))}</span>`);
      };
      hit.addEventListener('pointermove', move);
      hit.addEventListener('pointerdown', move);
      roArm(host, s, T('Move across the plot to read both laws', '在图上左右移动，读取两条定律'));
      s.addEventListener('mouseleave', () => hair.setAttribute('opacity', 0));
    },

    /* Figure 7 — compute-optimal image:video ratio */
    ratio(host) {
      const W = host.clientWidth, narrow = W < 560;
      const rows = [
        [T('Image loss', '图像损失'), T('at 10¹⁸ FLOPs', '10¹⁸ FLOPs 时'), 4, 1, '4 : 1'],
        [T('Image loss', '图像损失'), T('at 10¹⁹ FLOPs', '10¹⁹ FLOPs 时'), 3, 1, '3 : 1'],
        [T('Video loss', '视频损失'), T('at 10¹⁸ – 10¹⁹ FLOPs', '10¹⁸ – 10¹⁹ FLOPs'), 1, 1, T('1 : 1, edge of search', '1 : 1，搜索边界')]
      ];
      const lw = narrow ? 0 : 160, rh = narrow ? 56 : 44, top = 30;
      const H = top + rows.length * rh;
      const s = svgIn(host, W, H);
      const bw = W - lw - (narrow ? 0 : 150);
      bar(s, 0, 2, 10, 10, C.ink3); tx(s, 16, 11, T('Image samples', '图像样本'), 't-mono');
      bar(s, 116, 2, 10, 10, C.acc); tx(s, 132, 11, T('Video samples', '视频样本'), 't-mono');
      rows.forEach(([a, b, i, v, lab], k) => {
        const y = top + k * rh + (narrow ? 22 : 0);
        const f = i / (i + v), pc = Math.round(f * 100);
        const s0 = s, g = pt(host, s0, `<b>${a}, ${b}</b><span>${T(`${pc}% image samples`, `图像样本 ${pc}%`)}</span><span>${T(`${100 - pc}% video samples`, `视频样本 ${100 - pc}%`)}</span>`, [0, y - (narrow ? 24 : 8), W, rh]);
        if (narrow) { const t = tx(g, 0, y - 8, a, 't-sans-b'); const sp = el('tspan', { dx: 6, class: 't-mono-s', 'font-weight': 400 }, t); sp.textContent = b; }
        else { tx(g, 0, y + 7, a, 't-sans-b'); tx(g, 0, y + 22, b, 't-mono-s'); }
        el('rect', { x: lw, y, width: bw * f, height: 16, rx: 4, fill: C.ink3 }, g);
        el('rect', { x: lw + bw * f + 2, y, width: bw * (1 - f) - 2, height: 16, rx: 4, fill: C.acc }, g);
        if (narrow) { const t = tx(g, lw + 8, y + 12, lab, 't-mono', 'start'); t.setAttribute('style', 'fill:#fff'); }
        else tx(g, lw + bw + 14, y + 12, lab, 't-mono t-ink');
      });
      roArm(host, s, T('Point at a row', '把鼠标移到某一行上'));
    },

    /* Figure 8 — compute to reach loss 0.149 */
    eff(host) {
      const W = host.clientWidth, narrow = W < 640;
      const rows = [
        ['Wan 2.1', T('full attention', '全注意力'), 4.29, C.ink5],
        ['Z-Image', '', 3.75, C.ink5],
        [T('Chimera, dense', 'Chimera，稠密'), T('architecture alone', '仅架构'), 2.55, '#C2CFB1', '1.7×'],
        [T('+ sparse experts', '+ 稀疏专家'), '', 1.76, '#A3B58E'],
        [T('+ hyper-connections', '+ 超连接'), '', 1.50, '#7F9966'],
        ['+ HeteroP', T('complete system', '完整系统'), 0.627, C.acc, '7.3×']
      ];
      const lw = narrow ? 0 : 190, rh = narrow ? 48 : 38, top = 4, bh = 12;
      const H = top + rows.length * rh + 44;
      const s = svgIn(host, W, H);
      const right = narrow ? 96 : 120;
      const x = v => lw + v / 4.5 * (W - lw - right);
      const note = { '1.7×': T('1.7× faster than full attention', '收敛速度是全注意力的 1.7 倍'), '7.3×': T('7.3× less compute than full attention', '比全注意力少用 7.3 倍算力') };
      rows.forEach(([n, sub, v, col, mul], i) => {
        const yb = top + i * rh + (narrow ? 22 : 6) + (i >= 2 ? 6 : 0);
        const s0 = s, g = pt(host, s0, `<b>${n}</b><span>${v.toFixed(2)} × 10<sup>20</sup> FLOPs</span>${mul ? `<span>${note[mul]}</span>` : sub ? `<span>${sub}</span>` : ''}`, [0, yb - (narrow ? 22 : 8), W, rh]);
        if (narrow) {
          const t = tx(g, 0, yb - 7, n, 't-sans-b');
          if (sub) { const sp = el('tspan', { dx: 6, class: 't-mono-s', 'font-weight': 400 }, t); sp.textContent = sub; }
        } else {
          tx(g, 0, yb + 10, n, i >= 2 ? 't-sans-b' : 't-sans');
          if (sub) tx(g, 0, yb + 24, sub, 't-mono-s');
        }
        bar(g, x(0), yb, x(v) - x(0), bh, col);
        tx(g, x(v) + 8, yb + 10, v.toFixed(2), 't-val');
        if (mul) tx(g, x(v) + 48, yb + 12, mul, 't-big');
      });
      const ya = top + rows.length * rh + (narrow ? 14 : 14);
      el('line', { x1: x(0), x2: x(4.5), y1: ya, y2: ya, stroke: C.ink4 }, s);
      [0, 1, 2, 3, 4].forEach(v => {
        el('line', { x1: x(v), x2: x(v), y1: ya, y2: ya + 4, stroke: C.ink4 }, s);
        tx(s, x(v), ya + 18, String(v), 't-num', 'middle');
      });
      tx(s, x(4.5), ya + 34, T('Training FLOPs (× 10²⁰)', '训练算力（× 10²⁰ FLOPs）'), 't-mono-s', 'end');
      roArm(host, s, T('Point at a bar', '把鼠标移到某一条上'));
    },

    /* Figure 9 — memory and latency at length */
    mem(host) {
      const W = host.clientWidth, narrow = W < 640;
      const lw = narrow ? 0 : 190, rh = narrow ? 62 : 54, top = 26, bh = 12;
      const H = top + 2 * rh + 46;
      const s = svgIn(host, W, H);
      const x = v => lw + v / 270 * (W - lw - 8);
      const rows = [
        [T('Standard attention', '标准注意力'), 'MHA / MLA, 3 : 1', 152, C.ink5, true],
        ['Chimera', 'KDA / MLA, 3 : 1', 255, C.acc, false]
      ];
      rows.forEach(([n, sub, end, col, oom], i) => {
        const yb = top + i * rh + (narrow ? 16 : 0);
        const s0 = s, g = pt(host, s0, `<b>${n}</b><span>${sub}</span><span>${oom ? T('out of memory at ≈152K tokens', '约 15.2 万 token 时显存溢出') : T('255K tokens completed, 2.14× faster', '完成 25.5 万 token，快 2.14 倍')}</span>`, [0, yb - 24, W, rh - 6]);
        if (narrow) { const t = tx(g, 0, yb - 9, n, 't-sans-b'); const sp = el('tspan', { dx: 6, class: 't-mono-s', 'font-weight': 400 }, t); sp.textContent = sub; }
        else { tx(g, 0, yb + 4, n, 't-sans-b'); tx(g, 0, yb + 18, sub, 't-mono-s'); }
        bar(g, x(0), yb, x(end) - x(0), bh, col);
        if (oom) {
          const X = x(end) + 10, Y = yb + 6;
          el('path', { d: `M${X - 4.5},${Y - 4.5} L${X + 4.5},${Y + 4.5} M${X + 4.5},${Y - 4.5} L${X - 4.5},${Y + 4.5}`, stroke: C.ink, 'stroke-width': 1.6, 'stroke-linecap': 'round' }, g);
          tx(g, X + 12, yb + 10, narrow ? T('out of memory, ≈152K', '显存溢出，≈152K') : T('out of memory at ≈152K', '约 152K 时显存溢出'), 't-mono t-ink');
        } else {
          tx(g, x(end), yb - 8, T('255K completed, 2.14× faster', '完成 255K，快 2.14 倍'), 't-mono t-acc', 'end');
        }
      });
      const ya = top + 2 * rh - 4;
      el('line', { x1: x(0), x2: x(270), y1: ya, y2: ya, stroke: C.ink4 }, s);
      const ticks = narrow ? [[61, '30 s'], [122, '60 s'], [182, '90 s'], [255, '126 s']]
                           : [[11, '5 s'], [61, '30 s'], [122, '60 s'], [182, '90 s'], [255, '126 s']];
      ticks.forEach(([v, dlab]) => {
        el('line', { x1: x(v), x2: x(v), y1: ya, y2: ya + 4, stroke: C.ink4 }, s);
        tx(s, x(v), ya + 18, v + 'K', 't-val', 'middle');
        tx(s, x(v), ya + 32, dlab, 't-num', 'middle');
      });
      roArm(host, s, T('Point at a bar', '把鼠标移到某一条上'));
    },

    /* Figure 11 — degradation from 5 s to 30 s */
    degr(host) {
      const W = host.clientWidth, two = W >= 620;
      const groups = [
        [T('Tail FID, increase', '末段 FID 上升幅度'), [['Chimera', 6.5, C.acc], ['Wan 2.1', 50.5, C.ink5], ['HunyuanVideo 1.5', 53.6, C.ink5]]],
        [T('Tail FVD, increase', '末段 FVD 上升幅度'), [['Chimera', 20.9, C.acc], ['Wan 2.1', 33.9, C.ink5], ['HunyuanVideo 1.5', 33.7, C.ink5]]]
      ];
      const gap = 40, pw = two ? (W - gap) / 2 : W, rh = 30, ph = 26 + 3 * rh + 28;
      const H = two ? ph : ph * 2 + 20;
      const s = svgIn(host, W, H);
      const abs = [T('FID 77.1 → 82.1', 'FID 77.1 → 82.1'), T('FVD 685.8 → 829.5', 'FVD 685.8 → 829.5')];
      groups.forEach(([title, rows], g) => {
        const ox = two ? g * (pw + gap) : 0, oy = two ? 0 : g * (ph + 20);
        const lw = 122, x = v => ox + lw + v / 60 * (pw - lw - 52);
        const metric = g === 0 ? 'FID' : 'FVD';
        tx(s, ox, oy + 12, title, 't-sans-b');
        rows.forEach(([n, v, col], i) => {
          const y = oy + 28 + i * rh;
          const m = pt(host, s, `<b>${n}</b><span>${T(`tail ${metric} +${v.toFixed(1)}% from 5 s to 30 s`, `末段 ${metric} 从 5 秒到 30 秒上升 ${v.toFixed(1)}%`)}</span>${i === 0 ? `<span>${abs[g]}</span>` : ''}`, [ox, y - 9, pw, rh]);
          tx(m, ox, y + 10, n, i === 0 ? 't-sans-b t-acc' : 't-sans');
          bar(m, x(0), y, x(v) - x(0), 12, col);
          tx(m, x(v) + 7, y + 10, '+' + v.toFixed(1) + '%', i === 0 ? 't-val t-acc' : 't-val');
        });
        const ya = oy + 28 + 3 * rh;
        el('line', { x1: x(0), x2: x(60), y1: ya, y2: ya, stroke: C.ink4 }, s);
        [0, 20, 40, 60].forEach(v => {
          el('line', { x1: x(v), x2: x(v), y1: ya, y2: ya + 4, stroke: C.ink4 }, s);
          tx(s, x(v), ya + 17, v + '%', 't-num', 'middle');
        });
      });
      roArm(host, s, T('Point at a bar', '把鼠标移到某一条上'));
    }
  };

  function drawCharts() {
    document.querySelectorAll('[data-chart]').forEach(h => {
      const f = charts[h.dataset.chart];
      if (f && h.clientWidth) { h._w = h.clientWidth; f(h); }
    });
  }

  /* ======================================================================
     Figure 3 — layer score
     ====================================================================== */
  const score = (() => {
    const host = document.getElementById('score');
    if (!host) return null;
    const k = document.querySelector('.ro-k'), v = document.querySelector('.ro-v');
    const defK = () => T('32 blocks', '32 个块');
    const defV = () => T('24 KDA and 8 MLA, in a 3 : 1 rhythm. Hover or tap a block.', '24 个 KDA 与 8 个 MLA，按 3 : 1 的节奏排列。将鼠标悬停或点击某个块。');
    const ops = [...document.querySelectorAll('.op')];
    const N = 32;
    const desc = {
      kda: () => T('Kimi Delta Attention, preceded by a modality-aware short convolution; linear in sequence length.', 'Kimi Delta Attention，前面接一个模态感知短卷积；计算量随序列长度线性增长。'),
      mla: () => T('Multi-head Latent Attention: full bidirectional attention over compressed keys and values.', 'Multi-head Latent Attention：对压缩键值做的全双向注意力。')
    };
    function highlight(type) {
      host.classList.toggle('dim', !!type);
      host.querySelectorAll('.blk').forEach(b => b.classList.toggle('hl', b.dataset.type === type));
      ops.forEach(o => o.classList.toggle('hl', !!type && (o.dataset.op === type || (type === 'kda' && o.dataset.op === 'conv'))));
    }
    function reset() { k.textContent = defK(); v.textContent = defV(); highlight(null); }
    reset();
    document.addEventListener('langchange', reset);
    function draw() {
      const W = host.clientWidth, H = 128;
      const s = svgIn(host, W, H);
      const slot = W / N, bw = Math.max(4, Math.min(slot * 0.58, 20));
      const base = 96;
      const x0 = (slot - bw) / 2, x3 = 3 * slot + (slot + bw) / 2;
      el('path', { d: `M${x0},12 V7 H${x3} V12`, fill: 'none', stroke: C.ink4 }, s);
      tx(s, x3 + 8, 11.5, W < 560 ? '× 8' : T('one unit, repeated 8 times', '一个单元，重复 8 次'), 't-mono-s');
      for (let i = 0; i < N; i++) {
        const type = i % 4 === 3 ? 'mla' : 'kda';
        const dense = i === 0 || i === N - 1;
        const g = el('g', { class: 'blk', 'data-type': type }, s);
        const x = i * slot + (slot - bw) / 2, h = type === 'mla' ? 74 : 46;
        el('rect', { x: i * slot, y: 0, width: slot, height: H, fill: 'transparent' }, g);
        if (type === 'mla') el('rect', { x, y: base - h, width: bw, height: h, rx: 2, fill: C.acc }, g);
        else {
          el('rect', { x: x + 0.625, y: base - h + 0.625, width: bw - 1.25, height: h - 1.25, rx: 2, fill: '#fff', stroke: C.ink2, 'stroke-width': 1.25 }, g);
          for (let j = 2.5; j < bw - 1.5; j += 3) el('line', { x1: x + j, x2: x + j, y1: base - 10, y2: base - 2, stroke: C.ink4 }, g);
        }
        const m = Math.min(6, bw * 0.7);
        el('rect', { x: i * slot + (slot - m) / 2, y: base + 8, width: m, height: m, rx: 1, fill: dense ? C.ink2 : '#fff', stroke: C.ink3, 'stroke-width': dense ? 0 : 1 }, g);
        if (dense && W >= 560) {
          const t = tx(g, 0, base + 30, T('dense', '稠密'), 't-mono-s', i === 0 ? 'start' : 'end');
          t.setAttribute('x', i === 0 ? i * slot + (slot - m) / 2 : i * slot + (slot + m) / 2);
        }
        const show = () => {
          k.textContent = T(`Block ${i + 1} of 32`, `第 ${i + 1} 块 / 共 32 块`);
          v.textContent = `${type.toUpperCase()}. ${desc[type]()} ${dense ? T('Dense feed-forward.', '稠密前馈层。') : T('Sparse experts, 8 of 56 active.', '稀疏专家，56 个中激活 8 个。')}`;
          highlight(type);
        };
        g.addEventListener('mouseenter', show);
        g.addEventListener('click', show);
      }
      s.addEventListener('mouseleave', reset);
    }
    ops.forEach(o => {
      o.addEventListener('mouseenter', () => highlight(o.dataset.op === 'conv' ? 'kda' : o.dataset.op));
      o.addEventListener('mouseleave', () => highlight(null));
    });
    draw();
    return { draw };
  })();

  /* ======================================================================
     Figure 4 — raster scan + modality-aware convolution (schematic)
     ====================================================================== */
  const scan = (() => {
    const host = document.getElementById('scan');
    if (!host) return null;
    const btn = document.getElementById('scan-toggle');
    const F = 3, R = 4, Q = 6, NT = 6, PER = R * Q, N = NT + F * PER;
    let frameCells = [], seqCells = [], arcs, seqY = 0, seqX = [], i = 0, timer = null, playing = !REDUCE, visible = false;

    function build() {
      const W = host.clientWidth, narrow = W < 560;
      const g = narrow ? 3 : 4, fg = narrow ? 16 : 40;
      const cs = Math.max(8, Math.min(26, Math.floor(((W - 2 * fg) / 3 - (Q - 1) * g) / Q)));
      const fw = Q * cs + (Q - 1) * g, fh = R * cs + (R - 1) * g;
      const sg = W < 600 ? 1 : 2;
      const sc = Math.max(3, Math.floor((W - (N - 1) * sg) / N));
      const top = 22;
      seqY = top + fh + (narrow ? 70 : 88);
      const H = seqY + sc + 34;
      const s = svgIn(host, W, H);
      frameCells = []; seqCells = []; seqX = [];
      for (let f = 0; f < F; f++) {
        const ox = f * (fw + fg);
        tx(s, ox, 12, T(`Frame ${f + 1}`, `第 ${f + 1} 帧`), 't-mono');
        for (let r = 0; r < R; r++) for (let c = 0; c < Q; c++) {
          frameCells.push(el('rect', { x: ox + c * (cs + g), y: top + r * (cs + g), width: cs, height: cs, rx: 2, fill: C.wash }, s));
        }
        let d = '';
        for (let r = 0; r < R; r++) for (let c = 0; c < Q; c++) {
          d += (d ? ' L' : 'M') + (ox + c * (cs + g) + cs / 2) + ',' + (top + r * (cs + g) + cs / 2);
        }
        el('path', { d, fill: 'none', stroke: C.ink5, 'stroke-width': 1, 'pointer-events': 'none' }, s);
        if (f < F - 1) {
          const ax = ox + fw + fg / 2;
          el('path', { d: `M${ax - 5},${top + fh / 2} h10 m-4,-4 l4,4 l-4,4`, fill: 'none', stroke: C.ink4, 'stroke-linecap': 'round' }, s);
        }
      }
      tx(s, 0, top + fh + (seqY - top - fh) / 2 - 10, T('Flattened: text first, then frame by frame, row by row', '展平：先文本，再逐帧、逐行'), 't-mono');
      arcs = el('g', { fill: 'none', stroke: C.acc, 'stroke-width': 1, opacity: .55 }, s);
      for (let n = 0; n < N; n++) {
        const x = n * (sc + sg);
        seqX.push(x + sc / 2);
        const isText = n < NT;
        seqCells.push(el('rect', {
          x, y: seqY, width: sc, height: sc, rx: Math.min(1.5, sc / 4),
          fill: isText ? '#fff' : C.wash, stroke: isText ? C.ink3 : 'none', 'stroke-width': isText ? 1 : 0
        }, s));
      }
      const lab = (a, b, str) => tx(s, a * (sc + sg), seqY + sc + 18, str, 't-mono-s');
      lab(0, NT, T('Text', '文本'));
      for (let f = 0; f < F; f++) lab(NT + f * PER, NT + (f + 1) * PER, T(`Frame ${f + 1}`, `第 ${f + 1} 帧`));
      paint(i);
    }
    function neighbours(n) {
      if (n < NT) return [n - 1, n - 2].filter(m => m >= 0);
      const v = n - NT, f = Math.floor(v / PER), r = Math.floor((v % PER) / Q), c = v % Q, out = [];
      for (const df of [0, -1]) for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!df && !dr && !dc) continue;
        const ff = f + df, rr = r + dr, cc = c + dc;
        if (ff < 0 || rr < 0 || rr >= R || cc < 0 || cc >= Q) continue;
        out.push(NT + ff * PER + rr * Q + cc);
      }
      return out;
    }
    function paint(n) {
      if (!seqCells.length) return;
      const nb = new Set(neighbours(n));
      for (let m = 0; m < N; m++) {
        const isText = m < NT;
        let fill = isText ? '#fff' : C.wash;
        if (m < n) fill = isText ? C.ink5 : C.seen;
        if (nb.has(m)) fill = C.accMid;
        if (m === n) fill = C.acc;
        seqCells[m].setAttribute('fill', fill);
        if (!isText) frameCells[m - NT].setAttribute('fill', fill);
      }
      arcs.innerHTML = '';
      const x1 = seqX[n];
      nb.forEach(m => {
        const x2 = seqX[m], h = Math.min(56, 8 + Math.abs(x2 - x1) * 0.22);
        el('path', { d: `M${x1},${seqY - 2} Q${(x1 + x2) / 2},${seqY - 2 - h * 2} ${x2},${seqY - 2}` }, arcs);
      });
    }
    function tick() {
      paint(i);
      const hold = i === N - 1 ? 1600 : i < NT ? 260 : 150;
      i = (i + 1) % N;
      timer = setTimeout(tick, hold);
    }
    function start() { if (!timer && playing && visible) tick(); }
    function stop() { clearTimeout(timer); timer = null; }
    if (REDUCE) { i = NT + PER + 2 * Q + 3; btn.hidden = true; }
    build();
    const relabel = () => { btn.textContent = playing ? T('Pause', '暂停') : T('Play', '播放'); };
    relabel();
    document.addEventListener('langchange', relabel);
    btn.addEventListener('click', () => {
      playing = !playing;
      btn.textContent = playing ? T('Pause', '暂停') : T('Play', '播放');
      btn.setAttribute('aria-pressed', String(!playing));
      playing ? start() : stop();
    });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(es => es.forEach(e => { visible = e.isIntersecting; visible ? start() : stop(); }), { threshold: 0.25 }).observe(host);
    } else { visible = true; start(); }
    return { build };
  })();

  /* ======================================================================
     Figure 6 — compute allocator
     ====================================================================== */
  (() => {
    const box = document.getElementById('alloc');
    if (!box) return;
    const EXP = {
      env: { image: [0.505, 0.484], video: [0.564, 0.431] },
      iso: { image: [0.481, 0.511], video: [0.555, 0.444] },
      fit: { image: [0.516, 0.484], video: [0.544, 0.456] }
    };
    let est = 'env';
    const slider = document.getElementById('alloc-k'), out = document.getElementById('alloc-x');
    const fmt = v => v < 10 ? v.toFixed(1) : v < 100 ? v.toFixed(1).replace(/\.0$/, '') : String(Math.round(v));
    function update() {
      const k = +slider.value;
      out.textContent = '×' + fmt(10 ** k);
      box.querySelectorAll('.alloc-col').forEach(col => {
        const [a, b] = EXP[est][col.dataset.mod];
        const rows = col.querySelectorAll('.alloc-row');
        [[a, rows[0]], [b, rows[1]]].forEach(([e, row]) => {
          row.querySelector('i').style.width = (e * k / 1.8 * 100) + '%';
          row.querySelector('.ar-v').textContent = '×' + fmt(10 ** (e * k));
        });
        col.querySelector('.e-n').textContent = a.toFixed(3);
        col.querySelector('.e-d').textContent = b.toFixed(3);
      });
    }
    slider.addEventListener('input', update);
    box.querySelectorAll('[data-est]').forEach(c => c.addEventListener('click', () => {
      est = c.dataset.est;
      box.querySelectorAll('[data-est]').forEach(o => o.setAttribute('aria-checked', String(o === c)));
      update();
    }));
    update();
  })();

  /* ======================================================================
     Figure 10 — 30-second extrapolation viewer
     ====================================================================== */
  (() => {
    const box = document.getElementById('ext');
    if (!box) return;
    const PROMPTS = {
      rice: 'The bowl slowly tips from upright to its side and remains at rest while rice grains pour out in a steady stream, cascading downward and spreading forward across the counter, some grains bouncing slightly before settling into a small mound; the countertop stays stationary.',
      rose: 'The rose’s petals gradually unfurl outward from the center in a slow, natural opening motion while the background stays fixed; no other movement occurs.'
    };
    const NAMES = { wan: 'Wan 2.1', hunyuan: 'HunyuanVideo 1.5', chimera: 'Chimera' };
    const imgs = [...box.querySelectorAll('img[data-model]')];
    const range = document.getElementById('ext-t'), time = document.getElementById('ext-time');
    const play = document.getElementById('ext-play'), quote = document.getElementById('ext-prompt');
    let prompt = 'rice', t = +range.value, timer = null, preloaded = false;
    function preload() {
      if (preloaded) return; preloaded = true;
      ['rice', 'rose'].forEach(p => Object.keys(NAMES).forEach(m => { for (let j = 0; j < 6; j++) new Image().src = `${IMG}ext/${p}-${m}-${j}.jpg`; }));
    }
    function render() {
      imgs.forEach(im => {
        const m = im.dataset.model;
        im.src = `${IMG}ext/${prompt}-${m}-${t}.jpg`;
        im.alt = `${NAMES[m]}, ${prompt} prompt, frame at ${t * 6} seconds`;
      });
      range.value = t;
      time.textContent = '0:' + String(t * 6).padStart(2, '0');
      quote.textContent = '“' + PROMPTS[prompt] + '”';
    }
    function stop() { clearInterval(timer); timer = null; play.classList.remove('on'); play.setAttribute('aria-label', 'Play'); }
    function go() {
      preload();
      if (t >= 5) { t = 0; render(); }
      play.classList.add('on'); play.setAttribute('aria-label', 'Pause');
      timer = setInterval(() => { if (t >= 5) return stop(); t++; render(); }, 1100);
    }
    play.addEventListener('click', () => (timer ? stop() : go()));
    range.addEventListener('input', () => { stop(); t = +range.value; render(); });
    box.querySelectorAll('[data-prompt]').forEach(b => b.addEventListener('click', () => {
      prompt = b.dataset.prompt;
      box.querySelectorAll('[data-prompt]').forEach(o => o.setAttribute('aria-selected', String(o === b)));
      render();
    }));
    render();
    if (!REDUCE && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver(es => {
        if (es[0].isIntersecting) { io.disconnect(); preload(); setTimeout(go, 400); }
      }, { threshold: 0.6 });
      io.observe(box.querySelector('.ext-frames'));
    }
  })();

  /* ======================================================================
     Figure 14 — reels player: whole frames at native ratio
     ====================================================================== */
  (() => {
    const box = document.getElementById('reels');
    if (!box) return;
    const main = box.querySelector('.rp-frame img'), badge = box.querySelector('.rp-time');
    const strip = box.querySelector('.rp-strip'), btn = document.getElementById('rp-play');
    const reelBtns = [...box.querySelectorAll('[data-reel]')];
    let reel = 0, frame = 0, timer = null, playing = !REDUCE, visible = false;
    const src = (r, c) => `${IMG}t2v/v${r}-${c}.jpg`;
    const label = r => reelBtns[r].querySelector('b').innerText;
    function buildStrip() {
      strip.innerHTML = '';
      for (let c = 0; c < 5; c++) {
        const b = document.createElement('button');
        b.type = 'button'; b.setAttribute('aria-label', `Frame at ${(c * 1.25).toFixed(2)} seconds`);
        const im = new Image(); im.src = src(reel, c); im.width = 448; im.height = 288; im.alt = '';
        b.append(im);
        b.addEventListener('click', () => { setPlaying(false); show(c); });
        strip.append(b);
      }
      for (let c = 0; c < 5; c++) new Image().src = src(reel, c);
    }
    function show(c) {
      frame = c;
      main.src = src(reel, c);
      main.alt = `${label(reel)}, frame at ${(c * 1.25).toFixed(2)} seconds`;
      if (badge) badge.textContent = (c * 1.25).toFixed(2) + ' s';
      [...strip.children].forEach((b, j) => b.setAttribute('aria-current', String(j === c)));
    }
    function tick() {
      show(frame);
      const hold = frame === 4 ? 1400 : 650;
      frame = (frame + 1) % 5;
      timer = setTimeout(tick, hold);
    }
    function start() { if (!timer && playing && visible) tick(); }
    function stop() { clearTimeout(timer); timer = null; }
    function setPlaying(p) {
      playing = p; btn.textContent = p ? T('Pause', '暂停') : T('Play', '播放'); btn.setAttribute('aria-pressed', String(!p));
      p ? start() : stop();
    }
    reelBtns.forEach((b, r) => b.addEventListener('click', () => {
      reel = r; frame = 0; stop();
      reelBtns.forEach(o => o.setAttribute('aria-pressed', String(o === b)));
      buildStrip(); show(0);
      if (!REDUCE) setPlaying(true);
    }));
    btn.addEventListener('click', () => setPlaying(!playing));
    if (REDUCE) btn.setAttribute('aria-pressed', 'true');
    const relabelBtn = () => { btn.textContent = playing ? T('Pause', '暂停') : T('Play', '播放'); };
    relabelBtn();
    document.addEventListener('langchange', () => { relabelBtn(); show(frame); });
    buildStrip(); show(0);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(es => es.forEach(e => { visible = e.isIntersecting; visible ? start() : stop(); }), { threshold: 0.4 }).observe(box);
    } else { visible = true; start(); }
  })();

  /* The contents rail is built by assets/js/site.js from the headings (data-toc, data-toc-level). */

  /* ---------- Reading time: ≈ 230 English words or 400 Chinese characters a minute, plus a little per figure ---------- */
  (() => {
    const out = document.getElementById('read-time'), body = document.querySelector('.ar-main');
    if (!out || !body) return;
    const update = () => {
      const text = body.innerText || body.textContent;
      const cjk = (text.match(/[\u3400-\u9fff]/g) || []).length;
      const words = text.replace(/[\u3400-\u9fff]/g, ' ').trim().split(/\s+/).filter(Boolean).length;
      const figs = body.querySelectorAll('figure').length;
      const min = Math.max(1, Math.round(cjk / 400 + words / 230 + figs / 6));
      out.textContent = T(`${min} min`, `约 ${min} 分钟`);
    };
    update();
    document.addEventListener('langchange', update);
  })();

  /* ======================================================================
     Lightbox
     ====================================================================== */
  (() => {
    const lb = document.getElementById('lightbox');
    if (!lb) return;
    const big = lb.querySelector('img'), cap = lb.querySelector('.lb-cap');
    let list = [], idx = 0, last = null;
    function show(n) {
      idx = (n + list.length) % list.length;
      const im = list[idx];
      big.src = im.currentSrc || im.src; big.alt = im.alt;
      cap.textContent = (lang() === 'zh' && im.dataset.captionZh) || im.dataset.caption || '';
    }
    function open(im) {
      list = [...document.querySelectorAll('img[data-zoom]')];
      last = document.activeElement;
      show(list.indexOf(im));
      lb.hidden = false; document.body.style.overflow = 'hidden';
      lb.querySelector('.lb-close').focus();
    }
    function close() { lb.hidden = true; document.body.style.overflow = ''; if (last) last.focus(); }
    document.addEventListener('click', e => {
      const im = e.target.closest('img[data-zoom]');
      if (im && !lb.contains(im)) open(im);
    });
    lb.querySelector('.lb-close').addEventListener('click', close);
    lb.querySelector('.lb-prev').addEventListener('click', () => show(idx - 1));
    lb.querySelector('.lb-next').addEventListener('click', () => show(idx + 1));
    lb.addEventListener('click', e => { if (e.target === lb) close(); });
    document.addEventListener('keydown', e => {
      if (lb.hidden) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowLeft') show(idx - 1);
      if (e.key === 'ArrowRight') show(idx + 1);
    });
  })();

  /* Email links, the local-only Experiments link and the contents rail are handled by
     assets/js/site.js, which this page loads before this file. */

  /* ---------- Copy BibTeX ---------- */
  document.querySelectorAll('[data-copy]').forEach(b => b.addEventListener('click', async () => {
    const pre = document.getElementById(b.dataset.copy);
    try { await navigator.clipboard.writeText(pre.textContent); b.textContent = T('Copied', '已复制'); }
    catch { const r = document.createRange(); r.selectNodeContents(pre); getSelection().removeAllRanges(); getSelection().addRange(r); b.textContent = T('Selected', '已选中'); }
    setTimeout(() => (b.textContent = T('Copy', '复制')), 1600);
  }));

  /* ---------- Gentle reveal on scroll ---------- */
  if (!REDUCE && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }), { rootMargin: '0px 0px -6% 0px' });
    document.querySelectorAll('.ar-main > figure:not(.lead), .ar-main > .callout:not(.tldr), .ar-main > .ops, .plates .pl-row, .ar-main > .table-wrap').forEach(t => {
      t.classList.add('rv'); io.observe(t);
    });
  }

  /* ---------- Draw, and redraw when the width changes ---------- */
  drawCharts();
  document.addEventListener('langchange', () => {
    drawCharts();
    if (score) score.draw();
    if (scan) scan.build();
  });
  setLang(lang(), false);
  let rz, lastW = innerWidth;
  addEventListener('resize', () => {
    clearTimeout(rz);
    rz = setTimeout(() => {
      if (innerWidth === lastW) return;
      lastW = innerWidth;
      document.querySelectorAll('[data-chart]').forEach(h => { if (h.clientWidth !== h._w) { h._w = h.clientWidth; charts[h.dataset.chart](h); } });
      if (score) score.draw();
      if (scan) scan.build();
    }, 120);
  });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(drawCharts);
})();
