const CACHE='misgastos-v2';
const PRECACHE=['/','/icon.svg','/icon-maskable.svg','/apple-touch-icon.png','/icon-192.png','/icon-512.png','/icon-maskable-512.png','/manifest.webmanifest'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(PRECACHE))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('misgastos-')&&key!==CACHE).map(key=>caches.delete(key))))));
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(event.request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api'))return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  try {
   const response=await fetch(event.request);
   if(response.ok){const copy=response.clone();event.waitUntil(cache.put(event.request,copy).catch(()=>{}));}
   return response;
  } catch {
   return await cache.match(event.request)||(event.request.mode==='navigate'?await cache.match('/'):undefined)||Response.error();
  }
 })());
});
self.addEventListener('push',event=>{
 let data={};try{data=event.data?.json()??{};}catch{}
 event.waitUntil(self.registration.showNotification(data.title||'misGastos',{body:data.body||'',icon:'/icon-192.png',badge:'/icon-192.png',tag:data.tag,data:{url:data.url||'/?ver=revisar'}}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const url=event.notification.data?.url||'/?ver=revisar';
 event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(windows=>{
  const app=windows.find(client=>new URL(client.url).origin===self.location.origin);
  if(app)return app.focus().then(()=>app.postMessage({type:'abrir',url}));
  return self.clients.openWindow(url);
 }));
});
