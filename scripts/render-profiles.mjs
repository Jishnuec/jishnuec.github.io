// render-profiles.mjs: Cyberspace profile cards (#csGrid).
// Fields: name, handle, url, platform, order, iconKind (img|text), iconUrl, iconText,
// iconBg, iconBorder, iconColor, hidden?
import { safeUrl, esc } from './lib-text.mjs';

const attr = s => esc(String(s ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'"));

export function renderCard(p) {
  const plat = String(p.platform || '').replace(/[^a-z0-9_-]/gi, '');
  let icon;
  if (p.iconKind === 'img' && p.iconUrl) {
    const t = String(p.iconText || p.name || '?');
    const small = t.length > 3 ? ' style=font-size:.5rem' : '';
    icon = '<div class="cs-icon-box"><img src="' + esc(p.iconUrl) + '" alt="' + esc(p.name) + '" onerror="this.style.display=\'none\';this.parentElement.innerHTML=\'<span class=cs-icon-' + (plat || 'x') + small + '>' + attr(t).replace(/</g, '') + '</span>\'"/></div>';
  } else {
    const box = (p.iconBg ? 'background:' + p.iconBg + ';' : '') + (p.iconBorder ? 'border-color:' + p.iconBorder : '');
    const size = String(p.iconText || '').length > 3 ? '.48rem' : '.58rem';
    icon = '<div class="cs-icon-box"' + (box ? ' style="' + esc(box) + '"' : '') + '><span style="font-family:var(--orb);font-size:' + size + ';font-weight:700;' + (p.iconColor ? 'color:' + esc(p.iconColor) + ';' : '') + 'letter-spacing:1px">' + esc(p.iconText || p.name) + '</span></div>';
  }
  return '<a href="' + esc(safeUrl(p.url)) + '" target="_blank" rel="noopener" class="cs-card" data-platform="' + esc(plat) + '">\n'
    + icon + '\n<div class="cs-info"><div class="cs-name">' + esc(p.name) + '</div><div class="cs-handle">' + esc(p.handle) + '</div></div>\n<div class="cs-arrow">&#x2192;</div>\n</a>';
}

export function renderGrid(items) {
  return '\n' + [...items].sort((a, b) => (Number(a.order) || 99) - (Number(b.order) || 99)).map(renderCard).join('\n') + '\n';
}
