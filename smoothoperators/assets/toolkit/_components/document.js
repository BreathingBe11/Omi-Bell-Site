/* Omi Toolkit · Document export (reusable component): print, PDF and CSV for a tool's deliverable.
   A tool builds one plain document object; this renders it the same way everywhere, so the Week Three
   Systems Plan, Scorecards and the full Business Operating Playbook export consistently.

   doc = { brand, title, business, generated_at (ISO), label (e.g. "Week Two"), sections: [{ part (optional: starts a new part on a new page), title, blocks: [
     { type: 'p', text } | { type: 'list', title, items: [text] } | { type: 'kv', items: [[k, v]] }
     | { type: 'table', title, head: [..], rows: [[..]] } | { type: 'missing', text } ] }] }
   OmiToolkit.ui.doc.html(doc) → HTML string · .print(doc) · .pdf(jsPDF, doc) → Blob · .csv(head, rows) → string · .save(blob, name) */
(function (root) {
  'use strict';
  const T = (root.OmiToolkit = root.OmiToolkit || {});
  T.ui = T.ui || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtDate = iso => { try { return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }); } catch { return ''; } };
  const meta = doc => [doc.label, `Exported ${fmtDate(doc.generated_at)}`].filter(Boolean).join(' · ');

  function block(b) {
    if (b.type === 'p') return `<p>${esc(b.text)}</p>`;
    if (b.type === 'missing') return `<p class="miss">[Not yet established] ${esc(b.text)}</p>`;
    if (b.type === 'kv') return `<dl>${b.items.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
    if (b.type === 'list') return `${b.title ? `<p class="t">${esc(b.title)}</p>` : ''}<ul>${b.items.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
    if (b.type === 'table') return `${b.title ? `<p class="t">${esc(b.title)}</p>` : ''}<table><thead><tr>${b.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${b.rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    return '';
  }
  function html(doc) {
    return `<div class="cover"><p class="brand">${esc(doc.brand || '')}</p><h1>${esc(doc.title)}</h1><p class="biz">${esc(doc.business || '')}</p><p class="meta">${esc(meta(doc))}</p></div>
${doc.sections.map(s => `${s.part ? `<p class="part">${esc(s.part)}</p>` : ''}<section><h2>${esc(s.title)}</h2>${s.blocks.map(block).join('')}</section>`).join('')}`;
  }
  function print(doc) {
    const prev = document.querySelector('.otk-print-root'); if (prev) prev.remove();
    const holder = document.createElement('div');
    holder.className = 'otk-print-root';
    holder.innerHTML = `<div class="otk-print">${html(doc)}</div>`;
    document.body.appendChild(holder);
    document.documentElement.classList.add('otk-printing');
    const done = () => { document.documentElement.classList.remove('otk-printing'); holder.remove(); root.removeEventListener('afterprint', done); };
    root.addEventListener('afterprint', done);
    root.print();
  }
  // Standard PDF fonts cover Latin-1 only: map typographic characters to safe ones.
  const pdfText = t => String(t == null ? '' : t).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/→/g, '->').replace(/…/g, '...').replace(/[•·]/g, '-').replace(/[^\x09\x0A\x0D\x20-\xFF]/g, '');
  function pdf(jsPDF, doc) {
    const p = new jsPDF({ unit: 'pt', format: 'letter' });
    const W = p.internal.pageSize.getWidth(), H = p.internal.pageSize.getHeight(), M = 56, CW = W - M * 2;
    const INK = [19, 41, 61], TEAL = [15, 107, 115], GOLD = [184, 134, 43], MUTED = [91, 102, 112], RED = [163, 41, 44];
    let y = M;
    const color = c => p.setTextColor(c[0], c[1], c[2]);
    const room = h => { if (y + h > H - M) { p.addPage(); y = M; } };
    const text = (t, { size = 10.5, font = 'helvetica', style = 'normal', c = INK, gap = 4, indent = 0 } = {}) => {
      p.setFont(font, style); p.setFontSize(size); color(c);
      for (const ln of p.splitTextToSize(pdfText(t), CW - indent)) { room(size * 1.35); p.text(ln, M + indent, y + size); y += size * 1.35; }
      y += gap;
    };
    p.setFillColor(INK[0], INK[1], INK[2]); p.rect(0, 0, W, H, 'F');
    p.setFillColor(GOLD[0], GOLD[1], GOLD[2]); p.rect(M, 200, 60, 3, 'F');
    p.setFont('helvetica', 'bold'); p.setFontSize(11); p.setTextColor(221, 213, 200); p.text(pdfText(String(doc.brand || '').toUpperCase()), M, 180);
    p.setFont('times', 'normal'); p.setFontSize(34); p.setTextColor(255, 255, 255);
    p.splitTextToSize(pdfText(doc.title), CW).forEach((ln, i) => p.text(ln, M, 250 + i * 40));
    p.setFont('helvetica', 'normal'); p.setFontSize(16); p.text(pdfText(doc.business || ''), M, 350);
    p.setFontSize(10.5); p.setTextColor(221, 213, 200); p.text(pdfText(meta(doc)), M, 380);
    p.addPage(); y = M;
    let first = true;
    for (const s of doc.sections) {
      if (s.part) {
        if (!first) { p.addPage(); y = M; }
        p.setFont('helvetica', 'bold'); p.setFontSize(10); color(TEAL); p.text(pdfText(String(s.part).toUpperCase()), M, y + 10); y += 22;
        p.setFillColor(INK[0], INK[1], INK[2]); p.rect(M, y, CW, 1, 'F'); y += 16;
      }
      first = false;
      room(60);
      p.setFillColor(GOLD[0], GOLD[1], GOLD[2]); p.rect(M, y, 24, 2, 'F'); y += 10;
      text(s.title, { size: 17, font: 'times', gap: 6 });
      for (const b of s.blocks) {
        if (b.type === 'p') text(b.text, { gap: 8 });
        if (b.type === 'missing') text(`[Not yet established] ${b.text}`, { c: RED, style: 'italic', gap: 8 });
        if (b.type === 'kv') { for (const [k, v] of b.items) { text(String(k).toUpperCase(), { size: 8, style: 'bold', c: MUTED, gap: 0 }); text(v, { gap: 5 }); } y += 4; }
        if (b.type === 'list') { if (b.title) text(b.title, { size: 9, style: 'bold', c: TEAL, gap: 2 }); b.items.forEach(t => text(`- ${t}`, { indent: 10, gap: 2 })); y += 6; }
        if (b.type === 'table') {
          room(70);
          if (b.title) text(b.title, { size: 9, style: 'bold', c: TEAL, gap: 2 });
          const cw = CW / b.head.length;
          const row = (cells, bold) => {
            p.setFont('helvetica', bold ? 'bold' : 'normal'); p.setFontSize(9);
            const wrapped = cells.map(c => p.splitTextToSize(pdfText(c), cw - 8));
            const h = Math.max(1, ...wrapped.map(w => w.length)) * 12 + 8;
            room(h);
            if (bold) { p.setFillColor(247, 244, 238); p.rect(M, y, CW, h, 'F'); }
            color(INK); wrapped.forEach((w, i) => w.forEach((ln, j) => p.text(ln, M + i * cw + 4, y + 13 + j * 12)));
            p.setDrawColor(221, 213, 200); p.line(M, y + h, M + CW, y + h); y += h;
          };
          row(b.head, true); b.rows.forEach(r => row(r, false)); y += 10;
        }
      }
      y += 10;
    }
    const n = p.getNumberOfPages();
    for (let i = 2; i <= n; i++) {
      p.setPage(i); p.setFont('helvetica', 'normal'); p.setFontSize(8.5); p.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
      p.text(pdfText(`${doc.business ? `${doc.business} - ` : ''}${doc.title}`), M, H - 30);
      p.text(`Page ${i - 1} of ${n - 1}`, W - M, H - 30, { align: 'right' });
    }
    return p.output('blob');
  }
  // CSV with a byte-order mark so spreadsheet apps (Excel, Numbers, Google Sheets) open it with the right characters.
  function csv(head, rows) {
    const cell = v => { const s = String(v == null ? '' : v); return /[",\n\r]/.test(s) || /^[=+\-@]/.test(s) ? `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"` : s; };
    return `\uFEFF${[head, ...rows].map(r => r.map(cell).join(',')).join('\r\n')}`;
  }
  function save(blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  T.ui.doc = { html, print, pdf, csv, save, pdfText };
})(typeof self !== 'undefined' ? self : this);
