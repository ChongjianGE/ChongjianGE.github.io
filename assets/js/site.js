/* ==========================================================================
   Chongjian GE — site behaviour
   Renders the lists from assets/js/data.js and wires up the small interactions:
   figure/abstract lightbox, expanders, the contents rail of every article page, the year rail
   of the lists, lazy videos, email links, the local-only Experiments link.
   Pages one folder down set <html data-base="../"> so asset paths resolve.
   ========================================================================== */
(() => {
  'use strict';

  const SITE = window.SITE || { publications: [], news: [] };
  const BASE = document.documentElement.dataset.base || '';
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isExternal = (href) => /^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(href);
  const url = (href) => (isExternal(href) || /^(mailto:|#)/.test(href) ? href : BASE + href);
  const linkAttrs = (href) => `href="${esc(url(href))}"${isExternal(href) ? ' target="_blank" rel="noopener"' : ''}`;
  const pubs = SITE.publications;
  const byId = Object.fromEntries(pubs.map((p) => [p.id, p]));
  const people = SITE.people || {};
  // A post that brings its own script (<html data-own-script>, e.g. blog/chimera.html) runs its own
  // lightbox and copy buttons. On such a page this file looks after the top bar, the contents rail,
  // email links and the visit count.
  const OWN = document.documentElement.hasAttribute('data-own-script');

  const CHEV = '<svg class="chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ICON_CLOSE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 3.5l9 9m0-9l-9 9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  const ICON_PLAY = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 3.2v13.6a.6.6 0 0 0 .92.5l10.6-6.8a.6.6 0 0 0 0-1L5.92 2.7A.6.6 0 0 0 5 3.2z" fill="currentColor"/></svg>';

  /* ---------- Templates ---------- */
  const MARKS = /[*#+†‡§∗]+$/;
  const star = (s) => s.replace(/\*/g, '∗');

  // Long author lists (more than 8) show the first five, or up to "Chongjian Ge" if that is
  // further in, followed by a "+N more" button that reveals the rest. `full` skips the cut.
  function authorsHTML(str, full) {
    let me = -1;
    const parts = str.split(/\s*,\s*/).map((a, i) => {
      const m = a.match(MARKS);
      const name = m ? a.slice(0, m.index) : a;
      const isMe = /^chongjian ge$/i.test(name.trim());
      if (isMe && me < 0) me = i;
      const page = people[name.trim()];   // the co-author's own page, when data.js lists one
      const label = isMe ? `<span class="me">${esc(name)}</span>`
        : page ? `<a class="person" ${linkAttrs(page)}>${esc(name)}</a>` : esc(name);
      return label + (m ? `<sup>${esc(star(m[0]))}</sup>` : '');
    });
    const keep = Math.max(5, me + 1);
    if (full || parts.length <= 8 || parts.length - keep < 3) return parts.join(', ');
    return `${parts.slice(0, keep).join(', ')}<span hidden>, ${parts.slice(keep).join(', ')}</span>`
      + ` <button type="button" class="more-btn" data-more aria-label="Show ${parts.length - keep} more authors">+${parts.length - keep} more</button>`;
  }

  const metaHTML = (p) =>
    `<div class="meta"><span>${esc(p.venue)}</span>${p.badge ? `<span class="badge">${esc(p.badge)}</span>` : ''}</div>`;

  const noteHTML = (p) => (p.note ? `<p class="note">${esc(star(p.note))}</p>` : '');

  // A paper may have no links yet (in review): its title is then plain text.
  const linksOf = (p) => p.links || [];
  const titleLink = (p) => (linksOf(p).length ? `<a ${linkAttrs(linksOf(p)[0][1])}>${esc(p.title)}</a>` : esc(p.title));

  // A paper without a figure gets a tinted tile carrying its short name.
  function mediaHTML(p) {
    const open = `data-open="${esc(p.id)}" aria-label="${esc(`Open details: ${p.short || p.title}`)}"`;
    if (!p.thumb && !p.video) {
      return `<button type="button" class="media placeholder" ${open}><span>${esc(p.short || p.title)}</span></button>`;
    }
    const cls = `media${p.fit === 'contain' ? ' contain' : ''}`;
    const inner = p.video
      ? `<video muted loop playsinline preload="none" poster="${esc(url(p.thumb))}" data-autoplay><source src="${esc(url(p.video))}" type="video/mp4"></video>`
      : `<img src="${esc(url(p.thumb))}" alt="" loading="lazy" decoding="async">`;
    return `<button type="button" class="${cls}" ${open}>${inner}</button>`;
  }

  // Links as small pills, then an Abstract pill that unfolds the abstract below.
  function linksHTML(p, withAbstract) {
    const chips = linksOf(p).map(([label, href]) =>
      `<a class="chip-link small" ${linkAttrs(href)}>${esc(label)}</a>`);
    if (withAbstract && p.abstract) {
      chips.push(`<button type="button" class="chip-link small" data-abs="${esc(p.id)}" aria-expanded="false" aria-controls="abs-${esc(p.id)}">Abstract</button>`);
    }
    return chips.length ? `<div class="links">${chips.join('')}</div>` : '';
  }

  const venueHTML = (p) =>
    `<p class="pub-venue">${esc(p.venue)}${p.badge ? `<span class="badge">${esc(p.badge)}</span>` : ''}</p>`;

  // One publication entry: figure on the left; title, authors, venue and links on the right.
  const rowHTML = (p) => `<article class="pub" id="pub-${esc(p.id)}">
      ${mediaHTML(p)}
      <div class="pub-body">
        <h3 class="pub-title">${titleLink(p)}</h3>
        <p class="authors">${authorsHTML(p.authors)}</p>
        ${noteHTML(p)}
        ${venueHTML(p)}
        ${linksHTML(p, true)}
        ${p.abstract ? `<p class="pub-abs" id="abs-${esc(p.id)}" hidden>${esc(p.abstract)}</p>` : ''}
      </div>
    </article>`;

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const fmtDate = (d) => { const [y, m] = d.split('-'); return `${MONTHS[+m - 1]} ${y}`; };
  let refSeq = 0;

  function newsHTML(n, yearBreak) {
    let body = n.html || '';
    let refs = '';
    if (n.refs && n.refs.length) {
      const id = `news-refs-${++refSeq}`;
      body = `<button type="button" class="news-expand" aria-expanded="false" aria-controls="${id}">${esc(n.lead)}${CHEV}</button> ${esc(n.text)}`;
      refs = `<ul class="news-refs" id="${id}" hidden>${n.refs.map(([pid, note]) => {
        const p = byId[pid];
        return p ? `<li>${titleLink(p)}${note ? ` (${esc(note)})` : ''}</li>` : '';
      }).join('')}</ul>`;
    }
    return `<li><span class="date">${fmtDate(n.date)}</span><span>${body}</span>${refs}</li>`;
  }

  const fmtDay = (d) => { const [y, m, day] = d.split('-'); return `${MONTHS[+m - 1]} ${+day}, ${y}`; };

  // Blog, on the home page and on the blog page alike: the newest post as a lead, then every post as
  // an entry (date, title, one line). The lead is the post's picture (its lead animation when it has one: the
  // canvas alone, looping; otherwise its thumb), a block of words (date, short name, one line, links as
  // plain words) and a block of key numbers (`facts` in data.js). On a wide screen it is the hero row:
  // the picture takes the 5fr track and the two blocks stack in the 3fr track (site.css); in one column
  // the words follow the picture and the numbers stay out.
  const postHref = (p) => `blog/${p.slug}.html`;
  const postImgHTML = (p) => (p.thumb ? `<img src="${esc(url(p.thumb))}" alt="" loading="lazy" decoding="async">` : '');
  function postVisualHTML(p) {
    if (!p.cover && !p.thumb) return '';
    // data-fill: the stage takes the height of this frame, which the row may stretch past 16:9
    return `<a class="post-visual${p.cover ? ' live' : ''}" ${linkAttrs(postHref(p))} aria-label="${esc(p.title)}">${p.cover
      ? `<div data-lead="${esc(p.cover.lead)}" data-bare data-fill data-assets="${esc(url(p.cover.assets))}"></div>`
      : postImgHTML(p)}</a>`;
  }
  const postDateHTML = (p) => `<time class="post-date" datetime="${esc(p.date)}">${fmtDay(p.date)}</time>`;
  const postFactsHTML = (p) => (p.facts && p.facts.length
    ? `<dl class="post-facts">${p.facts.map(([n, label]) => `<div><dt>${esc(n)}</dt><dd>${esc(label)}</dd></div>`).join('')}</dl>` : '');
  function postHTML(p, where) {
    const links = [`<a ${linkAttrs(postHref(p))}>Read</a>`]
      .concat((p.links || []).map(([label, to]) => `<a ${linkAttrs(to)}>${esc(label)}</a>`));
    const visual = postVisualHTML(p);
    const H = where === 'home' ? 'h3' : 'h2';
    return `<article class="post-feature ${where}${visual ? '' : ' plain'}" data-post="${esc(p.slug)}">
      ${visual}
      <div class="post-stack">
        <div class="post-card">
          <${H} class="post-headline"><a ${linkAttrs(postHref(p))}>${esc(p.short || p.title)}</a></${H}>
          ${postDateHTML(p)}
          ${p.brief || p.summary ? `<p class="post-brief">${esc(p.brief || p.summary)}</p>` : ''}
          <p class="post-links">${links.join('<span aria-hidden="true">·</span>')}</p>
        </div>
        ${postFactsHTML(p)}
      </div>
    </article>`;
  }
  // Every post as one entry: its date (in the rail on a wide screen), then its full title and, under it,
  // at most one line that says what the post found (`tldr` in data.js, else `brief`; cut with an ellipsis).
  const postEntriesHTML = (posts) => (posts.length
    ? `<ul class="entries">${posts.map((q) => {
      const line = q.tldr || q.brief;
      return `<li>${postDateHTML(q)}<div class="entry-text"><a ${linkAttrs(postHref(q))}>${esc(q.title)}</a>${line ? `<p class="entry-tldr">${esc(line)}</p>` : ''}</div></li>`;
    }).join('')}</ul>` : '');

  // A cover animation's scripts load one after another, each once, and only on the page that shows it.
  // If they fail, or do not draw, the post's thumb takes the animation's place.
  const loaded = {};
  const loadScript = (src) => loaded[src] || (loaded[src] = new Promise((done, fail) => {
    const s = document.createElement('script');
    s.src = url(src); s.onload = done; s.onerror = fail;
    document.head.appendChild(s);
  }));
  let coverQueue = Promise.resolve();
  function loadCover(p, host) {
    const visual = $('.post-visual.live', host);
    if (!visual) return;
    const fallback = () => { visual.classList.remove('live'); visual.innerHTML = postImgHTML(p); };
    coverQueue = coverQueue.then(() => p.cover.scripts.reduce((before, src) => before.then(() => loadScript(src)), Promise.resolve()))
      .then(() => { if ($('canvas', visual)) visual.classList.add('ready'); else fallback(); }, fallback);
  }

  const yearsOf = (items, get) => [...new Set(items.map(get))].sort((a, b) => b - a);

  const yearOfNews = (n) => +n.date.slice(0, 4);

  // A rail: the list beside which one bar slides to the current item. The contents rail of an article
  // is one (buildToc); so is the year rail of a list (yearRail, and the home page's News).
  const railHTML = (items) => `<div class="toc-body"><span class="toc-ind" aria-hidden="true"></span><ol class="toc-1">${items.map((x) => `<li>${x}</li>`).join('')}</ol></div>`;
  function slideTo(ind, body, a) {
    if (!ind || !a || !a.getClientRects().length) { if (ind) ind.classList.remove('on'); return; }
    const r = a.getBoundingClientRect(), b = body.getBoundingClientRect();
    ind.style.transform = `translateY(${r.top - b.top + 4}px)`;
    ind.style.height = `${Math.max(12, r.height - 8)}px`;
    ind.classList.add('on');
  }
  const newTabs = (root) => $$('.log a[href]', root).forEach((a) => {
    if (isExternal(a.getAttribute('href')) && !a.target) { a.target = '_blank'; a.rel = 'noopener'; }
  });

  /* ---------- Render ---------- */
  function render() {
    const selectedEl = $('[data-render="selected"]');
    if (selectedEl) selectedEl.innerHTML = pubs.filter((p) => p.selected).sort((x, y) => x.selected - y.selected).map(rowHTML).join('');

    const pubsEl = $('[data-render="publications"]');
    if (pubsEl) {
      const years = yearsOf(pubs, (p) => p.year);
      pubsEl.innerHTML = years.map((y) => {
        const list = pubs.filter((p) => p.year === y);
        return `<section class="year-group"><h2 class="year-head" id="y${y}">${y}</h2><div class="pub-list">${list.map(rowHTML).join('')}</div></section>`;
      }).join('');
      const toc = $('[data-render="toc"]');
      if (toc) toc.innerHTML = railHTML(years.map((y) => `<a href="#y${y}">${y}</a>`));
    }

    // Home page, News: a year rail and one list. The rail's first item, "Latest", is the newest
    // entries across the years (data-limit of them); each other item is one year. Picking an item
    // swaps the list in place.
    const newsEl = $('[data-render="news"]');
    if (newsEl) {
      const years = yearsOf(SITE.news, yearOfNews);
      const sets = { latest: SITE.news.slice(0, +newsEl.dataset.limit || 6) };
      years.forEach((y) => { sets[y] = SITE.news.filter((n) => yearOfNews(n) === y); });
      newsEl.innerHTML = `<nav class="yr-rail pick" aria-label="News by year">${railHTML(['latest', ...years].map((k) =>
        `<button type="button" data-year="${k}" aria-pressed="false">${k === 'latest' ? 'Latest' : k}</button>`))}</nav><div class="yr-panel"></div>`;
      const rail = $('.yr-rail', newsEl), panel = $('.yr-panel', newsEl), body = $('.toc-body', rail), ind = $('.toc-ind', rail);
      const buttons = $$('button', rail);
      let on = null;
      const pick = (k) => {
        if (!sets[k] || k === on) return;
        panel.classList.toggle('swap', on !== null);
        on = k;
        panel.innerHTML = `<ul class="log">${sets[k].map((n) => newsHTML(n)).join('')}</ul>`;
        newTabs(panel);
        buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.year === String(k))));
        slideTo(ind, body, buttons.find((b) => b.dataset.year === String(k)));
      };
      rail.addEventListener('click', (e) => { const b = e.target.closest('button[data-year]'); if (b) pick(b.dataset.year); });
      pick('latest');
      const again = () => slideTo(ind, body, buttons.find((b) => b.getAttribute('aria-pressed') === 'true'));
      window.addEventListener('resize', again);
      if ('ResizeObserver' in window) new ResizeObserver(again).observe(body);   // the rail is a row of pills on a narrow screen
    }

    // News page. Wide screen: every year open, one entry per row, beside the year rail. One column:
    // the two latest years open, earlier years folded. Drawn again when the window crosses the breakpoint.
    const newsYearsEl = $('[data-render="news-by-year"]');
    if (newsYearsEl) {
      const years = yearsOf(SITE.news, yearOfNews);
      const of = (y) => SITE.news.filter((n) => yearOfNews(n) === y);
      const rows = (y) => `<ul class="log">${of(y).map((n) => newsHTML(n)).join('')}</ul>`;
      const open = (y) => `<section class="year-group"><h2 class="year-head" id="y${y}">${y}</h2>${rows(y)}</section>`;
      const fold = (y) => `<details class="fold year-fold" id="y${y}"><summary>${y} <span class="n">${of(y).length}</span></summary>${rows(y)}</details>`;
      const mq = window.matchMedia('(min-width: 1100px)');
      const draw = () => {
        newsYearsEl.innerHTML = years.map((y, i) => (mq.matches || i < 2 ? open(y) : fold(y))).join('');
        newTabs(newsYearsEl);
      };
      draw();
      mq.addEventListener('change', draw);
      const toc = $('[data-render="toc"]');
      if (toc) toc.innerHTML = railHTML(years.map((y) => `<a href="#y${y}">${y}</a>`));
    }

    // Blog: published posts newest first; drafts stay hidden. The template is for whoever writes
    // the posts, not for readers, so it gets one small link under the list and no row of its own.
    const shown = (SITE.posts || []).filter((p) => !p.draft);
    const posts = shown.filter((p) => !p.template).sort((x, y) => y.date.localeCompare(x.date));
    const postsEl = $('[data-render="posts"]');
    if (postsEl) {
      const templates = shown.filter((p) => p.template);
      postsEl.innerHTML =
        (posts.length ? postHTML(posts[0], 'list') + postEntriesHTML(posts) : '<div class="empty"><b>No posts yet</b>Posts will appear here once they are published.</div>')
        + (templates.length ? `<div class="post-aside">${templates.map((p) => `<a ${linkAttrs(`blog/${p.slug}.html`)}>${esc(p.title)}</a>`).join('')}</div>` : '');
      if (posts[0] && posts[0].cover) loadCover(posts[0], postsEl);
    }

    // Home page: the same lead, then the newest posts as lines. With nothing published the whole section stays hidden.
    const latestEl = $('[data-render="latest-posts"]');
    if (latestEl) {
      const first = posts[0];
      latestEl.innerHTML = first ? postHTML(first, 'home') + postEntriesHTML(posts.slice(0, 6)) : '';
      if (first && first.cover) loadCover(first, latestEl);
      const section = latestEl.closest('section');
      if (section) section.hidden = !posts.length;
    }

    // Free-text news may link out: open those in a new tab.
    newTabs(document);

    // Click-to-load YouTube tiles: <a class="yt" data-yt="VIDEO_ID" href="https://www.youtube.com/watch?v=VIDEO_ID">
    // Add data-hd for a large tile: tries the 1280px thumbnail and falls back when YouTube has none.
    $$('a.yt[data-yt]').forEach((a) => {
      const base = `https://i.ytimg.com/vi/${encodeURIComponent(a.dataset.yt)}/`;
      const hd = a.hasAttribute('data-hd');
      a.innerHTML = `<img src="${base}${hd ? 'maxresdefault' : 'hqdefault'}.jpg" alt="" loading="lazy" decoding="async"><span class="play">${ICON_PLAY}</span>`;
      if (hd) {
        const img = a.firstElementChild;
        const fallback = () => { if (!img.src.endsWith('hqdefault.jpg')) img.src = `${base}hqdefault.jpg`; };
        img.addEventListener('load', () => { if (img.naturalWidth <= 320) fallback(); });
        img.addEventListener('error', fallback);
      }
    });
  }

  /* ---------- Lightbox ---------- */
  let dlg = null;

  function dialog() {
    if (dlg) return dlg;
    dlg = document.createElement('dialog');
    dlg.className = 'lb';
    dlg.innerHTML = `<button type="button" class="lb-close" aria-label="Close">${ICON_CLOSE}</button>
      <div class="lb-scroll"><div class="lb-media"></div><div class="lb-body"></div></div>`;
    document.body.appendChild(dlg);
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    $('.lb-close', dlg).addEventListener('click', () => dlg.close());
    dlg.addEventListener('close', () => {
      $('.lb-media', dlg).innerHTML = '';
      document.documentElement.style.overflow = '';
    });
    return dlg;
  }

  function show(mediaHTMLString, bodyHTMLString, wide) {
    const d = dialog();
    d.classList.toggle('wide', !!wide);
    const media = $('.lb-media', d);
    media.innerHTML = mediaHTMLString;
    media.hidden = !mediaHTMLString;
    const body = $('.lb-body', d);
    body.innerHTML = bodyHTMLString || '';
    body.hidden = !bodyHTMLString;
    $('.lb-scroll', d).scrollTop = 0;
    if (!d.open) {
      if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
      document.documentElement.style.overflow = 'hidden';
    }
  }

  function openPub(p) {
    const media = p.video
      ? `<video src="${esc(url(p.video))}" poster="${esc(url(p.image))}" controls autoplay muted loop playsinline></video>`
      : p.image ? `<img src="${esc(url(p.image))}" alt="${esc(`Figure from ${p.short || p.title}`)}">` : '';
    show(media, `${metaHTML(p)}
      <h2 class="lb-title">${esc(p.title)}</h2>
      <p class="authors">${authorsHTML(p.authors, true)}</p>
      ${noteHTML(p)}
      ${p.abstract ? `<p class="lb-abs"><b>Abstract.</b> ${esc(p.abstract)}</p>` : ''}
      ${linksHTML(p, false)}`);
  }

  /* ---------- Interactions ---------- */
  function toggle(btn) {
    const target = document.getElementById(btn.getAttribute('aria-controls'));
    if (!target) return;
    const open = btn.getAttribute('aria-expanded') !== 'true';
    btn.setAttribute('aria-expanded', String(open));
    target.hidden = !open;
  }

  // A short notice at the bottom of the screen.
  let toastTimer = 0;
  function toast(text) {
    let el = $('.toast');
    if (!el) {
      el = document.createElement('div');
      el.className = 'toast';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
      void el.offsetWidth; // let the first notice fade in too
    }
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 3600);
  }

  // An email link opens the visitor's mail app, and does nothing visible where none is set up.
  // So the click also copies the address and says so; the link itself is left to do its job.
  function copyEmail(link) {
    const address = decodeURIComponent(link.getAttribute('href').slice('mailto:'.length).split('?')[0]);
    const say = (copied) => toast(copied ? `Email address copied: ${address}` : `Email: ${address}`);
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(address).then(() => say(true), () => say(false));
    else say(false);
  }

  document.addEventListener('click', (e) => {
    const t = e.target instanceof Element ? e.target : null;
    if (!t) return;

    const opener = t.closest('[data-open]');
    if (opener && byId[opener.dataset.open]) { openPub(byId[opener.dataset.open]); return; }

    const expander = t.closest('[data-abs], .news-expand');
    if (expander) { toggle(expander); return; }

    const more = t.closest('[data-more]');
    if (more) {
      const rest = more.previousElementSibling;
      if (rest) rest.hidden = false;
      more.remove();
      return;
    }

    const zoom = OWN ? null : t.closest('img[data-zoom]');
    if (zoom) { show(`<img src="${esc(zoom.currentSrc || zoom.src)}" alt="${esc(zoom.alt)}">`, '', true); return; }

    const yt = t.closest('a.yt[data-yt]');
    if (yt && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
      e.preventDefault();
      const frame = document.createElement('div');
      frame.className = yt.className;
      frame.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(yt.dataset.yt)}?autoplay=1&rel=0" title="${esc(yt.getAttribute('aria-label') || 'YouTube video')}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>`;
      yt.replaceWith(frame);
      return;
    }

    const copy = OWN ? null : t.closest('[data-copy]');
    if (copy) {
      const src = document.getElementById(copy.dataset.copy);
      if (src && navigator.clipboard) {
        navigator.clipboard.writeText(src.textContent.trim()).then(() => {
          const label = copy.textContent;
          copy.textContent = 'Copied';
          setTimeout(() => { copy.textContent = label; }, 1600);
        }).catch(() => {});
      }
      return;
    }

    const mail = t.closest('a[href^="mailto:"]');
    if (mail) copyEmail(mail);
  });

  // Videos in lists load and play only while on screen.
  function lazyVideos() {
    const videos = $$('video[data-autoplay]');
    if (!videos.length || !('IntersectionObserver' in window)) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const io = new IntersectionObserver((entries) => {
      entries.forEach(({ target, isIntersecting }) => {
        if (isIntersecting) target.play().catch(() => {}); else target.pause();
      });
    }, { rootMargin: '120px 0px' });
    videos.forEach((v) => io.observe(v));
  }

  /* ---------- Contents rail ----------
     Built from the headings of .ar-main, never numbered:
       level 1  h2, the section name;
       level 2  h3, with whatever tag its author wrote into data-toc ("(a) Tasks", "Q1 · The race"),
                and a status dot when the heading carries data-st (run / plan / done);
       level 3  h4 in the running text, or any h4 that carries data-toc. It shows only while its
                level-2 parent is the current item.
     Any element can stand in for a heading with data-toc-level="2|3" and data-toc="Label".
     data-toc-zh gives the Chinese label on a bilingual page; data-toc="off" leaves a heading out.
     One bar slides to the current item; on a narrow screen the rail is a sheet opened by a pill. */
  function buildToc() {
    const toc = $('.ar-toc'), main = $('.ar-main'), head = $('.ar-head');
    if (!toc || !main) return;
    const bilingual = document.documentElement.hasAttribute('data-lang');
    const used = new Set($$('[id]').map((el) => el.id));
    const levelOf = (h) => +h.dataset.tocLevel || { H2: 1, H3: 2, H4: 3 }[h.tagName] || 0;
    const nodes = $$('h2, h3, h4, [data-toc-level]', main).filter((h) => {
      if (h.dataset.toc === 'off' || h.closest('details')) return false;
      if (h.dataset.tocLevel) return true;
      if (h.tagName === 'H4') return !!h.dataset.toc || h.parentElement === main;
      return true;
    });
    if (!nodes.length) { toc.hidden = true; return; }

    const textOf = (h, l) => {
      const own = l === 'zh' ? (h.dataset.tocZh || h.dataset.toc) : h.dataset.toc;
      if (own) return own;
      const c = h.cloneNode(true);
      c.querySelectorAll('.st, .q-tag').forEach((n) => n.remove());
      c.querySelectorAll(`[data-l]:not([data-l="${l}"])`).forEach((n) => n.remove());
      return c.textContent.trim();
    };
    // "(a) Tasks" → tag "(a)" + "Tasks";  "Q1 · The race" → tag "Q1" + "The race"
    const split = (text) => { const m = text.match(/^(\((?:[a-z]|\d+)\))\s*(.+)$/) || text.match(/^([A-Z]\d+)(?:\s*[·.:]\s*|\s+)(.+)$/); return m ? [m[1], m[2]] : ['', text]; };
    const labelHTML = (h) => {
      const [tag, en] = split(textOf(h, 'en'));
      const zh = bilingual ? split(textOf(h, 'zh'))[1] : '';
      const mk = h.dataset.st ? `<i class="mk mk-${esc(h.dataset.st)}" aria-hidden="true"></i>` : '';
      const tagHTML = tag ? `<span class="toc-tag${tag[0] === '(' ? ' paren' : ''}">${esc(tag)}</span>` : '';
      const words = bilingual ? `<span><span data-l="en">${esc(en)}</span><span data-l="zh">${esc(zh)}</span></span>` : `<span>${esc(en)}</span>`;
      return mk + tagHTML + words;
    };

    const say = (en, zh) => (bilingual ? `<span data-l="en">${en}</span><span data-l="zh">${zh}</span>` : en);
    toc.innerHTML = `<div class="toc-title"><span>${say('Contents', '目录')}</span><button type="button" class="toc-close" aria-label="Close">×</button></div>
      <div class="toc-body"><span class="toc-ind" aria-hidden="true"></span><ol class="toc-1"></ol></div>`;
    const body = $('.toc-body', toc), ind = $('.toc-ind', toc), root = $('.toc-1', toc);
    const items = [];                      // { h, a, level, parent, fold }
    let l1 = null, l2 = null;
    const childList = (item, cls, folded) => {
      if (item.list) return item.list;
      const ol = document.createElement('ol'); ol.className = cls;
      if (folded) { const w = document.createElement('div'); w.className = 'toc-fold'; w.append(ol); item.li.append(w); item.fold = w; }
      else item.li.append(ol);
      return (item.list = ol);
    };
    nodes.forEach((h) => {
      if (!h.id) {
        const base = textOf(h, 'en').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'section';
        let id = base;
        for (let n = 2; used.has(id); n += 1) id = `${base}-${n}`;
        used.add(id); h.id = id;
      }
      let level = levelOf(h);
      if (level === 3 && !l2) level = 2;
      if (level === 2 && !l1) level = 1;
      const li = document.createElement('li'), a = document.createElement('a');
      a.href = `#${h.id}`; a.innerHTML = labelHTML(h);
      li.append(a);
      const item = { h, a, li, level, parent: null };
      if (level === 1) { root.append(li); l1 = item; l2 = null; }
      else if (level === 2) { childList(l1, 'toc-2', false).append(li); item.parent = l1; l2 = item; }
      else { childList(l2, 'toc-3', true).append(li); item.parent = l2; }
      items.push(item);
    });

    // the pill that opens the sheet on a narrow screen
    const scrim = document.createElement('div'); scrim.className = 'toc-scrim';
    document.body.append(scrim);
    const setOpen = (open) => { toc.classList.toggle('open', open); scrim.classList.toggle('open', open); };
    if (head) {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'chip-link toc-open'; btn.innerHTML = say('Contents', '目录');
      btn.addEventListener('click', () => setOpen(true));
      const row = document.createElement('div'); row.append(btn); head.append(row);
      // once that pill has scrolled away, a small copy stays in the corner of a narrow screen
      const fab = document.createElement('button');
      fab.type = 'button'; fab.className = 'toc-fab'; fab.innerHTML = say('Contents', '目录');
      fab.addEventListener('click', () => setOpen(true));
      document.body.append(fab);
      if ('IntersectionObserver' in window) {
        new IntersectionObserver((es) => {
          const e = es[es.length - 1];
          fab.classList.toggle('on', !e.isIntersecting && e.boundingClientRect.top < 0);
        }).observe(btn);
      }
    }
    scrim.addEventListener('click', () => setOpen(false));
    $('.toc-close', toc).addEventListener('click', () => setOpen(false));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });

    // Headings that sit side by side (three cards in a row) share one scroll position: the first
    // stands for the row, unless the reader picked another of them in the rail.
    let current = null, picked = null, moved = false;
    const topOf = (it) => it.h.getBoundingClientRect().top;
    toc.addEventListener('click', (e) => {
      const a = e.target.closest('a');
      if (!a) return;
      picked = items.find((it) => it.a === a) || null; moved = false;
      setOpen(false);
    });
    ['wheel', 'touchmove', 'keydown'].forEach((ev) => window.addEventListener(ev, () => { moved = true; }, { passive: true }));
    const place = () => slideTo(ind, body, current && current.a);
    const update = () => {
      let cur = items[0], top = -1e9;
      for (const it of items) {
        const t = topOf(it);
        if (t <= 150 && Math.abs(t - top) > 2) { cur = it; top = t; }
      }
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) cur = items[items.length - 1];
      if (picked) {
        if (Math.abs(topOf(picked) - topOf(cur)) <= 2) cur = picked;
        else if (moved) picked = null;
      }
      if (cur === current) return;
      current = cur;
      const trail = new Set();
      for (let p = cur.parent; p; p = p.parent) trail.add(p);
      const openFor = cur.level === 3 ? cur.parent : cur;      // the level-2 item whose children show
      items.forEach((it) => {
        it.a.classList.toggle('active', it === cur);
        it.a.classList.toggle('trail', trail.has(it));
        if (it === cur) it.a.setAttribute('aria-current', 'location'); else it.a.removeAttribute('aria-current');
        if (it.fold) it.fold.classList.toggle('open', it === openFor);
      });
      place();
      // keep the current item in sight when the rail itself scrolls
      const r = cur.a.getBoundingClientRect(), t = toc.getBoundingClientRect();
      if (r.top < t.top + 8 || r.bottom > t.bottom - 8) toc.scrollTop += r.top - t.top - t.height / 2;
    };
    let ticking = false;
    window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; update(); }); } }, { passive: true });
    window.addEventListener('resize', () => { update(); place(); });
    if ('ResizeObserver' in window) new ResizeObserver(place).observe(body);   // a fold opening or closing moves the items
    document.addEventListener('langchange', () => requestAnimationFrame(place));
    update();
  }

  /* ---------- Year rail of a list (Publications, News) ----------
     The contents rail of an article, for a list grouped by year: it stays in view, its bar follows the
     scroll, and an item jumps to its year. A year the reader picked stays the current one until they
     scroll again.
     On a narrow screen the same items are a row of pills; one that points at a folded year opens it. */
  function yearRail() {
    const rail = $('.yr-rail:not(.pick)');
    if (!rail) return;
    const body = $('.toc-body', rail), ind = $('.toc-ind', rail);
    const items = $$('a[href^="#"]', rail);
    if (!items.length) return;
    const target = (a) => document.getElementById(a.hash.slice(1));   // looked up each time: the News list is drawn again at the breakpoint
    let current = null, picked = null, moved = false;
    const update = () => {
      // The current year is the last one whose heading has passed a line 150px down the screen. Over the
      // last screenful of the page that line sinks to the foot of the screen, so every year gets its turn,
      // the short last ones included, and nothing jumps when the page ends.
      const vh = window.innerHeight, left = document.documentElement.scrollHeight - vh - window.scrollY;
      const line = 150 + (1 - Math.min(1, Math.max(0, left) / Math.max(1, vh - 150))) * (vh - 230);
      let cur = items[0];
      for (const a of items) { const t = target(a); if (t && t.getBoundingClientRect().top <= line) cur = a; }
      if (picked) { if (moved) picked = null; else cur = picked; }
      if (cur !== current) {
        current = cur;
        items.forEach((a) => {
          a.classList.toggle('active', a === cur);
          if (a === cur) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current');
        });
      }
      slideTo(ind, body, cur);
    };
    rail.addEventListener('click', (e) => {
      const a = e.target.closest('a');
      if (!a) return;
      picked = a; moved = false;
      const t = target(a);
      if (t && t.tagName === 'DETAILS') t.open = true;
      update();
    });
    ['wheel', 'touchmove', 'keydown'].forEach((ev) => window.addEventListener(ev, () => { moved = true; }, { passive: true }));
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    if ('ResizeObserver' in window) new ResizeObserver(update).observe(body);
    update();
  }

  // Visits today, shown by any element marked data-visits (the home page footer has one).
  // A visit is one browser arriving after at least 30 minutes away, or for the first time that day:
  // moving between pages and reloading add nothing. Days run on Pacific time, so every reader sees
  // the same number. The count is kept by a free public counter, one key per day. Only the published
  // site adds to it; a local copy just reads it. If the counter cannot be reached the line stays hidden.
  const VISITS = {
    api: 'https://abacus.jasoncameron.dev',
    space: 'chongjiange-github-io',
    host: 'chongjiange.github.io',
    zone: 'America/Los_Angeles',
    gap: 30 * 60 * 1000
  };

  /* ---------- Reading time: about 230 words (or 400 Chinese characters) a minute, plus a little per figure ---------- */
  function readTime() {
    const out = $('[data-read-time]'), body = $('.ar-main');
    if (OWN || !out || !body) return;
    const text = body.innerText || body.textContent;
    const cjk = (text.match(/[\u3400-\u9fff]/g) || []).length;
    const words = text.replace(/[\u3400-\u9fff]/g, ' ').trim().split(/\s+/).filter(Boolean).length;
    out.textContent = `${Math.max(1, Math.round(cjk / 400 + words / 230 + $$('figure', body).length / 6))} min`;
  }

  function countVisit() {
    const out = $('[data-visits]');
    let day = '';
    try {
      const parts = new Intl.DateTimeFormat('en-US', { timeZone: VISITS.zone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
      const part = (type) => parts.find((p) => p.type === type).value;
      day = `${part('year')}-${part('month')}-${part('day')}`;
    } catch (e) { return; }

    let arrived = false;
    if (location.hostname === VISITS.host && !navigator.webdriver) {
      const now = Date.now();
      let last = null;
      try { last = JSON.parse(localStorage.getItem('visit')); } catch (e) { /* storage blocked or unreadable */ }
      arrived = !last || last.day !== day || now - last.at > VISITS.gap;
      try { localStorage.setItem('visit', JSON.stringify({ day, at: now })); } catch (e) { /* storage blocked */ }
    }
    if (!arrived && !out) return;

    fetch(`${VISITS.api}/${arrived ? 'hit' : 'get'}/${VISITS.space}/${day}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : r.status === 404 ? { value: 0 } : Promise.reject(new Error(String(r.status)))))
      .then(({ value }) => {
        if (!out || !Number.isFinite(value)) return;
        // a bare number: what it counts shows on hover
        out.textContent = value.toLocaleString('en-US');
        out.title = `${value.toLocaleString('en-US')} ${value === 1 ? 'visit' : 'visits'} today`;
        out.hidden = false;
      })
      .catch(() => {});
  }

  // Experiments are local notes: exps/ is in .gitignore and is never published, and the public pages
  // carry no link to it. On this machine only, and only when the folder is really there, a link is
  // added to the top bar. (The experiment pages have their own link, written in their HTML.)
  function localLinks() {
    const nav = $('.topbar .nav');
    if (!nav || $('[data-local]', nav)) return;
    const local = location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || /\.localhost$/.test(location.hostname);
    if (!local) return;
    const href = BASE + 'exps/index.html';
    const add = () => {
      if ($('[data-local]', nav)) return;
      const a = document.createElement('a');
      a.href = href;
      a.textContent = 'Experiments';
      a.setAttribute('data-local', '');
      nav.insertBefore(a, $('.nav-mail', nav));
    };
    // a page opened as a file cannot ask whether another file exists, so there the link is simply shown
    if (location.protocol === 'file:') { add(); return; }
    fetch(href, { method: 'HEAD', cache: 'no-store' }).then((r) => { if (r.ok) add(); }).catch(() => {});
  }

  function init() {
    localLinks();
    render();
    buildToc();
    yearRail();
    readTime();
    lazyVideos();
    countVisit();
    if (location.hash) {
      const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (target) { if (target.tagName === 'DETAILS') target.open = true; target.scrollIntoView(); }
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
