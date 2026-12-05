const CATS = [
  ['icable','وصلات الآلات','وصلة آلة'],
  ['mcable','وصلات المايكات','وصلة مايك'],
  ['speaker','السماعات','سماعة'],
  ['mstand','استاندات المايك','استاند مايك'],
  ['sstand','استاندات السماعات','استاند سماعة'],
  ['istand','استاندات الآلات','استاند آلة'],
  ['instr','الآلات اللي هناخدها',null]
];
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
let items = [], log = [], tab = 'all', store, editing = null, isAdmin = false, pendingImg = '', signedIn = false, logQ = '', logDay = '', logDays = 7;
const qty = {};
let customCats = [], catsReady = true, outOnly = false;
const norm = s => String(s || '').toLowerCase().replace(/[\u064B-\u065F]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
// الأقسام الأساسية + الأقسام اللي الأدمن بيضيفها. أي صنف ملوش قسم معروف بيظهر تحت «أصناف أخرى» عشان مايختفيش.
const allCats = () => {
  const list = [...CATS, ...customCats.map(c => [c.id, c.label, null])], known = new Set(list.map(c => c[0]));
  if (catsReady && items.some(i => !known.has(i.cat))) list.push(['_other', 'أصناف أخرى', null]);
  return list;
};
const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } };
let me = get('makhzan-name') || '';

function toast(t) { const m = $('msg'); m.textContent = t; m.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => m.hidden = true, 4000); }
const defaults = () => CATS.filter(c => c[2]).map(c => ({ id: c[0], cat: c[0], name: c[2], total: 0, out: 0 }));

// نفس قاعدة الحساب في وضع التجربة ووضع المزامنة
function change(item, delta) {
  const out = item.out + delta;
  if (out > item.total) throw new Error(`المتبقي ${item.total - item.out} بس`);
  if (out < 0) throw new Error(`اللي برّه ${item.out} بس`);
  return out;
}
const entry = (name, text, extra) => ({ who: me || 'بدون اسم', name, text, at: Date.now(), ...Object.fromEntries(Object.entries(extra || {}).filter(([, v]) => v)) });
const noteText = l => [l.where && `فين: ${l.where}`, l.why && `ليه: ${l.why}`, l.note && `ملاحظة: ${l.note}`].filter(Boolean).join(' · ');

function render() {
  const cats = allCats();
  if (tab !== 'all' && tab !== 'log' && !cats.some(c => c[0] === tab)) tab = 'all';
  const tabs = [['all', 'الكل'], ...cats, ['log', 'سجل الحركة']];
  $('tabs').replaceChildren(...tabs.map(([id, label]) => {
    const b = el('button', { textContent: label, onclick: () => { tab = id; render(); } });
    b.setAttribute('aria-pressed', tab === id); return b;
  }));
  $('who').hidden = !signedIn;
  $('who').textContent = (isAdmin ? 'أدمن · ' : '') + (me ? `اسمك: ${me}` : 'اكتب اسمك');
  $('logbar').hidden = tab !== 'log';
  $('addcat').hidden = !isAdmin || tab === 'log';
  $('findbar').hidden = tab === 'log';
  if (tab === 'log') { renderLog(); return; }
  const focus = document.activeElement?.id;
  const q = norm($('iq').value.trim()), filtering = !!q || outOnly;
  const secs = cats.filter(c => filtering || tab === 'all' || tab === c[0]).map(([cat, label]) => {
    let mine = items.filter(i => cat === '_other' ? !cats.some(c => c[0] === i.cat) : i.cat === cat).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    if (filtering) mine = mine.filter(i => (!q || norm(i.name).includes(q) || norm(label).includes(q)) && (!outOnly || i.out > 0));
    if (filtering && !mine.length) return null;
    const sum = mine.reduce((s, i) => s + i.total - i.out, 0);
    return el('section', {},
      el('div', { className: 'head' },
        el('h2', { textContent: mine.length > 1 && !filtering ? `${label} (المتبقي ${sum})` : label }),
        el('div', { className: 'row' },
          isAdmin && cat !== '_other' ? el('button', { textContent: cat === 'instr' ? '+ آلة' : '+ نوع', onclick: () => openDialog(null, cat) }) : '',
          isAdmin && customCats.some(c => c.id === cat) && !mine.length ? el('button', { className: 'link', textContent: 'حذف القسم', onclick: () => delCat(cat, label) }) : '')),
      mine.length ? el('div', { className: 'grid' }, ...mine.map(card))
        : el('p', { className: 'empty', textContent: !isAdmin ? 'مفيش أصناف. الأدمن هو اللي يضيفها.' : cat === 'instr' ? 'ضيف كل آلة باسمها وعددها.' : 'مفيش أصناف.' }));
  }).filter(Boolean);
  $('list').replaceChildren(...(secs.length ? secs : [el('p', { className: 'empty', textContent: 'مفيش نتايج. جرّب كلمة تانية.' })]));
  if (focus?.startsWith('q-')) $(focus)?.focus();
}

