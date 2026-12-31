// check-links.mjs: finds broken links in everything you edit in the admin and saves the result
// in Firestore (meta/links) so the admin's Tools tab can show it. Run by the "Check Links" workflow.
//   node scripts/check-links.mjs --local file.json   (dry run, prints only)
import { readFileSync, existsSync } from 'fs';

const SOURCES = [
  ['fieldNotes', 'Field Notes', d => d.title, d => [...(d.links || []).map(l => l.url), d.imageUrl]],
  ['research', 'Research', d => d.title, d => [d.link]],
  ['labs', 'Labs', d => d.name, d => []],
  ['projects', 'Projects', d => d.name, d => (d.links || []).map(l => l.url)],
  ['certs', 'Education', d => d.name, d => [d.certUrl, d.imageUrl]],
  ['profiles', 'Profiles', d => d.name, d => [d.url]],
  ['site', 'About / Contact', d => d.id, d => [...(d.info || []).map(i => i.href), ...(d.cards || []).map(c => c.href)]]
];

async function load() {
  const li = process.argv.indexOf('--local');
  if (li !== -1) return { data: JSON.parse(readFileSync(process.argv[li + 1], 'utf8')) };
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set.');
  const { initializeApp, cert } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  initializeApp({ credential: cert(JSON.parse(raw)) });
  const db = getFirestore(); const data = {};
  for (const [c] of SOURCES) data[c] = (await db.collection(c).get()).docs.map(d => ({ id: d.id, ...d.data() }));
  return { data, db };
}

async function probe(url) {
  const opt = m => ({ method: m, redirect: 'follow', signal: AbortSignal.timeout(12000), headers: { 'user-agent': 'Mozilla/5.0 (link-checker for jishnuec.github.io)' } });
  try {
    let r = await fetch(url, opt('HEAD'));
    if (r.status >= 400) r = await fetch(url, opt('GET'));
    if (r.status < 400) return null;
    if ([401, 403, 429, 999].includes(r.status)) return { kind: 'unverified', problem: 'HTTP ' + r.status + ' (site may block checkers)' };
    return { kind: 'broken', problem: 'HTTP ' + r.status };
  } catch (e) {
    return { kind: 'broken', problem: e.name === 'TimeoutError' ? 'Timed out' : 'Could not connect' };
  }
}

const { data, db } = await load();
const tasks = [];
for (const [col, label, title, urls] of SOURCES) {
  for (const d of data[col] || []) for (const u of urls(d)) {
    const url = String(u || '').trim();
    if (!url || /^(mailto:|tel:|#)/i.test(url)) continue;
    tasks.push({ section: label, title: title(d) || '', url });
  }
}
const cache = new Map(); const out = [];
let next = 0;
async function worker() {
  while (next < tasks.length) {
    const t = tasks[next++]; let res;
    if (/^https?:\/\//i.test(t.url)) {
      if (!cache.has(t.url)) cache.set(t.url, probe(t.url));
      res = await cache.get(t.url);
    } else {
      const path = decodeURIComponent(t.url.split(/[?#]/)[0]).replace(/^\.?\//, '');
      res = existsSync(path) ? null : { kind: 'broken', problem: 'File not found in the repo' };
    }
    if (res) out.push({ ...t, ...res });
  }
}
await Promise.all(Array.from({ length: 6 }, worker));
out.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'broken' ? -1 : 1));
const broken = out.filter(o => o.kind === 'broken').length;
console.log('Checked ' + tasks.length + ' links: ' + broken + ' broken, ' + (out.length - broken) + ' unverified.');
out.forEach(o => console.log('  [' + o.kind + '] ' + o.section + ' / ' + o.title + ': ' + o.url + ' (' + o.problem + ')'));
if (db) {
  const { Timestamp } = await import('firebase-admin/firestore');
  await db.collection('meta').doc('links').set({ checkedAt: Timestamp.now(), total: tasks.length, broken, items: out.slice(0, 150), runUrl: process.env.RUN_URL || null });
  console.log('Saved to Firestore.');
}
