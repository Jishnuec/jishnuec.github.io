// render-skills.mjs: Skills & Arsenal. Two regions from one collection.
// Fields: title, kind (pro|secondary), badge (pro only), color, order, items[], hidden?
// pro colors: red, blue.  secondary colors: amber, green, cyan, purple.
import { esc } from './lib-text.mjs';

const PRO = { red: ['red-card', 'red-badge', 'r'], blue: ['blue-card', 'blue-badge', 'b'] };
const SEC = { amber: ['a-l', 'a'], green: ['g-l', 'g'], cyan: ['c-l', 'c'], purple: ['p-l', 'p'] };
const byOrder = (a, b) => (Number(a.order) || 99) - (Number(b.order) || 99);

export function renderPro(items) {
  return '\n' + items.filter(s => s.kind === 'pro').sort(byOrder).map(s => {
    const [card, badge, sk] = PRO[s.color] || PRO.red;
    return '<div class="sk-pro-card ' + card + '">\n<div class="sk-pro-header"><div class="sk-pro-badge ' + badge + '">&#x25CF; ' + esc(s.badge) + '</div><div class="sk-pro-title">' + esc(s.title) + '</div></div>\n<div class="sk-tags">\n'
      + (s.items || []).map(t => '<span class="sk ' + sk + '">' + esc(t) + '</span>').join('') + '\n</div>\n</div>';
  }).join('\n') + '\n';
}

export function renderSecondary(items) {
  return '\n' + items.filter(s => s.kind !== 'pro').sort(byOrder).map(s => {
    const [cat, sk] = SEC[s.color] || SEC.amber;
    return '<div>\n<div class="sk-cat ' + cat + '">// ' + esc(s.title) + '</div>\n<div class="sk-tags">'
      + (s.items || []).map(t => '<span class="sk ' + sk + '">' + esc(t) + '</span>').join('') + '</div>\n</div>';
  }).join('\n') + '\n';
}