const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const dayName = t => new Date(t).toLocaleDateString('ar-EG', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
const timeOf = t => new Date(t).toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' });

function renderLog() {
  const q = logQ.trim().toLowerCase();
  const rows = log.filter(l => (!logDay || dayKey(l.at) === logDay) &&
    (!q || [l.who, l.name, l.text, noteText(l), dayName(l.at)].join(' ').toLowerCase().includes(q)));
  const groups = new Map();
  rows.forEach(l => { const k = dayKey(l.at); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(l); });
  const out = [...groups.values()].map(ls => el('section', { className: 'day' },
    el('div', { className: 'head' }, el('h2', { textContent: dayName(ls[0].at) }), el('span', { className: 'cnt', textContent: `${ls.length} حركة` })),
    el('ul', {}, ...ls.map(l => el('li', {}, el('b', { textContent: timeOf(l.at) }), ` ${l.who}: ${l.text} — ${l.name}`, noteText(l) ? el('span', { className: 'note', textContent: noteText(l) }) : '')))));
  if (!out.length) out.push(el('p', { className: 'empty', textContent: log.length ? 'مفيش نتايج للبحث ده.' : 'لسه مفيش حركة.' }));
  if (store?.setDays && !logDay) out.push(el('button', { textContent: `عرض أقدم (معروض آخر ${logDays} يوم)`, onclick: () => { store.setDays(logDays + 7); } }));
  $('list').replaceChildren(...out);
}
$('iq').oninput = () => render();
$('outonly').onclick = () => { outOnly = !outOnly; $('outonly').setAttribute('aria-pressed', outOnly); render(); };
$('lq').oninput = () => { logQ = $('lq').value; renderLog(); };
$('ld').onchange = () => {
  logDay = $('ld').value;
  if (logDay && store?.setDays) { const age = Math.ceil((Date.now() - new Date(logDay + 'T00:00:00')) / 864e5) + 1; if (age > logDays) store.setDays(age); }
  renderLog();
};
$('lclear').onclick = () => { logQ = logDay = ''; $('lq').value = $('ld').value = ''; renderLog(); };

let mres = null;
function askMove(i, sign, n) {
  return new Promise(res => {
    mres = res;
    const take = sign > 0;
    $('mtitle').textContent = `${take ? 'طلّعت' : 'رجّعت'} ${n} — ${i.name}`;
    $('lwhere').hidden = $('lwhy').hidden = !take;
    $('mwhere').required = $('mwhy').required = take;
    $('lnote').hidden = take;
    ['mwhere', 'mwhy', 'mnote'].forEach(id => $(id).value = '');
    $('mdlg').showModal();
  });
}
$('mform').onsubmit = e => {
  e.preventDefault();
  const r = mres; mres = null; $('mdlg').close();
  r?.({ where: $('mwhere').value.trim(), why: $('mwhy').value.trim(), note: $('mnote').value.trim() });
};
$('mcancel').onclick = () => $('mdlg').close();
$('mdlg').onclose = () => { if (mres) { mres(null); mres = null; } };

function card(i) {
  const left = i.total - i.out;
  const input = el('input', { id: 'q-' + i.id, type: 'number', min: 1, inputMode: 'numeric', value: qty[i.id] ?? 1 });
  input.setAttribute('aria-label', 'العدد');
  input.oninput = () => qty[i.id] = input.value;
  const last = log.find(l => l.name === i.name && noteText(l));
  const move = async sign => {
    const n = Number(input.value);
    if (!Number.isInteger(n) || n < 1) return toast('اكتب عدد صحيح أكبر من صفر');
    if (!me) return show();
    const extra = await askMove(i, sign, n);
    if (!extra) return;
    try { await store.move(i.id, sign * n, extra); delete qty[i.id]; render(); toast(`${sign > 0 ? 'طلّعت' : 'رجّعت'} ${n} — ${i.name}`); }
    catch (e) { toast(e.code ? 'ماتسجلتش. اتأكد من النت وجرب تاني' : e.message); }
  };
  const stat = (cls, n, t) => el('div', { className: cls }, el('b', { textContent: n }), el('span', { textContent: t }));
  return el('div', { className: 'item' },
    el('div', { className: 'name' },
      el('span', { className: 'who' }, i.image ? el('img', { className: 'thumb', src: i.image, alt: '' }) : '', i.name),
      isAdmin ? el('button', { className: 'link', textContent: 'تعديل', onclick: () => openDialog(i) }) : ''),
    el('div', { className: 'nums' }, stat('', i.total, 'معانا'), stat('o', i.out, 'برّه'), stat('r' + (left ? '' : ' zero'), left, 'متبقي')),
    last ? el('div', { className: 'last', textContent: `آخر استخدام (${last.who}، ${dayName(last.at)}): ${noteText(last)}` }) : '',
    el('div', { className: 'act' }, input,
      el('button', { className: 'main', textContent: 'طلّع', disabled: left < 1, onclick: () => move(1) }),
      el('button', { textContent: 'رجّع', disabled: i.out < 1, onclick: () => move(-1) })));
}

$('addcat').onclick = () => { $('cname').value = ''; $('cdlg').showModal(); $('cname').focus(); };
$('ccancel').onclick = () => $('cdlg').close();
$('cform').onsubmit = async e => {
  e.preventDefault();
  const label = $('cname').value.trim().replace(/\s+/g, ' ');
  if (label.length < 2) return toast('اكتب اسم القسم (حرفين على الأقل)');
  if (allCats().some(c => c[1] === label)) return toast('فيه قسم بنفس الاسم');
  try { const id = await store.addCat(label); $('cdlg').close(); tab = id || 'all'; render(); toast(`اتضاف قسم ${label}`); }
  catch (err) { toast(err.code ? 'ماتضافش. اتأكد من النت ومن إن قواعد Firebase اتحدّثت' : err.message); }
};
async function delCat(id, label) {
  if (items.some(i => i.cat === id)) return toast('امسح الأصناف اللي جوه القسم الأول');
  if (delCat.sure !== id) { delCat.sure = id; return toast(`دوس «حذف القسم» تاني لتأكيد حذف ${label}`); }
  delCat.sure = null;
  try { await store.delCat(id, label); tab = 'all'; render(); }
  catch (err) { toast(err.code ? 'ماتحذفش. اتأكد من النت' : err.message); }
}

function openDialog(item, cat) {
  editing = { item, cat: item?.cat ?? cat };
  $('dtitle').textContent = item ? 'تعديل الصنف' : 'إضافة جديدة';
  $('iname').value = item?.name ?? '';
  pendingImg = item?.image ?? ''; $('iimg').value = ''; showPreview();
  $('itotal').value = item?.total ?? '';
  $('del').hidden = !item;
  $('del').textContent = 'حذف الصنف'; $('del').dataset.sure = '';
  $('dlg').showModal();
}
$('cancel').onclick = () => $('dlg').close();
function showPreview() { $('ipreview').hidden = !pendingImg; if (pendingImg) $('ipreview').src = pendingImg; $('irm').hidden = !pendingImg; }
// بنصغّر الصورة ونحفظها جوه قاعدة البيانات نفسها (حوالي 10-20 كيلو)
function shrink(file) {
  return new Promise((ok, no) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      const s = Math.min(1, 200 / Math.max(im.width, im.height)), c = el('canvas', { width: Math.round(im.width * s), height: Math.round(im.height * s) });
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', 0.75));
    };
    im.onerror = () => { URL.revokeObjectURL(url); no(); };
    im.src = url;
  });
}
$('iimg').onchange = async () => {
  const f = $('iimg').files[0]; if (!f) return;
  try { pendingImg = await shrink(f); showPreview(); } catch { toast('الصورة دي مش مفهومة، جرّب صورة تانية'); }
};
$('irm').onclick = () => { pendingImg = ''; $('iimg').value = ''; showPreview(); };
$('dform').onsubmit = async e => {
  e.preventDefault();
  const name = $('iname').value.trim(), raw = $('itotal').value, total = Number(raw);
  if (!name || raw === '' || !Number.isInteger(total) || total < 0) return toast('اكتب الاسم والعدد صح');
  try { await store.save(editing.item?.id, editing.cat, name, total, pendingImg); $('dlg').close(); }
  catch (err) { toast(err.code ? 'ماتحفظش. اتأكد من النت' : err.message); }
};
$('del').onclick = async () => {
  const b = $('del');
  if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'اضغط تاني لتأكيد الحذف'; return; }
  try { await store.remove(editing.item.id); $('dlg').close(); }
  catch (err) { toast(err.code ? 'ماتحذفش. اتأكد من النت' : err.message); }
};
function show() {
  $('app').hidden = !(signedIn && me);
  $('namegate').hidden = !(signedIn && !me);
  if (signedIn && !me) setTimeout(() => $('nameinput').focus());
  render();
}
$('namegate').onsubmit = e => {
  e.preventDefault();
  const n = $('nameinput').value.trim().replace(/\s+/g, ' ');
  if (n.length < 2) return toast('اكتب اسمك (حرفين على الأقل)');
  me = n.slice(0, 40); put('makhzan-name', me); show();
};
$('who').onclick = () => { $('nameinput').value = me; me = ''; show(); $('nameinput').select(); };

