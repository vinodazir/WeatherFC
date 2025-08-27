/* PWA SW v5.3c */
const CACHE_NAME='weather5h-v5_3c';
const PRECACHE=['./','./index.html','./app.js','./styles.css','./manifest.webmanifest',
'./icons/icon-192.png','./icons/icon-256.png','./icons/icon-512.png','./icons/maskable-512.png','./icons/apple-touch-icon.png'];
self.addEventListener('install', e=>{ e.waitUntil((async()=>{ const c=await caches.open(CACHE_NAME); for(const u of PRECACHE){ try{ const r=await fetch(u,{cache:'no-cache'}); if(r.ok) await c.put(u,r);}catch(e){} } await self.skipWaiting(); })()); });
self.addEventListener('activate', e=>{ e.waitUntil((async()=>{ const ks=await caches.keys(); await Promise.all(ks.map(k=>k!==CACHE_NAME?caches.delete(k):null)); await self.clients.claim(); })()); });
self.addEventListener('fetch', e=>{ const u=new URL(e.request.url); if(u.origin!==location.origin) return; e.respondWith((async()=>{ const m=await caches.match(e.request); if(m) return m; try{ const r=await fetch(e.request); if(r && r.ok){ (await caches.open(CACHE_NAME)).put(e.request,r.clone()); } return r; }catch(e){ return caches.match('./index.html'); } })()); });
