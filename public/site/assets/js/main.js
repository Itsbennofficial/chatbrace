(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  /* ---------- rolling button labels ---------- */
  $$('[data-roll]').forEach(el => {
    const text = el.textContent.trim();
    const row = hidden => {
      const r = document.createElement('span');
      r.className = 'roll__row';
      if (hidden) r.setAttribute('aria-hidden', 'true');
      [...text].forEach((c, i) => {
        const s = document.createElement('span');
        s.className = 'ch';
        s.style.setProperty('--i', i);
        s.textContent = c;
        r.append(s);
      });
      return r;
    };
    el.textContent = '';
    el.append(row(false), row(true));
    el.setAttribute('aria-label', text);
    el.firstChild.setAttribute('aria-hidden', 'true');
  });

  /* ---------- nav: collapse to pill + menu button once scrolled ---------- */
  const nav = $('#nav');
  const setNav = () => nav.classList.toggle('is-compact', scrollY > 60);

  /* ---------- full-screen menu ---------- */
  const menu = $('#menu');
  const menuBtn = $('.nav__menu');
  const setMenu = open => {
    menu.classList.toggle('is-open', open);
    document.body.classList.toggle('menu-open', open);
    menuBtn.setAttribute('aria-expanded', open);
    menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    menu.inert = !open;
    if (open) nav.classList.add('is-compact'); else setNav();
  };
  menuBtn.addEventListener('click', () => setMenu(!menu.classList.contains('is-open')));
  menu.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && menu.classList.contains('is-open')) { setMenu(false); menuBtn.focus(); } });

  /* ---------- reveal on scroll ---------- */
  const io = new IntersectionObserver(entries => entries.forEach(en => {
    if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
  }), { rootMargin: '0px 0px -8% 0px' });
  $$('.rv').forEach(el => io.observe(el));

  /* ---------- typing headlines with a block caret ---------- */
  $$('[data-type]').forEach(h => {
    const thin = h.dataset.type === 'thin';
    const label = h.textContent.replace(/\s+/g, ' ').trim();
    const vis = document.createElement('span');
    vis.setAttribute('aria-hidden', 'true');
    const chars = [];
    const walk = (node, into) => node.childNodes.forEach(n => {
      if (n.nodeName === 'BR') { into.append(document.createElement('br')); return; }
      if (n.nodeType !== 3) return walk(n, into);
      n.textContent.split(/(\s+)/).forEach(part => {
        if (!part) return;
        if (/^\s+$/.test(part)) { into.append(' '); return; }
        const w = document.createElement('span');
        w.style.whiteSpace = 'nowrap';
        [...part].forEach(c => {
          const s = document.createElement('span');
          s.className = 'tc';
          s.textContent = c;
          w.append(s);
          chars.push(s);
        });
        into.append(w);
      });
    });
    walk(h, vis);
    h.textContent = '';
    const sr = document.createElement('span');
    sr.className = 'sr-only';
    sr.textContent = label;
    h.append(sr, vis);

    if (reduce) { chars.forEach(c => c.classList.add('v')); return; }
    const caret = document.createElement('span');
    caret.className = 'caret' + (thin ? ' thin' : '');
    const obs = new IntersectionObserver(([en]) => {
      if (!en.isIntersecting) return;
      obs.disconnect();
      let i = 0;
      const tick = () => {
        chars[i].classList.add('v');
        chars[i].after(caret);
        i++;
        if (i < chars.length) setTimeout(tick, 26);
        else if (thin) caret.classList.add('blink');
        else setTimeout(() => caret.remove(), 700);
      };
      tick();
    }, { threshold: .6 });
    obs.observe(h);
  });

  /* ---------- hero collage: pointer parallax ---------- */
  const collage = $('[data-parallax]');
  if (collage && !reduce && matchMedia('(pointer: fine)').matches) {
    const items = $$('[data-depth]', collage).map(el => ({ el, d: +el.dataset.depth, x: 0, y: 0 }));
    let tx = 0, ty = 0, running = false;
    const loop = () => {
      let moving = false;
      items.forEach(it => {
        it.x = lerp(it.x, tx * it.d, .08);
        it.y = lerp(it.y, ty * it.d, .08);
        if (Math.abs(it.x - tx * it.d) > .05 || Math.abs(it.y - ty * it.d) > .05) moving = true;
        it.el.style.transform = `translate3d(${it.x.toFixed(2)}px, ${it.y.toFixed(2)}px, 0)`;
      });
      running = moving;
      if (moving) requestAnimationFrame(loop);
    };
    addEventListener('pointermove', e => {
      if (scrollY > innerHeight) return;
      tx = (e.clientX / innerWidth - .5) * -1.2;
      ty = (e.clientY / innerHeight - .5) * -1.2;
      if (!running) { running = true; requestAnimationFrame(loop); }
    }, { passive: true });
  }

  /* ---------- zoom sequence ---------- */
  const zoom = $('#zoom');
  const z = zoom && {
    words: $$('.zoom__line .w', zoom),
    line1: $('.zoom__line--1', zoom),
    text: $('.zoom__text', zoom),
    gap: $('.zoom__gap', zoom),
    grid: $('.zoom__grid', zoom),
    center: $('.zoom__grid .center', zoom),
    others: $$('.zoom__grid figure:not(.center)', zoom),
    stage: $('.zoom__stage', zoom),
  };
  const GAP_EM = 2.6;
  const runZoom = () => {
    const r = zoom.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return;
    const p = reduce ? 1 : clamp(-r.top / (r.height - innerHeight));

    // A: words light up one by one
    const a = clamp(p / .2);
    z.words.forEach((w, i) => w.classList.toggle('on', a >= (i + 1) / (z.words.length + 1)));

    // B: first line lifts away, a photo opens between "live" and "events"
    const b = ease(clamp((p - .2) / .22));
    z.line1.style.opacity = 1 - b;
    z.line1.style.transform = `translateY(${-b * .6}em)`;
    z.gap.style.width = `${b * GAP_EM}em`;
    z.gap.style.marginInline = `${.13 + b * .12}em`;

    // C: the photo becomes the centre tile of a grid that zooms out
    const c = clamp((p - .45) / .45);
    if (c <= 0) {
      z.text.style.opacity = 1;
      z.grid.style.opacity = 0;
      return;
    }
    const sr = z.stage.getBoundingClientRect();
    const gr = z.gap.getBoundingClientRect();
    const gw = z.grid.offsetWidth, gh = z.grid.offsetHeight;
    const cw = z.center.offsetWidth;
    const ccx = z.center.offsetLeft + cw / 2, ccy = z.center.offsetTop + z.center.offsetHeight / 2;
    const s0 = gr.width / cw;
    const e = ease(c);
    const s = lerp(s0, 1, e);
    // where the centre tile would land with no translation, vs where the inline photo sits
    const baseX = z.grid.offsetLeft + gw / 2 + s0 * (ccx - gw / 2);
    const baseY = z.grid.offsetTop + gh / 2 + s0 * (ccy - gh / 2);
    const dx0 = (gr.left - sr.left + gr.width / 2) - baseX;
    const dy0 = (gr.top - sr.top + gr.height / 2) - baseY;
    z.grid.style.transform = `translate(${dx0 * (1 - e)}px, ${dy0 * (1 - e)}px) scale(${s})`;
    z.grid.style.opacity = 1;
    z.text.style.opacity = c > .01 ? 0 : 1;
    const o = clamp((c - .25) / .5);
    z.others.forEach(f => { f.style.opacity = o; });
    z.center.style.borderRadius = `${lerp(.18 * parseFloat(getComputedStyle(z.text).fontSize) / s, 20, e)}px`;
  };

  /* ---------- results carousel ---------- */
  const track = $('[data-track]');
  const prev = $('[data-track-prev]'), next = $('[data-track-next]');
  if (track) {
    const step = () => track.firstElementChild.getBoundingClientRect().width + parseFloat(getComputedStyle(track).columnGap || 16);
    prev.addEventListener('click', () => track.scrollBy({ left: -step(), behavior: reduce ? 'auto' : 'smooth' }));
    next.addEventListener('click', () => track.scrollBy({ left: step(), behavior: reduce ? 'auto' : 'smooth' }));
    const upd = () => {
      prev.disabled = track.scrollLeft < 4;
      next.disabled = track.scrollLeft + track.clientWidth > track.scrollWidth - 4;
    };
    track.addEventListener('scroll', upd, { passive: true });
    addEventListener('resize', upd);
    upd();
  }

  /* ---------- industries ---------- */
  const ind = $('.ind');
  const I = ind && {
    stage: $('.ind__stage', ind),
    bgs: $$('.ind__bg img', ind),
    insets: $$('.ind__inset img', ind),
    items: $$('.ind__list li', ind),
    list: $('.ind__list', ind),
    idx: -1,
  };
  const runInd = () => {
    const r = ind.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return;
    const enter = reduce ? 1 : ease(clamp(1 - r.top / innerHeight));
    I.stage.style.setProperty('--inset', `${(1 - enter) * 6}%`);
    I.stage.style.setProperty('--inset-x', `${(1 - enter) * 12}%`);
    const p = clamp(-r.top / (r.height - innerHeight));
    const n = I.items.length;
    const idx = Math.min(n - 1, Math.floor(p * n));
    if (idx === I.idx) return;
    I.idx = idx;
    [I.bgs, I.insets, I.items].forEach(set => set.forEach((el, i) => el.classList.toggle('on', i === idx)));
    const li = I.items[idx];
    I.list.style.transform = `translateY(${-(li.offsetTop + li.offsetHeight / 2)}px)`;
  };

  /* ---------- scroll parallax inside cards ---------- */
  const groups = $$('[data-parallax-scroll]').map(g => ({ g, kids: $$('[data-speed]', g).map(el => ({ el, s: +el.dataset.speed })) }));
  const runParallax = () => {
    if (reduce) return;
    groups.forEach(({ g, kids }) => {
      const r = g.getBoundingClientRect();
      if (r.bottom < -200 || r.top > innerHeight + 200) return;
      const d = (r.top + r.height / 2) - innerHeight / 2;
      kids.forEach(k => { k.el.style.transform = `translate3d(0, ${(d * k.s).toFixed(1)}px, 0)`; });
    });
  };

  /* ---------- case studies: covered cards recede ---------- */
  const cases = $$('.case');
  const runCases = () => {
    if (reduce) return;
    cases.forEach((c, i) => {
      const nx = cases[i + 1];
      if (!nx) return;
      const a = c.getBoundingClientRect(), b = nx.getBoundingClientRect();
      const t = clamp((a.bottom - b.top) / a.height);
      c.style.transform = `scale(${1 - t * .05})`;
      c.style.filter = `brightness(${1 - t * .45})`;
    });
  };

  /* ---------- one rAF-throttled scroll loop ---------- */
  let queued = false;
  const frame = () => {
    queued = false;
    setNav();
    if (z) runZoom();
    if (I) runInd();
    runParallax();
    runCases();
  };
  const request = () => { if (!queued) { queued = true; requestAnimationFrame(frame); } };
  addEventListener('scroll', request, { passive: true });
  addEventListener('resize', () => { if (I) I.idx = -1; request(); });
  frame();

  /* ---------- FAQ: animated open/close, one at a time ---------- */
  $$('[data-faq] .qa').forEach(d => {
    const sum = $('summary', d);
    const body = $('.qa__a', d);
    sum.addEventListener('click', e => {
      e.preventDefault();
      if (d.open) {
        d.classList.remove('is-open');
        const done = () => { d.open = false; body.removeEventListener('transitionend', done); };
        if (reduce) done(); else body.addEventListener('transitionend', done);
      } else {
        $$('[data-faq] .qa[open]').forEach(o => { if (o !== d) { o.classList.remove('is-open'); o.open = false; } });
        d.open = true;
        requestAnimationFrame(() => requestAnimationFrame(() => d.classList.add('is-open')));
      }
    });
  });

  /* ---------- book-a-demo modal ---------- */
  // Only the homepage has the modal. This script runs on every static page,
  // and without the guard it threw a TypeError on all the others — harmless
  // today only because nothing important came after it.
  const modal = $('#demo-modal');
  if (modal) {
    const form = $('form', modal);
    const note = $('.form-note', form);
    $$('[data-demo]').forEach(a => a.addEventListener('click', e => {
      e.preventDefault();
      if (menu.classList.contains('is-open')) setMenu(false);
      note.textContent = ''; note.className = 'form-note';
      modal.showModal();
    }));
    $('[data-close]', modal).addEventListener('click', () => modal.close());
    modal.addEventListener('click', e => { if (e.target === modal) modal.close(); });
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(form));
      if (!data.name.trim() || !/^\S+@\S+\.\S+$/.test(data.email)) {
        note.className = 'form-note err';
        note.textContent = 'Please add your name and a valid work email.';
        return;
      }
      const endpoint = form.dataset.endpoint;
      if (!endpoint) {
        const body = `Name: ${data.name}\nEmail: ${data.email}\nCompany/event: ${data.organization}\nEvent type: ${data.type}`;
        location.href = `mailto:${form.dataset.mailto}?subject=${encodeURIComponent('Demo request')}&body=${encodeURIComponent(body)}`;
        note.className = 'form-note';
        note.textContent = `Your email app should open with the request filled in. If it doesn't, write to ${form.dataset.mailto}.`;
        return;
      }
      const btn = $('button[type=submit]', form);
      btn.disabled = true;
      try {
        const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(data) });
        if (!res.ok) throw new Error(res.status);
        note.className = 'form-note ok';
        note.textContent = "Thanks, we'll be in touch within one working day.";
        form.reset();
      } catch {
        note.className = 'form-note err';
        note.textContent = `That didn't go through. Please try again or email ${form.dataset.mailto}.`;
      } finally {
        btn.disabled = false;
      }
    });
  }

  $$('[data-year]').forEach(el => { el.textContent = new Date().getFullYear(); });
})();