function localStore() {
  const KEY = 'makhzan-demo';
  const load = () => { let d; try { d = JSON.parse(get(KEY)); } catch {} d ||= { items: defaults(), log: [] }; items = d.items; log = d.log; customCats = d.cats || []; render(); };
  const commit = (name, text, note) => { log = [entry(name, text, note), ...log].slice(0, 1000); put(KEY, JSON.stringify({ items, log, cats: customCats })); render(); };
  const find = id => { const i = items.find(x => x.id === id); if (!i) throw new Error('الصنف اتحذف'); return i; };
  addEventListener('storage', load);
  isAdmin = true; $('demo').hidden = false; signedIn = true; show(); $('status').textContent = 'بدون مزامنة'; load();
  return {
    async move(id, d, note) { const i = find(id); i.out = change(i, d); commit(i.name, `${d > 0 ? 'طلّع' : 'رجّع'} ${Math.abs(d)}`, note); },
    async save(id, cat, name, total, image) {
      if (id) { const i = find(id); if (total < i.out) throw new Error(`فيه ${i.out} برّه، العدد مينفعش يقل عنهم`); Object.assign(i, { name, total, image }); }
      else items.push({ id: 'x' + Date.now(), cat, name, total, out: 0, image });
      commit(name, `حفظ العدد الكلي ${total}`);
    },
    async addCat(label) { const id = 'c' + Date.now(); customCats.push({ id, label, order: Date.now() }); commit(label, 'إضافة قسم'); return id; },
    async delCat(id, label) { customCats = customCats.filter(c => c.id !== id); commit(label, 'حذف قسم'); },
    async remove(id) { const i = find(id); if (i.out) throw new Error('رجّع اللي برّه الأول'); items = items.filter(x => x !== i); commit(i.name, 'حذف الصنف'); }
  };
}

