const C='makhzan-v3';
const FILES=['./','index.html','incoming.html','trips.html','app.js','incoming.js','trips.js','config.js','manifest.webmanifest','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(FILES))));
// الشبكة الأول عشان أي تحديث يوصل، والنسخة المحفوظة لو مفيش نت
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  e.respondWith(fetch(e.request).then(r=>{if(r.ok){const copy=r.clone();caches.open(C).then(c=>c.put(e.request,copy));}return r;}).catch(()=>caches.match(e.request)));
});
