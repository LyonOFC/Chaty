const IOS=/iPhone|iPad|iPod/.test(self.navigator.userAgent);
/* Modo sin conexión: Chrome (APK tipo TWA) exige que la app responda algo aunque no haya internet */
const CACHE='chaty-v3';
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(['/','/style.css','/app.js','/icon-192.png'])).catch(()=>{}))});
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET'||u.pathname.startsWith('/api'))return;
  e.respondWith(fetch(r).then(res=>{if(res.ok&&u.origin===location.origin){const cp=res.clone();caches.open(CACHE).then(c=>c.put(r,cp))}return res}).catch(()=>caches.match(r).then(m=>m||caches.match('/'))))});
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('push',e=>{
  let d={};try{d=e.data.json()}catch(x){d={title:'Chaty',body:e.data?e.data.text():''}}
  e.waitUntil((async()=>{
    const cl=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    if(!IOS&&cl.some(c=>c.visibilityState==='visible'&&c.focused))return;
    return self.registration.showNotification(d.title||'Chaty',{body:d.body||'',icon:'/icon-192.png',badge:'/icon-192.png',tag:d.tag||d.chat||'chaty',renotify:true,data:{chat:d.chat}});
  })());
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();const chat=e.notification.data&&e.notification.data.chat;
  e.waitUntil((async()=>{
    const cl=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    if(cl.length){const c=cl[0];await c.focus();c.postMessage({chat});return}
    return self.clients.openWindow('/'+(chat?'?chat='+encodeURIComponent(chat):''));
  })());
});
