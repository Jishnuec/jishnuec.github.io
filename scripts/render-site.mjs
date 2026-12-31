// render-site.mjs: About and Contact (single documents in the "site" collection, ids "about" and "contact").
// about:   paragraphs[] (**word** = highlight), info[{icon,label,value,href,color}]
// contact: line1, highlight, line2, sub, cards[{icon,label,value,href}]
import { esc, md, safeUrl } from './lib-text.mjs';

const find = (items, id) => items.find(i => i.id === id) || {};
const VAR = { green: 'g', cyan: 'cyan', amber: 'amber', red: 'red', purple: 'purple' };

export function renderAboutText(items) {
  const a = find(items, 'about');
  return '\n' + (a.paragraphs || []).map((p, i) => '<p class="ap rv" data-d="' + Math.min(i + 1, 3) + '">' + md(p, { hl: true }) + '</p>').join('\n') + '\n';
}

export function renderAboutInfo(items) {
  const a = find(items, 'about');
  return '\n' + (a.info || []).map(x => {
    const st = VAR[x.color] ? ' style="color:var(--' + VAR[x.color] + ')"' : '';
    const ext = /^https?:/i.test(x.href || '') ? ' target="_blank"' : '';
    const shown = esc(x.value).replace('@', /^mailto:/i.test(x.href || '') ? '<br>@' : '@');
    const val = x.href ? '<a href="' + esc(safeUrl(x.href)) + '"' + ext + '>' + shown + '</a>' : shown;
    return '<div class="ii"><div class="ik">' + esc((x.icon ? x.icon + ' ' : '') + x.label) + '</div><div class="iv"' + st + '>' + val + '</div></div>';
  }).join('\n') + '\n';
}

export function renderContactTop(items) {
  const c = find(items, 'contact');
  return '\n<div class="cbig">' + esc(c.line1) + '<br><span>' + esc(c.highlight) + '</span> ' + esc(c.line2) + '</div>\n<div class="csub">' + esc(c.sub) + '</div>\n';
}

export function renderContactCards(items) {
  const c = find(items, 'contact');
  return '\n' + (c.cards || []).map(x => {
    const ext = /^https?:/i.test(x.href || '') ? ' target="_blank"' : '';
    return '<a href="' + esc(safeUrl(x.href)) + '"' + ext + ' class="ccrd">\n<div class="cico">' + esc(x.icon) + '</div>\n<div><div class="clbl">' + esc(x.label) + '</div><div class="cval">' + esc(x.value) + '</div></div>\n</a>';
  }).join('\n') + '\n';
}
