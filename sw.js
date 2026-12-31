const version='4.3.0',name='audiomur-player-'+version
const files=['./','./index.html','./app.js','./instruments.js','./instruments.css','./pro.css','./clean.js','./rnnoise.js','./rnnoise.wasm','./RNNOISE-LICENSE.txt','./encode.js','./lame.js','./LAME-LICENSE.txt','./manifest.webmanifest','./icon.png']
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const store=await caches.open(name)
 await store.addAll(files.map(f=>new Request(new URL(f+'?release='+version,self.registration.scope),{cache:'reload'})))
 // Version 4.0 does not implement the update handshake.
 if(!self.registration.active||await caches.has('audiomur-player-4.0.0'))await self.skipWaiting()
})()))
self.addEventListener('message',e=>{
 if(e.data?.type==='VERSION')e.ports[0]?.postMessage({version})
 if(e.data?.type==='ACTIVATE')e.waitUntil(self.skipWaiting())
})
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const n of await caches.keys())if(n.startsWith('audiomur-player-')&&n!==name)await caches.delete(n);await clients.claim()})()))
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return
 e.respondWith(caches.open(name).then(async c=>await c.match(e.request,{ignoreSearch:true})||fetch(e.request)))
})
