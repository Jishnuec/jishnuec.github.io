// sync-uploads.mjs
// Photos uploaded in the admin wait in Firestore ("uploads") until you publish. This step
// saves the ones that a Field Note actually uses into images/uploads/ so they are committed
// with the site. Unused uploads are left alone. The list of saved ids goes to uploads-done.json
// so mark-published.mjs can clear them from Firestore after the push succeeded.
//
//   node scripts/sync-uploads.mjs                         (reads Firestore)
//   node scripts/sync-uploads.mjs --local uploads.json notes.json   (test data, no Firestore)

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';

export function materialize(uploads, notes, outDir = 'images/uploads') {
  const used = new Set(notes.map(n => n.imageUrl).filter(Boolean));
  const done = [];
  for (const u of uploads) {
    const rel = outDir + '/' + u.id + '.' + u.ext;
    if (!used.has(rel)) continue;
    mkdirSync(outDir, { recursive: true });
    const buf = Buffer.from(u.data, 'base64');
    if (!existsSync(rel) || readFileSync(rel).length !== buf.length) writeFileSync(rel, buf);
    done.push(u.id);
  }
  return done;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let uploads, notes;
  const li = process.argv.indexOf('--local');
  if (li !== -1) {
    uploads = JSON.parse(readFileSync(process.argv[li + 1], 'utf8'));
    notes = JSON.parse(readFileSync(process.argv[li + 2], 'utf8'));
  } else {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set.');
    const { initializeApp, cert } = await import('firebase-admin/app');
    const { getFirestore } = await import('firebase-admin/firestore');
    initializeApp({ credential: cert(JSON.parse(raw)) });
    const db = getFirestore();
    uploads = (await db.collection('uploads').get()).docs.map(d => ({ id: d.id, ...d.data() }));
    notes = (await db.collection('fieldNotes').get()).docs.map(d => d.data());
  }
  const done = materialize(uploads, notes);
  writeFileSync('uploads-done.json', JSON.stringify(done));
  console.log('Photos saved to images/uploads: ' + done.length + ' (waiting uploads: ' + uploads.length + ')');
}
