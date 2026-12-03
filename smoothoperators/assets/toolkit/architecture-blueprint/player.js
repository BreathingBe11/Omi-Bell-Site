/* Omi Toolkit · Business Architecture Blueprint player (Week 1 milestone).
   Opening → animated Week in Review (8 scenes; autoplay with pause, manual prev/next, progress dots,
   replay, skip; static one-page alternative; reduced motion respected) → the living Blueprint (10 sections,
   source labels, alignment review with accept/revise/dismiss, links to edit in the source tools) → export
   (print, PDF, AI presentation prompt) → closing reflection. Requires engine.js first.

   mount(el, { definition, adapter, related: { profile, leadership }, next, links: { 1..6: url }, loadPdf })
   adapter: load() · save(answers) · submit(answers) · synthesize()? */
(function (root) {
  'use strict';
  const T = (root.OmiToolkit = root.OmiToolkit || {});
  T.tools = T.tools || {};
  const engine = () => (T.engines || {})['architecture-blueprint'];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = o => JSON.parse(JSON.stringify(o || {}));
  const isReadOnlyError = e => e && (e.code === 'read_only' || e.code === 'preview_read_only');
  const fmtDate = iso => { try { return iso ? new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : ''; } catch { return ''; } };
  const reduceMotion = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
  const SOURCE = { input: 'Your input', ai: 'AI interpretation', rule: 'Summary of your input', rec: 'Recommendation' };
  const KIND = { strength: 'Strength', opportunity: 'Opportunity', contradiction: 'Potential contradiction', not_yet: 'Not yet assessed' };
  let seq = 0;

  function mount(el, opts) {
    const E = opts.engine || engine();
    if (!E) throw new Error('Load engine.js before player.js');
    const def = opts.definition;
    const related = opts.related || null;
    const links = opts.links || {};
    const pid = `abp${++seq}`;
    const st = { view: 'opening', scene: 0, playing: false, a: E.normalize(def, {}), server: null, readOnly: false, submitted: false, aiBusy: false, aiTried: null, revising: null, static: false };
    const save = { inflight: null, dirty: false, timer: null };
    const timers = { scene: null, tick: null, started: 0, left: 0, total: 0 };
    let destroyed = false;
    el.classList.add('abp');
    el.innerHTML = '<p class="abp-muted" role="status">Loading…</p>';

    // ------------------------------------------------------------ saving
    function changed(wait) {
      if (st.readOnly) return;
      save.dirty = true; clearTimeout(save.timer);
      save.timer = setTimeout(flush, wait || 0);
    }
    function flush() {
      if (destroyed || !save.dirty || save.inflight || st.readOnly) return;
      save.dirty = false;
      save.inflight = opts.adapter.save(clone(st.a)).then(s => { st.server = s; }, e => { if (isReadOnlyError(e)) st.readOnly = true; else { save.dirty = true; save.timer = setTimeout(flush, 4000); } })
        .finally(() => { save.inflight = null; if (save.dirty) flush(); });
    }
    async function settle() { clearTimeout(save.timer); if (save.dirty) flush(); while (save.inflight) { try { await save.inflight; } catch { /* handled */ } } }

    // ------------------------------------------------------------ AI narrative (background; the rules-based story never waits for it)
    async function synthesize() {
      const sig = E.signature(def, related);
      if (!opts.adapter.synthesize || st.readOnly || st.aiBusy || st.aiTried === sig || (st.a.ai && st.a.ai.sig === sig)) return;
      st.aiBusy = true; st.aiTried = sig; paintAiStatus();
      try {
        const out = await opts.adapter.synthesize();
        if (!destroyed && out && out.sig === sig) { st.a.ai = out; changed(); refreshNarrative(); }
      } catch { /* the written version stands */ }
      st.aiBusy = false; paintAiStatus();
    }
    const aiFresh = () => !!(st.a.ai && st.a.ai.sig === E.signature(def, related));
    function paintAiStatus() {
      const box = el.querySelector('[data-ai-status]');
      if (box) box.innerHTML = st.aiBusy ? '<span class="abp-dot" aria-hidden="true"></span> Personalizing your narrative…' : aiFresh() ? 'Narrative written with AI from your Week One work.' : '';
    }
    function refreshNarrative() {
      if (st.view === 'story') { const n = el.querySelector('[data-narr]'); const sc = E.scenes(def, st.a, related)[st.scene]; if (n && sc) n.textContent = sc.narrative; }
      else if (st.view === 'blueprint' || st.view === 'static') render(true);
    }

    // ------------------------------------------------------------ the architecture drawing (builds up scene by scene)
    function architectureSvg(scs, upto) {
      const g = scs.find(s => s.id === 'growth'), o = scs.find(s => s.id === 'ownership'), d = scs.find(s => s.id === 'decisions'), m = scs.find(s => s.id === 'matters');
      const nodes = (g && g.visual && g.visual.nodes) || [];
      const roles = (o && o.visual && o.visual.roles) || [];
      const vals = (m && m.visual && m.visual.values) || [];
      const decs = (d && d.visual && d.visual.decisions) || [];
      const on = i => (upto >= i ? ' is-on' : '');
      const W = 400, n = Math.max(nodes.length, 1), bw = Math.min(56, (W - 40) / n - 8);
      const nx = i => 20 + (i + 0.5) * ((W - 40) / n);
      const rx = i => 40 + (i + 0.5) * ((W - 80) / Math.max(roles.length, 1));
      const label = (t, max) => (t.length > max ? `${t.slice(0, max - 1)}…` : t);
      return `<svg class="abp-arch" viewBox="0 0 ${W} 300" role="img" aria-label="Your business architecture, built up from this week's work">
<g class="abp-layer${on(1)}" data-layer="foundation"><rect x="20" y="262" width="${W - 40}" height="22" rx="4" class="abp-found"/><text x="${W / 2}" y="277" text-anchor="middle" class="abp-svgt">${esc(label((scs[1].insights[0] && scs[1].insights[0].text) || 'Operations reality', 40))}</text></g>
<g class="abp-layer${on(2)}" data-layer="functions">${nodes.slice(0, 8).map((f, i) => `<g class="abp-node" style="transition-delay:${i * 90}ms"><rect x="${nx(i) - bw / 2}" y="196" width="${bw}" height="56" rx="6" class="${f.me ? 'abp-me' : 'abp-team'}${f.changes ? ' abp-change' : ''}"/><text x="${nx(i)}" y="228" text-anchor="middle" class="abp-svgs">${esc(label(f.name.split(/[ &]/)[0], 9))}</text></g>`).join('')}</g>
<g class="abp-layer${on(3)}" data-layer="leadership"><path d="M20 186 Q ${W / 2} 120 ${W - 20} 186" class="abp-arc"/><text x="${W / 2}" y="142" text-anchor="middle" class="abp-svgt">Leadership</text></g>
<g class="abp-layer${on(4)}" data-layer="roles">${roles.map((r, i) => `<g class="abp-node" style="transition-delay:${i * 110}ms">${(r.functions || []).map(fid => nodes.slice(0, 8).findIndex(f => f.id === fid)).filter(k => k >= 0).map(k => `<line x1="${rx(i)}" y1="108" x2="${nx(k)}" y2="196" class="abp-link"/>`).join('')}<circle cx="${rx(i)}" cy="96" r="12" class="${r.owner ? 'abp-me' : r.future ? 'abp-future' : 'abp-team'}"/><text x="${rx(i)}" y="78" text-anchor="middle" class="abp-svgs">${esc(label(r.title, 14))}</text></g>`).join('')}</g>
<g class="abp-layer${on(5)}" data-layer="decisions">${decs.slice(0, 6).map((x, i) => ({ x, k: roles.findIndex(r => r.id === x.role_id) })).filter(o => o.k >= 0).map(({ x, k }, i) => `<line x1="${W / 2}" y1="36" x2="${rx(k)}" y2="84" class="abp-path ${x.owner ? 'abp-kept' : x.future ? 'abp-planned' : 'abp-given'}" style="transition-delay:${i * 90}ms"/>`).join('')}<circle cx="${W / 2}" cy="30" r="8" class="abp-me"/></g>
<g class="abp-layer${on(6)}" data-layer="values">${vals.slice(0, 4).map((v, i, all) => `<text x="${(W / (all.length + 1)) * (i + 1)}" y="14" text-anchor="middle" class="abp-value" style="transition-delay:${i * 120}ms">${esc(label(v, 16))}</text>`).join('')}</g>
</svg>`;
    }

    // ------------------------------------------------------------ opening
    function renderOpening() {
      const O = def.opening;
      el.innerHTML = `<section class="abp-opening" aria-labelledby="${pid}-oh"><p class="abp-kicker">Week One · ${esc(def.lesson)}</p><h2 id="${pid}-oh" class="abp-title abp-hero" tabindex="-1">${esc(O.headline)}</h2>
${O.body.map(p => `<p class="abp-lede">${esc(p)}</p>`).join('')}<div class="abp-row"><button type="button" class="abp-btn abp-btn-primary" data-play>${esc(O.primary)}</button><button type="button" class="abp-btn abp-btn-secondary" data-bp>${esc(O.secondary)}</button></div>
<p class="abp-small abp-muted" data-ai-status aria-live="polite"></p></section>`;
      el.querySelector('[data-play]').addEventListener('click', () => startStory(0));
      el.querySelector('[data-bp]').addEventListener('click', () => go('blueprint'));
      paintAiStatus();
    }

    // ------------------------------------------------------------ story
    function sceneDuration(sc) { const words = `${sc.headline} ${sc.narrative} ${sc.insights.map(i => `${i.label || ''} ${i.text}`).join(' ')}`.split(/\s+/).length; return Math.max(9000, Math.min(22000, 3500 + words * 330)); }
    function startStory(i) { st.static = false; st.scene = i || 0; st.playing = !reduceMotion(); st.view = 'story'; if (!st.a.story_seen_at) { st.a.story_seen_at = new Date().toISOString(); changed(); } renderStory(true); }
    function stopTimers() { clearTimeout(timers.scene); clearInterval(timers.tick); }
    function schedule() {
      stopTimers();
      if (!st.playing) return;
      timers.started = Date.now();
      timers.scene = setTimeout(() => { if (st.scene < def.scenes.length - 1) { st.scene++; renderStory(true); } else { st.playing = false; renderStory(false); } }, timers.left);
      timers.tick = setInterval(() => { const bar = el.querySelector('[data-scenebar]'); if (bar) bar.style.width = `${Math.min(100, ((timers.total - timers.left + (Date.now() - timers.started)) / timers.total) * 100)}%`; }, 200);
    }
    function renderStory(fresh) {
      const scs = E.scenes(def, st.a, related);
      const sc = scs[st.scene];
      if (fresh) { timers.total = sceneDuration(sc); timers.left = timers.total; }
      const anim = !reduceMotion();
      const words = sc.headline.split(' ');
      el.innerHTML = `<section class="abp-stage${anim ? ' abp-anim' : ''}" aria-roledescription="slideshow" aria-label="Your Week in Review">
<div class="abp-stage-top"><p class="abp-kicker abp-kicker-light">${sc.day ? `Day ${sc.day} · ${esc(sc.tool)}` : 'Week One'}</p><button type="button" class="abp-link abp-link-light" data-skip>Skip to my Blueprint</button></div>
<div class="abp-scene" role="group" aria-roledescription="slide" aria-label="${st.scene + 1} of ${scs.length}: ${esc(sc.label)}">
<div class="abp-scene-text"><h2 class="abp-scene-h" tabindex="-1">${anim ? words.map((w, i) => `<span class="abp-w" style="animation-delay:${i * 90}ms">${esc(w)}</span>`).join(' ') : esc(sc.headline)}</h2>
<p class="abp-narr" data-narr>${esc(sc.narrative)}</p>
${sc.insights.length ? `<ul class="abp-insights">${sc.insights.map((x, i) => `<li class="abp-ins" style="animation-delay:${600 + i * 350}ms">${x.big ? `<span class="abp-big">${esc(x.big)}</span>` : ''}${x.label ? `<span class="abp-ins-l">${esc(x.label)}</span>` : ''}<span class="abp-ins-t">${x.quote ? `“${esc(x.text)}”` : esc(x.text)}</span></li>`).join('')}</ul>` : ''}
${sc.id === 'built' ? `<button type="button" class="abp-btn abp-btn-light" data-tobp>${esc(def.built_action)}</button>` : ''}</div>
<div class="abp-scene-art">${architectureSvg(scs, sc.id === 'built' ? 7 : st.scene)}</div></div>
<div class="abp-controls"><div class="abp-scenebar" aria-hidden="true"><span data-scenebar style="width:${st.playing ? 0 : 100}%"></span></div>
<div class="abp-row abp-row-between"><div class="abp-row"><button type="button" class="abp-cbtn" data-prev ${st.scene === 0 ? 'disabled' : ''}>Previous</button>
<button type="button" class="abp-cbtn" data-toggle aria-pressed="${st.playing}">${st.playing ? 'Pause' : 'Play'}</button>
<button type="button" class="abp-cbtn" data-next ${st.scene === scs.length - 1 ? 'disabled' : ''}>Next</button><button type="button" class="abp-cbtn" data-replay>Replay</button></div>
<ol class="abp-dots" aria-label="Scenes">${scs.map((s, i) => `<li><button type="button" data-dot="${i}" aria-label="Scene ${i + 1}: ${esc(s.label)}"${i === st.scene ? ' aria-current="step"' : ''} class="${s.status === 'open' ? 'is-open' : ''}"></button></li>`).join('')}</ol>
<button type="button" class="abp-link abp-link-light" data-static>View as one page</button></div>
<p class="abp-small abp-muted-light" data-ai-status aria-live="polite"></p></div></section>`;
      const q = s => el.querySelector(s);
      q('[data-skip]').addEventListener('click', () => go('blueprint'));
      const tb = q('[data-tobp]'); if (tb) tb.addEventListener('click', () => go('blueprint'));
      q('[data-prev]').addEventListener('click', () => { st.scene = Math.max(0, st.scene - 1); renderStory(true); });
      q('[data-next]').addEventListener('click', () => { st.scene = Math.min(scs.length - 1, st.scene + 1); renderStory(true); });
      q('[data-replay]').addEventListener('click', () => startStory(0));
      q('[data-toggle]').addEventListener('click', () => { if (st.playing) { timers.left -= Date.now() - timers.started; st.playing = false; stopTimers(); } else { st.playing = true; if (timers.left <= 0) timers.left = timers.total; } renderStory(false); q('[data-toggle]').focus(); });
      el.querySelectorAll('[data-dot]').forEach(b => b.addEventListener('click', () => { st.scene = Number(b.dataset.dot); renderStory(true); }));
      q('[data-static]').addEventListener('click', () => go('static'));
      if (fresh) { const h = q('.abp-scene-h'); if (h) h.focus({ preventScroll: true }); }
      paintAiStatus();
      schedule();
    }
    function renderStatic() {
      const scs = E.scenes(def, st.a, related);
      el.innerHTML = `<section class="abp-static" aria-labelledby="${pid}-sh"><p class="abp-kicker">Your Week in Review</p><h2 id="${pid}-sh" class="abp-title" tabindex="-1">Your Week One story</h2>
<div class="abp-static-art">${architectureSvg(scs, 7)}</div>
${scs.map(s => `<article class="abp-static-scene"><p class="abp-kicker">${s.day ? `Day ${s.day} · ${esc(s.tool)}` : 'Week One'}</p><h3>${esc(s.headline)}</h3><p>${esc(s.narrative)}</p>${s.insights.length ? `<ul>${s.insights.map(x => `<li>${x.big ? `<strong>${esc(x.big)}</strong> ` : ''}${x.label ? `<strong>${esc(x.label)}:</strong> ` : ''}${esc(x.text)}</li>`).join('')}</ul>` : ''}</article>`).join('')}
<div class="abp-row"><button type="button" class="abp-btn abp-btn-primary" data-bp>${esc(def.built_action)}</button><button type="button" class="abp-btn abp-btn-secondary" data-play>Play as a story</button></div></section>`;
      el.querySelector('[data-bp]').addEventListener('click', () => go('blueprint'));
      el.querySelector('[data-play]').addEventListener('click', () => startStory(0));
    }

    // ------------------------------------------------------------ the blueprint
    function blockHtml(b) {
      const src = b.source ? `<span class="abp-src abp-src-${esc(b.source)}">${esc(SOURCE[b.source])}</span>` : '';
      if (b.type === 'p') return `<div class="abp-block">${src}<p>${esc(b.text)}</p></div>`;
      if (b.type === 'quote') return `<div class="abp-block">${src}<blockquote class="abp-quote">${esc(b.text).replace(/\n\n/g, '</p><p>')}</blockquote></div>`;
      if (b.type === 'open') return `<div class="abp-block abp-open"><p>${esc(b.text)}</p>${links[b.day] ? `<a class="abp-link" href="${esc(links[b.day])}">Open Day ${b.day}</a>` : ''}</div>`;
      if (b.type === 'kv') return `<div class="abp-block">${src}<dl class="abp-kv">${b.items.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></div>`;
      if (b.type === 'list' || b.type === 'ol') return `<div class="abp-block">${src}${b.title ? `<p class="abp-bt">${esc(b.title)}</p>` : ''}<${b.type === 'ol' ? 'ol' : 'ul'}>${b.items.map(x => `<li>${esc(x)}</li>`).join('')}</${b.type === 'ol' ? 'ol' : 'ul'}></div>`;
      if (b.type === 'table') return `<div class="abp-block">${src}${b.title ? `<p class="abp-bt">${esc(b.title)}</p>` : ''}<div class="abp-tablewrap" tabindex="0" role="region" aria-label="${esc(b.title || 'Table')}"><table class="abp-table"><thead><tr>${b.head.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${b.rows.map(r => `<tr>${r.map((c, i) => (i ? `<td>${esc(c)}</td>` : `<th scope="row">${esc(c)}</th>`)).join('')}</tr>`).join('')}</tbody></table></div></div>`;
      if (b.type === 'items') return `<div class="abp-block">${src}${b.title ? `<p class="abp-bt">${esc(b.title)}</p>` : ''}<ul class="abp-items">${b.items.map(it => `<li><p class="abp-it-t">${esc(it.title)}</p>${it.meta ? `<p class="abp-small abp-muted">${esc(it.meta)}</p>` : ''}${it.text ? `<p>${esc(it.text)}</p>` : ''}${(it.list || []).length ? `<ul>${it.list.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</li>`).join('')}</ul></div>`;
      if (b.type === 'alignment') return b.dimensions.map(d => `<div class="abp-dim"><h4>${esc(d.label)}</h4><p class="abp-small abp-muted">${esc(d.question)}</p>
${d.items.length ? d.items.map(o => alignItem(o)).join('') : '<p class="abp-small">Nothing to flag here from what you’ve entered.</p>'}</div>`).join('');
      return '';
    }
    function alignItem(o) {
      const rec = o.rec;
      const actionable = o.kind === 'opportunity' || o.kind === 'contradiction';
      const revising = st.revising === o.id;
      const sec = def.sections.find(s => s.id === o.section);
      return `<div class="abp-obs abp-obs-${esc(o.kind)}${rec && rec.status === 'dismissed' ? ' is-dismissed' : ''}" id="${pid}-o-${esc(o.id)}"><p><span class="abp-kind">${esc(KIND[o.kind])}</span>${o.ai ? ' <span class="abp-src abp-src-ai">AI interpretation</span>' : ''}</p>
<p><strong>What we observed:</strong> ${esc(o.observed)}</p>${o.why ? `<p><strong>Why it matters:</strong> ${esc(o.why)}</p>` : ''}${o.meaning ? `<p><strong>What it could mean:</strong> ${esc(o.meaning)}</p>` : ''}
${o.adjustment && o.kind !== 'strength' ? `<div class="abp-rec"><p><span class="abp-src abp-src-rec">Recommendation</span> ${rec && rec.status === 'revised' ? `${esc(rec.text)} <span class="abp-small abp-muted">(your revision)</span>` : esc(o.adjustment)}</p>
${actionable ? (revising ? `<div class="abp-row"><label class="abp-sr" for="${pid}-rv-${esc(o.id)}">Your version of this recommendation</label><input id="${pid}-rv-${esc(o.id)}" type="text" maxlength="400" value="${esc(rec && rec.text ? rec.text : o.adjustment)}" data-revtext="${esc(o.id)}"><button type="button" class="abp-btn abp-btn-sm abp-btn-primary" data-revsave="${esc(o.id)}">Save</button><button type="button" class="abp-link" data-revcancel>Cancel</button></div>`
  : `<div class="abp-row">${rec && rec.status !== 'dismissed' ? `<span class="abp-tag">${rec.status === 'accepted' ? 'Accepted' : 'Revised'}</span>` : ''}${rec && rec.status === 'dismissed' ? '<span class="abp-tag">Dismissed</span>' : ''}
<button type="button" class="abp-btn abp-btn-sm abp-btn-secondary" data-rec="accepted" data-oid="${esc(o.id)}"${rec && rec.status === 'accepted' ? ' aria-pressed="true"' : ''}>Accept<span class="abp-sr">: ${esc(o.adjustment)}</span></button>
<button type="button" class="abp-btn abp-btn-sm abp-btn-secondary" data-revise="${esc(o.id)}">Revise<span class="abp-sr">: ${esc(o.adjustment)}</span></button>
<button type="button" class="abp-link" data-rec="dismissed" data-oid="${esc(o.id)}">${rec && rec.status === 'dismissed' ? 'Dismissed' : 'Dismiss'}<span class="abp-sr">: ${esc(o.adjustment)}</span></button>${rec ? `<button type="button" class="abp-link" data-rec="clear" data-oid="${esc(o.id)}">Undo</button>` : ''}</div>`) : ''}</div>` : ''}
${sec ? `<p class="abp-small"><a class="abp-link" href="#${pid}-s-${esc(sec.id)}">See ${esc(sec.number)}. ${esc(sec.title)}</a></p>` : ''}</div>`;
    }
    function editLinks(s) {
      const out = [];
      if (s.day && links[s.day] && s.edit) out.push(`<a class="abp-btn abp-btn-sm abp-btn-quiet" href="${esc(links[s.day])}">${esc(s.edit)}</a>`);
      if (s.values_day && links[s.values_day] && s.edit_values) out.push(`<a class="abp-btn abp-btn-sm abp-btn-quiet" href="${esc(links[s.values_day])}">${esc(s.edit_values)}</a>`);
      return out.length ? `<div class="abp-edit">${out.join('')}</div>` : '';
    }
    function renderBlueprint(keepScroll) {
      const y = keepScroll ? window.scrollY : 0;
      const doc = E.blueprint(def, st.a, related);
      el.innerHTML = `<section class="abp-bp" aria-labelledby="${pid}-bh">
<header class="abp-bp-head"><p class="abp-kicker">${esc(def.document.brand)} · Week One</p><h2 id="${pid}-bh" class="abp-title" tabindex="-1">${esc(doc.title)}</h2>
${st.editingName || !doc.business ? `<div class="abp-namebox"><label for="${pid}-bn">Business name on your Blueprint</label><div class="abp-row"><input id="${pid}-bn" type="text" maxlength="160" value="${esc(doc.business)}" placeholder="Your business name" data-bname><button type="button" class="abp-btn abp-btn-sm abp-btn-primary" data-bnsave>Save name</button>${doc.business ? '<button type="button" class="abp-link" data-bncancel>Cancel</button>' : ''}</div>
<p class="abp-small abp-muted">Used on your Blueprint, PDF and presentation prompt. It doesn’t change your application.</p></div>`
  : `<p class="abp-bp-biz">${esc(doc.business)} <button type="button" class="abp-link abp-small" data-bnedit>Edit business name</button></p>`}<p class="abp-small abp-muted">Generated ${esc(fmtDate(doc.generated_at))} · Version ${esc(doc.version)}${doc.updated_at ? ` · Last updated ${esc(fmtDate(doc.updated_at))}` : ''}</p>
<p class="abp-small abp-muted" data-ai-status aria-live="polite"></p></header>
<div class="abp-review"><h3>${esc(def.review.headline)}</h3><p>${esc(def.review.body)}</p><p class="abp-legend"><span class="abp-src abp-src-input">Your input</span> <span class="abp-src abp-src-ai">AI interpretation</span> <span class="abp-src abp-src-rec">Recommendation</span></p></div>
<div class="abp-actions-bar" role="group" aria-label="Blueprint actions"><button type="button" class="abp-btn abp-btn-secondary" data-pdf>Download PDF</button><button type="button" class="abp-btn abp-btn-secondary" data-print>Print Blueprint</button><button type="button" class="abp-btn abp-btn-secondary" data-present>Create a Presentation</button><button type="button" class="abp-btn abp-btn-quiet" data-replay>Replay My Week in Review</button><span class="abp-small abp-muted" data-act-msg aria-live="polite"></span></div>
<nav class="abp-toc" aria-label="Blueprint sections"><ol>${doc.sections.map(s => `<li><a href="#${pid}-s-${esc(s.id)}">${esc(s.title)}</a></li>`).join('')}</ol></nav>
${doc.sections.map(s => `<section class="abp-sec" id="${pid}-s-${esc(s.id)}" aria-labelledby="${pid}-sh-${esc(s.id)}"><h3 id="${pid}-sh-${esc(s.id)}"><span class="abp-num">${s.number}</span> ${esc(s.title)}</h3>${s.blocks.map(blockHtml).join('')}${editLinks(s)}</section>`).join('')}
<section class="abp-tocl"><h3>${esc(def.closing.headline)}</h3><p>One last step: a short reflection to close your week.</p><button type="button" class="abp-btn abp-btn-primary" data-closing>Finish my week</button></section></section>`;
      const q = s => el.querySelector(s);
      q('[data-print]').addEventListener('click', () => printBlueprint(E.blueprint(def, st.a, related)));
      q('[data-pdf]').addEventListener('click', downloadPdf);
      q('[data-present]').addEventListener('click', openPresentation);
      q('[data-replay]').addEventListener('click', () => startStory(0));
      q('[data-closing]').addEventListener('click', () => go('closing'));
      const be = q('[data-bnedit]');
      if (be) be.addEventListener('click', () => { st.editingName = true; render(true); q('[data-bname]').focus(); });
      const bs = q('[data-bnsave]');
      if (bs) {
        const saveName = () => { const v = q('[data-bname]').value.trim(); if (!v) { q('[data-bname]').focus(); return; } st.a.business_name = v; st.editingName = false; changed(); render(true); const e2 = el.querySelector('[data-bnedit]'); if (e2) e2.focus(); };
        bs.addEventListener('click', saveName);
        q('[data-bname]').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); saveName(); } });
        const bc = q('[data-bncancel]'); if (bc) bc.addEventListener('click', () => { st.editingName = false; render(true); });
      }
      el.querySelectorAll('[data-rec]').forEach(b => b.addEventListener('click', () => {
        const id = b.dataset.oid;
        if (b.dataset.rec === 'clear') delete st.a.recs[id]; else st.a.recs[id] = { status: b.dataset.rec, text: '' };
        changed(); render(true); const n = el.querySelector(`#${pid}-o-${id} [data-rec]`); if (n) n.focus();
      }));
      el.querySelectorAll('[data-revise]').forEach(b => b.addEventListener('click', () => { st.revising = b.dataset.revise; render(true); const i = el.querySelector(`[data-revtext="${st.revising}"]`); if (i) i.focus(); }));
      el.querySelectorAll('[data-revsave]').forEach(b => b.addEventListener('click', () => { const id = b.dataset.revsave, t = el.querySelector(`[data-revtext="${id}"]`).value.trim(); if (t) st.a.recs[id] = { status: 'revised', text: t }; st.revising = null; changed(); render(true); }));
      el.querySelectorAll('[data-revcancel]').forEach(b => b.addEventListener('click', () => { st.revising = null; render(true); }));
      paintAiStatus();
      if (keepScroll) window.scrollTo(0, y);
    }

    // ------------------------------------------------------------ presentation prompt
    function openPresentation() {
      const P = def.presentation;
      const dlg = document.createElement('dialog');
      dlg.className = 'abp abp-dialog';
      dlg.setAttribute('aria-labelledby', `${pid}-ph`);
      const prefs = { purpose: 'leadership', slides: '', colors: '', tone: '', include_private: undefined };
      const build = () => E.presentationPrompt(def, st.a, related, prefs);
      dlg.innerHTML = `<div class="abp-dlg"><div class="abp-row abp-row-between"><h2 id="${pid}-ph">${esc(P.headline)}</h2><button type="button" class="abp-link" data-close>Close</button></div><p>${esc(P.body)}</p>
<fieldset class="abp-fs"><legend>What’s it for? <span class="abp-opt">(optional)</span></legend><div class="abp-choices">${P.purposes.map(p => `<label class="abp-choice"><input type="radio" name="${pid}-pp" value="${esc(p.id)}"${p.id === prefs.purpose ? ' checked' : ''}><span>${esc(p.label)}</span></label>`).join('')}</div></fieldset>
<div class="abp-three"><div class="abp-field"><label for="${pid}-ps">Slides <span class="abp-opt">(optional)</span></label><input id="${pid}-ps" type="number" min="3" max="60" data-pref="slides"></div>
<div class="abp-field"><label for="${pid}-pc">Brand colors <span class="abp-opt">(optional)</span></label><input id="${pid}-pc" type="text" maxlength="200" placeholder="e.g. navy #13293D, gold #B8862B" data-pref="colors"></div>
<div class="abp-field"><label for="${pid}-pt">Tone <span class="abp-opt">(optional)</span></label><select id="${pid}-pt" data-pref="tone"><option value="">No preference</option>${P.tones.map(t => `<option>${esc(t)}</option>`).join('')}</select></div></div>
<label class="abp-check"><input type="checkbox" data-private> Include operational gaps and private recommendations</label><p class="abp-small abp-muted">Leave this off for employees, partners or anyone outside your leadership team.</p>
<label for="${pid}-pr" class="abp-bt">Your prompt</label><textarea id="${pid}-pr" rows="12" data-prompt></textarea>
<div class="abp-row"><button type="button" class="abp-btn abp-btn-primary" data-copy>Copy Prompt</button><button type="button" class="abp-btn abp-btn-secondary" data-dl>Download Prompt as Text</button><button type="button" class="abp-btn abp-btn-quiet" data-regen>Regenerate Prompt</button><span class="abp-small abp-muted" data-msg aria-live="polite"></span></div>
<p class="abp-small abp-muted">${esc(P.note)}</p></div>`;
      document.body.appendChild(dlg);
      const q = s => dlg.querySelector(s);
      const priv = q('[data-private]');
      const syncPrivate = () => { priv.checked = (P.purposes.find(p => p.id === prefs.purpose) || {}).private_default; prefs.include_private = priv.checked; };
      const regen = () => { q('[data-prompt]').value = build(); };
      syncPrivate(); regen();
      dlg.querySelectorAll(`[name="${pid}-pp"]`).forEach(r => r.addEventListener('change', () => { prefs.purpose = r.value; syncPrivate(); regen(); }));
      dlg.querySelectorAll('[data-pref]').forEach(i => i.addEventListener('input', () => { prefs[i.dataset.pref] = i.value; regen(); }));
      priv.addEventListener('change', () => { prefs.include_private = priv.checked; regen(); });
      q('[data-regen]').addEventListener('click', () => { regen(); q('[data-msg]').textContent = 'Prompt regenerated from your latest blueprint.'; });
      q('[data-copy]').addEventListener('click', async () => { try { await navigator.clipboard.writeText(q('[data-prompt]').value); q('[data-msg]').textContent = 'Copied. Paste it into your AI platform.'; } catch { q('[data-prompt]').select(); q('[data-msg]').textContent = 'Select all and copy the prompt.'; } });
      q('[data-dl]').addEventListener('click', () => saveFile(new Blob([q('[data-prompt]').value], { type: 'text/plain' }), `${slug()}-presentation-prompt.txt`));
      const close = () => { dlg.close(); dlg.remove(); const b = el.querySelector('[data-present]'); if (b) b.focus(); };
      q('[data-close]').addEventListener('click', close);
      dlg.addEventListener('cancel', e => { e.preventDefault(); close(); });
      if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
      q('[data-close]').focus();
    }
    const slug = () => (E.blueprint(def, st.a, related).business || 'business').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'business';
    function saveFile(blob, name) { const a2 = document.createElement('a'); a2.href = URL.createObjectURL(blob); a2.download = name; document.body.appendChild(a2); a2.click(); a2.remove(); setTimeout(() => URL.revokeObjectURL(a2.href), 2000); }

    // ------------------------------------------------------------ PDF (host loads jsPDF on demand)
    async function downloadPdf() {
      const msg = el.querySelector('[data-act-msg]');
      if (!opts.loadPdf) { printBlueprint(E.blueprint(def, st.a, related)); return; }
      if (msg) msg.textContent = 'Preparing your PDF…';
      try {
        const jsPDF = await opts.loadPdf();
        const blob = pdfDocument(jsPDF, E.blueprint(def, st.a, related));
        saveFile(blob, `${slug()}-business-architecture-blueprint.pdf`);
        if (msg) msg.textContent = 'PDF downloaded.';
      } catch (e) { if (msg) msg.textContent = 'The PDF couldn’t be created here. Use Print Blueprint and choose Save as PDF.'; }
    }

    // ------------------------------------------------------------ closing
    function renderClosing() {
      const C = def.closing, r = st.a.reflection;
      const done = !!(r.saved_at && st.submitted);
      el.innerHTML = `<section class="abp-closing" aria-labelledby="${pid}-ch"><p class="abp-kicker">Week One</p><h2 id="${pid}-ch" class="abp-title abp-hero" tabindex="-1">${esc(C.headline)}</h2>
<div class="abp-field"><label for="${pid}-rf">${esc(C.reflection)}</label><textarea id="${pid}-rf" rows="5" maxlength="${def.limits.text}" data-rf>${esc(r.text)}</textarea></div>
<div class="abp-field"><label for="${pid}-cm"><strong>${esc(C.action_label)}:</strong> ${esc(C.action)}</label><input id="${pid}-cm" type="text" maxlength="${def.limits.short}" value="${esc(r.commitment)}" data-cm></div>
<p class="abp-small abp-muted">Saved with your blueprint and added to My Journal.</p>
<div class="abp-missing" data-missing role="alert" hidden></div>
<div class="abp-row"><button type="button" class="abp-btn abp-btn-secondary" data-back>Back to my Blueprint</button><button type="button" class="abp-btn abp-btn-primary" data-save>${done ? 'Save changes' : 'Save my reflection'}</button></div>
<p class="abp-error" data-error role="alert" hidden></p>
${done ? `<div class="abp-transition"><p>${esc(C.transition)}</p></div>${opts.next ? nextHtml(opts.next) : ''}` : ''}</section>`;
      const q = s => el.querySelector(s);
      q('[data-rf]').addEventListener('input', e => { st.a.reflection.text = e.target.value; changed(1200); });
      q('[data-cm]').addEventListener('input', e => { st.a.reflection.commitment = e.target.value; changed(1200); });
      q('[data-back]').addEventListener('click', () => go('blueprint'));
      q('[data-save]').addEventListener('click', async () => {
        const v = E.validateSubmit(def, st.a);
        if (!v.complete) { const m = q('[data-missing]'); m.hidden = false; m.innerHTML = `<ul>${v.missing.map(x => `<li>${esc(x.label)}</li>`).join('')}</ul>`; (v.missing[0].id === 'reflection' ? q('[data-rf]') : q('[data-cm]')).focus(); return; }
        const btn = q('[data-save]'); btn.disabled = true; btn.textContent = 'Saving…';
        st.a.reflection.saved_at = new Date().toISOString();
        await settle();
        try { if (!st.readOnly) { st.server = await opts.adapter.submit(clone(st.a)); if (st.server && st.server.answers) st.a = E.normalize(def, st.server.answers); } }
        catch (e) { if (!isReadOnlyError(e)) { btn.disabled = false; btn.textContent = 'Save my reflection'; const er = q('[data-error]'); er.hidden = false; er.textContent = `${(e && e.message) || 'That didn’t save.'} Your words are still here; try again.`; return; } st.readOnly = true; }
        st.submitted = true; renderClosing(); const t = el.querySelector('.abp-transition'); if (t) t.scrollIntoView({ block: 'center' });
        const c = el.querySelector('[data-complete]') || el.querySelector('.abp-title'); if (c) c.focus();
        if (opts.onComplete) try { opts.onComplete({ answers: clone(st.a), server: st.server }); } catch { /* host */ }
      });
      wireComplete();
    }
    function nextHtml(n) {
      const c = n.complete;
      const done = `<p class="abp-done" role="status"><span aria-hidden="true">✓</span> ${esc((c && c.done_text) || 'Done.')}</p>`;
      return `<section class="abp-next"><h3>${esc(n.heading || 'What’s next')}</h3>${n.body ? `<p>${esc(n.body)}</p>` : ''}
<div class="abp-row">${c ? `<span data-complete-box>${c.completed ? done : `<button type="button" class="abp-btn abp-btn-primary" data-complete>${esc(c.label)}</button>`}</span>` : ''}${(n.actions || []).map(a2 => `<a class="abp-btn abp-btn-secondary" href="${esc(a2.href)}">${esc(a2.label)}</a>`).join(' ')}</div>
<p class="abp-error" data-complete-error role="alert" hidden></p></section>`;
    }
    function wireComplete() {
      const c = opts.next && opts.next.complete;
      const btn = el.querySelector('[data-complete]');
      if (!c || !btn) return;
      const err = el.querySelector('[data-complete-error]');
      btn.addEventListener('click', async () => {
        btn.disabled = true; btn.textContent = 'Saving…'; err.hidden = true;
        try { await c.run(); c.completed = true; el.querySelector('[data-complete-box]').innerHTML = `<p class="abp-done" role="status"><span aria-hidden="true">✓</span> ${esc(c.done_text || 'Done.')}</p>`; }
        catch (e) { btn.disabled = false; btn.textContent = c.label; err.hidden = false; err.textContent = isReadOnlyError(e) ? 'Preview: days aren’t marked complete here.' : `${(e && e.message) || 'That didn’t save.'} Try again.`; }
      });
    }

    // ------------------------------------------------------------ navigation
    function go(view) { stopTimers(); st.playing = false; st.view = view; st.a.step = view === 'static' ? 'story' : view; changed(500); render(); const h = el.querySelector('.abp-title, .abp-scene-h'); if (h) { h.focus({ preventScroll: true }); el.scrollIntoView({ block: 'start' }); } }
    function render(keepScroll) {
      if (destroyed) return;
      if (st.view === 'story') renderStory(false);
      else ({ opening: renderOpening, static: renderStatic, blueprint: () => renderBlueprint(keepScroll), closing: renderClosing }[st.view] || renderOpening)();
    }
    const onVis = () => { if (document.hidden && st.view === 'story' && st.playing) { timers.left -= Date.now() - timers.started; st.playing = false; stopTimers(); renderStory(false); } };
    document.addEventListener('visibilitychange', onVis);
    (async () => {
      try {
        const s = await opts.adapter.load();
        if (destroyed) return;
        st.server = s;
        st.a = E.normalize(def, s && s.answers ? s.answers : {});
        st.submitted = !!(s && s.submitted_at);
        // Returning members go straight to their latest blueprint, with Replay available.
        st.view = st.a.story_seen_at || st.submitted ? (st.a.step === 'closing' ? 'closing' : 'blueprint') : 'opening';
        render();
        synthesize();
      } catch (e) {
        if (isReadOnlyError(e)) { st.readOnly = true; render(); return; }
        el.innerHTML = `<div class="abp-error" role="alert"><p>${esc((e && e.message) || 'Your blueprint couldn’t load.')}</p></div>`;
      }
    })();
    function destroy() { destroyed = true; stopTimers(); clearTimeout(save.timer); document.removeEventListener('visibilitychange', onVis); }
    return { destroy, getAnswers: () => clone(st.a), flush: settle };
  }

  // ------------------------------------------------------------ print & PDF (shared document rendering)
  function docHtml(doc, { cover = true } = {}) {
    const E = engine();
    const b = (x) => {
      if (x.type === 'p' || x.type === 'open') return `<p>${esc(x.text)}</p>`;
      if (x.type === 'quote') return `<blockquote>${esc(x.text)}</blockquote>`;
      if (x.type === 'kv') return `<dl>${x.items.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
      if (x.type === 'list' || x.type === 'ol') return `${x.title ? `<p class="t">${esc(x.title)}</p>` : ''}<${x.type === 'ol' ? 'ol' : 'ul'}>${x.items.map(i => `<li>${esc(i)}</li>`).join('')}</${x.type === 'ol' ? 'ol' : 'ul'}>`;
      if (x.type === 'table') return `${x.title ? `<p class="t">${esc(x.title)}</p>` : ''}<table><thead><tr>${x.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${x.rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
      if (x.type === 'items') return `${x.title ? `<p class="t">${esc(x.title)}</p>` : ''}${x.items.map(i => `<div class="it"><p class="it-t">${esc(i.title)}${i.meta ? ` <span class="m">· ${esc(i.meta)}</span>` : ''}</p>${i.text ? `<p>${esc(i.text)}</p>` : ''}${(i.list || []).length ? `<ul>${i.list.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}</div>`).join('')}`;
      if (x.type === 'alignment') return x.dimensions.map(d => `<p class="t">${esc(d.label)}</p>${d.items.filter(o => !(o.rec && o.rec.status === 'dismissed')).map(o => `<div class="it"><p class="it-t">${esc(KIND[o.kind])}</p><p>${esc(o.observed)}</p>${o.adjustment && o.kind !== 'strength' ? `<p><em>Adjustment:</em> ${esc(o.rec && o.rec.status === 'revised' ? o.rec.text : o.adjustment)}</p>` : ''}</div>`).join('') || '<p>Nothing to flag.</p>'}`).join('');
      return '';
    };
    return `${cover ? `<div class="cover"><p class="brand">${esc(doc.brand)}</p><h1>${esc(doc.title)}</h1><p class="biz">${esc(doc.business || '')}</p><p class="meta">Week One · Generated ${esc(fmtDate(doc.generated_at))} · Version ${esc(doc.version)}</p></div>` : ''}
${doc.sections.map(s => `<section><h2>${s.number}. ${esc(s.title)}</h2>${s.blocks.map(b).join('')}</section>`).join('')}`;
  }
  function printBlueprint(doc) {
    const prev = document.querySelector('.abp-print-root'); if (prev) prev.remove();
    const holder = document.createElement('div');
    holder.className = 'abp-print-root';
    holder.innerHTML = `<div class="abp-print">${docHtml(doc)}</div>`;
    document.body.appendChild(holder);
    document.documentElement.classList.add('abp-printing');
    const done = () => { document.documentElement.classList.remove('abp-printing'); holder.remove(); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    window.print();
  }
  // Standard PDF fonts cover Latin-1 only: map typographic characters to safe ones.
  const pdfText = t => String(t == null ? '' : t).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/→/g, '->').replace(/…/g, '...').replace(/[•·]/g, '-').replace(/✓/g, '').replace(/[^\x09\x0A\x0D\x20-\xFF]/g, '');
  function pdfDocument(jsPDF, doc) {
    const pdf = new jsPDF({ unit: 'pt', format: 'letter' });
    const W = pdf.internal.pageSize.getWidth(), H = pdf.internal.pageSize.getHeight(), M = 56, CW = W - M * 2;
    const INK = [19, 41, 61], TEAL = [15, 107, 115], GOLD = [184, 134, 43], MUTED = [91, 102, 112];
    let y = M;
    const color = c => pdf.setTextColor(c[0], c[1], c[2]);
    const room = h => { if (y + h > H - M) { pdf.addPage(); y = M; } };
    const text = (t, { size = 10.5, font = 'helvetica', style = 'normal', c = INK, gap = 4, indent = 0, width } = {}) => {
      pdf.setFont(font, style); pdf.setFontSize(size); color(c);
      const lines = pdf.splitTextToSize(pdfText(t), (width || CW) - indent);
      for (const ln of lines) { room(size * 1.35); pdf.text(ln, M + indent, y + size); y += size * 1.35; }
      y += gap;
    };
    // Cover
    pdf.setFillColor(INK[0], INK[1], INK[2]); pdf.rect(0, 0, W, H, 'F');
    pdf.setFillColor(GOLD[0], GOLD[1], GOLD[2]); pdf.rect(M, 200, 60, 3, 'F');
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(11); pdf.setTextColor(221, 213, 200); pdf.text(pdfText(doc.brand.toUpperCase()), M, 180);
    pdf.setFont('times', 'normal'); pdf.setFontSize(34); pdf.setTextColor(255, 255, 255);
    pdf.splitTextToSize(pdfText(doc.title), CW).forEach((ln, i) => pdf.text(ln, M, 250 + i * 40));
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(16); pdf.text(pdfText(doc.business || ''), M, 350);
    pdf.setFontSize(10.5); pdf.setTextColor(221, 213, 200); pdf.text(pdfText(`Week One - Generated ${fmtDate(doc.generated_at)} - Version ${doc.version}`), M, 380);
    pdf.addPage(); y = M;
    for (const s of doc.sections) {
      room(60);
      pdf.setFillColor(GOLD[0], GOLD[1], GOLD[2]); pdf.rect(M, y, 24, 2, 'F'); y += 10;
      text(`${s.number}. ${s.title}`, { size: 17, font: 'times', c: INK, gap: 6 });
      for (const x of s.blocks) {
        if (x.type === 'p' || x.type === 'open') text(x.text, { gap: 8 });
        if (x.type === 'quote') { text(x.text, { font: 'times', style: 'italic', size: 12, indent: 12, gap: 8 }); }
        if (x.type === 'kv') { for (const [k, v] of x.items) { text(k.toUpperCase(), { size: 8, style: 'bold', c: MUTED, gap: 0 }); text(v, { gap: 5 }); } y += 4; }
        if (x.type === 'list' || x.type === 'ol') { if (x.title) text(x.title, { size: 9, style: 'bold', c: TEAL, gap: 2 }); x.items.forEach((t, i) => text(`${x.type === 'ol' ? `${i + 1}.` : '-'} ${t}`, { indent: 10, gap: 2 })); y += 6; }
        if (x.type === 'items') { if (x.title) text(x.title, { size: 9, style: 'bold', c: TEAL, gap: 2 }); for (const it of x.items) { room(40); text(it.title, { style: 'bold', gap: 1 }); if (it.meta) text(it.meta, { size: 9, c: MUTED, gap: 1 }); if (it.text) text(it.text, { gap: 2 }); for (const l of it.list || []) text(`- ${l}`, { indent: 10, gap: 1 }); y += 6; } }
        if (x.type === 'table') {
          room(70); // keep the header with at least one row
          if (x.title) text(x.title, { size: 9, style: 'bold', c: TEAL, gap: 2 });
          const cw = CW / x.head.length;
          const row = (cells, bold) => {
            pdf.setFont('helvetica', bold ? 'bold' : 'normal'); pdf.setFontSize(9);
            const wrapped = cells.map(c => pdf.splitTextToSize(pdfText(c), cw - 8));
            const h = Math.max(...wrapped.map(w => w.length)) * 12 + 8;
            room(h);
            if (bold) { pdf.setFillColor(247, 244, 238); pdf.rect(M, y, CW, h, 'F'); }
            color(INK); wrapped.forEach((w, i) => w.forEach((ln, j) => pdf.text(ln, M + i * cw + 4, y + 13 + j * 12)));
            pdf.setDrawColor(221, 213, 200); pdf.line(M, y + h, M + CW, y + h); y += h;
          };
          row(x.head, true); x.rows.forEach(r => row(r, false)); y += 10;
        }
        if (x.type === 'alignment') for (const d of x.dimensions) {
          room(40); text(d.label, { size: 11, style: 'bold', c: TEAL, gap: 2 });
          const items = d.items.filter(o => !(o.rec && o.rec.status === 'dismissed'));
          if (!items.length) text('Nothing to flag.', { c: MUTED, gap: 6 });
          for (const o of items) { text(`${KIND[o.kind]}: ${o.observed}`, { gap: 2, indent: 8 }); if (o.adjustment && o.kind !== 'strength') text(`Adjustment: ${o.rec && o.rec.status === 'revised' ? o.rec.text : o.adjustment}`, { size: 9.5, c: MUTED, indent: 8, gap: 6 }); }
        }
      }
      y += 10;
    }
    const n = pdf.getNumberOfPages();
    for (let i = 2; i <= n; i++) {
      pdf.setPage(i); pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8.5); pdf.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
      pdf.text(pdfText(`${doc.business ? `${doc.business} - ` : ''}${doc.title}`), M, H - 30);
      pdf.text(`Page ${i - 1} of ${n - 1}`, W - M, H - 30, { align: 'right' });
    }
    return pdf.output('blob');
  }

  // Admin: read-only view of a member's blueprint state.
  function mountReadOnly(el, { definition: def, response, related } = {}) {
    const E = engine();
    const a = E.normalize(def, (response || {}).answers || {});
    el.classList.add('abp', 'abp-readonly');
    el.innerHTML = `<p>${esc(def.title)} · <strong>${esc({ not_started: 'Not started', in_progress: 'In progress', completed: 'Reflection saved' }[(response || {}).status] || '')}</strong></p>
${a.reflection.text ? `<p><strong>Reflection:</strong> ${esc(a.reflection.text)}</p>` : ''}${a.reflection.commitment ? `<p><strong>Seven-day change:</strong> ${esc(a.reflection.commitment)}</p>` : ''}
<p>${Object.keys(a.recs).length} recommendation${Object.keys(a.recs).length === 1 ? '' : 's'} reviewed.</p>`;
  }

  T.tools['architecture-blueprint'] = { id: 'architecture-blueprint', schema_version: 1, mount, mountReadOnly, docHtml, pdfDocument, printBlueprint };
})(typeof self !== 'undefined' ? self : this);
