/* Omi Toolkit · Story player (reusable component), modeled on the Week One Blueprint's "Your Week in Review".
   Plays a short sequence of scenes: one headline per scene, an optional narrative and a few insights.
   Autoplays (each scene timed to its length) unless the person prefers reduced motion; Pause, Previous, Next,
   Replay, scene dots, Skip and "View as one page" are always available. The last scene can carry a call to action.
   No dependencies; the host decides what each scene says (only from saved work: never claim what wasn't done).

   OmiToolkit.ui.story(el, { label, scenes: [{ id, kicker, headline, narrative, insights: [{ label, text, big }], open }],
     skipLabel, onSkip(), cta: { label, run() } }) → { destroy() } */
(function (root) {
  'use strict';
  const T = (root.OmiToolkit = root.OmiToolkit || {});
  T.ui = T.ui || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reduced = () => !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  let seq = 0;

  T.ui.story = function story(el, opts) {
    const id = `otk-st${++seq}`;
    const scenes = opts.scenes || [];
    const st = { i: 0, playing: !reduced(), view: 'story' };
    const tm = { scene: null, tick: null, total: 0, left: 0, started: 0 };
    let gone = false;
    el.classList.add('otk-story-host');

    const duration = sc => {
      const words = `${sc.headline} ${sc.narrative || ''} ${(sc.insights || []).map(x => `${x.label || ''} ${x.text}`).join(' ')}`.split(/\s+/).length;
      return Math.max(5500, Math.min(16000, 2600 + words * 300));
    };
    function stop() { clearTimeout(tm.scene); clearInterval(tm.tick); }
    function schedule() {
      stop();
      if (!st.playing || gone) return;
      tm.started = Date.now();
      tm.scene = setTimeout(() => { if (st.i < scenes.length - 1) { st.i++; render(true); } else { st.playing = false; render(false); } }, tm.left);
      tm.tick = setInterval(() => {
        const bar = el.querySelector('[data-st-bar]');
        if (bar) bar.style.width = `${Math.min(100, ((tm.total - tm.left + (Date.now() - tm.started)) / tm.total) * 100)}%`;
      }, 200);
    }
    function render(fresh) {
      if (gone) return;
      if (st.view === 'page') { renderPage(); return; }
      const sc = scenes[st.i];
      if (fresh) { tm.total = duration(sc); tm.left = tm.total; }
      const anim = !reduced();
      const last = st.i === scenes.length - 1;
      el.innerHTML = `<section class="otk-story${anim ? ' otk-anim' : ''}" aria-roledescription="slideshow" aria-label="${esc(opts.label || 'Story')}">
<div class="otk-st-top"><p class="otk-st-kicker">${esc(sc.kicker || '')}</p>${opts.onSkip ? `<button type="button" class="otk-st-link" data-st-skip>${esc(opts.skipLabel || 'Skip')}</button>` : ''}</div>
<div class="otk-st-scene${sc.open ? ' is-open' : ''}" role="group" aria-roledescription="slide" aria-label="${st.i + 1} of ${scenes.length}">
<h2 class="otk-st-h" tabindex="-1">${anim ? sc.headline.split(' ').map((w, k) => `<span class="otk-st-w" style="animation-delay:${k * 80}ms">${esc(w)}</span>`).join(' ') : esc(sc.headline)}</h2>
${sc.narrative ? `<p class="otk-st-narr">${esc(sc.narrative)}</p>` : ''}
${(sc.insights || []).length ? `<ul class="otk-st-ins">${sc.insights.map((x, k) => `<li style="animation-delay:${500 + k * 300}ms">${x.big ? `<span class="otk-st-big">${esc(x.big)}</span>` : ''}${x.label ? `<span class="otk-st-l">${esc(x.label)}</span>` : ''}<span class="otk-st-t">${esc(x.text)}</span></li>`).join('')}</ul>` : ''}
${last && opts.cta ? `<button type="button" class="otk-st-cta" data-st-cta>${esc(opts.cta.label)}</button>` : ''}</div>
<div class="otk-st-controls"><div class="otk-st-bar" aria-hidden="true"><span data-st-bar style="width:${st.playing ? 0 : 100}%"></span></div>
<div class="otk-st-row"><div class="otk-st-btns"><button type="button" class="otk-st-btn" data-st-prev ${st.i === 0 ? 'disabled' : ''}>Previous</button>
<button type="button" class="otk-st-btn" data-st-toggle aria-pressed="${st.playing}">${st.playing ? 'Pause' : 'Play'}</button>
<button type="button" class="otk-st-btn" data-st-next ${last ? 'disabled' : ''}>Next</button><button type="button" class="otk-st-btn" data-st-replay>Replay</button></div>
<ol class="otk-st-dots" aria-label="Scenes">${scenes.map((s, k) => `<li><button type="button" data-st-dot="${k}" aria-label="Scene ${k + 1}"${k === st.i ? ' aria-current="step"' : ''} class="${s.open ? 'is-open' : ''}"></button></li>`).join('')}</ol>
<button type="button" class="otk-st-link" data-st-page>View as one page</button></div></div></section>`;
      const q = s => el.querySelector(s);
      if (q('[data-st-skip]')) q('[data-st-skip]').addEventListener('click', () => { stop(); opts.onSkip(); });
      if (q('[data-st-cta]')) q('[data-st-cta]').addEventListener('click', () => { stop(); opts.cta.run(); });
      q('[data-st-prev]').addEventListener('click', () => { st.i = Math.max(0, st.i - 1); render(true); });
      q('[data-st-next]').addEventListener('click', () => { st.i = Math.min(scenes.length - 1, st.i + 1); render(true); });
      q('[data-st-replay]').addEventListener('click', () => { st.i = 0; st.playing = !reduced(); render(true); });
      q('[data-st-toggle]').addEventListener('click', () => {
        if (st.playing) { tm.left -= Date.now() - tm.started; st.playing = false; stop(); } else { st.playing = true; if (tm.left <= 0) tm.left = tm.total; }
        render(false); q('[data-st-toggle]').focus();
      });
      el.querySelectorAll('[data-st-dot]').forEach(b => b.addEventListener('click', () => { st.i = Number(b.dataset.stDot); render(true); }));
      q('[data-st-page]').addEventListener('click', () => { stop(); st.view = 'page'; render(); });
      if (fresh) { const h = q('.otk-st-h'); if (h) h.focus({ preventScroll: true }); }
      schedule();
    }
    function renderPage() {
      el.innerHTML = `<section class="otk-story-page" aria-labelledby="${id}-ph"><h2 id="${id}-ph" class="otk-st-ph" tabindex="-1">${esc(opts.label || 'Story')}</h2>
${scenes.map(s => `<article class="otk-st-card${s.open ? ' is-open' : ''}">${s.kicker ? `<p class="otk-st-kicker">${esc(s.kicker)}</p>` : ''}<h3>${esc(s.headline)}</h3>${s.narrative ? `<p>${esc(s.narrative)}</p>` : ''}
${(s.insights || []).length ? `<ul>${s.insights.map(x => `<li>${x.big ? `<strong>${esc(x.big)}</strong> ` : ''}${x.label ? `<strong>${esc(x.label)}:</strong> ` : ''}${esc(x.text)}</li>`).join('')}</ul>` : ''}</article>`).join('')}
<div class="otk-st-row">${opts.cta ? `<button type="button" class="otk-st-cta" data-st-cta>${esc(opts.cta.label)}</button>` : ''}<button type="button" class="otk-st-btn otk-st-btn-dark" data-st-play>Play as a story</button></div></section>`;
      const c = el.querySelector('[data-st-cta]'); if (c) c.addEventListener('click', () => opts.cta.run());
      el.querySelector('[data-st-play]').addEventListener('click', () => { st.view = 'story'; st.i = 0; st.playing = !reduced(); render(true); });
      el.querySelector('.otk-st-ph').focus({ preventScroll: true });
    }
    render(true);
    return { destroy() { gone = true; stop(); } };
  };
})(typeof self !== 'undefined' ? self : this);
