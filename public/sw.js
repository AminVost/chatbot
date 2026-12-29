// Network-first navigation. Cache only immutable public AI assets, never private data.
importScripts('/model-cache.js','/light-cache.js');
const modelAssets=VostModelCache.client;
const CACHE='vost-offline-v1',OFFLINE='/offline.html';
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.add(OFFLINE)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('vost-offline-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const r=event.request,u=new URL(r.url);
 if(VostLightCache.handles(r)){event.respondWith(VostLightCache.get(r).then(x=>x.response));return;}
 if(modelAssets.handles(r)){event.respondWith(modelAssets.get(r).then(x=>x.response));return;}
 if(r.method!=='GET'||r.mode!=='navigate'||u.origin!==self.location.origin||!['/','/gemini','/gemini/','/classic','/classic/','/ios','/ios/','/voice','/voice/'].includes(u.pathname)||u.search)return;
 event.respondWith(fetch(r).catch(async()=>await caches.match(OFFLINE)||new Response('Offline. Reconnect to continue.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}})));
});
