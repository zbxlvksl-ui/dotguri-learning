const cacheName='dotguri-learning-pilot-1-course-1000-shell-18';
const shell=['./','index.html','manifest.webmanifest','style.css','app.js','views.js',
  'content.js','engine.js','progress.js','sample.js','events.js','repository.js',
  'local.js','connected.js','devices.js',...['cheer','memo','drawer','laptop'].map(k=>'dot_'+k+'.png')];
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(cacheName);
    // A failed download must leave the previous offline version active.
    await cache.addAll(shell.map(path=>new Request(path,{cache:'reload'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil(self.clients.claim());
});
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if (event.request.method!=='GET' || url.origin!==location.origin) return;
  const path=shell.find(file=>new URL(file,location.href).pathname===url.pathname);
  if (path) event.respondWith(caches.open(cacheName).then(async cache=>
    await cache.match(path) || fetch(event.request)));
});
