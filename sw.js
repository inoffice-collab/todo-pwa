const CACHE_NAME = "todo-pwa-v3";
const APP_SHELL = ["./","./index.html","./style.css","./app.js","./manifest.json","./icons/icon-192.png","./icons/icon-512.png","./icons/icon-maskable-512.png"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE_NAME).then(c=>c.addAll(APP_SHELL)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE_NAME).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{const r=e.request;if(r.method!=="GET"||new URL(r.url).origin!==self.location.origin)return;if(r.mode==="navigate"){e.respondWith(fetch(r).then(res=>{caches.open(CACHE_NAME).then(c=>c.put("./index.html",res.clone()));return res}).catch(()=>caches.match("./index.html")));return}e.respondWith(caches.match(r).then(hit=>hit||fetch(r).then(res=>{if(res&&res.ok)caches.open(CACHE_NAME).then(c=>c.put(r,res.clone()));return res}))) });
