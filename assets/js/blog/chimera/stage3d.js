/* ==========================================================================
   Stage3D — lead animation engine, demo 2.

   Each chapter is a small 3D scene on a dot-grid floor, filmed by an
   orthographic camera that glides from one shot to the next. Objects are
   real geometry (boxes, panels, ribbons, images on planes), drawn on a 2D
   canvas: crisp lines, real text, no WebGL, no dependencies.

   Signatures
     • a dot-grid floor that fades into white;
     • between chapters nothing wipes: the camera glides, the old scene fades, and
       the new chapter may carry one object over from the old one (a handoff);
     • the reader can drag to turn the scene, and it settles back;
     • every action in a chapter starts after the camera has arrived.

   ------------------------------------------------------------------------
   Usage
     Stage3D.mount(el, { aspect: 16/9, aspectNarrow: 4/3, staticChapter: 6, chapters: [...] })
     Stage3D.mount(el, { bare: true, ... })   // a cover: the canvas alone, looping, with no caption,
                                              // chapter bar or dragging (the home page's Blog card)
     <div data-bare data-fill>                // a cover whose element is given a height by its frame
                                              // (position: absolute; inset: 0): the canvas takes that
                                              // height instead of width / aspect, so a row that
                                              // stretches the frame past 16:9 is filled, not letterboxed

   A chapter
     {
       label:   { en, zh },               // name in the chapter bar
       caption: { en, zh },               // one sentence above the canvas
       duration: 9,                       // seconds
       camera:  { yaw, pitch, span, target: [x, y, z] }   // or (t, api) => camera
       key:     'tokens',                 // a name the next chapter can recognise
       build(api, from) -> [objects]      // called on entering the chapter
     }
   Any object property may be a function of t (seconds since the chapter
   began), e.g. alpha: api.A(1.2, 0.6) fades in from 1.2 s to 1.8 s.

   Objects (world units, y is up, the floor is y = 0)
     box     { x, y, z, w, h, d, grow, style: 'graphite'|'glass'|'accent'|'paper', glow, shadow }
             x, z are the centre of the footprint; y is the bottom
     quad    { tl, u, dn, fill, stroke, lineWidth, img, src: [sx, sy, sw, sh], paint(ctx, w, h, pxs, t) }
             a flat panel: top-left corner, right vector, down vector;
             paint draws in local units (w × h), pxs = screen px per unit
     line    { pts, color, width, dash, progress, glow, top }
     curtain { pts, base, fill, stroke, grow, progress }   // a ribbon dropped to y = base
     dot     { p, r, color, ring }
     poly    { pts, fill, stroke, width }                 // any 3D polygon, e.g. a mesh cell
     label   { p, text: { en, zh } | string, dx, dy, align, color, size, weight, leader }
   ========================================================================== */
