const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const norm = s => String(s || '').toLowerCase().replace(/[ً-ٟ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
const CAT_NAMES = { icable: 'وصلات الآلات', mcable: 'وصلات المايكات', speaker: 'السماعات', mstand: 'استاندات المايك', sstand: 'استاندات السماعات', istand: 'استاندات الآلات', instr: 'الآلات' };
const FILTERS = [['out', 'برّه'], ['returned', 'رجعت'], ['all', 'الكل']];
const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
let items = [], trips = [], customCats = [], isAdmin = false, signedIn = false, filter = 'out', store, sel = {};
let me = get('makhzan-name') || '';

function toast(t) { const m = $('msg'); m.textContent = t; m.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => m.hidden = true, 4500); }
const catName = id => CAT_NAMES[id] || customCats.find(c => c.id === id)?.label || 'أخرى';
const dayText = t => new Date(t).toLocaleDateString('ar-EG', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
const timeText = t => new Date(t).toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' });
const entry = (name, text, extra) => ({ who: me, name, text, at: Date.now(), ...Object.fromEntries(Object.entries(extra || {}).filter(([, v]) => v)) });
const pieces = t => t.lines.reduce((s, l) => s + l.qty, 0);

function show() {
  $('needlogin').hidden = signedIn;
  $('gate').hidden = !(signedIn && !me);
  $('app').hidden = !(signedIn && me);
  if (signedIn && !me) setTimeout(() => $('nameinput').focus());
  render();
}
$('gate').onsubmit = e => {
  e.preventDefault();
  const n = $('nameinput').value.trim().replace(/\s+/g, ' ');
  if (n.length < 2) return toast('اكتب اسمك (حرفين على الأقل)');
  me = n.slice(0, 40); put('makhzan-name', me); show();
};

function render() {
  $('tabs').replaceChildren(...FILTERS.map(([id, label]) => {
    const n = trips.filter(t => id === 'all' || t.status === id).length;
    const b = el('button', { textContent: `${label} (${n})`, onclick: () => { filter = id; render(); } });
    b.setAttribute('aria-pressed', filter === id); return b;
  }));
  const shown = trips.filter(t => filter === 'all' || t.status === filter).sort((a, b) => b.at - a.at);
  $('list').replaceChildren(shown.length ? el('div', { className: 'grid' }, ...shown.map(card))
    : el('p', { className: 'empty', textContent: trips.length ? 'مفيش طلعات هنا.' : 'لسه مفيش طلعات. دوس «+ طلعة جديدة» وسجّل أول واحدة.' }));
}

function card(t) {
  const out = t.status === 'out';
  return el('div', { className: 'trip' + (out ? '' : ' back-ok') },
    el('div', { className: 'top' }, el('span', { textContent: t.title }), el('span', { className: 'chip', textContent: out ? 'برّه' : 'رجعت' })),
    el('div', { className: 'meta', textContent: `فين: ${t.place}` }),
    el('div', { className: 'meta', textContent: `${t.who} · ${dayText(t.at)} · ${timeText(t.at)}` }),
    t.note ? el('div', { className: 'meta', textContent: 'ملاحظة: ' + t.note }) : '',
    !out && t.returnedAt ? el('div', { className: 'meta', textContent: `رجعت يوم ${dayText(t.returnedAt)}${t.returnedBy ? ' (' + t.returnedBy + ')' : ''}` }) : '',
    el('details', {}, el('summary', { textContent: `${t.lines.length} صنف، ${pieces(t)} قطعة` }),
      el('ul', {}, ...t.lines.map(l => el('li', {}, el('span', { textContent: l.name }), el('b', { textContent: '× ' + l.qty }))))),
    el('div', { className: 'acts' },
      out ? el('button', { className: 'main', textContent: 'رجّع الكل', onclick: () => giveBack(t) }) : '',
      isAdmin && !out ? el('button', { className: 'link', textContent: 'حذف الطلعة', onclick: e => delTrip(t, e.target) }) : ''));
}

async function giveBack(t) {
  if (!confirmTap(giveBack, t.id, 'دوس «رجّع الكل» تاني للتأكيد')) return;
  try { await store.giveBack(t); toast(`اتسجّل رجوع ${t.title}`); }
  catch (e) { toast(e.code ? 'ماتسجلتش. اتأكد من النت وجرب تاني' : e.message); }
}
async function delTrip(t, btn) {
  if (!confirmTap(delTrip, t.id, 'دوس تاني لتأكيد الحذف')) return;
  try { await store.remove(t.id); } catch (e) { toast(e.code ? 'ماتحذفتش. اتأكد من النت' : e.message); }
}
// ضغطتين للتأكيد عشان مفيش حاجة تتعمل بالغلط
function confirmTap(fn, id, msg) {
  if (fn.sure === id) { fn.sure = null; return true; }
  fn.sure = id; toast(msg); setTimeout(() => { if (fn.sure === id) fn.sure = null; }, 4000); return false;
}

// نافذة الطلعة الجديدة
function drawPick() {
  const q = norm($('iq').value.trim());
  const list = items.filter(i => !q || norm(i.name).includes(q) || norm(catName(i.cat)).includes(q))
    .sort((a, b) => catName(a.cat).localeCompare(catName(b.cat), 'ar') || a.name.localeCompare(b.name, 'ar'));
  $('pick').replaceChildren(...(list.length ? list.map(i => {
    const left = i.total - i.out, inp = el('input', { type: 'number', min: 0, max: left, inputMode: 'numeric', value: sel[i.id] || '', placeholder: '0', disabled: left < 1 });
    inp.setAttribute('aria-label', 'العدد');
    inp.oninput = () => { const n = Math.floor(Number(inp.value)); if (n > 0) { sel[i.id] = Math.min(n, left); if (n > left) inp.value = left; } else delete sel[i.id]; row.classList.toggle('on', !!sel[i.id]); sumUp(); };
    inp.onblur = () => { inp.value = sel[i.id] || ''; };
    const row = el('div', { className: 'p' + (sel[i.id] ? ' on' : '') }, el('div', {}, i.name, el('small', { textContent: `${catName(i.cat)} · متبقي ${left}` })), inp);
    return row;
  }) : [el('p', { className: 'empty', textContent: items.length ? 'مفيش نتايج.' : 'المخزن فاضي. الأدمن يضيف الأصناف الأول.' })]));
  sumUp();
}
function sumUp() { const ids = Object.keys(sel); $('sum').textContent = ids.length ? `اخترت ${ids.length} صنف، ${ids.reduce((s, k) => s + sel[k], 0)} قطعة` : 'لسه ما اخترتش حاجة'; }
$('add').onclick = () => { sel = {}; $('form').reset(); $('iq').value = ''; drawPick(); $('dlg').showModal(); };
$('cancel').onclick = () => $('dlg').close();
$('iq').oninput = drawPick;
$('form').onsubmit = async e => {
  e.preventDefault();
  const lines = Object.entries(sel).map(([id, qty]) => ({ id, qty, name: items.find(i => i.id === id)?.name })).filter(l => l.name);
  if (!lines.length) return toast('اختار صنف واحد على الأقل');
  const over = lines.find(l => { const i = items.find(x => x.id === l.id); return l.qty > i.total - i.out; });
  if (over) return toast(`${over.name}: العدد أكبر من المتبقي`);
  $('go').disabled = true;
  try {
    await store.take({ title: $('ititle').value.trim(), place: $('iplace').value.trim(), note: $('inote').value.trim(), lines });
    $('dlg').close(); filter = 'out'; render(); toast('اتسجّلت الطلعة واتخصمت الحاجات من المخزن');
  } catch (err) { toast(err.code ? 'ماتسجلتش. اتأكد من النت ومن إن قواعد Firebase اتحدّثت' : err.message); }
  $('go').disabled = false;
};

function localStore() {
  const IK = 'makhzan-demo', TK = 'makhzan-trips';
  const demo = () => { try { return JSON.parse(get(IK)) || { items: [], log: [] }; } catch { return { items: [], log: [] }; } };
  const load = () => { const d = demo(); items = d.items; customCats = d.cats || []; try { trips = JSON.parse(get(TK)) || []; } catch { trips = []; } show(); };
  addEventListener('storage', load);
  isAdmin = true; signedIn = true; $('demo').hidden = false; $('status').textContent = 'بدون مزامنة'; load();
  const apply = (lines, sign, mk) => {
    const d = demo(), log = [];
    for (const l of lines) {
      const i = d.items.find(x => x.id === l.id);
      if (!i) { if (sign > 0) throw new Error(`${l.name} اتحذف من المخزن`); continue; }
      const out = i.out + sign * l.qty;
      if (out > i.total) throw new Error(`${l.name}: المتبقي ${i.total - i.out} بس`);
      i.out = Math.max(0, out); log.push(entry(i.name, `${sign > 0 ? 'طلّع' : 'رجّع'} ${l.qty}`, mk));
    }
    d.log = [...log.reverse(), ...(d.log || [])].slice(0, 1000); put(IK, JSON.stringify(d));
  };
  const saveTrips = () => { put(TK, JSON.stringify(trips)); load(); };
  return {
    async take(t) { apply(t.lines, 1, { where: t.place, why: t.title }); trips.push({ id: 't' + Date.now(), ...t, who: me, at: Date.now(), status: 'out' }); saveTrips(); },
    async giveBack(t) { const r = trips.find(x => x.id === t.id); if (r.status !== 'out') throw new Error('الطلعة دي اترجّعت قبل كده'); apply(r.lines, -1, { note: 'رجوع طلعة: ' + r.title }); Object.assign(r, { status: 'returned', returnedAt: Date.now(), returnedBy: me }); saveTrips(); },
    async remove(id) { trips = trips.filter(x => x.id !== id); saveTrips(); }
  };
}

async function cloudStore(config) {
  const base = 'https://www.gstatic.com/firebasejs/10.12.2/firebase-';
  const [A, Au, F] = await Promise.all(['app', 'auth', 'firestore'].map(m => import(base + m + '.js')));
  const app = A.initializeApp(config), auth = Au.getAuth(app), db = F.getFirestore(app);
  const itemsCol = F.collection(db, 'items'), tripsCol = F.collection(db, 'trips'), logsCol = F.collection(db, 'log'), catsCol = F.collection(db, 'cats');
  let stops = [];
  const fail = e => { $('status').textContent = 'مشكلة في الصلاحيات' + (e?.code ? ` (${e.code})` : '') + '. حدّث قواعد Firebase'; };
  Au.onAuthStateChanged(auth, user => {
    stops.forEach(s => s()); stops = []; items = []; trips = []; customCats = [];
    isAdmin = !!user && !!window.ADMIN_EMAIL && user.email?.toLowerCase() === window.ADMIN_EMAIL.toLowerCase();
    signedIn = !!user; show();
    if (!user) { $('status').textContent = 'سجل دخول من الصفحة الرئيسية'; return; }
    stops.push(F.onSnapshot(itemsCol, s => { items = s.docs.map(d => ({ id: d.id, ...d.data() })); drawPickIfOpen(); }, fail));
    stops.push(F.onSnapshot(catsCol, s => { customCats = s.docs.map(d => ({ id: d.id, ...d.data() })); }, () => {}));
    stops.push(F.onSnapshot(tripsCol, { includeMetadataChanges: true }, s => {
      trips = s.docs.map(d => ({ id: d.id, ...d.data() }));
      $('status').textContent = s.metadata.fromCache ? 'مفيش اتصال، البيانات ممكن تكون قديمة' : 'متصل، التحديث بيظهر عند الكل';
      render();
    }, fail));
  });
  const drawPickIfOpen = () => { if ($('dlg').open) drawPick(); };
  return {
    async take(t) {
      const tref = F.doc(tripsCol);
      await F.runTransaction(db, async tx => {
        const snaps = await Promise.all(t.lines.map(l => tx.get(F.doc(itemsCol, l.id))));
        snaps.forEach((s, i) => { const l = t.lines[i]; if (!s.exists()) throw new Error(`${l.name} اتحذف من المخزن`); const d = s.data(); if (d.out + l.qty > d.total) throw new Error(`${l.name}: المتبقي ${d.total - d.out} بس`); });
        t.lines.forEach((l, i) => {
          tx.update(F.doc(itemsCol, l.id), { out: snaps[i].data().out + l.qty });
          tx.set(F.doc(logsCol), entry(l.name, `طلّع ${l.qty}`, { where: t.place, why: t.title }));
        });
        tx.set(tref, { ...t, who: me, at: Date.now(), status: 'out' });
      });
    },
    async giveBack(t) {
      await F.runTransaction(db, async tx => {
        const tref = F.doc(tripsCol, t.id), ts = await tx.get(tref);
        if (!ts.exists() || ts.data().status !== 'out') throw new Error('الطلعة دي اترجّعت قبل كده');
        const snaps = await Promise.all(t.lines.map(l => tx.get(F.doc(itemsCol, l.id))));
        t.lines.forEach((l, i) => {
          if (!snaps[i].exists()) return;
          tx.update(F.doc(itemsCol, l.id), { out: Math.max(0, snaps[i].data().out - l.qty) });
          tx.set(F.doc(logsCol), entry(l.name, `رجّع ${l.qty}`, { note: 'رجوع طلعة: ' + t.title }));
        });
        tx.update(tref, { status: 'returned', returnedAt: Date.now(), returnedBy: me });
      });
    },
    remove: id => F.deleteDoc(F.doc(tripsCol, id))
  };
}

(async () => {
  try { store = window.FIREBASE_CONFIG ? await cloudStore(window.FIREBASE_CONFIG) : localStore(); }
  catch { $('status').textContent = 'تعذر تشغيل المزامنة. اتأكد من النت وملف config.js'; }
})();
