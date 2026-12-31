// lib-text.mjs
//
// Tiny, safe "Markdown in text" used by every renderer (and by the admin's live preview,
// so it must have no Node-only imports). Everything is HTML-escaped FIRST, then only these
// patterns are turned back into tags:
//   **bold**   *italic*   `code`   [text](https://link)
// Raw HTML typed into a field therefore always shows as plain text, never runs.
//   md(text)             -> <strong> for **bold**
//   md(text,{hl:true})   -> <span class="hl"> for **bold** (the About text's highlight style)

export function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Only these link targets are allowed. Anything else (javascript:, data:, ...) stays plain text.
function safeHref(u) {
  const url = String(u).trim();
  if (/^(https?:\/\/|mailto:|tel:)/i.test(url)) return url;
  if (/^(#|\/|\.\/|\.\.\/)?[\w%~@+=,.\/#?&;-]+$/.test(url) && !/^[a-z][a-z0-9+.-]*:/i.test(url)) return url;
  return null;
}

// For href attributes in the new section renderers: unsafe schemes become '#'.
export function safeUrl(u) { return safeHref(u ?? '') || '#'; }

export function md(text, opts = {}) {
  const src = esc(text);
  // Pull out `code` first so nothing inside it is formatted.
  const parts = src.split(/(`[^`\n]+`)/g);
  const bold = opts.hl ? ['<span class="hl">', '</span>'] : ['<strong>', '</strong>'];
  return parts.map(part => {
    if (/^`[^`\n]+`$/.test(part)) return '<code>' + part.slice(1, -1) + '</code>';
    let t = part;
    t = t.replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (m, label, href) => {
      const clean = href.replace(/&amp;/g, '&');
      const ok = safeHref(clean);
      if (!ok) return m;
      const ext = /^https?:\/\//i.test(ok) ? ' target="_blank" rel="noopener"' : '';
      return '<a href="' + esc(ok) + '"' + ext + '>' + label + '</a>';
    });
    t = t.replace(/\*\*([^*\n]+?)\*\*/g, bold[0] + '$1' + bold[1]);
    t = t.replace(/(^|[^*\w])\*([^*\s][^*\n]*?)\*(?![*\w])/g, '$1<em>$2</em>');
    return t;
  }).join('');
}

export const PIN_MARK = '<span class="pin-mark">&#x1F4CC; Pinned</span>';

// Pinned entries first, then newest first.
export function byPinThenDate(a, b) {
  const p = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
  return p || String(b.date || '').localeCompare(String(a.date || ''));
}
