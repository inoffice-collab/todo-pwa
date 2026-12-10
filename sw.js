const CACHE_NAME = "todo-pwa-v10";
const APP_SHELL = ["./","./index.html","./style.css","./app.js","./manifest.json","./icons/icon-192.png","./icons/icon-512.png","./icons/icon-maskable-512.png"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE_NAME).then(c=>c.addAll(APP_SHELL)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE_NAME).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{const r=e.request;const u=new URL(r.url);if(r.method!=="GET")return;if(u.origin!==self.location.origin){if(/(^|\.)(fonts\.googleapis\.com|fonts\.gstatic\.com)$/.test(u.hostname)){e.respondWith(caches.open(CACHE_NAME).then(c=>c.match(r).then(hit=>hit||fetch(r).then(res=>{c.put(r,res.clone());return res}).catch(()=>hit))));}return}if(r.mode==="navigate"){e.respondWith(fetch(r).then(res=>{caches.open(CACHE_NAME).then(c=>c.put("./index.html",res.clone()));return res}).catch(()=>caches.match("./index.html")));return}e.respondWith(caches.match(r).then(hit=>hit||fetch(r).then(res=>{if(res&&res.ok)caches.open(CACHE_NAME).then(c=>c.put(r,res.clone()));return res}))) });

self.addEventListener("notificationclick",event=>{
  event.notification.close();
  const data=event.notification.data||{};
  event.waitUntil(clients.matchAll({type:"window",includeUncontrolled:true}).then(list=>{
    for(const client of list){if("focus" in client)return client.focus().then(c=>data.url&&c.navigate(data.url));}
    if(clients.openWindow)return clients.openWindow(data.url||"./");
  }));
});
