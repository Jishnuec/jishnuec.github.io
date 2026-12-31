// migrate-sections.mjs: one-time import of the hand-written Education, Skills, Profiles,
// About and Contact sections from index.html into Firestore, so you can edit them in the admin.
// Safe to re-run: a collection that already has entries is skipped (never overwritten).
//   node scripts/migrate-sections.mjs --dry-run [--out file.json]   (no credentials needed)
//   FIREBASE_SERVICE_ACCOUNT='...' node scripts/migrate-sections.mjs
import { readFileSync, writeFileSync } from 'fs';
import * as cheerio from 'cheerio';

const $ = cheerio.load(readFileSync('index.html', 'utf8'));
const txt = el => $(el).text().replace(/\s+/g, ' ').trim();
const data = { certs: [], skills: [], profiles: [], about: null, contact: null };

// ---- certs
$('#eduGrid .cert-box').each((i, el) => {
  const b = $(el);
  const badge = b.find('.cert-status-badge');
  const status = badge.hasClass('earned') ? 'earned' : badge.hasClass('degree') ? 'degree' : 'progress';
  const img = b.find('.cert-icon img').attr('src') || null;
  const tag = txt(b.find('.cert-priority-tag'));
  const def = '// Priority ' + String(Number(b.attr('data-priority'))).padStart(2, '0');
  const iconEl = b.find('.cert-icon');
  const onerr = b.find('.cert-icon img').attr('onerror') || '';
  const m = onerr.match(/innerHTML='([^']*)'/);
  const fallback = m ? cheerio.load('<i>' + m[1] + '</i>')('i').text() : '';
  data.certs.push({
    name: txt(b.find('.cert-name')), issuer: txt(b.find('.cert-issuer')), status,
    icon: img ? fallback : txt(iconEl), imageUrl: img,
    dateLabel: txt(b.find('.cert-date-label')), dateText: txt(b.find('.cert-date-val')),
    dateISO: b.attr('data-date') || '', priority: Number(b.attr('data-priority')) || i + 1,
    priorityTag: tag && tag !== def ? tag : null,
    description: txt(b.find('.cert-desc')),
    tags: b.find('.cert-tag').map((_, t) => txt(t)).get(),
    certUrl: b.find('a.cert-view-btn').attr('href') || null,
    note: txt(b.find('.cert-pending-note')) || null
  });
});

// ---- skills
const proColor = c => c.hasClass('red-card') ? 'red' : 'blue';
$('#skProGrid .sk-pro-card').each((i, el) => {
  const c = $(el);
  data.skills.push({ kind: 'pro', color: proColor(c), order: i + 1,
    badge: txt(c.find('.sk-pro-badge')).replace(/^[^\p{L}\p{N}]+/u, ''), title: txt(c.find('.sk-pro-title')),
    items: c.find('.sk').map((_, t) => txt(t)).get() });
});
const SEC = { 'a-l': 'amber', 'g-l': 'green', 'c-l': 'cyan', 'p-l': 'purple' };
$('#skSecRow > div').each((i, el) => {
  const c = $(el).find('.sk-cat');
  const cls = Object.keys(SEC).find(k => c.hasClass(k)) || 'a-l';
  data.skills.push({ kind: 'secondary', color: SEC[cls], order: 10 + i, badge: '',
    title: txt(c).replace(/^\/\/\s*/, ''), items: $(el).find('.sk').map((_, t) => txt(t)).get() });
});

// ---- profiles
$('#csGrid .cs-card').each((i, el) => {
  const c = $(el); const box = c.find('.cs-icon-box'); const img = box.find('img');
  const st = box.attr('style') || ''; const sp = box.find('span');
  const css = (s, k) => ((s || '').match(new RegExp(k + ':\\s*([^;]+)')) || [])[1] || null;
  const onerr = img.attr('onerror') || '';
  const fb = (onerr.match(/>([^<>']+)<\/span>/) || [])[1] || '';
  data.profiles.push({
    name: txt(c.find('.cs-name')), handle: txt(c.find('.cs-handle')), url: c.attr('href'),
    platform: c.attr('data-platform') || '', order: i + 1,
    iconKind: img.length ? 'img' : 'text', iconUrl: img.attr('src') || null,
    iconText: img.length ? fb : txt(sp),
    iconBg: css(st, 'background'), iconBorder: css(st, 'border-color'), iconColor: css(sp.attr('style'), 'color')
  });
});

// ---- about
const html2md = el => {
  const c = $(el).clone();
  c.find('.hl').each((_, h) => { $(h).replaceWith('**' + $(h).text() + '**'); });
  return c.text().replace(/\s+/g, ' ').trim();
};
const COLORS = { 'var(--g)': 'green' };
data.about = {
  paragraphs: $('#aboutText .ap').map((_, p) => html2md(p)).get(),
  info: $('#aboutInfo .ii').map((_, el) => {
    const k = txt($(el).find('.ik')); const [icon, ...rest] = k.split(' ');
    const a = $(el).find('.iv a');
    return { icon, label: rest.join(' '), value: a.length ? a.text().replace(/\s+/g, '') : txt($(el).find('.iv')),
      href: a.attr('href') || null, color: COLORS[($(el).find('.iv').attr('style') || '').replace(/^color:\s*/, '').replace(/;$/, '')] || null };
  }).get()
};

// ---- contact
const big = $('#contactTop .cbig').clone();
const hi = big.find('span').text();
big.find('span').remove(); big.find('br').replaceWith('|');
const [l1, l2] = big.text().split('|');
data.contact = {
  line1: (l1 || '').trim(), highlight: hi.trim(), line2: (l2 || '').trim(), sub: txt($('#contactTop .csub')),
  cards: $('#contactCards .ccrd').map((_, el) => ({
    icon: txt($(el).find('.cico')), label: txt($(el).find('.clbl')), value: txt($(el).find('.cval')), href: $(el).attr('href') })).get()
};

if (process.argv.includes('--dry-run')) {
  const oi = process.argv.indexOf('--out');
  if (oi !== -1) {
    const o = { certs: data.certs, skills: data.skills, profiles: data.profiles,
      site: [{ id: 'about', ...data.about }, { id: 'contact', ...data.contact }] };
    writeFileSync(process.argv[oi + 1], JSON.stringify(o, null, 1));
  }
  console.log(JSON.stringify({ certs: data.certs.length, skills: data.skills.length, profiles: data.profiles.length,
    aboutParagraphs: data.about.paragraphs.length, aboutInfo: data.about.info.length, contactCards: data.contact.cards.length }));
  process.exit(0);
}

const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set (use --dry-run to test without it).');
const { initializeApp, cert } = await import('firebase-admin/app');
const { getFirestore, FieldValue } = await import('firebase-admin/firestore');
initializeApp({ credential: cert(JSON.parse(raw)) });
const db = getFirestore();
const stamp = () => ({ createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });

for (const col of ['certs', 'skills', 'profiles']) {
  const snap = await db.collection(col).limit(1).get();
  if (!snap.empty) { console.log(col + ': already has entries, skipped.'); continue; }
  for (const item of data[col]) await db.collection(col).add({ ...item, ...stamp() });
  console.log(col + ': imported ' + data[col].length);
}
for (const id of ['about', 'contact']) {
  const ref = db.collection('site').doc(id);
  if ((await ref.get()).exists) { console.log(id + ': already exists, skipped.'); continue; }
  await ref.set({ ...data[id], ...stamp() });
  console.log(id + ': imported');
}
