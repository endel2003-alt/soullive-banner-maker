/* 비공개 저장소의 폰트·테마·업로드 이미지를 로그인 토큰으로 받아 오는 서비스 워커 */
const VER='lbm-files-1fd29e3b64';
let TOKEN=null, SUPA=null, KEY=null; const waiters=[];
self.addEventListener('install',e=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('message',e=>{ const m=e.data||{}; if(m.type==='token'){ TOKEN=m.token; SUPA=m.supaUrl; KEY=m.key; waiters.splice(0).forEach(f=>f()); if(e.ports&&e.ports[0]) e.ports[0].postMessage('ok'); } });
const scope=()=>new URL(self.registration.scope).pathname;
function keyFor(path){ const rel=path.slice(scope().length);
  if(rel.startsWith('_blob/')) return 'blob/'+rel.slice(6);
  if(rel.startsWith('assets/')||rel.startsWith('fonts/')) return 'static/'+decodeURIComponent(rel);
  return null; }
const waitToken=()=>TOKEN?Promise.resolve():new Promise(r=>{ waiters.push(r); setTimeout(r,15000); });
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url); if(u.origin!==location.origin||e.request.method!=='GET') return;
  const k=keyFor(u.pathname); if(!k) return;
  e.respondWith((async()=>{
    const cache=await caches.open(VER); const hit=await cache.match(u.pathname); if(hit) return hit;
    await waitToken(); if(!TOKEN) return new Response('login required',{status:401});
    const r=await fetch(`${SUPA}/storage/v1/object/authenticated/assets/${k.split('/').map(encodeURIComponent).join('/')}`,{headers:{Authorization:'Bearer '+TOKEN,apikey:KEY}});
    if(!r.ok) return new Response('not found',{status:r.status===400?404:r.status});
    const type=r.headers.get('content-type')||''; const res=new Response(await r.blob(),{status:200,headers:{'content-type':type,'cache-control':'max-age=31536000'}});
    if(k.startsWith('blob/')||k.startsWith('static/')) cache.put(u.pathname,res.clone());
    return res;
  })());
});
