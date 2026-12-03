/* ==========================================================================
   Chimera — lead animation, demo 2 (Stage3D, assets/js/stage3d.js).
   Seven 3D chapters:
     tokens → architecture → proxy → the ladder → curves → the law → efficiency
   Data: video frames are Chimera samples; model sizes from Table 4; training
   curves and frontier from the fitted image loss surface (Eq. 30),
     L(N, D) = 0.126 + 5.28 N^-0.315 + 33.8 D^-0.336,  C ≈ 6 N D;
   compute to reach loss 0.149 from Figs. 12 and 19. Only the shape of the
   learning-rate curves is schematic.
   ========================================================================== */
(() => {
  'use strict';
  // In the post the stage is #lead. On another page (the home page's Blog card) it is an element marked
  // data-lead="chimera": data-bare asks for the canvas alone, data-assets says where the images are from there.
  const root = document.getElementById('lead') || document.querySelector('[data-lead="chimera"]');
  if (!root || !window.Stage3D) return;
  const IMG = root.dataset.assets || '../assets/img/blog/chimera/';

  /* ---------- data ---------- */
  const LAW = { E: 0.126, A: 5.28, a: 0.315, B: 33.8, b: 0.336 };
  const loss = (N, C) => LAW.E + LAW.A * Math.pow(N, -LAW.a) + LAW.B * Math.pow(C / (6 * N), -LAW.b);
  const EXPO = LAW.b / (LAW.a + LAW.b);
  const G = Math.pow((LAW.a * LAW.A) / (LAW.b * LAW.B), 1 / (LAW.a + LAW.b));
  const nOpt = C => G * Math.pow(C / 6, EXPO);
  const cFor = N => 6 * Math.pow(N / G, 1 / EXPO);
  const RUNGS = [22e6, 55e6, 200e6, 393e6, 748e6, 999e6, 1.55e9, 2.01e9, 2.99e9, 4.02e9];
  const FINAL = 2.22e9;
  const fmtN = N => (N >= 1e9 ? (N / 1e9).toFixed(2).replace(/0$/, '') + 'B' : Math.round(N / 1e6) + 'M');
  const runRange = N => [Math.log10(6 * N * 3e8), Math.log10(6 * N * Math.min(2.5e11, 2.2e21 / (6 * N)))];
  const LR = { lo: Math.log10(5e-5), hi: Math.log10(3e-3) };
  const U_STAR = (-3 - LR.lo) / (LR.hi - LR.lo);
  const bowl = u => (u < U_STAR ? Math.pow((U_STAR - u) / U_STAR, 1.7) : 0.82 * Math.pow((u - U_STAR) / (1 - U_STAR), 1.5));
  const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  const pow10 = e => '10' + String(e).split('').map(ch => SUP[ch]).join('');
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const V3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const lerp = (a, b, t) => a + (b - a) * t;
  const io = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const ACC = 'rgb(26,115,232)';
  const INK = 'rgba(60,64,67,0.85)';
  const PANEL = 'rgba(255,255,255,0.86)';
  const PANEL_EDGE = 'rgba(60,64,67,0.28)';

  // envelope of the ten training curves (log10 C → best loss), and winners
  const ranges = RUNGS.map(runRange);
  function envelopeAt(c) {
    let best = Infinity, bj = -1;
    RUNGS.forEach((N, j) => { if (c >= ranges[j][0] && c <= ranges[j][1]) { const l = loss(N, 10 ** c); if (l < best) { best = l; bj = j; } } });
    return [best, bj];
  }

  /* text drawn on a panel, in screen pixels */
  function ptext(ctx, pxs, s, x, y, o = {}) {
    ctx.font = `${o.weight || 500} ${(o.size || 11) / pxs}px "Hanken Grotesk", "PingFang SC", sans-serif`;
    ctx.fillStyle = o.color || '#5f6368';
    ctx.textAlign = o.align || 'left';
    ctx.textBaseline = o.base || 'alphabetic';
    ctx.fillText(s, x, y);
  }
  function pline(ctx, pxs, pts, o = {}) {
    if (pts.length < 2) return;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.strokeStyle = o.color || INK;
    ctx.lineWidth = (o.width || 1.2) / pxs;
    ctx.setLineDash((o.dash || []).map(v => v / pxs));
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.stroke();
    ctx.setLineDash([]);
  }
  function pdot(ctx, pxs, x, y, r, color) { ctx.beginPath(); ctx.arc(x, y, r / pxs, 0, 6.2832); ctx.fillStyle = color; ctx.fill(); }

  /* ======================================================================
     Handoffs. A chapter does not wipe in. One object of the chapter before
     travels and resizes into the object it corresponds to in the new one, at
     the pace of the camera (api.arrive), while the rest of the old scene fades:

       tokens → architecture   the token stream shrinks into the stream that feeds the tower
       architecture → proxy    the tower's first four blocks become the 22M proxy
       proxy → ladder          the sweep plot shrinks into the ladder's first rung
       ladder → curves         each rung's plot lies down as the plane its training run is drawn in
       curves → law            the valley line re-plots itself as the power law
       law → efficiency        the pinned final model becomes the last column

     The geometry both sides need is kept here. A handoff happens only if the
     chapter before had come to rest (from.t past the given time); arriving
     from anywhere else, the chapter builds itself as it always did.
     ====================================================================== */
  const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const cameFrom = (from, key, settled) => !!from && from.key === key && from.t >= settled;
  // the token stream at the end of chapter 1: 3 text tokens, then 3 frames × 3 rows × 5 patches
  const TK = { s: 0.3, gap: 0.04, z: 2.9, x0: -8.6, n: 48, cols: 5, rows: 3 };
  const tkSlot = k => [TK.x0 + k * (TK.s + TK.gap), 0.05 + TK.s, TK.z];
  const tkLook = (api, i) => {
    if (i < 3) return { text: true };
    const j = i - 3, k = Math.floor(j / 15), r = Math.floor((j % 15) / TK.cols), c = j % TK.cols;
    return { img: api.img(IMG + `t2v/v0-${k * 2}.jpg`), src: [c * 448 / TK.cols, r * 288 / TK.rows, 448 / TK.cols, 288 / TK.rows] };
  };
  const ARCH = { x: 1.4, z: -0.4, w: 3.4, d: 2.4 };                       // footprint of the tower's blocks
  const SWEEP = { tl: [-4.3, 4.6, -0.2], w: 10.6, h: 4.1 };               // the proxy's learning-rate plot

  /* ======================================================================
     01 — tokens: three real frames, cut into tiles, laid out in raster order.
     The frames stand one behind another along the time axis, far enough apart
     (and seen from far enough to the side) that each one reads as its own
     moment; a tick on the axis marks where each frame sits in time.
     ====================================================================== */
  const tokens = {
    key: 'tokens',
    label: { en: 'Tokens', zh: 'Token' },
    caption: { en: 'Text, image and video become one token stream, read in a single raster scan.', zh: '文本、图像和视频拼成同一条 token 序列，按一次光栅扫描的顺序读入。' },
    duration: 11,
    camera: t => ({ yaw: -0.74 + 0.05 * clamp(t / 11), pitch: 0.3, span: 20, target: [0.6, 1.8, -1.3] }),
    build(api, from) {
      const A = api.A, objs = [];
      const fw = 4.4, fh = fw * 288 / 448, base = 0.4, COLS = 5, ROWS = 3, tw = fw / COLS, th = fh / ROWS;
      const FX = -2.9, GAP = 2.6;                       // left edge of every frame; distance between frames along time
      const frameTL = k => [FX, base + fh, -k * GAP];
      const cardTL = [-11.3, base + 1.2, -0.8], cw = 2.1, chh = 1.2;   // left of where the time axis ends, clear of it
      const s = TK.s, slot = tkSlot;
      const T0 = 4.3, STEP = 0.07, FLY = 1.0;
      const appear = k => A(0.7 + k * 0.4, 0.7);
      const list = [];
      for (let c = 0; c < 3; c++) list.push({ tl: [cardTL[0] + c * cw / 3, cardTL[1], cardTL[2]], u: [cw / 3, 0, 0], dn: [0, -chh, 0], text: true, k: -1 });
      for (let k = 0; k < 3; k++) for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        const tl = frameTL(k);
        list.push({ tl: [tl[0] + c * tw, tl[1] - r * th, tl[2]], u: [tw, 0, 0], dn: [0, -th, 0], img: api.img(IMG + `t2v/v0-${k * 2}.jpg`), src: [c * 448 / COLS, r * 288 / ROWS, 448 / COLS, 288 / ROWS], k });
      }
      for (let k = 0; k < 3; k++) objs.push({ type: 'quad', tl: frameTL(k), u: [fw, 0, 0], dn: [0, -fh, 0], fill: 'rgba(255,255,255,0.4)', stroke: 'rgba(60,64,67,0.35)', alpha: t => appear(k)(t) * lerp(1, 0.5, clamp((t - 7.5) / 1)), bias: -0.01 });
      objs.push({ type: 'quad', tl: cardTL, u: [cw, 0, 0], dn: [0, -chh, 0], fill: 'rgba(255,255,255,0.4)', stroke: 'rgba(60,64,67,0.35)', alpha: t => A(0.4, 0.6)(t) * lerp(1, 0.5, clamp((t - 7.5) / 1)), bias: -0.01 });

      list.forEach((L, i) => {
        const start = T0 + i * STEP, to = slot(i);
        const e = t => io(clamp((t - start) / FLY));
        const shown = L.text ? A(0.4, 0.6) : appear(L.k);
        const tile = {
          type: 'quad',
          tl: t => { const q = e(t), lift = (1 - shown(t)) * -0.5; return [lerp(L.tl[0], to[0], q), lerp(L.tl[1], to[1], q) + 1.3 * Math.sin(Math.PI * q) + lift, lerp(L.tl[2], to[2], q)]; },
          u: t => [lerp(L.u[0], s, e(t)), 0, 0],
          dn: t => [0, lerp(L.dn[1], -s, e(t)), 0],
          img: L.img, src: L.src,
          fill: L.text ? 'rgba(168,199,250,0.7)' : null,
          paint: (ctx, w, h, pxs, t) => {
            if (L.text) {
              pline(ctx, pxs, [[w * 0.2, h * 0.38], [w * 0.8, h * 0.38]], { color: 'rgba(11,87,208,0.6)', width: 2 });
              pline(ctx, pxs, [[w * 0.2, h * 0.62], [w * 0.62, h * 0.62]], { color: 'rgba(11,87,208,0.45)', width: 2 });
            }
            const grid = clamp((t - 2.7) / 0.9), land = clamp((t - start - FLY) / 0.7);
            const flash = t > start + FLY ? Math.max(0, 1 - land) : 0;
            const lifted = t > start && t < start + FLY;
            const a = Math.max(grid * 0.85, flash, lifted ? 0.9 : 0);
            if (a <= 0) return;
            ctx.strokeStyle = flash > 0.05 || lifted ? `rgba(26,115,232,${Math.max(0.5, flash)})` : `rgba(255,255,255,${0.95 * grid})`;
            ctx.lineWidth = (flash > 0.05 || lifted ? 1.6 : 1.2) / pxs;
            ctx.strokeRect(0, 0, w, h);
          },
          alpha: shown,
          carry: 'stream'
        };
        objs.push(tile);
      });

      // labels and the time axis
      // On the floor under the frames' bottom-left corners (from this camera the later frames show on that side),
      // with a short post from each corner down to its tick: the frames stand on the axis.
      const ax = FX, az0 = 1.0, az1 = -2 * GAP - 1.1, AXIS = 'rgba(95,99,104,0.6)';
      objs.push({ type: 'line', pts: [[ax, 0.02, az0], [ax, 0.02, az1]], color: AXIS, width: 1.2, progress: A(1.8, 0.8) });
      objs.push({ type: 'line', pts: [[ax - 0.17, 0.02, az1 + 0.34], [ax, 0.02, az1], [ax + 0.17, 0.02, az1 + 0.34]], color: AXIS, width: 1.2, alpha: A(2.4, 0.3) });
      objs.push({ type: 'label', p: [ax, 0.02, az1], text: { en: 'time', zh: '时间' }, dx: -6, dy: -9, align: 'right', alpha: A(2.4, 0.5) });   // raised: on a phone the prompt's label sits just below
      for (let k = 0; k < 3; k++) {
        objs.push({ type: 'line', pts: [[ax - 0.2, 0.02, -k * GAP], [ax + 0.2, 0.02, -k * GAP]], color: AXIS, width: 1.2, alpha: appear(k) });
        objs.push({ type: 'line', pts: [[ax, 0.02, -k * GAP], [ax, base, -k * GAP]], color: AXIS, width: 1, alpha: appear(k) });
      }
      objs.push({ type: 'label', p: [cardTL[0] + cw / 2, cardTL[1], cardTL[2]], text: { en: 'text prompt', zh: '文本 prompt' }, dy: -10, align: 'center', alpha: A(0.7, 0.6) });
      objs.push({ type: 'label', p: V3(frameTL(2), [fw / 2, 0, 0]), text: { en: 'three frames of a Chimera video', zh: 'Chimera 生成视频中的三帧' }, dy: -14, align: 'center', alpha: A(1.8, 0.6) });
      objs.push({ type: 'label', p: V3(frameTL(0), [fw, -fh * 0.15, 0]), text: { en: 'cut into patches', zh: '切成 patch' }, dx: 16, color: '#1a73e8', weight: 600, leader: true, leaderColor: 'rgba(26,115,232,0.6)', alpha: t => A(3.0, 0.5)(t) * (1 - A(5.6, 0.5)(t)) });
      objs.push({ type: 'label', p: V3(slot(list.length - 1), [s, -s, 0]), text: { en: 'one token stream', zh: '一条 token 序列' }, sub: { en: 'text first, then frame by frame, row by row', zh: '先文本，再逐帧、逐行' }, dx: 0, dy: -38, align: 'right', color: '#1a73e8', weight: 700, size: 13, alpha: A(T0 + list.length * STEP + FLY, 0.6) });
      return objs;
    }
  };

  /* ======================================================================
     02 — architecture: a tower of 32 blocks, built from block 1 upward
     ====================================================================== */
  const SLAB = 0.235;
  const arch = {
    key: 'arch',
    label: { en: 'Architecture', zh: '架构' },
    caption: { en: 'Each token passes 32 blocks: three linear-attention blocks, then one global block, eight times over.', zh: '每个 token 依次经过 32 个块：三个线性注意力块接一个全局注意力块，重复八次。' },
    duration: 9.5,
    camera: t => ({ yaw: -0.58 + 0.06 * clamp(t / 9.5), pitch: 0.28, span: 19.5, target: [-0.9, 3.7, -0.4] }),
    build(api, from) {
      const A = api.A, objs = [], X = ARCH.x, Z = ARCH.z, W = ARCH.w, D = ARCH.d;
      const cont = cameFrom(from, 'tokens', 8.7), m = api.arrive;
      const yOf = j => 0.32 + j * SLAB;
      const packetY = t => lerp(0.05, yOf(31) + 0.3, io(clamp((t - 5.0) / 3.2)));
      const packetOn = t => t > 4.8 && t < 8.5;
      for (let j = 0; j < 32; j++) {
        const appear = A(1.1 + j * 0.085, 0.35);
        objs.push({
          type: 'box', x: X, z: Z, w: W, d: D, h: 0.12,
          y: t => yOf(j) + (1 - appear(t)) * 0.4,
          style: j % 4 === 3 ? 'glass' : 'graphite',
          shadow: j === 0,
          alpha: appear,
          carry: j < 4 ? 'base' : null,
          glow: t => (packetOn(t) ? Math.max(0, 1 - Math.abs(packetY(t) - yOf(j) - 0.06) / 0.5) : 0)
        });
      }
      // the token packet rising through the stack
      objs.push({
        type: 'quad', top: true, layer: 1,
        tl: t => [X - 1.25, packetY(t), Z + 0.85], u: [2.5, 0, 0], dn: [0, 0, -1.7],
        fill: 'rgba(26,115,232,0.22)', stroke: 'rgba(26,115,232,0.95)', lineWidth: 1.4,
        alpha: t => (packetOn(t) ? Math.min(1, (t - 4.8) * 3, (8.5 - t) * 3) : 0)
      });
      // incoming stream on the floor
      const ST = k => [-8.4 + k * 0.36, 0.015, Z - 0.13];
      for (let k = 0; k < 18; k++) {
        objs.push({
          type: 'quad', tl: ST(k), u: [0.28, 0, 0], dn: [0, 0, 0.28],
          fill: 'rgba(218,220,224,0.9)', stroke: 'rgba(95,99,104,0.35)',
          paint: (ctx, w, h, pxs, t) => {
            const f = clamp(1 - Math.abs((t - 4.0) / 0.9 * 18 - k) / 3);
            if (f > 0) { ctx.fillStyle = `rgba(26,115,232,${0.8 * f})`; ctx.fillRect(0, 0, w, h); }
          },
          alpha: cont ? t => clamp((m(t) - 0.55) / 0.4) : A(0.4 + k * 0.03, 0.4)
        });
      }
      // Handoff from chapter 1: its 48 tokens shrink, lie down and settle onto these 18 tiles, then give way to them.
      if (cont) {
        for (let i = 0; i < TK.n; i++) {
          const a = tkSlot(i), b = ST(Math.min(17, Math.floor(i * 18 / TK.n))), look = tkLook(api, i);
          objs.push({
            type: 'quad',
            tl: t => lerp3(a, b, m(t)), u: t => [lerp(TK.s, 0.28, m(t)), 0, 0], dn: t => [0, lerp(-TK.s, 0, m(t)), lerp(0, 0.28, m(t))],
            img: look.img, src: look.src, fill: look.text ? 'rgba(168,199,250,0.7)' : null,
            paint: (ctx, w, h, pxs, t) => {
              const edge = 1 - clamp(m(t) * 3);
              if (edge > 0) { ctx.strokeStyle = `rgba(255,255,255,${0.95 * edge})`; ctx.lineWidth = 1.2 / pxs; ctx.strokeRect(0, 0, w, h); }
            },
            alpha: t => 1 - clamp((m(t) - 0.7) / 0.3)
          });
        }
        objs.takes = ['stream'];
      }
      objs.push({ type: 'line', pts: [[-1.9, 0.02, Z], [X - W / 2 - 0.1, 0.02, Z]], color: 'rgba(95,99,104,0.55)', dash: [4, 4], alpha: A(0.9, 0.5) });
      // callouts
      objs.push({ type: 'label', p: [X - W / 2, yOf(1) + 0.06, Z + D / 2], text: { en: 'KDA · linear attention, O(N)', zh: 'KDA · 线性注意力，O(N)' }, sub: { en: 'a short convolution runs before it', zh: '之前先做一次短卷积' }, dx: -44, dy: 4, align: 'right', leader: true, color: '#3c4043', weight: 600, alpha: A(2.4, 0.5) });
      objs.push({ type: 'label', p: [X + W / 2, yOf(3) + 0.06, Z - D / 2], text: { en: 'MLA · global attention', zh: 'MLA · 全局注意力' }, sub: { en: 'every fourth block', zh: '每四个块一个' }, dx: 40, dy: 2, leader: true, leaderColor: 'rgba(26,115,232,0.7)', color: '#1a73e8', weight: 600, alpha: A(2.8, 0.5) });
      const bx = X + W / 2 + 0.45, bz = Z + D / 2;
      objs.push({ type: 'line', top: true, pts: [[bx - 0.2, yOf(0), bz], [bx, yOf(0), bz], [bx, yOf(31) + 0.12, bz], [bx - 0.2, yOf(31) + 0.12, bz]], color: 'rgba(95,99,104,0.6)', width: 1, progress: A(3.9, 0.8), alpha: 1 });
      objs.push({ type: 'label', p: [bx, yOf(16), bz], text: { en: '32 blocks', zh: '32 个块' }, sub: { en: '3 : 1, eight times', zh: '3 : 1，重复八次' }, dx: 12, weight: 700, color: '#202124', alpha: A(4.3, 0.5) });
      objs.push({ type: 'label', p: [X, yOf(31) + 0.5, Z], text: { en: 'velocity out', zh: '输出' }, dy: -8, align: 'center', alpha: A(7.6, 0.5) });
      return objs;
    }
  };

  /* ======================================================================
     03 — proxy: tune once on a 4-block, 22M model
     ====================================================================== */
  const proxy = {
    key: 'proxy',
    label: { en: 'Proxy', zh: '代理模型' },
    caption: { en: 'Tune once, on a 22M-parameter proxy: its best learning rate is about 10⁻³.', zh: '只在 2200 万参数的代理模型上调一次参：最优学习率约为 10⁻³。' },
    duration: 9,
    camera: t => ({ yaw: -0.32 + 0.04 * clamp(t / 9), pitch: 0.17, span: 17.5, target: [-0.4, 2.4, 0] }),
    build(api, from) {
      const A = api.A, objs = [], PX = -6.7;
      const cont = cameFrom(from, 'arch', 2.0), m = api.arrive;
      for (let j = 0; j < 4; j++) {
        const appear = A(0.9 + j * 0.16, 0.35), style = j === 3 ? 'glass' : 'graphite';
        // Handoff from chapter 2: the tower's first four blocks slide over and shrink into the proxy.
        if (cont) objs.push({ type: 'box', x: t => lerp(ARCH.x, PX, m(t)), z: t => lerp(ARCH.z, 0.2, m(t)), w: t => lerp(ARCH.w, 1.7, m(t)), d: t => lerp(ARCH.d, 1.3, m(t)), h: 0.12, y: 0.32 + j * SLAB, style, shadow: j === 0 });
        else objs.push({ type: 'box', x: PX, z: 0.2, w: 1.7, d: 1.3, h: 0.12, y: t => 0.32 + j * SLAB + (1 - appear(t)) * 0.3, style, shadow: j === 0, alpha: appear });
      }
      if (cont) objs.takes = ['base'];
      objs.push({ type: 'label', p: [PX, 0.32 + 4 * SLAB, 0.85], text: { en: 'proxy', zh: '代理模型' }, sub: { en: '22M active · 4 blocks', zh: '激活 2200 万 · 4 个块' }, dy: -26, align: 'center', weight: 600, color: '#202124', alpha: A(1.6, 0.5) });
      const BL = SWEEP.tl[0], BW = SWEEP.w, BT = SWEEP.tl[1], BH = SWEEP.h;
      const curveP = A(2.4, 1.8, 0, 1, 'smooth');
      objs.push({
        type: 'quad', tl: SWEEP.tl, u: [BW, 0, 0], dn: [0, -BH, 0], fill: PANEL, stroke: PANEL_EDGE,
        alpha: A(1.3, 0.6), carry: 'sweep',
        paint: (ctx, w, h, pxs, t) => {
          const L0 = w * 0.08, R0 = w * 0.95, T0 = h * 0.12, B0 = h * 0.8;
          const X = u => L0 + u * (R0 - L0), Y = u => B0 - (B0 - T0) * bowl(u);
          pline(ctx, pxs, [[L0, B0 + h * 0.06], [R0, B0 + h * 0.06]], { color: 'rgba(95,99,104,0.45)', width: 1 });
          [[1e-4, '10⁻⁴'], [1e-3, '10⁻³']].forEach(([v, s]) => { const u = (Math.log10(v) - LR.lo) / (LR.hi - LR.lo); ptext(ctx, pxs, s, X(u), B0 + h * 0.06 + 16 / pxs, { align: 'center', color: v === 1e-3 ? '#1a73e8' : '#80868b', weight: v === 1e-3 ? 600 : 500 }); });
          ptext(ctx, pxs, api.t('learning rate', '学习率'), R0, B0 + h * 0.06 + 16 / pxs, { align: 'right', color: '#80868b' });
          ptext(ctx, pxs, api.t('loss', '损失'), L0, T0 - 8 / pxs, { color: '#80868b' });
          const p = curveP(t), n = 120, pts = [];
          for (let q = 0; q <= n * p; q++) { const u = q / n; pts.push([X(u), Y(u)]); }
          pline(ctx, pxs, pts, { color: INK, width: 1.6 });
          for (let q = 0; q <= 8; q++) { const u = q / 8; if (t > 2.6 + q * 0.2) pdot(ctx, pxs, X(u), Y(u), 3.2, '#3c4043'); }
          if (t > 4.6) {
            const k = clamp((t - 4.6) / 0.5), xs = X(U_STAR);
            pline(ctx, pxs, [[xs, Y(U_STAR) + 6 / pxs], [xs, B0 + h * 0.06]], { color: `rgba(26,115,232,${0.7 * k})`, width: 1.2, dash: [3, 3] });
            pdot(ctx, pxs, xs, Y(U_STAR), 9 * k, 'rgba(26,115,232,0.18)');
            pdot(ctx, pxs, xs, Y(U_STAR), 5, ACC);
            ptext(ctx, pxs, api.t('best ≈ 10⁻³', '最优 ≈ 10⁻³'), xs - 12 / pxs, Y(U_STAR) - 10 / pxs, { align: 'right', color: `rgba(26,115,232,${k})`, weight: 700, size: 12.5 });
          }
        }
      });
      objs.push({ type: 'line', pts: [[PX + 1.1, 0.02, 0.2], [BL - 0.2, 0.02, 0.2]], color: 'rgba(95,99,104,0.6)', dash: [4, 4], width: 1.1, progress: A(1.9, 0.6) });
      objs.push({ type: 'label', p: [(PX + BL) / 2 + 0.5, 0.02, 0.2], text: { en: 'sweep', zh: '扫描学习率' }, dy: 18, align: 'center', alpha: A(2.2, 0.5) });
      return objs;
    }
  };

  /* ======================================================================
     04 — the ladder: ten sizes, one optimum, a beam through all of them
     ====================================================================== */
  const PW = 6.2, PH = 1.55;
  const panelTL = j => [-3.1, 1.95 + j * 0.66, 1.2 - j * 1.45];
  const minOf = j => { const tl = panelTL(j); return [tl[0] + PW * (0.06 + 0.88 * U_STAR), tl[1] - PH * 0.8, tl[2]]; };
  const ladder = {
    key: 'ladder',
    label: { en: 'Ladder', zh: '阶梯' },
    caption: { en: 'Climb the ladder: with HeteroP, that learning rate stays best from 22M to 4B parameters.', zh: '沿阶梯向上：有了 HeteroP，从 2200 万到 40 亿参数，这个学习率始终最优。' },
    duration: 10,
    camera: t => ({ yaw: -0.88 + 0.08 * clamp(t / 10), pitch: 0.24, span: 21.5, target: [0.8, 4.6, -5.6] }),
    build(api, from) {
      const A = api.A, objs = [], STEP = 0.45, T0 = 1.0;
      const cont = cameFrom(from, 'proxy', 5.2), m = api.arrive;
      RUNGS.forEach((N, j) => {
        const appear = A(T0 + j * STEP, 0.5);
        const tl0 = panelTL(j);
        // Handoff from chapter 3: its sweep plot shrinks into the first rung. k runs 0 → 1 on the way.
        const carried = cont && j === 0, k = carried ? m : () => 1;
        objs.push({
          type: 'quad',
          tl: carried ? t => lerp3(SWEEP.tl, tl0, m(t)) : t => [tl0[0], tl0[1] - (1 - appear(t)) * 0.4, tl0[2]],
          u: carried ? t => [lerp(SWEEP.w, PW, m(t)), 0, 0] : [PW, 0, 0],
          dn: carried ? t => [0, -lerp(SWEEP.h, PH, m(t)), 0] : [0, -PH, 0],
          fill: 'rgba(255,255,255,0.8)', stroke: PANEL_EDGE, alpha: carried ? 1 : appear, carry: 'rungs',
          paint: (ctx, w, h, pxs, t) => {
            const q0 = k(t);
            const X = u => w * (lerp(0.08, 0.06, q0) + lerp(0.87, 0.88, q0) * u), Y = u => h * (0.8 - lerp(0.68, 0.62, q0) * bowl(u)), pts = [];
            for (let q = 0; q <= 60; q++) pts.push([X(q / 60), Y(q / 60)]);
            if (q0 < 1) {
              // what the big plot still carries: its axis, ticks, sample points and callout, fading as it shrinks
              const ga = ctx.globalAlpha, a = 1 - clamp(q0 * 1.8), by = h * 0.86;
              if (a > 0) {
                ctx.globalAlpha = ga * a;
                pline(ctx, pxs, [[w * 0.08, by], [w * 0.95, by]], { color: 'rgba(95,99,104,0.45)', width: 1 });
                [[1e-4, '10⁻⁴'], [1e-3, '10⁻³']].forEach(([v, lab]) => { const u = (Math.log10(v) - LR.lo) / (LR.hi - LR.lo); ptext(ctx, pxs, lab, X(u), by + 16 / pxs, { align: 'center', color: v === 1e-3 ? '#1a73e8' : '#80868b', weight: v === 1e-3 ? 600 : 500 }); });
                ptext(ctx, pxs, api.t('learning rate', '学习率'), w * 0.95, by + 16 / pxs, { align: 'right', color: '#80868b' });
                ptext(ctx, pxs, api.t('loss', '损失'), w * 0.08, h * 0.12 - 8 / pxs, { color: '#80868b' });
                for (let q = 0; q <= 8; q++) pdot(ctx, pxs, X(q / 8), Y(q / 8), 3.2, '#3c4043');
                pline(ctx, pxs, [[X(U_STAR), Y(U_STAR) + 6 / pxs], [X(U_STAR), by]], { color: 'rgba(26,115,232,0.7)', width: 1.2, dash: [3, 3] });
                ptext(ctx, pxs, api.t('best ≈ 10⁻³', '最优 ≈ 10⁻³'), X(U_STAR) - 12 / pxs, Y(U_STAR) - 10 / pxs, { align: 'right', color: '#1a73e8', weight: 700, size: 12.5 });
                ctx.globalAlpha = ga;
              }
            }
            pline(ctx, pxs, pts, { color: j === 0 ? INK : 'rgba(60,64,67,0.7)', width: lerp(1.6, 1.3, q0) });
            const on = carried || t > T0 + j * STEP + 0.3;
            pdot(ctx, pxs, X(U_STAR), Y(U_STAR), on ? lerp(5, 4.2, q0) : 3, on ? ACC : '#9aa0a6');
            if (j === 0 && q0 > 0.5) {
              const ga = ctx.globalAlpha; ctx.globalAlpha = ga * clamp((q0 - 0.5) * 2);
              ptext(ctx, pxs, api.t('learning rate →', '学习率 →'), w * 0.94, h * 0.95, { align: 'right', color: '#80868b', size: 10.5 });
              ctx.globalAlpha = ga;
            }
          }
        });
        objs.push({ type: 'label', p: [tl0[0], tl0[1] - PH * 0.42, tl0[2]], text: fmtN(N), dx: -8, dy: 4, align: 'right', color: j === 0 ? '#202124' : '#5f6368', weight: j === 0 ? 700 : 500, alpha: carried ? t => clamp((m(t) - 0.6) / 0.4) : appear });
      });
      if (cont) objs.takes = ['sweep'];
      const m0 = minOf(0), m9 = minOf(RUNGS.length - 1);
      objs.push({ type: 'line', top: true, layer: 2, pts: [m0, m9], color: ACC, width: 2.2, glow: true, progress: A(T0 + 0.3, (RUNGS.length - 1) * STEP + 0.2, 0, 1, 'smooth') });
      objs.push({ type: 'line', top: true, layer: 1, pts: [[m0[0], 0.02, m0[2]], m0], color: 'rgba(26,115,232,0.45)', width: 1, dash: [3, 3], alpha: A(T0, 0.4) });
      objs.push({ type: 'label', p: [m0[0], 0.02, m0[2]], text: '10⁻³', dy: 16, align: 'center', color: '#1a73e8', weight: 700, alpha: A(T0 + 0.2, 0.4) });
      objs.push({ type: 'label', p: m9, text: { en: 'same best rate at every size', zh: '每个尺寸的最优学习率都一样' }, dx: 14, dy: -12, color: '#1a73e8', weight: 700, size: 13, alpha: A(T0 + RUNGS.length * STEP + 0.4, 0.6) });
      objs.push({ type: 'label', p: panelTL(RUNGS.length - 1), text: { en: 'activated parameters', zh: '激活参数' }, minor: true, dx: -8, dy: -12, align: 'right', color: '#80868b', size: 11, alpha: A(T0 + RUNGS.length * STEP, 0.5) });
      return objs;
    }
  };

  /* ======================================================================
     05 — curves: a 3D ridge of training curves, then seen head-on
     ====================================================================== */
  const cLo = 16.8, cHi = 21.5, lLo = 0.134, lHi = 0.205;
  const nLoL = Math.log10(RUNGS[0]), nHiL = Math.log10(RUNGS[RUNGS.length - 1]);
  const SX = c => -7 + (c - cLo) / (cHi - cLo) * 14;                      // log10 compute → x
  const SY = l => 0.3 + (l - lLo) / (lHi - lLo) * 3.4;                    // loss → height
  const SZ = lg => 2.4 - (lg - nLoL) / (nHiL - nLoL) * 7.4;               // log10 N → depth (small in front)
  const onSurface = (lgN, c) => [SX(c), SY(loss(10 ** lgN, 10 ** c)), SZ(lgN)];
  const LIGHT3 = (() => { const l = [-0.4, 1, 0.5], n = Math.hypot(...l); return l.map(v => v / n); })();
  // the valley of the surface: the best model size at each compute budget (chapter 6 picks this line up)
  const valleyPts = () => {
    const pts = [];
    for (let q = 0; q <= 90; q++) {
      const c = cLo + 0.08 + (q / 90) * (Math.log10(2.2e21) - cLo - 0.08);
      pts.push(onSurface(clamp(Math.log10(nOpt(10 ** c)), nLoL, nHiL), c));
    }
    return pts;
  };
  const curves = {
    key: 'curves',
    label: { en: 'Curves', zh: '曲线' },
    caption: { en: 'Every rung’s training run lies on one loss surface. Its valley, seen side-on, is the compute-optimal frontier.', zh: '每一级的训练曲线都落在同一个损失曲面上；曲面的谷底，从侧面看就是算力最优前沿。' },
    duration: 12,
    camera: t => {
      const w = io(clamp((t - 7.0) / 2.4));
      const drift = 0.1 * clamp(t / 7);
      return { yaw: lerp(-0.72 + drift, 0, w), pitch: lerp(0.6, 0.02, w), span: lerp(19, 16.8, w), spanNarrow: lerp(1.12, 1.0, w), target: [lerp(-0.2, 0, w), lerp(1.0, 2.0, w), -1.3] };
    },
    build(api, from) {
      const A = api.A, objs = [];
      const cont = cameFrom(from, 'ladder', 5.6), m = api.arrive;
      const runT0 = cont ? 1.6 : 1.1;                                     // after a handoff the runs wait for the planes to land
      const side = t => io(clamp((t - 7.0) / 2.4));                       // 0 in 3D, 1 seen side-on
      const ROWS = 16, COLS = 22, grid = [];
      for (let r = 0; r <= ROWS; r++) {
        const lgN = lerp(nLoL, nHiL, r / ROWS), [lo, hi] = runRange(10 ** lgN);
        const a = Math.max(lo, cLo), b = Math.min(hi, cHi), row = [];
        for (let q = 0; q <= COLS; q++) row.push(onSurface(lgN, a + (q / COLS) * (b - a)));
        grid.push(row);
      }
      // the surface: shaded cells, faint mesh lines that thin out side-on
      const meshIn = A(3.1, 1.3);
      for (let r = 0; r < ROWS; r++) for (let q = 0; q < COLS; q++) {
        const p00 = grid[r][q], p01 = grid[r][q + 1], p11 = grid[r + 1][q + 1], p10 = grid[r + 1][q];
        const d1 = [p11[0] - p00[0], p11[1] - p00[1], p11[2] - p00[2]], d2 = [p10[0] - p01[0], p10[1] - p01[1], p10[2] - p01[2]];
        let n = [d1[1] * d2[2] - d1[2] * d2[1], d1[2] * d2[0] - d1[0] * d2[2], d1[0] * d2[1] - d1[1] * d2[0]];
        const nl = Math.hypot(...n) || 1; n = n.map(v => v / nl); if (n[1] < 0) n = n.map(v => -v);
        const shade = clamp(0.5 + 0.5 * (n[0] * LIGHT3[0] + n[1] * LIGHT3[1] + n[2] * LIGHT3[2]));
        const low = clamp(1 - (p00[1] - 0.3) / 2.4);                      // lower loss → a hint of blue
        const col = [lerp(212, 250, shade) - 14 * low, lerp(217, 251, shade) - 6 * low, lerp(224, 253, shade) + 2 * low];
        objs.push({
          type: 'poly', pts: [p00, p01, p11, p10],
          fill: `rgba(${col[0] | 0},${col[1] | 0},${col[2] | 0},0.94)`,
          stroke: t => `rgba(95,99,104,${0.2 * (1 - 0.75 * side(t))})`, width: 0.6,
          alpha: meshIn
        });
      }
      // the ten training runs, drawn one by one along compute
      RUNGS.forEach((N, j) => {
        const lgN = Math.log10(N), [lo, hi] = runRange(N), a = Math.max(lo, cLo), b = Math.min(hi, cHi), pts = [];
        for (let q = 0; q <= 48; q++) pts.push(onSurface(lgN, a + (q / 48) * (b - a)));
        const g = Math.round(lerp(150, 50, j / (RUNGS.length - 1)));
        objs.push({ type: 'line', top: true, layer: 1, pts, color: `rgb(${g},${g + 3},${g + 7})`, width: 1.5, progress: A(runT0 + j * 0.2, 1.1, 0, 1, 'smooth') });
      });
      // the valley: best model size at each compute budget
      const valley = valleyPts();
      const vP = A(4.8, 1.8, 0, 1, 'smooth');
      objs.push({ type: 'line', top: true, layer: 3, pts: valley, color: ACC, width: 2.8, glow: true, progress: vP, carry: 'frontier' });
      objs.push({
        type: 'dot', top: true, layer: 4, r: 4.5, halo: true,
        p: t => { const m = (valley.length - 1) * vP(t), k = Math.min(valley.length - 2, Math.floor(m)), f = m - k; return [lerp(valley[k][0], valley[k + 1][0], f), lerp(valley[k][1], valley[k + 1][1], f), lerp(valley[k][2], valley[k + 1][2], f)]; },
        alpha: t => clamp((t - 4.8) * 4) * (1 - clamp((t - 6.8) * 2))
      });
      // axes on the floor: compute along the front, model size along the right, loss up the left
      const fz = 2.9, axIn = A(0.9, 0.6), fade3d = t => axIn(t) * (1 - side(t));
      objs.push({ type: 'line', pts: [[SX(cLo) - 1.1, 0.02, fz], [SX(cHi), 0.02, fz]], color: 'rgba(95,99,104,0.55)', alpha: axIn });
      for (let e = 17; e <= 21; e++) {
        objs.push({ type: 'line', pts: [[SX(e), 0.02, fz], [SX(e), 0.02, fz + 0.18]], color: 'rgba(95,99,104,0.55)', alpha: axIn });
        if (e < 21) objs.push({ type: 'label', p: [SX(e), 0.02, fz], text: pow10(e), dy: 18, align: 'center', size: 10.5, color: '#80868b', alpha: axIn });
      }
      objs.push({ type: 'label', p: [SX(cHi), 0.02, fz], text: { en: 'training compute (FLOPs)', zh: '训练算力（FLOPs）' }, dy: api.narrow ? 32 : 18, align: 'right', size: 11, color: '#80868b', alpha: axIn });
      const rx = 7.5;
      objs.push({ type: 'line', pts: [[rx, 0.02, SZ(nLoL)], [rx, 0.02, SZ(nHiL)]], color: 'rgba(95,99,104,0.5)', alpha: fade3d });
      [[22e6, '22M'], [200e6, '200M'], [1e9, '1B'], [4.02e9, '4B']].forEach(([N, s]) => objs.push({ type: 'label', p: [rx, 0.02, SZ(Math.log10(N))], text: s, dx: 8, dy: 4, size: 10.5, color: '#80868b', alpha: fade3d }));
      objs.push({ type: 'label', p: [rx, 0.02, SZ(nHiL)], text: { en: 'model size', zh: '模型规模' }, dx: 8, dy: -24, size: 11, color: '#80868b', minor: true, alpha: fade3d });
      objs.push({ type: 'line', pts: [[SX(cLo) - 1.1, 0.02, fz], [SX(cLo) - 1.1, 4.0, fz]], color: 'rgba(95,99,104,0.55)', alpha: axIn });
      objs.push({ type: 'label', p: [SX(cLo) - 1.1, 4.0, fz], text: { en: 'loss', zh: '损失' }, dy: -8, dx: api.narrow ? 4 : 0, align: api.narrow ? 'left' : 'center', size: 11, color: '#80868b', alpha: axIn });
      // what the blue line is, in 3D and then side-on
      const vm = valley[Math.floor(valley.length * 0.32)];
      objs.push({ type: 'label', p: vm, text: { en: 'the valley', zh: '谷底' }, sub: { en: 'best model size for each budget', zh: '每个预算下的最优模型规模' }, dx: 46, dy: 52, leader: true, leaderColor: 'rgba(26,115,232,0.7)', color: '#1a73e8', weight: 700, size: 13, alpha: t => A(6.3, 0.5)(t) * (1 - clamp((t - 7.0) * 2)) });
      const vf = valley[Math.floor(valley.length * (api.narrow ? 0.8 : 0.45))];
      objs.push({ type: 'label', p: vf, text: { en: 'compute-optimal frontier', zh: '算力最优前沿' }, sub: { en: 'the lower envelope of every run', zh: '所有训练曲线的下包络' }, dx: api.narrow ? 6 : -8, dy: api.narrow ? -58 : 30, align: 'right', leader: api.narrow, leaderColor: 'rgba(26,115,232,0.7)', color: '#1a73e8', weight: 700, size: 13, alpha: A(9.6, 0.6) });
      objs.push({ type: 'label', p: [SX(cHi), 0.02, fz], dy: 34, text: { en: 'surface: the fitted loss L(N, D), Eq. 30', zh: '曲面：论文拟合的损失 L(N, D)（式 30）' }, align: 'right', size: 10, color: '#bdc1c6', minor: true, alpha: A(3.6, 0.6) });
      // Handoff from chapter 4: each rung's plot comes down and stretches into the upright plane (one model
      // size, all budgets) that its training run is about to be drawn in, then thins away.
      if (cont) {
        RUNGS.forEach((N, j) => {
          const lgN = Math.log10(N), [lo, hi] = runRange(N), a = Math.max(lo, cLo), b = Math.min(hi, cHi);
          const p0 = panelTL(j), top = Math.min(SY(lHi) + 0.1, SY(loss(N, 10 ** a)) + 0.3), p1 = [SX(a), top, SZ(lgN)], w1 = SX(b) - SX(a), h1 = top - 0.02;
          objs.push({
            type: 'quad', tl: t => lerp3(p0, p1, m(t)), u: t => [lerp(PW, w1, m(t)), 0, 0], dn: t => [0, -lerp(PH, h1, m(t)), 0],
            // the card empties on the way and lands as an outline: ten solid sheets in a row would wall the scene off
            fill: t => `rgba(255,255,255,${(0.8 * (1 - 0.92 * m(t))).toFixed(3)})`, stroke: t => `rgba(60,64,67,${(0.28 + 0.14 * m(t)).toFixed(3)})`,
            alpha: t => 1 - clamp((t - 2.2) / 0.9),
            paint: (ctx, w, h, pxs, t) => {
              const a1 = 1 - clamp(m(t) * 1.7);
              if (a1 <= 0) return;
              const ga = ctx.globalAlpha, X = u => w * (0.06 + 0.88 * u), Y = u => h * (0.8 - 0.62 * bowl(u)), pts = [];
              for (let q = 0; q <= 60; q++) pts.push([X(q / 60), Y(q / 60)]);
              ctx.globalAlpha = ga * a1;
              pline(ctx, pxs, pts, { color: j === 0 ? INK : 'rgba(60,64,67,0.7)', width: 1.3 });
              pdot(ctx, pxs, X(U_STAR), Y(U_STAR), 4.2, ACC);
              ctx.globalAlpha = ga;
            }
          });
        });
        objs.takes = ['rungs'];
      }
      return objs;
    }
  };

  /* ======================================================================
     06 — the law: the frontier is a straight line; the final model pinned
     ====================================================================== */
  const lawC = { lo: 17, hi: 22.4 }, lawN = { lo: 7.2, hi: 10.05 };
  const LAWB = { BL: -7.2, BT: 6.2, BW: 14.4, BH: 5.8 };                  // the board
  const lawFx = c => 0.1 + 0.85 * (c - lawC.lo) / (lawC.hi - lawC.lo);    // log10 compute → across the board, 0..1
  const lawFy = lg => 0.9 - 0.8 * (lg - lawN.lo) / (lawN.hi - lawN.lo);   // log10 N → down the board, 0..1
  // the final model's block, pinned out of the board, as it stands at the end of the chapter
  const FIN = { x: LAWB.BL + LAWB.BW * lawFx(Math.log10(cFor(FINAL))), y: LAWB.BT - LAWB.BH * lawFy(Math.log10(FINAL)) - 0.26, z: 0.7, w: 0.52, h: 0.52, d: 1.4 };
  const law = {
    key: 'law',
    label: { en: 'Law', zh: '定律' },
    caption: { en: 'The frontier is a power law, and it picks the final model: 2.2B active, 11B in total.', zh: '前沿是一条幂律，它选出了最终模型：激活 22 亿参数，总计 110 亿。' },
    duration: 9.5,
    camera: t => ({ yaw: -0.38 + 0.06 * clamp(t / 9.5), pitch: 0.13, span: 17.5, target: [0, 3.2, 0.6] }),
    build(api, from) {
      const A = api.A, objs = [];
      const { BL, BT, BW, BH } = LAWB, fx = lawFx, fy = lawFy;
      const cont = cameFrom(from, 'curves', 6.7), m = api.arrive;
      // envelope winners: one point per model
      const wins = RUNGS.map(() => []);
      for (let q = 0; q < 400; q++) { const c = 16.85 + (q / 399) * (21.45 - 16.85), [, bj] = envelopeAt(c); if (bj >= 0) wins[bj].push(c); }
      const pts = wins.map((cs, j) => (cs.length ? [cs[Math.floor(cs.length / 2)], Math.log10(RUNGS[j])] : null)).filter(Boolean);
      const lineP = cont ? t => (t >= api.TRANS - 0.02 ? 1 : 0) : A(2.0, 1.8, 0, 1, 'smooth');   // after a handoff the line arrives whole
      objs.push({
        type: 'quad', tl: [BL, BT, 0], u: [BW, 0, 0], dn: [0, -BH, 0], fill: PANEL, stroke: PANEL_EDGE, alpha: A(0.9, 0.6),
        paint: (ctx, w, h, pxs, t) => {
          const X = c => w * fx(c), Y = lg => h * fy(lg);
          for (let e = 18; e <= 22; e += 2) { pline(ctx, pxs, [[X(e), h * 0.1], [X(e), h * 0.9]], { color: 'rgba(95,99,104,0.12)', width: 1 }); ptext(ctx, pxs, pow10(e), X(e), h * 0.9 + 16 / pxs, { align: 'center', color: '#80868b' }); }
          [[8, '100M'], [9, '1B'], [10, '10B']].forEach(([lg, s]) => { pline(ctx, pxs, [[w * 0.1, Y(lg)], [w * 0.95, Y(lg)]], { color: 'rgba(95,99,104,0.12)', width: 1 }); ptext(ctx, pxs, s, w * 0.1 - 8 / pxs, Y(lg) + 4 / pxs, { align: 'right', color: '#80868b' }); });
          ptext(ctx, pxs, api.t('best model size', '最优模型规模'), w * 0.1, h * 0.1 - 8 / pxs, { color: '#80868b' });
          ptext(ctx, pxs, api.t('training compute (FLOPs)', '训练算力（FLOPs）'), w * 0.95, h * 0.9 + 32 / pxs, { align: 'right', color: '#80868b' });
          const cFit = Math.log10(2.2e21), p = lineP(t), L = [];
          for (let q = 0; q <= 100 * p; q++) { const c = lawC.lo + (q / 100) * (cFit - lawC.lo); L.push([X(c), Y(Math.log10(nOpt(10 ** c)))]); }
          pline(ctx, pxs, L, { color: ACC, width: 2.2 });
          if (t > 3.9) { const E = []; for (let q = 0; q <= 20; q++) { const c = cFit + (q / 20) * (lawC.hi - 0.05 - cFit); E.push([X(c), Y(Math.log10(nOpt(10 ** c)))]); } pline(ctx, pxs, E, { color: `rgba(26,115,232,${0.6 * clamp((t - 3.9) * 2)})`, width: 1.6, dash: [4, 4] }); }
          pts.forEach(([c, lg], q) => { if (t > 1.6 + q * 0.16) pdot(ctx, pxs, X(c), Y(lg), 3.6, '#3c4043'); });
          if (t > 3.3) {
            const a = clamp((t - 3.3) * 2), ex = X(18.1), ey = Y(Math.log10(nOpt(10 ** 18.1))) - 30 / pxs;
            ctx.globalAlpha *= a;
            ptext(ctx, pxs, 'N', ex, ey, { color: ACC, weight: 700, size: 17 });
            ctx.font = `700 ${17 / pxs}px "Hanken Grotesk", sans-serif`;
            const w1 = ctx.measureText('N').width;
            ptext(ctx, pxs, 'opt', ex + w1 + 1 / pxs, ey + 4 / pxs, { color: ACC, weight: 700, size: 11 });
            ctx.font = `700 ${11 / pxs}px "Hanken Grotesk", sans-serif`;
            const w2 = ctx.measureText('opt').width;
            ptext(ctx, pxs, '∝ C', ex + w1 + w2 + 6 / pxs, ey, { color: ACC, weight: 700, size: 17 });
            ctx.font = `700 ${17 / pxs}px "Hanken Grotesk", sans-serif`;
            const w3 = ctx.measureText('∝ C').width;
            ptext(ctx, pxs, '0.52', ex + w1 + w2 + w3 + 7 / pxs, ey - 8 / pxs, { color: ACC, weight: 700, size: 11 });
          }
        }
      });
      // the final model, pinned out of the board
      const PXw = FIN.x, PYw = FIN.y + 0.26;
      const dGrow = A(4.6, 0.7, 0.02, 1.4, 'out');
      objs.push({ type: 'dot', top: true, layer: 1, p: [PXw, PYw, 0.01], r: 5, ring: 12, halo: true, alpha: A(4.4, 0.4) });
      objs.push({ type: 'box', top: true, layer: 2, x: PXw, y: PYw - 0.26, z: t => dGrow(t) / 2, w: 0.52, h: 0.52, d: dGrow, style: 'accent', shadow: false, alpha: A(4.5, 0.3), carry: 'final' });
      objs.push({ type: 'label', p: [PXw - 0.2, PYw + 0.2, 1.4], text: { en: 'final model', zh: '最终模型' }, sub: { en: '2.2B active · 11B total', zh: '激活 22 亿 · 总计 110 亿' }, dx: -46, dy: -26, align: 'right', leader: true, leaderColor: 'rgba(26,115,232,0.7)', color: '#1a73e8', weight: 700, size: 13, alpha: A(5.2, 0.5) });
      // Handoff from chapter 5: the valley line leaves the surface and re-plots itself, budget by budget,
      // as best model size against compute. It lands exactly on the board's own line and gives way to it.
      if (cont) {
        const cFit = Math.log10(2.2e21), valley = valleyPts();
        const land = valley.map((p, q) => { const c = lawC.lo + (q / (valley.length - 1)) * (cFit - lawC.lo); return [BL + BW * fx(c), BT - BH * fy(Math.log10(nOpt(10 ** c))), 0.02]; });
        objs.push({ type: 'line', top: true, layer: 3, pts: t => valley.map((p, q) => lerp3(p, land[q], m(t))), color: ACC, width: t => lerp(2.8, 2.2, m(t)), glow: true, alpha: t => 1 - clamp((t - api.TRANS) / 0.3) });
        objs.takes = ['frontier'];
      }
      return objs;
    }
  };

  /* ======================================================================
     07 — efficiency: compute to reach the same loss, as columns
     ====================================================================== */
  const eff = {
    key: 'eff',
    label: { en: 'Efficiency', zh: '效率' },
    caption: { en: 'Same loss, 7.3× less compute than a matched full-attention model.', zh: '达到同样的损失，比对齐的全注意力模型少用 7.3 倍算力。' },
    duration: 9,
    camera: t => ({ yaw: -0.44 + 0.07 * clamp(t / 9), pitch: 0.3, span: 18.5, target: [0.4, 2.5, 0] }),
    build(api, from) {
      const A = api.A, objs = [];
      const cont = cameFrom(from, 'law', 5.4), m = api.arrive;
      const cols = [
        [{ en: 'Wan 2.1', zh: 'Wan 2.1' }, { en: 'full attention', zh: '全注意力' }, 4.29, 'graphite'],
        [{ en: 'Z-Image', zh: 'Z-Image' }, null, 3.75, 'graphite'],
        [{ en: 'Chimera', zh: 'Chimera' }, { en: 'dense', zh: '稠密' }, 2.55, 'glass'],
        [{ en: '+ experts', zh: '+ 稀疏专家' }, null, 1.76, 'glass'],
        [{ en: '+ iHC', zh: '+ 超连接' }, null, 1.50, 'glass'],
        [{ en: '+ HeteroP', zh: '+ HeteroP' }, { en: 'complete', zh: '完整系统' }, 0.627, 'accent']
      ];
      const S = 1.3, X = i => -6.25 + i * 2.5;
      cols.forEach(([name, sub, v, style], i) => {
        const g = A(1.0 + i * 0.45, 0.9, 0, 1, 'out');
        // Handoff from chapter 6: the final model's block flies off the board and sets down as the last column.
        if (cont && i === 5) objs.push({ type: 'box', top: t => m(t) < 1, layer: 2, x: t => lerp(FIN.x, X(i), m(t)), y: t => lerp(FIN.y, 0, m(t)), z: t => lerp(FIN.z, 0, m(t)), w: t => lerp(FIN.w, 1.45, m(t)), d: t => lerp(FIN.d, 1.45, m(t)), h: t => lerp(FIN.h, v * S, m(t)), style, shadow: false });
        else objs.push({ type: 'box', x: X(i), y: 0, z: 0, w: 1.45, d: 1.45, h: v * S, grow: g, style, alpha: A(1.0 + i * 0.45, 0.2) });
        objs.push({ type: 'label', p: [X(i), v * S, 0], text: v.toFixed(2), dy: -10, align: 'center', weight: 700, color: i === 5 ? '#1a73e8' : '#3c4043', alpha: A(1.7 + i * 0.45, 0.4) });
        objs.push({ type: 'label', p: [X(i), 0, 0.8], text: name, sub: sub || undefined, dy: 22, align: 'center', size: api.narrow ? 9.5 : 11.5, weight: 600, color: '#3c4043', alpha: A(1.2 + i * 0.45, 0.4) });
      });
      const top = 4.29 * S;
      objs.push({ type: 'line', top: true, pts: [[X(0), top, 0], [X(5), top, 0]], color: 'rgba(95,99,104,0.55)', dash: [4, 4], progress: A(4.3, 0.8), alpha: 1 });
      objs.push({ type: 'line', top: true, pts: [[X(5), top - 0.1, 0], [X(5), 0.627 * S + 0.25, 0]], color: ACC, width: 2, glow: true, progress: A(4.9, 0.7, 0, 1, 'out') });
      objs.push({ type: 'label', p: [X(5), (top + 0.627 * S) / 2 + 0.4, 0], text: '7.3×', dx: -14, align: 'right', color: '#1a73e8', weight: 700, size: 22, alpha: A(5.4, 0.5) });
      objs.push({ type: 'label', p: [X(5), (top + 0.627 * S) / 2 + 0.4, 0], text: { en: 'less compute', zh: '更少算力' }, minor: true, dx: -14, dy: 18, align: 'right', color: '#1a73e8', weight: 600, size: 12, alpha: A(5.5, 0.5) });
      objs.push({ type: 'label', p: [X(0) - 0.75, top + 1.5, 0], text: { en: 'training FLOPs to reach loss 0.149 (× 10²⁰)', zh: '达到损失 0.149 所需训练算力（× 10²⁰ FLOPs）' }, minor: true, size: 11, color: '#80868b', alpha: A(1.0, 0.5) });
      if (cont) objs.takes = ['final'];
      return objs;
    }
  };

  Stage3D.mount(root, { bare: root.hasAttribute('data-bare'), aspect: 16 / 9, aspectNarrow: 4 / 3, staticChapter: 4, chapters: [tokens, arch, proxy, ladder, curves, law, eff] });
})();
