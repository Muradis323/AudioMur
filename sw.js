const name='audiomur-player-3.0.1'
const files=['./','./index.html','./app.js','./encode.js','./lame.js','./LAME-LICENSE.txt','./manifest.webmanifest','./icon.png']
self.addEventListener('install',e=>e.waitUntil(caches.open(name).then(c=>c.addAll(files)).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const n of await caches.keys())if(n.startsWith('audiomur-player-')&&n!==name)await caches.delete(n);await clients.claim()})()))
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return
 e.respondWith(caches.open(name).then(async c=>await c.match(e.request,{ignoreSearch:true})||fetch(e.request)))
})
