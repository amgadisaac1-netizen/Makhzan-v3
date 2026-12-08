const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const norm = s => String(s || '').toLowerCase().replace(/[ً-ٟ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
const FILTERS = [['pending', 'لسه هتيجي'], ['received', 'وصلت'], ['all', 'الكل']];
let rows = [], isAdmin = false, signedIn = false, filter = 'pending', store, editing = null;

function toast(t) { const m = $('msg'); m.textContent = t; m.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => m.hidden = true, 4000); }
const dateText = d => d ? new Date(d + 'T00:00:00').toLocaleDateString('ar-EG', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) : '';

function render() {
  $('add').hidden = !isAdmin;
  $('tabs').replaceChildren(...FILTERS.map(([id, label]) => {
    const n = rows.filter(r => id === 'all' || (r.status || 'pending') === id).length;
    const b = el('button', { textContent: `${label} (${n})`, onclick: () => { filter = id; render(); } });
    b.setAttribute('aria-pressed', filter === id); return b;
  }));
  const q = norm($('q').value.trim());
  const shown = rows.filter(r => (filter === 'all' || (r.status || 'pending') === filter) && (!q || norm([r.name, r.source, r.note].join(' ')).includes(q)))
    .sort((a, b) => (a.status === 'received') - (b.status === 'received') || (a.date || '9999').localeCompare(b.date || '9999') || (b.createdAt || 0) - (a.createdAt || 0));
  $('list').replaceChildren(shown.length ? el('div', { className: 'grid' }, ...shown.map(card))
    : el('p', { className: 'empty', textContent: rows.length ? 'مفيش نتايج هنا.' : isAdmin ? 'لسه مفيش معدات. دوس «+ معدة جديدة» وضيف أول واحدة.' : 'لسه مفيش معدات متسجلة.' }));
}

function card(r) {
  const got = r.status === 'received';
  return el('div', { className: 'item' + (got ? ' got' : '') },
    el('div', { className: 'top' }, el('span', { textContent: r.name }), el('span', { className: 'qty', textContent: '× ' + r.qty })),
    el('div', {}, el('span', { className: 'chip', textContent: got ? 'وصلت' : 'لسه هتيجي' })),
    el('div', { className: 'meta', textContent: 'من: ' + r.source }),
    r.date ? el('div', { className: 'meta', textContent: (got ? 'الميعاد المتوقع: ' : 'متوقع: ') + dateText(r.date) }) : '',
    got && r.receivedAt ? el('div', { className: 'meta', textContent: 'وصلت يوم: ' + new Date(r.receivedAt).toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric' }) }) : '',
    r.note ? el('div', { className: 'meta', textContent: r.note }) : '',
    isAdmin ? el('div', { className: 'acts' },
      el('button', { className: got ? '' : 'main', textContent: got ? 'رجّعها لسه هتيجي' : 'تم الاستلام', onclick: () => run(() => store.status(r.id, got ? 'pending' : 'received')) }),
      el('button', { className: 'link', textContent: 'تعديل', onclick: () => openDialog(r) })) : '');
}

async function run(fn) { try { await fn(); } catch (e) { toast(e.code ? 'ماتحفظش. اتأكد من النت ومن إن قواعد Firebase اتحدّثت' : e.message); } }

function openDialog(r) {
  editing = r || null;
  $('dtitle').textContent = r ? 'تعديل المعدة' : 'معدة جديدة';
  $('iname').value = r?.name ?? ''; $('iqty').value = r?.qty ?? ''; $('isrc').value = r?.source ?? '';
  $('idate').value = r?.date ?? ''; $('inote').value = r?.note ?? '';
  $('del').hidden = !r; $('del').textContent = 'حذف'; $('del').dataset.sure = '';
  $('dlg').showModal();
}
$('add').onclick = () => openDialog();
$('cancel').onclick = () => $('dlg').close();
$('q').oninput = render;
$('form').onsubmit = async e => {
  e.preventDefault();
  const qty = Number($('iqty').value), name = $('iname').value.trim(), source = $('isrc').value.trim();
  if (!name || !source || !Number.isInteger(qty) || qty < 1) return toast('اكتب الاسم والعدد والخدمة صح');
  await run(async () => { await store.save(editing?.id, { name, qty, source, date: $('idate').value, note: $('inote').value.trim() }); $('dlg').close(); });
};
$('del').onclick = async () => {
  const b = $('del');
  if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'اضغط تاني لتأكيد الحذف'; return; }
  await run(async () => { await store.remove(editing.id); $('dlg').close(); });
};

function show() { $('app').hidden = !signedIn; $('needlogin').hidden = signedIn; render(); }

function localStore() {
  const KEY = 'makhzan-incoming';
  const load = () => { try { rows = JSON.parse(localStorage.getItem(KEY)) || []; } catch { rows = []; } render(); };
  const commit = () => { try { localStorage.setItem(KEY, JSON.stringify(rows)); } catch {} render(); };
  addEventListener('storage', load);
  isAdmin = true; signedIn = true; $('demo').hidden = false; $('status').textContent = 'بدون مزامنة'; load(); show();
  return {
    async save(id, d) { if (id) Object.assign(rows.find(r => r.id === id), d); else rows.push({ id: 'x' + Date.now(), status: 'pending', createdAt: Date.now(), ...d }); commit(); },
    async status(id, s) { Object.assign(rows.find(r => r.id === id), { status: s, receivedAt: s === 'received' ? Date.now() : null }); commit(); },
    async remove(id) { rows = rows.filter(r => r.id !== id); commit(); }
  };
}

async function cloudStore(config) {
  const base = 'https://www.gstatic.com/firebasejs/10.12.2/firebase-';
  const [A, Au, F] = await Promise.all(['app', 'auth', 'firestore'].map(m => import(base + m + '.js')));
  const app = A.initializeApp(config), auth = Au.getAuth(app), db = F.getFirestore(app), col = F.collection(db, 'incoming');
  let stop = null;
  Au.onAuthStateChanged(auth, user => {
    stop?.(); stop = null; rows = [];
    isAdmin = !!user && !!window.ADMIN_EMAIL && user.email?.toLowerCase() === window.ADMIN_EMAIL.toLowerCase();
    signedIn = !!user; show();
    if (!user) { $('status').textContent = 'سجل دخول من الصفحة الرئيسية'; return; }
    stop = F.onSnapshot(col, { includeMetadataChanges: true }, s => {
      rows = s.docs.map(d => ({ id: d.id, ...d.data() }));
      $('status').textContent = s.metadata.fromCache ? 'مفيش اتصال، البيانات ممكن تكون قديمة' : 'متصل، التحديث بيظهر عند الكل';
      render();
    }, e => { $('status').textContent = 'مشكلة في الصلاحيات' + (e?.code ? ` (${e.code})` : '') + '. حدّث قواعد Firebase'; });
  });
  return {
    save: (id, d) => id ? F.updateDoc(F.doc(col, id), d) : F.setDoc(F.doc(col), { ...d, status: 'pending', createdAt: Date.now() }),
    status: (id, s) => F.updateDoc(F.doc(col, id), { status: s, receivedAt: s === 'received' ? Date.now() : null }),
    remove: id => F.deleteDoc(F.doc(col, id))
  };
}

(async () => {
  try { store = window.FIREBASE_CONFIG ? await cloudStore(window.FIREBASE_CONFIG) : localStore(); }
  catch { $('status').textContent = 'تعذر تشغيل المزامنة. اتأكد من النت وملف config.js'; }
})();
