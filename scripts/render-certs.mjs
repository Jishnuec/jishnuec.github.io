// render-certs.mjs: Education & Certifications grid (#eduGrid).
// Fields: name, issuer, status (earned|degree|progress), icon, imageUrl|null, dateLabel, dateText,
// dateISO, priority, priorityTag|null, description, tags[], certUrl|null, note|null, hidden?
import { safeUrl, esc, md } from './lib-text.mjs';

const CHECK = c => '<div class="cert-check-badge"><svg viewBox="0 0 20 20" width="16" height="16"><circle cx="10" cy="10" r="9" fill="var(--bg2)" stroke="var(--' + c + ')" stroke-width="1.5"/><path d="M5.5 10.5l3 3 6-6.5" fill="none" stroke="var(--' + c + ')" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></div>';
const ARROW = '<svg width="11" height="11" viewBox="0 0 12 12" fill="none"><path d="M2 10L10 2M10 2H4M10 2V8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const STATUS = { earned: ['earned', 'Earned', 'g'], degree: ['degree', 'Completed', 'cyan'], progress: ['progress', 'In Progress', null] };

export function renderCert(c, i) {
  const [cls, label, check] = STATUS[c.status] || STATUS.earned;
  const pr = Number(c.priority) || i + 1;
  const tag = c.priorityTag || '// Priority ' + String(pr).padStart(2, '0');
  const icon = c.imageUrl
    ? '<div class="cert-icon cert-icon-img"><img src="' + esc(c.imageUrl) + '" alt="' + esc(c.name) + '" onerror="this.parentElement.textContent=\'' + esc(String(c.icon || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'")) + '\'"/></div>'
    : '<div class="cert-icon">' + esc(c.icon || '') + '</div>';
  let h = '<div class="cert-box rv" data-d="' + ((i % 3) + 1) + '" data-priority="' + pr + '" data-date="' + esc(c.dateISO || '') + '">';
  h += '<div class="cert-box-top"><div class="cert-icon-wrap">' + icon + (check ? CHECK(check) : '') + '</div>';
  h += '<div class="cert-status-badge ' + cls + '"><span class="cert-status-dot"></span>' + label + '</div></div>';
  h += '<div class="cert-priority-tag">' + esc(tag) + '</div>';
  h += '<div class="cert-name">' + esc(c.name) + '</div>';
  h += '<div class="cert-issuer">' + esc(c.issuer) + '</div>';
  h += '<div class="cert-date-row"><span class="cert-date-label">' + esc(c.dateLabel) + '</span><span class="cert-date-val">' + esc(c.dateText) + '</span></div>';
  h += '<p class="cert-desc">' + md(c.description) + '</p>';
  h += '<div class="cert-tags">' + (c.tags || []).map(t => '<span class="cert-tag">' + esc(t) + '</span>').join('') + '</div>';
  if (c.certUrl) h += '<a href="' + esc(safeUrl(c.certUrl)) + '" target="_blank" class="cert-view-btn" onclick="celebrateBadge(event)"><span>View Certificate</span>' + ARROW + '</a>';
  else if (c.note) h += '<div class="cert-pending-note">' + esc(c.note) + '</div>';
  return h + '</div>';
}

export function renderGrid(items) {
  const sorted = [...items].sort((a, b) => (Number(a.priority) || 99) - (Number(b.priority) || 99));
  return '\n' + sorted.map(renderCert).join('\n\n') + '\n';
}