(() => {
  'use strict';

  const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FONT = '"Figtree", "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", system-ui, sans-serif';
  const TRANS = 1.5;                       // camera glide, and the handoff of objects, between chapters, s
  const K = 100;                           // local units per world unit on panels

  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = {
    inOut: t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    out: t => 1 - Math.pow(1 - t, 3),
    in: t => t * t * t,
    smooth: t => t * t * (3 - 2 * t),
    back: t => { const c1 = 1.3, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
  };
  const V = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    len: a => Math.hypot(a[0], a[1], a[2]),
    lerp: (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
  };
  const mixRGB = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

  const ACC = [94, 122, 69];
  const STYLES = {
    graphite: { top: [244, 243, 239], dark: [205, 203, 195], edge: [74, 76, 69], edgeA: 0.5 },
    paper: { top: [255, 255, 255], dark: [233, 231, 225], edge: [74, 76, 69], edgeA: 0.35 },
    accent: { top: [138, 165, 110], dark: [74, 100, 54], edge: [36, 64, 42], edgeA: 0.9 },
    glass: { glass: true, edge: ACC, edgeA: 0.9 }
  };
  const LIGHT = (() => { const l = [-0.45, 1, 0.55], n = Math.hypot(...l); return l.map(v => v / n); })();
  const FACES = [
    { n: [1, 0, 0], c: [4, 6, 7, 5] }, { n: [-1, 0, 0], c: [0, 1, 3, 2] },
    { n: [0, 1, 0], c: [2, 3, 7, 6] }, { n: [0, -1, 0], c: [0, 4, 5, 1] },
    { n: [0, 0, 1], c: [1, 5, 7, 3] }, { n: [0, 0, -1], c: [0, 2, 6, 4] }
  ];

  class Stage {
    constructor(root, opts) {
      this.root = root;
      this.opts = opts;
      this.bare = !!opts.bare;
      this.fill = this.bare && root.hasAttribute('data-fill');
      this.chapters = opts.chapters;
      this.cur = -1;
      this.playing = !REDUCE;
      this.visible = false;
      this.started = false;
      this.clock = 0;
      this.last = 0;
      this.chStart = 0;
      this.objs = [];
      this.prev = null;
      this.camFrom = null;
      this.from = null;
      this.drag = { yaw: 0, pitch: 0, active: false, x: 0, y: 0, used: false };
      this.images = {};
      this.raf = 0;
      this.buildDom();
      this.api = this.makeApi();
      this.resize();
      const ro = new ResizeObserver(() => this.resize());
      ro.observe(this.canvas);
      if (this.fill) ro.observe(root);   // the frame can grow taller without getting wider
      document.addEventListener('langchange', () => this.relabel());
      document.addEventListener('visibilitychange', () => { if (!document.hidden) this.last = 0; });
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(es => es.forEach(e => (e.isIntersecting ? this.enterView() : this.leaveView())), { threshold: 0.3 }).observe(this.canvas);
      } else this.enterView();
      if (!this.bare) this.bindDrag();
    }

    lang() { return document.documentElement.dataset.lang === 'zh' ? 'zh' : 'en'; }

    /* ---------- DOM: caption, canvas, chapter bar ---------- */
    buildDom() {
      const root = this.root;
      root.classList.add('tf', 'tf3d');
      if (this.bare) root.classList.add('tf-bare');
      root.innerHTML = '';
      const stage = document.createElement('div'); stage.className = 'tf-stage';
      const cap = document.createElement('div'); cap.className = 'tf-cap';
      cap.innerHTML = '<span class="tf-step"></span><span class="tf-text"></span><span class="tf-hint"></span>';
      const canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true');
      const bar = document.createElement('div'); bar.className = 'tf-bar';
      const play = document.createElement('button'); play.type = 'button'; play.className = 'tf-play';
      play.innerHTML = '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path class="i-play" d="M4.5 2.5v11l9-5.5z" fill="currentColor"/><g class="i-pause" fill="currentColor"><rect x="3.5" y="2.5" width="3" height="11" rx="1"/><rect x="9.5" y="2.5" width="3" height="11" rx="1"/></g></svg>';
      const chapters = document.createElement('div'); chapters.className = 'tf-chapters';
      chapters.style.gridTemplateColumns = `repeat(${this.chapters.length}, minmax(0, 1fr))`;
      this.chBtns = this.chapters.map((c, i) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'tf-ch';
        b.innerHTML = '<span class="tr"><i></i></span><span class="lb"></span>';
        b.addEventListener('click', () => { this.go(i); if (!REDUCE) this.setPlaying(true); });
        chapters.append(b);
        return b;
      });
      play.addEventListener('click', () => this.setPlaying(!this.playing));
      bar.append(play, chapters);
      // bare: the caption and bar are still built, so the rest of the code needs no special cases, but never shown
      if (this.bare) stage.append(canvas); else stage.append(cap, canvas, bar);
      root.append(stage);
      this.canvas = canvas; this.ctx = canvas.getContext('2d');
      this.capStep = cap.querySelector('.tf-step'); this.capText = cap.querySelector('.tf-text'); this.capHint = cap.querySelector('.tf-hint');
      this.playBtn = play;
      this.relabel();
      this.syncPlay();
    }

    relabel() {
      const lg = this.lang();
      this.chBtns.forEach((b, i) => { b.querySelector('.lb').textContent = this.chapters[i].label[lg]; b.setAttribute('aria-label', this.chapters[i].label[lg]); });
      this.capHint.textContent = lg === 'zh' ? '拖动可旋转视角' : 'Drag to turn the view';
      if (this.cur >= 0) this.setCaption(false);
      this.syncPlay();
    }

    setCaption(animate = true) {
      const apply = () => {
        const i = this.cur;
        this.capStep.textContent = `${String(i + 1).padStart(2, '0')} / ${String(this.chapters.length).padStart(2, '0')}`;
        this.capText.textContent = this.chapters[i].caption[this.lang()];
        this.capText.classList.remove('out');
      };
      clearTimeout(this._capT);
      if (!animate) return apply();
      this.capText.classList.add('out');
      this._capT = setTimeout(apply, 240);
    }

    syncPlay() {
      this.playBtn.classList.toggle('on', this.playing);
      const zh = this.lang() === 'zh';
      this.playBtn.setAttribute('aria-label', this.playing ? (zh ? '暂停' : 'Pause') : (zh ? '播放' : 'Play'));
    }

    /* ---------- drag to turn ---------- */
    bindDrag() {
      const c = this.canvas, d = this.drag;
      c.style.touchAction = 'pan-y';
      c.style.cursor = 'grab';
      c.addEventListener('pointerdown', e => { d.active = true; d.x = e.clientX; d.y = e.clientY; c.setPointerCapture(e.pointerId); c.style.cursor = 'grabbing'; });
      c.addEventListener('pointermove', e => {
        if (!d.active) return;
        d.yaw = clamp(d.yaw + (e.clientX - d.x) * 0.006, -0.9, 0.9);
        d.pitch = clamp(d.pitch - (e.clientY - d.y) * 0.004, -0.35, 0.5);
        d.x = e.clientX; d.y = e.clientY;
        if (!d.used) { d.used = true; this.root.classList.add('dragged'); }
        this.kick();
      });
      const up = () => { d.active = false; c.style.cursor = 'grab'; };
      c.addEventListener('pointerup', up);
      c.addEventListener('pointercancel', up);
    }

    /* ---------- api handed to chapters ---------- */
    makeApi() {
      const self = this;
      const api = {
        V, ease, clamp, lerp,
        get W() { return self.W; }, get H() { return self.H; },
        get narrow() { return self.W < 520; },
        get lang() { return self.lang(); },
        t(en, zh) { if (en && typeof en === 'object') return en[self.lang()] ?? en.en; return self.lang() === 'zh' ? (zh ?? en) : en; },
        /* A(start, dur, from, to, easing) → a function of chapter time */
        A(start, dur, from = 0, to = 1, e = 'inOut') { const f = ease[e] || ease.inOut; return t => from + (to - from) * f(clamp((t - start) / dur)); },
        img(src) {
          if (!self.images[src]) { const im = new Image(); im.src = src; im.onload = () => self.kick(); self.images[src] = im; }
          return self.images[src];
        },
        font(px, weight = 500) { return `${weight} ${px}px ${FONT}`; },
        /* how far the camera has come on its way into this chapter, 0 → 1: handoffs move by it */
        TRANS, arrive: t => ease.inOut(clamp(t / TRANS)),
        rgba, ACC
      };
      return api;
    }

    /* ---------- size ---------- */
    resize() {
      const w = this.canvas.clientWidth || this.root.clientWidth || 720;
      /* a bare stage is a cover inside a frame of fixed shape, so it keeps the wide aspect at any width */
      const aspect = (w < 520 && !this.opts.bare) ? (this.opts.aspectNarrow || 4 / 3) : (this.opts.aspect || 16 / 9);
      const frameH = this.fill ? this.root.clientHeight : 0;
      const h = frameH > 40 ? frameH : Math.round(w / aspect);
      if (w === this.W && h === this.H) return;
      this.dpr = Math.min(2, window.devicePixelRatio || 1);
      this.canvas.style.height = h + 'px';
      this.canvas.width = Math.round(w * this.dpr); this.canvas.height = Math.round(h * this.dpr);
      this.W = w; this.H = h;
      if (this.cur >= 0) this.objs = this.chapters[this.cur].build(this.api, this.from);
      this.draw();
    }

    /* ---------- navigation ---------- */
    camAt(i, t) {
      const c = this.chapters[i].camera;
      const cam = typeof c === 'function' ? c(t, this.api) : c;
      return { yaw: cam.yaw, pitch: cam.pitch, span: cam.span * (this.W < 520 ? (cam.spanNarrow || 1.12) : 1), target: cam.target.slice() };
    }
    camera() {
      const t = this.clock - this.chStart;
      let c = this.camAt(this.cur, t);
      if (this.camFrom) {
        const w = ease.inOut(clamp(t / TRANS)), f = this.camFrom;
        c = { yaw: lerp(f.yaw, c.yaw, w), pitch: lerp(f.pitch, c.pitch, w), span: Math.exp(lerp(Math.log(f.span), Math.log(c.span), w)), target: V.lerp(f.target, c.target, w) };
        if (w >= 1) this.camFrom = null;
      }
      return c;
    }

    go(i) {
      const instant = REDUCE;
      // from: which chapter we are leaving and how far into it we were. The new chapter may use it to
      // carry an object over (a handoff): it returns objects that start where the old ones stood, and
      // lists in objs.takes the carry names of the old objects they replace, which then leave at once
      // instead of fading with the rest.
      if (this.cur >= 0 && !instant) {
        this.from = { key: this.chapters[this.cur].key, t: this.clock - this.chStart };
        this.camFrom = this.camera();
        this.prev = { objs: this.objs, start: this.chStart, fade: this.clock };
      } else { this.from = null; this.camFrom = null; this.prev = null; }
      this.cur = i;
      this.chStart = instant ? this.clock - this.chapters[i].duration + 0.001 : this.clock;
      this.objs = this.chapters[i].build(this.api, this.from);
      const takes = this.objs.takes;
      if (this.prev && takes && takes.length) this.prev.objs = this.prev.objs.filter(o => !takes.includes(o.carry));
      this.setCaption(!instant);
      this.chBtns.forEach((b, j) => b.classList.toggle('on', j === i));
      this.kick();
    }

    setPlaying(p) {
      if (p === this.playing) return;
      this.playing = p;
      this.last = 0;
      this.syncPlay();
      this.kick();
    }

    enterView() {
      this.visible = true;
      if (this._viewPaused) { this._viewPaused = false; this.setPlaying(true); }
      if (!this.started) {
        this.started = true;
        const begin = () => { if (this.cur < 0) this.go(REDUCE ? (this.opts.staticChapter ?? this.chapters.length - 1) : 0); };
        (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(begin);
      }
      this.kick();
    }
    leaveView() {
      this.visible = false;
      if (this.playing) { this._viewPaused = true; this.setPlaying(false); }
    }
    kick() { if (!this.raf) this.raf = requestAnimationFrame(t => this.frame(t)); }

    /* ---------- per frame ---------- */
    frame(now) {
      this.raf = 0;
      const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0;
      this.last = now;
      if (this.playing) this.clock += dt;
      if (!this.drag.active) { const k = Math.pow(0.12, dt); this.drag.yaw *= k; this.drag.pitch *= k; }
      if (this.cur >= 0) {
        const ch = this.chapters[this.cur], t = this.clock - this.chStart;
        this.chBtns.forEach((b, j) => { b.querySelector('i').style.width = (j < this.cur ? 100 : j === this.cur ? clamp(t / ch.duration) * 100 : 0) + '%'; });
        if (this.playing && t >= ch.duration) this.go((this.cur + 1) % this.chapters.length);
      }
      this.draw();
      const moving = this.playing || this.drag.active || Math.abs(this.drag.yaw) > 0.001 || Math.abs(this.drag.pitch) > 0.001 || this.camFrom || this.prev;
      // one loop only: go() inside this frame may already have scheduled the next one
      if (this.visible && moving && !this.raf) this.raf = requestAnimationFrame(tt => this.frame(tt));
    }

    /* ---------- projection ---------- */
    setCam(c) {
      const yaw = c.yaw + this.drag.yaw, pitch = clamp(c.pitch + this.drag.pitch, 0.02, 1.25);
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      this.F = [-sy * cp, -sp, -cy * cp];
      this.R = [cy, 0, -sy];
      this.U = [-sy * sp, cp, -cy * sp];
      this.T = c.target;
      this.Z = this.W / c.span;
      this.cam = c;
      this.pitchNow = pitch;
    }
    proj(p) {
      const q = [p[0] - this.T[0], p[1] - this.T[1], p[2] - this.T[2]];
      return [this.W / 2 + V.dot(q, this.R) * this.Z, this.H / 2 - V.dot(q, this.U) * this.Z, V.dot(q, this.F)];
    }

    /* ---------- drawing ---------- */
    draw() {
      const { ctx, W, H } = this;
      if (!W) return;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      if (this.cur < 0) return;
      this.setCam(this.camera());
      this.drawFloor();

      const items = [], labels = [];
      const collect = (objs, t, fade) => {
        for (const o of objs) {
          const P = {};
          for (const k in o) P[k] = (typeof o[k] === 'function' && k !== 'paint') ? o[k](t) : o[k];
          P.t = t;
          const a = (P.alpha ?? 1) * fade;
          if (a <= 0.004 || P.hidden) continue;
          P.a = a;
          if (P.type === 'label') { labels.push(P); continue; }
          const d = this.depthOf(P);
          items.push({ P, d: P.top ? -1e9 - (P.layer || 0) : d - (P.bias || 0) });   // top items last; higher layer above
        }
      };
      collect(this.objs, this.clock - this.chStart, 1);
      if (this.prev) {
        const f = 1 - ease.smooth(clamp((this.clock - this.prev.fade) / 0.8));
        if (f > 0) collect(this.prev.objs, this.prev.fade - this.prev.start, f); else this.prev = null;
      }
      items.sort((a, b) => b.d - a.d);
      for (const it of items) this.drawItem(it.P);
      for (const L of labels) this.drawLabel(L);
    }

    depthOf(P) {
      switch (P.type) {
        case 'box': return this.proj([P.x, P.y + (P.h * (P.grow ?? 1)) / 2, P.z])[2];
        case 'quad': return this.proj(V.add(P.tl, V.add(V.mul(P.u, 0.5), V.mul(P.dn, 0.5))))[2];
        case 'dot': return this.proj(P.p)[2];
        default: {
          const pts = P.pts || [];
          if (!pts.length) return 0;
          let s = 0; for (const p of pts) s += this.proj(p)[2];
          return s / pts.length;
        }
      }
    }

    drawItem(P) {
      if (P.type === 'box') this.drawBox(P);
      else if (P.type === 'quad') this.drawQuad(P);
      else if (P.type === 'line') this.drawLine(P);
      else if (P.type === 'curtain') this.drawCurtain(P);
      else if (P.type === 'dot') this.drawDot(P);
      else if (P.type === 'poly') this.drawPoly(P);
    }

    /* an arbitrary 3D polygon, e.g. one cell of a surface mesh */
    drawPoly(P) {
      const { ctx } = this;
      const pts = P.pts.map(p => this.proj(p));
      ctx.globalAlpha = P.a;
      this.poly(pts);
      if (P.fill) { ctx.fillStyle = P.fill; ctx.fill(); }
      if (P.stroke) { ctx.strokeStyle = P.stroke; ctx.lineWidth = P.width || 0.7; ctx.lineJoin = 'round'; ctx.stroke(); }
      ctx.globalAlpha = 1;
    }

    drawFloor() {
      const { ctx } = this, c = this.cam;
      const n = 24, cx = Math.round(c.target[0]), cz = Math.round(c.target[2]);
      const step = c.span > 26 ? 2 : 1;
      ctx.fillStyle = 'rgb(169,170,162)';
      const level = clamp((this.pitchNow - 0.04) / 0.2);      // seen edge-on, the floor would streak: fade it
      if (level <= 0) return;
      for (let i = -n; i <= n; i += step) for (let j = -n; j <= n; j += step) {
        const d = Math.hypot(i, j) / n;
        if (d >= 1) continue;
        const p = this.proj([cx + i, 0, cz + j]);
        if (p[0] < -4 || p[0] > this.W + 4 || p[1] < -4 || p[1] > this.H + 4) continue;
        ctx.globalAlpha = 0.5 * Math.pow(1 - d, 1.7) * level;
        ctx.beginPath(); ctx.arc(p[0], p[1], 0.95, 0, 6.2832); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    poly(pts) {
      const { ctx } = this;
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      ctx.closePath();
    }

    drawBox(P) {
      const { ctx } = this;
      const g = P.grow ?? 1, h = P.h * g;
      if (h < 1e-4) return;
      const x0 = P.x - P.w / 2, x1 = P.x + P.w / 2, y0 = P.y, y1 = P.y + h, z0 = P.z - P.d / 2, z1 = P.z + P.d / 2;
      const C = [];
      for (let xi = 0; xi < 2; xi++) for (let yi = 0; yi < 2; yi++) for (let zi = 0; zi < 2; zi++) C.push(this.proj([xi ? x1 : x0, yi ? y1 : y0, zi ? z1 : z0]));
      const S = STYLES[P.style || 'graphite'], a = P.a, glow = P.glow || 0;

      if (P.shadow !== false && y0 < 0.05) {
        const off = [h * 0.32, 0, h * 0.22];
        const f1 = [[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1]].map(p => this.proj(p));
        const f2 = [[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1]].map(p => this.proj(V.add(p, off)));
        ctx.fillStyle = `rgba(23,24,22,${0.05 * a})`;
        this.poly(f1); ctx.fill(); this.poly(f2); ctx.fill();
      }

      const edge = rgba(mixRGB(S.edge, ACC, glow), (S.edgeA + (1 - S.edgeA) * glow) * a);
      ctx.lineJoin = 'round';
      if (S.glass) {
        // back faces first, faint, so the box reads as glass
        for (const f of FACES) {
          if (V.dot(f.n, this.F) < 0) continue;
          this.poly(f.c.map(k => C[k]));
          ctx.fillStyle = rgba(ACC, 0.05 * a); ctx.fill();
          ctx.strokeStyle = rgba(ACC, 0.25 * a); ctx.lineWidth = 0.8; ctx.stroke();
        }
      }
      for (const f of FACES) {
        if (V.dot(f.n, this.F) >= 0) continue;
        this.poly(f.c.map(k => C[k]));
        if (S.glass) {
          const top = f.n[1] > 0;
          ctx.fillStyle = rgba(ACC, (top ? 0.26 : 0.15) * a + glow * 0.18 * a);
        } else {
          const shade = clamp(0.5 + 0.5 * V.dot(f.n, LIGHT));
          let col = mixRGB(S.dark, S.top, shade);
          if (glow) col = mixRGB(col, [194, 207, 177], glow * 0.7);
          ctx.fillStyle = rgba(col, a);
        }
        ctx.fill();
        ctx.strokeStyle = edge; ctx.lineWidth = glow ? 1.3 : 1; ctx.stroke();
      }
    }

    drawQuad(P) {
      const { ctx } = this;
      const tl = P.tl, u = P.u, dn = P.dn;
      const O = this.proj(tl), Up = this.proj(V.add(tl, u)), Dp = this.proj(V.add(tl, dn)), Cp = this.proj(V.add(V.add(tl, u), dn));
      const pts = [O, Up, Cp, Dp];
      ctx.globalAlpha = P.a;
      if (P.fill) { this.poly(pts); ctx.fillStyle = P.fill; ctx.fill(); }
      const uw = V.len(u), dh = V.len(dn);
      if ((P.img || P.paint) && uw > 1e-4 && dh > 1e-4) {
        ctx.save();
        const d = this.dpr;
        ctx.setTransform(d * (Up[0] - O[0]) / (uw * K), d * (Up[1] - O[1]) / (uw * K), d * (Dp[0] - O[0]) / (dh * K), d * (Dp[1] - O[1]) / (dh * K), d * O[0], d * O[1]);
        if (P.img && P.img.complete && P.img.naturalWidth) {
          const s = P.src || [0, 0, P.img.naturalWidth, P.img.naturalHeight];
          ctx.drawImage(P.img, s[0], s[1], s[2], s[3], 0, 0, uw * K, dh * K);
        }
        if (P.paint) {
          const pxs = Math.hypot(Up[0] - O[0], Up[1] - O[1]) / (uw * K);
          P.paint(ctx, uw * K, dh * K, pxs, P.t, this.api);
        }
        ctx.restore();
        ctx.globalAlpha = P.a;
      }
      if (P.stroke) { this.poly(pts); ctx.strokeStyle = P.stroke; ctx.lineWidth = P.lineWidth || 1; ctx.stroke(); }
      ctx.globalAlpha = 1;
    }

    drawLine(P) {
      const { ctx } = this;
      const pts = P.pts.map(p => this.proj(p));
      if (pts.length < 2) return;
      const prog = clamp(P.progress ?? 1);
      if (prog <= 0) return;
      const m = (pts.length - 1) * prog, k = Math.floor(m), f = m - k;
      const path = () => {
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i <= k; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        if (k < pts.length - 1 && f > 0) ctx.lineTo(lerp(pts[k][0], pts[k + 1][0], f), lerp(pts[k][1], pts[k + 1][1], f));
      };
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      if (P.glow) { path(); ctx.strokeStyle = rgba(ACC, 0.16 * P.a); ctx.lineWidth = (P.width || 1.5) * 4; ctx.setLineDash([]); ctx.stroke(); }
      path();
      ctx.strokeStyle = P.color || 'rgba(74,76,69,0.8)';
      ctx.globalAlpha = P.a;
      ctx.lineWidth = P.width || 1.2;
      ctx.setLineDash(P.dash || []);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }

    drawCurtain(P) {
      const { ctx } = this;
      const g = P.grow ?? 1, base = P.base ?? 0, prog = clamp(P.progress ?? 1);
      const n = Math.max(2, Math.round(P.pts.length * prog));
      const top = P.pts.slice(0, n).map(p => [p[0], base + (p[1] - base) * g, p[2]]);
      const T = top.map(p => this.proj(p)), B = top.map(p => this.proj([p[0], base, p[2]])).reverse();
      ctx.globalAlpha = P.a;
      this.poly(T.concat(B)); ctx.fillStyle = P.fill || 'rgba(74,76,69,0.06)'; ctx.fill();
      ctx.beginPath(); T.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      ctx.strokeStyle = P.stroke || 'rgba(74,76,69,0.8)'; ctx.lineWidth = P.width || 1.3; ctx.lineJoin = 'round'; ctx.stroke();
      ctx.globalAlpha = 1;
    }

    drawDot(P) {
      const { ctx } = this, p = this.proj(P.p);
      ctx.globalAlpha = P.a;
      if (P.ring) { ctx.beginPath(); ctx.arc(p[0], p[1], P.ring, 0, 6.2832); ctx.strokeStyle = P.ringColor || rgba(ACC, 0.6); ctx.lineWidth = 1.2; ctx.stroke(); }
      ctx.beginPath(); ctx.arc(p[0], p[1], P.r || 3, 0, 6.2832); ctx.fillStyle = P.color || rgba(ACC, 1); ctx.fill();
      if (P.halo) { ctx.beginPath(); ctx.arc(p[0], p[1], (P.r || 3) + 4, 0, 6.2832); ctx.fillStyle = rgba(ACC, 0.15); ctx.fill(); }
      ctx.globalAlpha = 1;
    }

    drawLabel(P) {
      const narrow = this.W < 520;
      if (narrow && P.minor) return;                 // secondary labels stay off small screens
      if (narrow) P = Object.assign({}, P, { sub: null, size: (P.size || 12) * 0.93 });
      const { ctx } = this, p = this.proj(P.p);
      const x = p[0] + (P.dx || 0), y = p[1] + (P.dy || 0);
      const text = typeof P.text === 'object' ? this.api.t(P.text) : P.text;
      ctx.globalAlpha = P.a;
      if (P.leader) {
        ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(x + (P.align === 'right' ? 3 : P.align === 'center' ? 0 : -3), y - 4);
        ctx.strokeStyle = P.leaderColor || 'rgba(119,120,112,0.6)'; ctx.lineWidth = 1; ctx.stroke();
        ctx.beginPath(); ctx.arc(p[0], p[1], 2, 0, 6.2832); ctx.fillStyle = P.leaderColor || 'rgba(119,120,112,0.8)'; ctx.fill();
      }
      const size = (P.size || 12) * (this.W < 520 ? 0.88 : 1);
      ctx.font = `${P.weight || 500} ${size}px ${FONT}`;
      ctx.textAlign = P.align || 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 4;
      ctx.strokeText(text, x, y);
      ctx.fillStyle = P.color || '#777870';
      ctx.fillText(text, x, y);
      if (P.sub) {
        const sub = typeof P.sub === 'object' ? this.api.t(P.sub) : P.sub;
        ctx.font = `500 ${size * 0.88}px ${FONT}`;
        ctx.strokeText(sub, x, y + size * 1.25);
        ctx.fillStyle = '#8C8D85'; ctx.fillText(sub, x, y + size * 1.25);
      }
      ctx.globalAlpha = 1;
    }
  }

  window.Stage3D = {
    ease, V,
    mount(root, opts) { const s = new Stage(root, opts); root.__stage = s; return s; }
  };
})();
