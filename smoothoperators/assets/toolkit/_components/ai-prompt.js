/* Omi Toolkit · "Build an AI prompt" (shared by every tool).
   Wherever a member writes a longer answer, a button builds a ready-to-copy prompt for whatever AI tool they use
   (ChatGPT, Claude, Gemini…). Nothing is sent anywhere: the member copies the prompt, pastes it into their AI,
   then brings back what fits. The prompt carries what they've already written that the AI wouldn't know.

   const A = OmiToolkit.aiPrompt;
   A.button(key, { label?, compact? })      → button HTML (put it next to the field or section)
   A.attach(rootEl, key => ({ title, prompt }) | null)   → delegated clicks; returns detach()
   A.compose({ tool, task, context: [[label, value]…], ask, format, business }) → prompt text */
(function (root) {
  'use strict';
  const T = (root.OmiToolkit = root.OmiToolkit || {});
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clean = v => (Array.isArray(v) ? v.filter(Boolean).join('; ') : String(v == null ? '' : v)).replace(/\s+\n/g, '\n').trim();
  const LABEL = 'Build an AI prompt';
  const SPARK = '<svg class="otk-aip-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>';

  function button(key, { label = LABEL, compact = false } = {}) {
    return `<button type="button" class="otk-aip-btn${compact ? ' is-compact' : ''}" data-aip="${esc(key)}" aria-expanded="false">${SPARK}<span>${esc(label)}</span></button>`;
  }

  // The prompt: who's asking, what they're working on, what they've already written, the question, and how to answer.
  function compose({ tool, task, context = [], ask, format, business } = {}) {
    const facts = context.map(([k, v]) => [k, clean(v)]).filter(([, v]) => v).map(([k, v]) => (v.includes('\n') ? `- ${k}:\n${v.split('\n').map(l => `    ${l}`).join('\n')}` : `- ${k}: ${v}`));
    return [
      `I own a small business${business ? ` (${clean(business)})` : ''} and I'm building its operating foundation with the Smooth Operators program. I'm working in the ${tool}${task ? `, on ${task}` : ''}. Please help me write my answer.`,
      facts.length ? `What I've already written:\n${facts.join('\n')}` : '',
      clean(ask),
      ['How to answer:', format ? `- ${clean(format)}` : '', '- If you need details only I would know, ask me up to 3 short questions first.',
        '- Don’t invent facts about my business, numbers, prices or policies. Put anything I need to fill in inside [brackets].',
        '- Use plain language, in my voice, ready for me to paste and adjust.'].filter(Boolean).join('\n'),
    ].filter(Boolean).join('\n\n');
  }

  function panel(key, { title, prompt }) {
    const id = `otk-aip-${String(key).replace(/[^a-z0-9_-]/gi, '-')}`;
    return `<div class="otk-aip" data-aip-panel="${esc(key)}" id="${id}" role="region" aria-label="${esc(`AI prompt: ${title || 'your answer'}`)}">
<p class="otk-aip-lead"><strong>Your prompt${title ? ` for “${esc(title)}”` : ''}.</strong> Copy it into the AI tool you use (ChatGPT, Claude, Gemini…). Read its answer, then paste what fits into your answer here and make it your own.</p>
<label class="otk-sr" for="${id}-t">Prompt</label><textarea id="${id}-t" class="otk-aip-text" rows="9" data-aip-text>${esc(prompt)}</textarea>
<div class="otk-aip-row"><button type="button" class="otk-aip-copy" data-aip-copy>Copy prompt</button><button type="button" class="otk-aip-close" data-aip-close>Close</button><span class="otk-aip-msg" data-aip-msg role="status" aria-live="polite"></span></div>
<p class="otk-aip-tip">Tip: you get better answers from an AI that already knows the basics of your business.</p></div>`;
  }

  function attach(rootEl, get) {
    function close(btn, p) { if (p) p.remove(); if (btn) { btn.setAttribute('aria-expanded', 'false'); btn.focus(); } }
    async function onClick(e) {
      const open = e.target.closest && e.target.closest('[data-aip]');
      if (open && rootEl.contains(open)) {
        e.preventDefault();
        const key = open.dataset.aip;
        const existing = rootEl.querySelector(`[data-aip-panel="${CSS.escape(key)}"]`);
        if (existing) { close(open, existing); return; }
        const spec = get(key);
        if (!spec || !spec.prompt) return;
        open.insertAdjacentHTML('afterend', panel(key, spec));
        open.setAttribute('aria-expanded', 'true');
        const p = open.nextElementSibling; open.setAttribute('aria-controls', p.id);
        const t = p.querySelector('[data-aip-text]'); if (t) { t.focus({ preventScroll: true }); t.setSelectionRange(0, 0); }
        return;
      }
      const copy = e.target.closest && e.target.closest('[data-aip-copy]');
      if (copy && rootEl.contains(copy)) {
        const p = copy.closest('[data-aip-panel]'); const t = p.querySelector('[data-aip-text]'); const msg = p.querySelector('[data-aip-msg]');
        try { await navigator.clipboard.writeText(t.value); msg.textContent = 'Copied. Paste it into your AI tool.'; }
        catch { t.focus(); t.select(); msg.textContent = 'Press Ctrl+C (or ⌘C) to copy.'; }
        return;
      }
      const x = e.target.closest && e.target.closest('[data-aip-close]');
      if (x && rootEl.contains(x)) { const p = x.closest('[data-aip-panel]'); close(rootEl.querySelector(`[data-aip="${CSS.escape(p.dataset.aipPanel)}"]`), p); }
    }
    function onKey(e) { if (e.key !== 'Escape') return; const p = e.target.closest && e.target.closest('[data-aip-panel]'); if (p) { e.stopPropagation(); close(rootEl.querySelector(`[data-aip="${CSS.escape(p.dataset.aipPanel)}"]`), p); } }
    // Capture phase, so a tool's own delegated click handler never sees these buttons.
    rootEl.addEventListener('click', onClick, true); rootEl.addEventListener('keydown', onKey, true);
    return () => { rootEl.removeEventListener('click', onClick, true); rootEl.removeEventListener('keydown', onKey, true); };
  }

  T.aiPrompt = { button, attach, compose, LABEL };
})(typeof self !== 'undefined' ? self : this);
