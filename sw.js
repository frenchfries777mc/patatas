/* Patatas 알림 서비스 워커 — 앱을 닫아도 멘션·답장·쪽지를 알려줘요. 화면을 캐시하지 않아요. */
self.addEventListener('install',function(){self.skipWaiting()});
self.addEventListener('activate',function(e){e.waitUntil(self.clients.claim())});
self.addEventListener('push',function(e){
  var d={};try{d=e.data.json()}catch(x){}
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(function(l){
    if(l.some(function(c){return c.visibilityState==='visible'}))return;   // 화면을 보고 있으면 앱이 알아서 알려줘요
    return self.registration.showNotification(String(d.t||'Patatas').slice(0,80),{body:String(d.b||'').slice(0,160),tag:d.tag?String(d.tag):undefined,icon:'icon-192.png',badge:'icon-192.png',data:{url:String(d.url||'/')}})}))});
self.addEventListener('notificationclick',function(e){
  e.notification.close();
  var u=new URL((e.notification.data&&e.notification.data.url)||'/',self.location.origin);if(u.origin!==self.location.origin)u=new URL('/',self.location.origin);
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(function(l){
    for(var i=0;i<l.length;i++){var c=l[i];if(c.url.indexOf(self.location.origin)===0&&'focus' in c){return c.focus().then(function(f){return f.navigate?f.navigate(u.href):f})}}
    return self.clients.openWindow(u.href)}))});
