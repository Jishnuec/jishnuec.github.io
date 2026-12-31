// admin-extras.js
// Extra admin features, loaded after admin.html's own script (which hands us window.__adminApi):
//   Education / Skills / Profiles / About / Contact editors, History (with restore),
//   Tag manager, Tools (backup restore, link check, help), and bulk actions on the four main lists.
const api = window.__adminApi;
if (!api) { console.error('admin-extras: admin API not found'); }
else init(api);

function init(api) {
  const { db, g, esc, toast, logChange, saveRevision, RELOAD, DUP, fmt, doc, collection, getDoc, getDocs,
    query, orderBy, limit, serverTimestamp, setDocRaw, addDocRaw, updateDocRaw, deleteDocRaw } = api;
  const REPO = 'https://github.com/Jishnuec/jishnuec.github.io/actions/workflows/';
  const tabEl = id => document.getElementById('tab-' + id);
  const toDate = v => (v && typeof v.toDate === 'function') ? v.toDate() : (v instanceof Date ? v : null);
  const loaded = {};

  // In-page confirm box (the browser's own confirm() can be blocked on phones, which looks like "nothing happens").
  function ask(msg) {
    return new Promise(res => {
      const o = document.createElement('div');
      o.style.cssText = 'position:fixed;inset:0;z-index:200;background:rgba(0,0,0,.78);display:flex;align-items:center;justify-content:center;padding:1rem';
      o.innerHTML = '<div style="background:var(--bg2);border:1px solid var(--g);padding:1.2rem;max-width:26rem;width:100%"><p style="margin:0 0 1rem;line-height:1.55;overflow-wrap:anywhere"></p><div class="x-row" style="justify-content:flex-end"><button type="button" class="btn-outline" data-a="0">Cancel</button><button type="button" class="btn-primary" data-a="1">OK</button></div></div>';
      o.querySelector('p').textContent = msg;
      o.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b || e.target === o) { o.remove(); res(!!b && b.dataset.a === '1'); } });
      document.body.appendChild(o); o.querySelector('[data-a="1"]').focus();
    });
  }

  // ---------- small DOM helpers ----------
  const tpl = (title, head, body) =>
    '<div class="tcard"><div class="tbar"><div class="tdots"><div class="tdot"></div><div class="tdot"></div><div class="tdot"></div></div><span class="ttitle">' + title + '</span></div>'
    + '<div class="tbody">' + (head || '') + body + '</div></div>';
  const head = (h, btn) => '<div class="section-head"><h2>' + h + '</h2>' + (btn || '') + '</div>';

  // ---------- tab routing ----------
  const ON_OPEN = {};
  document.querySelectorAll('.tab-btn').forEach(b => b.addEventListener('click', () => {
    const t = b.dataset.tab;
    document.querySelectorAll('.tab-btn.more-btn').forEach(m => m.classList.toggle('active', m.dataset.tab === 'more' ? (t === 'more' || b.classList.contains('xbtn')) : false));
    if (b.classList.contains('xbtn')) document.querySelectorAll('.xbtn').forEach(x => x.classList.toggle('active', x === b));
    if (ON_OPEN[t]) ON_OPEN[t]();
    clearSelection();
  }));

  // ---------- More (phone menu) ----------
  tabEl('more').innerHTML = tpl('more', head('More'), '<div class="more-grid">'
    + [['certs', 'Education'], ['skills', 'Skills'], ['profiles', 'Profiles'], ['about', 'About'], ['contact', 'Contact'], ['history', 'History'], ['tags', 'Tags'], ['tools', 'Tools']]
      .map(([id, n]) => '<button type="button" data-go="' + id + '">' + n + '</button>').join('') + '</div>');
  tabEl('more').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) api.showTab(b.dataset.go); });

  // ======================================================================
  // Generic editor for Education, Skills, Profiles, About, Contact
  // ======================================================================
  const COLORS = ['green', 'cyan', 'amber', 'red', 'purple'];
  const sel = arr => arr.map(x => Array.isArray(x) ? x : [x, x]);
  const SCHEMAS = {
    certs: {
      tab: 'certs', col: 'certs', label: 'Education & Certifications', one: 'certificate', titleKey: 'name',
      sort: (a, b) => (Number(a.priority) || 99) - (Number(b.priority) || 99),
      meta: i => [i.status, 'priority ' + (i.priority || '?'), i.issuer].filter(Boolean).join(' · '),
      defaults: { status: 'earned', dateLabel: 'Issued', priority: 9 },
      fields: [
        { k: 'name', t: 'text', label: 'Name', req: 1, ph: 'Certified SOC Analyst (CSA)' },
        { k: 'issuer', t: 'text', label: 'Issued by', ph: 'EC-Council' },
        { k: 'status', t: 'select', label: 'Status', opts: sel([['earned', 'Earned'], ['degree', 'Completed (degree)'], ['progress', 'In progress']]) },
        { k: 'icon', t: 'text', label: 'Icon (an emoji)', ph: '🛡️' },
        { k: 'imageUrl', t: 'text', nullable: 1, label: 'Badge image file (optional)', ph: 'ECC-CSA-badge.png', hint: 'A file already in the repo. The emoji shows if it fails to load.' },
        { k: 'dateLabel', t: 'text', label: 'Date label', ph: 'Issued / Duration / Status' },
        { k: 'dateText', t: 'text', label: 'Date text', ph: 'Jun 29, 2026' },
        { k: 'dateISO', t: 'date', label: 'Sort date' },
        { k: 'priority', t: 'number', label: 'Order (1 shows first)' },
        { k: 'priorityTag', t: 'text', nullable: 1, label: 'Small label above the name (optional)', hint: 'Leave blank for "// Priority 02" style.' },
        { k: 'description', t: 'textarea', label: 'Description' },
        { k: 'tags', t: 'lines', label: 'Tags (one per line)' },
        { k: 'certUrl', t: 'text', nullable: 1, label: 'Certificate link or file (optional)', ph: 'ECC-CSA-Certificate.pdf' },
        { k: 'note', t: 'text', nullable: 1, label: 'Note shown when there is no certificate (optional)' }
      ]
    },
    skills: {
      tab: 'skills', col: 'skills', label: 'Skills', one: 'skill group', titleKey: 'title',
      sort: (a, b) => (a.kind === b.kind ? 0 : a.kind === 'pro' ? -1 : 1) || (Number(a.order) || 99) - (Number(b.order) || 99),
      meta: i => [i.kind === 'pro' ? 'big card' : 'small row', i.color, (i.items || []).length + ' skills'].join(' · '),
      defaults: { kind: 'secondary', color: 'amber', order: 20 },
      fields: [
        { k: 'title', t: 'text', label: 'Title', req: 1, ph: 'Defensive Security' },
        { k: 'kind', t: 'select', label: 'Style', opts: [['pro', 'Big card (top)'], ['secondary', 'Small row (below)']] },
        { k: 'badge', t: 'text', label: 'Badge word (big card only)', ph: 'DEFENSIVE' },
        { k: 'color', t: 'select', label: 'Color', opts: sel(['red', 'blue', 'amber', 'green', 'cyan', 'purple']), hint: 'Big cards support red or blue. Small rows support amber, green, cyan or purple.' },
        { k: 'order', t: 'number', label: 'Order (1 shows first)' },
        { k: 'items', t: 'lines', label: 'Skills (one per line)' }
      ]
    },
    profiles: {
      tab: 'profiles', col: 'profiles', label: 'Cyberspace Profiles', one: 'profile', titleKey: 'name',
      sort: (a, b) => (Number(a.order) || 99) - (Number(b.order) || 99),
      meta: i => [i.handle, i.platform].filter(Boolean).join(' · '),
      defaults: { iconKind: 'text', order: 20 },
      fields: [
        { k: 'name', t: 'text', label: 'Platform name', req: 1, ph: 'TryHackMe' },
        { k: 'handle', t: 'text', label: 'Handle', ph: '@whoopx' },
        { k: 'url', t: 'text', label: 'Profile link', req: 1, ph: 'https://…' },
        { k: 'platform', t: 'text', label: 'Short code (letters only)', ph: 'thm' },
        { k: 'order', t: 'number', label: 'Order (1 shows first)' },
        { k: 'iconKind', t: 'select', label: 'Icon style', opts: [['text', 'Text in a box'], ['img', 'Picture (with text fallback)']] },
        { k: 'iconUrl', t: 'text', nullable: 1, label: 'Icon picture link (picture style)' },
        { k: 'iconText', t: 'text', label: 'Icon text', ph: 'HTB' },
        { k: 'iconBg', t: 'text', nullable: 1, label: 'Box color (optional)', ph: '#0d1117' },
        { k: 'iconBorder', t: 'text', nullable: 1, label: 'Box border color (optional)', ph: 'rgba(159,239,0,.2)' },
        { k: 'iconColor', t: 'text', nullable: 1, label: 'Text color (optional)', ph: '#9fef00' }
      ]
    },
    about: {
      tab: 'about', col: 'site', docId: 'about', label: 'About', one: 'about section',
      fields: [
        { k: 'paragraphs', t: 'paras', label: 'Paragraphs (blank line between)', hint: 'Put **double stars** around words to highlight them in green.' },
        { k: 'info', t: 'objlist', label: 'Details grid', sub: [
          { k: 'icon', label: 'Icon', ph: '✉' }, { k: 'label', label: 'Label', ph: 'Email' }, { k: 'value', label: 'Value' },
          { k: 'href', label: 'Link (optional)', nullable: 1, ph: 'mailto:… or https://…' },
          { k: 'color', label: 'Color', t: 'select', nullable: 1, opts: [['', 'default']].concat(sel(COLORS)) }] }
      ]
    },
    contact: {
      tab: 'contact', col: 'site', docId: 'contact', label: 'Contact', one: 'contact section',
      fields: [
        { k: 'line1', t: 'text', label: 'Big line, first part', ph: "Let's secure the" },
        { k: 'highlight', t: 'text', label: 'Big line, green part', ph: 'digital world' },
        { k: 'line2', t: 'text', label: 'Big line, last part', ph: 'together.' },
        { k: 'sub', t: 'textarea', label: 'Small line under it', small: 1 },
        { k: 'cards', t: 'objlist', label: 'Contact cards', sub: [
          { k: 'icon', label: 'Icon', ph: '@' }, { k: 'label', label: 'Label', ph: 'Email' }, { k: 'value', label: 'Value' },
          { k: 'href', label: 'Link', ph: 'mailto:… or https://…' }] }
      ]
    }
  };

  // ---- sheet (full-screen editor) ----
  const sheet = document.createElement('div');
  sheet.className = 'tcard'; sheet.id = 'xSheet'; sheet.style.display = 'none';
  sheet.innerHTML = '<div class="tbar"><div class="tdots"><div class="tdot"></div><div class="tdot"></div><div class="tdot"></div></div><span class="ttitle" id="xSheetTitle"></span><button type="button" class="sheet-close" aria-label="Close">&times;</button></div>'
    + '<div class="tbody"><div class="msg err" id="xErr"></div><div id="xFields"></div><div class="formfoot"><button type="button" class="btn-primary" id="xSave">Save</button><button type="button" class="btn-outline" id="xCancel">Cancel</button></div></div>';
  document.body.appendChild(sheet);
  let cur = null, dirty = false;
  const closeSheet = async force => {
    if (!force && dirty && !(await ask('Discard your unsaved changes?'))) return;
    sheet.style.display = 'none'; document.body.style.overflow = ''; cur = null; dirty = false;
  };
  sheet.addEventListener('input', () => { dirty = true; });
  sheet.querySelector('#xCancel').addEventListener('click', () => closeSheet());
  sheet.querySelector('.sheet-close').addEventListener('click', () => closeSheet());
  document.addEventListener('keydown', e => {
    if (sheet.style.display !== 'block' || g('palette').classList.contains('open')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
    else if (e.key === 'Escape') closeSheet();
  });

  const inputHtml = (f, val, id) => {
    const v = val == null ? '' : val;
    if (f.t === 'select') return '<select ' + id + '>' + f.opts.map(([o, n]) => '<option value="' + esc(o) + '"' + (String(v) === String(o) ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select>';
    if (f.t === 'textarea' || f.t === 'lines' || f.t === 'paras') {
      const text = f.t === 'lines' ? (v || []).join('\n') : f.t === 'paras' ? (v || []).join('\n\n') : v;
      return '<textarea ' + id + (f.small ? ' style="min-height:55px"' : '') + '>' + esc(text) + '</textarea>';
    }
    return '<input ' + id + ' type="' + (f.t === 'date' ? 'date' : f.t === 'number' ? 'number' : 'text') + '" value="' + esc(v) + '" placeholder="' + esc(f.ph || '') + '"/>';
  };
  const objItemHtml = (f, o) => '<div class="repeatable-item"><div class="repeatable-item-fields">'
    + f.sub.map(s => '<div><label>' + esc(s.label) + '</label>' + inputHtml(s, o[s.k], 'data-sub="' + s.k + '"') + '</div>').join('')
    + '</div><div class="x-move"><button type="button" class="smallbtn" data-mv="up" aria-label="Move up">&uarr;</button><button type="button" class="smallbtn" data-mv="down" aria-label="Move down">&darr;</button><button type="button" class="smallbtn" data-mv="rm" aria-label="Remove">&times;</button></div></div>';

  function openSheet(S, item) {
    cur = { S, item };
    g('xSheetTitle').textContent = (item && item.id ? 'edit ' : S.docId ? 'edit ' : 'new ') + S.one;
    const base = Object.assign({}, S.defaults || {}, item || {});
    g('xFields').innerHTML = S.fields.map(f => {
      if (f.t === 'objlist') {
        return '<div class="field-group" data-k="' + f.k + '"><label>' + esc(f.label) + '</label><div class="repeatable-list">'
          + (base[f.k] || []).map(o => objItemHtml(f, o)).join('') + '</div><button type="button" class="btn-outline" data-add="' + f.k + '">+ Add</button></div>';
      }
      return '<div class="field-group" data-k="' + f.k + '"><label>' + esc(f.label) + '</label>' + inputHtml(f, base[f.k], 'data-f="' + f.k + '"')
        + (f.hint ? '<div class="hint-text">' + esc(f.hint) + '</div>' : '') + '</div>';
    }).join('');
    g('xErr').style.display = 'none'; dirty = false;
    sheet.style.display = 'block'; document.body.style.overflow = 'hidden'; sheet.scrollTop = 0;
  }
  g('xFields').addEventListener('click', e => {
    const add = e.target.closest('[data-add]');
    if (add && cur) {
      const f = cur.S.fields.find(x => x.k === add.dataset.add);
      add.previousElementSibling.insertAdjacentHTML('beforeend', objItemHtml(f, {})); dirty = true; return;
    }
    const mv = e.target.closest('[data-mv]');
    if (mv) {
      const item = mv.closest('.repeatable-item'), list = item.parentElement;
      if (mv.dataset.mv === 'rm') item.remove();
      else if (mv.dataset.mv === 'up' && item.previousElementSibling) list.insertBefore(item, item.previousElementSibling);
      else if (mv.dataset.mv === 'down' && item.nextElementSibling) list.insertBefore(item.nextElementSibling, item);
      dirty = true;
    }
  });

  const readVal = (f, el) => {
    const raw = el.value;
    if (f.t === 'lines') return raw.split('\n').map(x => x.trim()).filter(Boolean);
    if (f.t === 'paras') return raw.split(/\n\s*\n/).map(x => x.trim()).filter(Boolean);
    if (f.t === 'number') return raw === '' ? null : Number(raw);
    const v = raw.trim();
    return (f.nullable && !v) ? null : v;
  };
  function collect(S) {
    const out = {};
    S.fields.forEach(f => {
      const wrap = g('xFields').querySelector('[data-k="' + f.k + '"]');
      if (f.t === 'objlist') {
        out[f.k] = [...wrap.querySelectorAll('.repeatable-item')].map(it => {
          const o = {};
          f.sub.forEach(s => { o[s.k] = readVal(s, it.querySelector('[data-sub="' + s.k + '"]')); });
          return o;
        }).filter(o => Object.values(o).some(v => v));
      } else out[f.k] = readVal(f, wrap.querySelector('[data-f="' + f.k + '"]'));
    });
    return out;
  }
  async function save() {
    if (!cur) return;
    const { S, item } = cur; const data = collect(S);
    const bad = S.fields.find(f => f.req && !data[f.k]);
    if (bad) { const e = g('xErr'); e.textContent = bad.label + ' is required.'; e.style.display = 'block'; return; }
    g('xSave').disabled = true;
    try {
      if (S.docId) {
        const ref = doc(db, 'site', S.docId);
        const had = (await getDoc(ref)).exists();
        if (had) await saveRevision(ref, 'edited');
        await setDocRaw(ref, Object.assign({}, data, { updatedAt: serverTimestamp() }), { merge: true });
        await logChange(had ? 'edited' : 'added', 'site', S.docId);
      } else if (item && item.id) {
        const ref = doc(db, S.col, item.id);
        await saveRevision(ref, 'edited');
        await updateDocRaw(ref, Object.assign({}, data, { updatedAt: serverTimestamp() }));
        await logChange('edited', S.col, data[S.titleKey]);
      } else {
        await addDocRaw(collection(db, S.col), Object.assign({}, data, { createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
        await logChange('added', S.col, data[S.titleKey]);
      }
      toast('Saved'); closeSheet(true); await loadSection(S);
    } catch (e) { console.error(e); toast('Could not save', true); }
    g('xSave').disabled = false;
  }
  g('xSave').addEventListener('click', save);

  // ---- list view for each generic tab ----
  const data = {};
  async function loadSection(S) {
    const box = tabEl(S.tab); const list = box.querySelector('.x-list');
    list.innerHTML = '<div class="skel"></div><div class="skel"></div>';
    try {
      if (S.docId) {
        const d = await getDoc(doc(db, 'site', S.docId));
        data[S.tab] = d.exists() ? [Object.assign({ id: d.id }, d.data())] : [];
      } else {
        const snap = await getDocs(collection(db, S.col));
        data[S.tab] = snap.docs.map(d => Object.assign({ id: d.id }, d.data())).sort(S.sort);
      }
      renderSection(S);
    } catch (e) { list.innerHTML = '<div class="empty-note">Could not load. ' + esc(e.message || '') + '</div>'; }
  }
  function renderSection(S) {
    const list = tabEl(S.tab).querySelector('.x-list'); const items = data[S.tab] || [];
    if (S.docId) {
      list.innerHTML = '<div class="note-row" data-i="0"><div class="note-row-main"><div class="note-row-title">' + esc(S.label) + ' section</div>'
        + '<div class="note-row-meta"><span>' + (items.length ? 'saved in Firestore' : 'not imported yet: run "Import Page Sections" once (Tools tab)') + '</span></div></div>'
        + '<div class="note-row-actions"><button type="button" class="smallbtn x-edit">Edit</button></div></div>';
      list.querySelector('.x-edit').addEventListener('click', () => openSheet(S, items[0] || {}));
      return;
    }
    if (!items.length) { list.innerHTML = '<div class="empty-note">Nothing here yet. If this is your first time, run "Import Page Sections" once (Tools tab) to copy what is on the page now.</div>'; return; }
    list.innerHTML = items.map((it, i) => '<div class="note-row' + (it.hidden ? ' is-hidden' : '') + '" data-i="' + i + '" style="--i:' + Math.min(i, 12) + '">'
      + '<div class="thumb" style="--c:#00ff41"><span>' + esc(String(it[S.titleKey] || '?').charAt(0).toUpperCase()) + '</span></div>'
      + '<div class="note-row-main"><div class="note-row-title">' + esc(it[S.titleKey] || '(untitled)') + '</div><div class="note-row-meta"><span>' + esc(S.meta(it)) + '</span>' + (it.hidden ? '<span class="hid-tag">Hidden</span>' : '') + '</div></div>'
      + '<div class="note-row-actions"><button type="button" class="smallbtn x-edit">Edit</button><button type="button" class="smallbtn x-hide">' + (it.hidden ? 'Show' : 'Hide') + '</button><button type="button" class="smallbtn x-del">Delete</button></div></div>').join('');
    list.querySelectorAll('.note-row').forEach(row => {
      const it = items[Number(row.dataset.i)];
      row.querySelector('.x-edit').addEventListener('click', () => openSheet(S, it));
      const guard = async (btn, fn) => {
        btn.disabled = true;
        try { await fn(); }
        catch (e) { console.error(e); toast('Failed: ' + ((e && (e.code || e.message)) || 'unknown error'), true); btn.disabled = false; }
      };
      row.querySelector('.x-hide').addEventListener('click', ev => guard(ev.currentTarget, async () => {
        const ref = doc(db, S.col, it.id);
        await saveRevision(ref, 'edited'); await updateDocRaw(ref, { hidden: !it.hidden, updatedAt: serverTimestamp() });
        await logChange('edited', S.col, it[S.titleKey]); toast(it.hidden ? 'Visible again after you publish' : 'Hidden after you publish'); loadSection(S);
      }));
      row.querySelector('.x-del').addEventListener('click', async ev => {
        const btn = ev.currentTarget;
        if (!(await ask('Delete "' + (it[S.titleKey] || '') + '"? You can restore it from History.'))) return;
        guard(btn, async () => {
          const ref = doc(db, S.col, it.id);
          await saveRevision(ref, 'deleted'); await deleteDocRaw(ref);
          await logChange('deleted', S.col, it[S.titleKey]); toast('Deleted. Publish to remove it from the site.'); loadSection(S);
        });
      });
    });
  }
  Object.values(SCHEMAS).forEach(S => {
    const isList = !S.docId;
    tabEl(S.tab).innerHTML = tpl(S.label.toLowerCase(), head(S.label, isList
      ? '<button type="button" class="btn-primary x-new">+ New ' + S.one + '</button>'
      : '<button type="button" class="btn-primary x-new">Edit ' + S.label + '</button>'), '<div class="x-list"></div>');
    tabEl(S.tab).querySelector('.x-new').addEventListener('click', () => openSheet(S, S.docId ? (data[S.tab] || [])[0] || {} : null));
    ON_OPEN[S.tab] = () => loadSection(S);
  });
  // when something is restored elsewhere, sections reload next time they open
  const reloadAllSections = () => Object.values(SCHEMAS).forEach(S => { if (tabEl(S.tab).querySelector('.x-list').innerHTML) data[S.tab] = null; });

  // ======================================================================
  // History (with restore)
  // ======================================================================
  let histFilter = 'all', histData = null;
  const HIST_MAX_REV = 300;
  tabEl('history').innerHTML = tpl('history', head('History'),
    '<p class="x-hint">Every change you save. Edited and deleted entries keep their previous version, so you can bring it back. The newest 300 versions are kept.</p>'
    + '<div class="x-chips" id="histChips"></div><div id="histList"><div class="skel"></div></div>');
  ON_OPEN.history = async () => {
    const list = g('histList'); list.innerHTML = '<div class="skel"></div><div class="skel"></div>';
    try {
      const [cs, rs] = await Promise.all([
        getDocs(query(collection(db, 'changes'), orderBy('at', 'desc'), limit(250))),
        getDocs(query(collection(db, 'revisions'), orderBy('at', 'desc'), limit(HIST_MAX_REV + 60)))
      ]);
      const revs = rs.docs.map(d => Object.assign({ id: d.id }, d.data()));
      for (const old of revs.slice(HIST_MAX_REV)) { try { await deleteDocRaw(doc(db, 'revisions', old.id)); } catch (e) { break; } }
      histData = { changes: cs.docs.map(d => Object.assign({ id: d.id }, d.data())), revs: revs.slice(0, HIST_MAX_REV) };
      renderHistory();
    } catch (e) { list.innerHTML = '<div class="empty-note">Could not load history. ' + esc(e.message || '') + '</div>'; }
  };
  function renderHistory() {
    const chips = ['all', 'added', 'edited', 'deleted', 'restored'];
    g('histChips').innerHTML = chips.map(c => '<button type="button" data-c="' + c + '" class="' + (c === histFilter ? 'on' : '') + '">' + c + '</button>').join('');
    const used = new Set(); const rows = [];
    for (const c of histData.changes) {
      const at = toDate(c.at) || new Date(); let rev = null;
      if (c.action === 'edited' || c.action === 'deleted') {
        rev = histData.revs.find(r => !used.has(r.id) && r.section === c.section && (r.title || '') === (c.title || '') && r.why === c.action && Math.abs((toDate(r.at) || 0) - at) < 90000) || null;
        if (rev) used.add(rev.id);
      }
      rows.push({ c, at, rev });
    }
    const shown = rows.filter(r => histFilter === 'all' || r.c.action === histFilter);
    if (!shown.length) { g('histList').innerHTML = '<div class="empty-note">Nothing here yet.</div>'; return; }
    let day = '', html = '';
    shown.forEach((r, i) => {
      const d = r.at.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
      if (d !== day) { day = d; html += '<div class="x-day">' + esc(d) + '</div>'; }
      html += '<div class="x-ev"><b class="' + esc(r.c.action) + '">' + esc(r.c.action) + '</b><div class="x-t">' + esc(r.c.title || '(no title)')
        + '<small>' + esc(api.SECTION_NAMES[r.c.section] || r.c.section || '') + ' · ' + r.at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) + '</small></div>'
        + (r.rev ? '<button type="button" class="smallbtn" data-rv="' + i + '">Restore ' + (r.c.action === 'deleted' ? 'entry' : 'previous version') + '</button>' : '') + '</div>';
    });
    g('histList').innerHTML = html;
    g('histList').querySelectorAll('[data-rv]').forEach(b => b.addEventListener('click', () => restoreRevision(shown[Number(b.dataset.rv)].rev, b)));
  }
  g('histChips').addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (b) { histFilter = b.dataset.c; renderHistory(); } });
  async function restoreRevision(rev, btn) {
    if (!(await ask('Restore "' + (rev.title || rev.docId) + '" to this earlier version? What is there now is kept in History too.'))) return;
    btn.disabled = true;
    try {
      const ref = doc(db, rev.section, rev.docId);
      const cur = await getDoc(ref); let created = serverTimestamp();
      if (cur.exists()) { created = cur.data().createdAt || created; await saveRevision(ref, 'edited'); }
      await setDocRaw(ref, Object.assign(JSON.parse(rev.data), { createdAt: created, updatedAt: serverTimestamp() }));
      await logChange('restored', rev.section, rev.title); toast('Restored');
      reloadAllSections(); await api.refreshAll(); ON_OPEN.history();
    } catch (e) { console.error(e); toast('Could not restore', true); btn.disabled = false; }
  }

  // ======================================================================
  // Tag manager
  // ======================================================================
  let tagScope = 'fieldNotes', tagDocs = [];
  tabEl('tags').innerHTML = tpl('tag manager', head('Tags'),
    '<p class="x-hint">Rename a tag everywhere at once, or give two tags the same name to merge them. Field Notes filter buttons are rebuilt from these tags when you publish.</p>'
    + '<div class="x-chips" id="tagChips"></div><div id="tagList"></div>');
  const tagField = s => s === 'fieldNotes' ? 'tags' : s === 'projects' ? 'techStack' : 'tags';
  const tagName = (s, t) => s === 'labs' ? (t && t.text) : t;
  async function loadTags() {
    g('tagChips').innerHTML = [['fieldNotes', 'Field Notes'], ['projects', 'Project tech'], ['labs', 'Lab tags']].map(([k, n]) => '<button type="button" data-s="' + k + '" class="' + (k === tagScope ? 'on' : '') + '">' + n + '</button>').join('');
    g('tagList').innerHTML = '<div class="skel"></div>';
    const snap = await getDocs(collection(db, tagScope));
    tagDocs = snap.docs.map(d => Object.assign({ id: d.id }, d.data()));
    const counts = new Map();
    tagDocs.forEach(d => (d[tagField(tagScope)] || []).forEach(t => { const n = tagName(tagScope, t); if (n) counts.set(n, (counts.get(n) || 0) + 1); }));
    const names = [...counts.keys()].sort((a, b) => a.localeCompare(b));
    g('tagList').innerHTML = names.length ? names.map(n => '<div class="x-tagrow" data-t="' + esc(n) + '"><div class="x-t">' + esc(n) + ' <em>' + counts.get(n) + (counts.get(n) === 1 ? ' entry' : ' entries') + '</em></div>'
      + '<input type="text" value="' + esc(n) + '" aria-label="New name" style="max-width:14rem;min-height:2.4rem;padding:.4rem .6rem"/>'
      + '<button type="button" class="smallbtn" data-act="rename">Rename / merge</button><button type="button" class="smallbtn" data-act="del">Remove</button></div>').join('')
      : '<div class="empty-note">No tags yet.</div>';
  }
  ON_OPEN.tags = loadTags;
  g('tagChips').addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (b) { tagScope = b.dataset.s; loadTags(); } });
  g('tagList').addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const row = b.closest('.x-tagrow'), oldN = row.dataset.t; const field = tagField(tagScope);
    const del = b.dataset.act === 'del'; const newN = row.querySelector('input').value.trim();
    if (!del) {
      if (!newN || newN === oldN) return;
      if (tagScope !== 'labs' && newN.includes(',')) { toast('A tag cannot contain a comma', true); return; }
    }
    const hit = tagDocs.filter(d => (d[field] || []).some(t => tagName(tagScope, t) === oldN));
    const exists = !del && tagDocs.some(d => (d[field] || []).some(t => tagName(tagScope, t) === newN));
    const msg = del ? 'Remove "' + oldN + '" from ' + hit.length + ' entr' + (hit.length === 1 ? 'y' : 'ies') + '?'
      : (exists ? 'Merge "' + oldN + '" into the existing "' + newN + '"' : 'Rename "' + oldN + '" to "' + newN + '"') + ' in ' + hit.length + ' entr' + (hit.length === 1 ? 'y' : 'ies') + '?';
    if (!(await ask(msg))) return;
    b.disabled = true;
    try {
      for (const d of hit) {
        const seen = new Set(); const out = [];
        for (const t of d[field]) {
          const n = tagName(tagScope, t);
          if (n === oldN) { if (del) continue; const nt = tagScope === 'labs' ? Object.assign({}, t, { text: newN }) : newN; if (seen.has(newN)) continue; seen.add(newN); out.push(nt); }
          else { if (seen.has(n)) continue; seen.add(n); out.push(t); }
        }
        const ref = doc(db, tagScope, d.id);
        await saveRevision(ref, 'edited'); await updateDocRaw(ref, { [field]: out, updatedAt: serverTimestamp() });
        await logChange('edited', tagScope, d.title || d.name);
      }
      toast(del ? 'Tag removed. Publish to update the site.' : 'Tag updated. Publish to update the site.');
      await api.refreshAll(); loadTags();
    } catch (err) { console.error(err); toast('Could not update tags', true); b.disabled = false; }
  });

  // ======================================================================
  // Tools: backup restore, link check, help
  // ======================================================================
  const BACKUP_COLS = ['fieldNotes', 'research', 'labs', 'projects', 'certs', 'skills', 'profiles', 'site'];
  const MD_HELP = '**bold** &nbsp; *italic* &nbsp; `code` &nbsp; [link text](https://example.com)';
  tabEl('tools').innerHTML = tpl('tools', head('Tools'),
    '<div class="x-card"><h3>Backup &amp; restore</h3><p>Download a copy of everything, or bring entries back from a backup file. Restore never deletes anything: it only adds missing entries and (if you choose) replaces entries that differ.</p>'
    + '<div class="x-row"><button type="button" class="btn-outline" id="xBackup">Download backup</button><label class="btn-outline" style="margin:0;cursor:pointer">Choose backup file<input type="file" id="xRestoreFile" accept="application/json,.json" hidden></label></div><div id="xRestoreOut"></div></div>'
    + '<div class="x-card"><h3>Link checker</h3><p id="xLinkInfo">Loading…</p><div class="x-row"><a class="btn-outline" target="_blank" rel="noopener" href="' + REPO + 'check-links.yml" style="text-decoration:none;display:inline-block">Run link check</a><button type="button" class="btn-outline" id="xLinkRefresh">Refresh result</button></div><div id="xLinkList"></div></div>'
    + '<div class="x-card"><h3>Page sections</h3><p>Education, Skills, Profiles, About and Contact start out written by hand in the page. Run this once to copy them into Firestore so the tabs above can edit them. It skips anything already imported.</p>'
    + '<div class="x-row"><a class="btn-outline" target="_blank" rel="noopener" href="' + REPO + 'import-sections.yml" style="text-decoration:none;display:inline-block">Open Import Page Sections</a></div></div>'
    + '<div class="x-card"><h3>Text formatting</h3><p>These work in Field Note bodies and findings, research and project descriptions, lab card text, certificate descriptions and About text: ' + MD_HELP + '. In About, **double stars** make the green highlight. Anything else typed is shown exactly as typed.</p></div>'
    + '<div class="x-card"><h3>Auto publish (optional)</h3><p>Off by default. To publish once a day at 02:00 India time, add a repository variable named AUTO_PUBLISH with the value true (Settings, Secrets and variables, Actions, Variables). Delete it to switch off. Publishing by hand still works either way.</p></div>');
  ON_OPEN.tools = loadLinkInfo;
  g('xBackup').addEventListener('click', () => g('backupBtn').click());
  g('xLinkRefresh').addEventListener('click', loadLinkInfo);
  async function loadLinkInfo() {
    try {
      const s = await getDoc(doc(db, 'meta', 'links'));
      if (!s.exists()) { g('xLinkInfo').textContent = 'Never run. Tap Run link check, press the green Run workflow button, wait a minute, then Refresh result.'; g('xLinkList').innerHTML = ''; return; }
      const d = s.data(); const when = toDate(d.checkedAt);
      g('xLinkInfo').innerHTML = 'Last check ' + (when ? esc(fmt(when)) : '') + ': <b>' + d.total + '</b> links, <b class="' + (d.broken ? 'x-bad' : '') + '">' + d.broken + ' broken</b>.';
      g('xLinkList').innerHTML = (d.items || []).map(i => '<div class="x-ev"><b class="' + (i.kind === 'broken' ? 'x-bad' : 'x-warn') + '">' + esc(i.kind) + '</b><div class="x-t">' + esc(i.title) + '<small>' + esc(i.section) + ' · ' + esc(i.url) + ' · ' + esc(i.problem) + '</small></div></div>').join('');
    } catch (e) { g('xLinkInfo').textContent = 'Could not read the result.'; }
  }

  // ---- restore from backup ----
  const stamp = new Set(['createdAt', 'updatedAt']);
  const canon = o => JSON.stringify(Object.keys(o).filter(k => !stamp.has(k) && k !== 'id').sort().map(k => [k, o[k]]));
  let restorePlan = null;
  g('xRestoreFile').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const out = g('xRestoreOut'); out.innerHTML = '<div class="skel"></div>';
    try {
      const json = JSON.parse(await f.text()); const plan = [];
      for (const col of BACKUP_COLS) {
        const arr = Array.isArray(json[col]) ? json[col] : [];
        let nNew = 0, nDiff = 0, nSame = 0; const todo = [];
        for (const item of arr) {
          if (!item || typeof item.id !== 'string' || !item.id || /[\/]/.test(item.id)) continue;
          const cur = await getDoc(doc(db, col, item.id));
          if (!cur.exists()) { nNew++; todo.push({ item, kind: 'new' }); }
          else if (canon(cur.data()) !== canon(item)) { nDiff++; todo.push({ item, kind: 'diff' }); }
          else nSame++;
        }
        plan.push({ col, total: arr.length, nNew, nDiff, nSame, todo });
      }
      restorePlan = plan;
      const any = plan.some(p => p.nNew || p.nDiff);
      out.innerHTML = '<table class="x-sum"><tr><th>Section</th><th>In file</th><th>Missing now</th><th>Different</th><th>Same</th></tr>'
        + plan.filter(p => p.total).map(p => '<tr><td>' + esc(api.SECTION_NAMES[p.col] || p.col) + '</td><td>' + p.total + '</td><td>' + p.nNew + '</td><td>' + p.nDiff + '</td><td>' + p.nSame + '</td></tr>').join('') + '</table>'
        + (any ? '<div class="x-row"><button type="button" class="btn-primary" data-r="add">Add missing only</button><button type="button" class="btn-outline" data-r="all">Add missing + replace different</button></div><p class="x-hint">Replaced entries keep their current version in History.</p>' : '<p class="x-hint">Nothing to restore: everything in this file is already here.</p>');
    } catch (err) { console.error(err); out.innerHTML = '<p class="x-bad">That file is not a valid backup.</p>'; }
  });
  g('xRestoreOut').addEventListener('click', async e => {
    const b = e.target.closest('[data-r]'); if (!b || !restorePlan) return;
    const replace = b.dataset.r === 'all';
    const count = restorePlan.reduce((n, p) => n + p.nNew + (replace ? p.nDiff : 0), 0);
    if (!(await ask((replace ? 'Add missing entries and replace different ones: ' : 'Add missing entries: ') + count + ' in total. Continue?'))) return;
    g('xRestoreOut').querySelectorAll('button').forEach(x => x.disabled = true);
    let done = 0;
    try {
      for (const p of restorePlan) for (const t of p.todo) {
        if (t.kind === 'diff' && !replace) continue;
        const ref = doc(db, p.col, t.item.id); const body = {};
        for (const k of Object.keys(t.item)) { if (k === 'id') continue; body[k] = stamp.has(k) && typeof t.item[k] === 'string' ? new Date(t.item[k]) : t.item[k]; }
        if (t.kind === 'diff') await saveRevision(ref, 'edited');
        if (!body.createdAt || isNaN(body.createdAt)) body.createdAt = serverTimestamp();
        body.updatedAt = serverTimestamp();
        await setDocRaw(ref, body);
        await logChange('restored', p.col, t.item.title || t.item.name || t.item.id); done++;
      }
      toast('Restored ' + done + ' entr' + (done === 1 ? 'y' : 'ies')); restorePlan = null; g('xRestoreOut').innerHTML = '<p class="x-hint">Done: ' + done + ' restored. Publish to put them on the site.</p>';
      reloadAllSections(); await api.refreshAll();
    } catch (err) { console.error(err); toast('Restore stopped part-way: ' + done + ' done', true); }
  });

  // ======================================================================
  // Bulk actions on the four main lists
  // ======================================================================
  const bar = document.createElement('div'); bar.id = 'bulkBar';
  bar.innerHTML = '<span id="bulkN"></span><button type="button" class="smallbtn" data-b="all">All</button><button type="button" class="smallbtn" data-b="hide">Hide</button><button type="button" class="smallbtn" data-b="show">Show</button><button type="button" class="smallbtn" data-b="pin">Pin</button><button type="button" class="smallbtn" data-b="unpin">Unpin</button><button type="button" class="smallbtn" data-b="del">Delete</button><button type="button" class="smallbtn" data-b="clear">Clear</button>';
  document.body.appendChild(bar);
  const activeTab = () => [...document.querySelectorAll('.tab-content')].find(t => t.style.display !== 'none' && DUP[t.id]);
  function selected() {
    const t = activeTab(); if (!t) return { t: null, items: [] };
    const arr = DUP[t.id][1]();
    const items = [...t.querySelectorAll('.note-row')].filter(r => r.querySelector('.sel-box:checked')).map(r => arr[Number(r.dataset.i)]).filter(Boolean);
    return { t, items };
  }
  function updateBar() { const { items } = selected(); bar.classList.toggle('on', items.length > 0); g('bulkN').textContent = items.length + ' selected'; }
  function clearSelection() { document.querySelectorAll('.sel-box:checked').forEach(c => { c.checked = false; }); updateBar(); }
  document.addEventListener('change', e => { if (e.target.classList && e.target.classList.contains('sel-box')) updateBar(); });
  new MutationObserver(updateBar).observe(document.querySelector('.main'), { childList: true, subtree: true });
  bar.addEventListener('click', async e => {
    const b = e.target.closest('[data-b]'); if (!b) return;
    const act = b.dataset.b; const { t, items } = selected();
    if (act === 'clear') { clearSelection(); return; }
    if (act === 'all') { if (t) t.querySelectorAll('.note-row').forEach(r => { if (r.style.display !== 'none') { const c = r.querySelector('.sel-box'); if (c) c.checked = true; } }); updateBar(); return; }
    if (!items.length) return;
    const [col, , key, reload] = DUP[t.id];
    if (act === 'del' && !(await ask('Delete ' + items.length + ' entr' + (items.length === 1 ? 'y' : 'ies') + '? You can restore them from History.'))) return;
    bar.querySelectorAll('button').forEach(x => x.disabled = true);
    const patch = { hide: { hidden: true }, show: { hidden: false }, pin: { pinned: true }, unpin: { pinned: false } }[act];
    let n = 0;
    try {
      for (const it of items) {
        const ref = doc(db, col, it.id);
        if (act === 'del') { await saveRevision(ref, 'deleted'); await deleteDocRaw(ref); await logChange('deleted', col, it[key]); n++; continue; }
        const k = Object.keys(patch)[0];
        if (!!it[k] === patch[k]) continue;
        await saveRevision(ref, 'edited'); await updateDocRaw(ref, Object.assign({}, patch, { updatedAt: serverTimestamp() }));
        await logChange('edited', col, it[key]); n++;
      }
      toast(n + ' updated. Publish to put the changes on the site.');
      await reload();
    } catch (err) { console.error(err); toast('Stopped part-way: ' + n + ' done', true); }
    bar.querySelectorAll('button').forEach(x => x.disabled = false);
    clearSelection();
  });

  // ---- Markdown hints under the main text boxes ----
  [['fBody', 'Body'], ['rDesc', ''], ['lCardDesc', ''], ['pDesc', '']].forEach(([id]) => {
    const ta = document.getElementById(id); if (!ta || ta.dataset.mdHint) return; ta.dataset.mdHint = '1';
    ta.insertAdjacentHTML('afterend', '<div class="hint-text">Formatting: ' + MD_HELP + '</div>');
  });
}
