// mark-published.mjs  (start | success | failure)
// Records what the publish run did in Firestore (meta/publish), so the admin page can show
// "Publishing...", the time and counts of the last good publish, or that it failed.
// On success it also removes the uploaded photos that are now saved in the repo.

import { readFileSync, existsSync } from 'fs';

const mode = process.argv[2];
if (!['start', 'success', 'failure'].includes(mode)) throw new Error('Usage: mark-published.mjs start|success|failure');
const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set.');

const { initializeApp, cert } = await import('firebase-admin/app');
const { getFirestore, Timestamp } = await import('firebase-admin/firestore');
initializeApp({ credential: cert(JSON.parse(raw)) });
const db = getFirestore();
const ref = db.collection('meta').doc('publish');
const runUrl = process.env.RUN_URL || null;
const now = Timestamp.now();

if (mode === 'start') {
  await ref.set({ status: 'running', startedAt: now, runUrl }, { merge: true });
} else if (mode === 'failure') {
  await ref.set({ status: 'failed', finishedAt: now, runUrl }, { merge: true });
} else {
  const data = { status: 'ok', finishedAt: now, runUrl };
  if (existsSync('publish-info.json')) {
    const info = JSON.parse(readFileSync('publish-info.json', 'utf8'));
    data.publishedAt = Timestamp.fromDate(new Date(info.readAt));
    data.counts = info.counts;
  }
  await ref.set(data, { merge: true });
  if (existsSync('uploads-done.json')) {
    for (const id of JSON.parse(readFileSync('uploads-done.json', 'utf8'))) await db.collection('uploads').doc(id).delete();
  }
}
console.log('Recorded: ' + mode);