async function cloudStore(config) {
  const base = 'https://www.gstatic.com/firebasejs/10.12.2/firebase-';
  const [A, Au, F] = await Promise.all(['app', 'auth', 'firestore'].map(m => import(base + m + '.js')));
  const app = A.initializeApp(config), auth = Au.getAuth(app), db = F.getFirestore(app);
  const col = F.collection(db, 'items'), logs = F.collection(db, 'log'), catsCol = F.collection(db, 'cats');
  let stops = [], seeded = false, logStop = null;
  const subLog = () => {
    logStop?.();
    logStop = F.onSnapshot(F.query(logs, F.where('at', '>=', Date.now() - logDays * 864e5), F.orderBy('at', 'desc'), F.limit(1000)), s => { log = s.docs.map(d => d.data()); render(); }, fail);
  };
  const fail = e => { $('status').textContent = 'مشكلة في الاتصال أو الصلاحيات' + (e?.code ? ` (${e.code})` : '') + '. راجع قواعد Firebase'; };
  // كل تعديل بيتعمل في transaction عشان لو اتنين خصموا في نفس اللحظة العدد يفضل مظبوط
  const tx = (id, fn) => F.runTransaction(db, async t => {
    const ref = id ? F.doc(col, id) : F.doc(col);
    let cur = null;
    if (id) { const s = await t.get(ref); if (!s.exists()) throw new Error('الصنف اتحذف'); cur = s.data(); }
    const [name, text, note] = fn(t, ref, cur);
    t.set(F.doc(logs), entry(name, text, note));
  });
  Au.onAuthStateChanged(auth, user => {
    stops.forEach(s => s()); stops = []; logStop?.(); logStop = null; customCats = []; catsReady = false;
    isAdmin = !!user && !!window.ADMIN_EMAIL && user.email?.toLowerCase() === window.ADMIN_EMAIL.toLowerCase(); render();
    $('login').hidden = !!user; signedIn = !!user; show(); $('logout').hidden = !user;
    if (!user) { $('status').textContent = 'سجل دخول عشان تشوف المخزن'; return; }
    stops.push(F.onSnapshot(col, { includeMetadataChanges: true }, s => {
      items = s.docs.map(d => ({ id: d.id, ...d.data() }));
      $('status').textContent = s.metadata.fromCache ? 'مفيش اتصال، الأرقام ممكن تكون قديمة' : 'متصل، التحديث بيظهر عند الكل';
      if (!seeded && !s.metadata.fromCache) {
        seeded = true;
        if (s.empty && isAdmin) { const b = F.writeBatch(db); defaults().forEach(({ id, ...d }) => b.set(F.doc(col, id), d)); b.commit().catch(fail); }
      }
      render();
    }, fail));
    stops.push(F.onSnapshot(catsCol, s => {
      customCats = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.order || 0) - (b.order || 0));
      catsReady = true; render();
    }, () => { catsReady = true; render(); }));
    subLog();
  });
  $('login').onsubmit = async e => {
    e.preventDefault();
    try { await Au.signInWithEmailAndPassword(auth, $('email').value, $('pass').value); $('pass').value = ''; }
    catch { toast('الدخول فشل. راجع الإيميل وكلمة السر والنت'); }
  };
  $('logout').onclick = () => Au.signOut(auth);
  return {
    setDays: n => { logDays = n; subLog(); },
    async addCat(label) {
      const ref = F.doc(catsCol), b = F.writeBatch(db);
      b.set(ref, { label, order: Date.now() }); b.set(F.doc(logs), entry(label, 'إضافة قسم'));
      await b.commit(); return ref.id;
    },
    async delCat(id, label) {
      const b = F.writeBatch(db);
      b.delete(F.doc(catsCol, id)); b.set(F.doc(logs), entry(label, 'حذف قسم'));
      await b.commit();
    },
    move: (id, d, note) => tx(id, (t, ref, i) => { t.update(ref, { out: change(i, d) }); return [i.name, `${d > 0 ? 'طلّع' : 'رجّع'} ${Math.abs(d)}`, note]; }),
    save: (id, cat, name, total, image) => tx(id, (t, ref, i) => {
      if (i) { if (total < i.out) throw new Error(`فيه ${i.out} برّه، العدد مينفعش يقل عنهم`); t.update(ref, { name, total, image }); }
      else t.set(ref, { cat, name, total, out: 0, image });
      return [name, `حفظ العدد الكلي ${total}`];
    }),
    remove: id => tx(id, (t, ref, i) => { if (i.out) throw new Error('رجّع اللي برّه الأول'); t.delete(ref); return [i.name, 'حذف الصنف']; })
  };
}

(async () => {
  try { store = window.FIREBASE_CONFIG ? await cloudStore(window.FIREBASE_CONFIG) : localStore(); }
  catch { $('status').textContent = 'تعذر تشغيل المزامنة. اتأكد من النت وملف config.js'; }
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
})();
