/* 쏘울라이브 배너 메이커 · 웹판 플랫폼 층
   - 구글 로그인 + 허용 명단 확인이 끝나야 배너 메이커가 시작된다
   - 아티팩트의 claude.use('db'|'assets'|'downloads')를 Supabase로 바꿔 준다
   - 폰트·테마 이미지·업로드 이미지는 비공개 저장소에서 서비스 워커가 로그인 토큰으로 받아 온다 */
(function(){
'use strict';
const SUPA_URL='https://tlhyajsyrbiaautaglbw.supabase.co';
const SUPA_KEY='sb_publishable_3iQeppY4tMlDbEy9NCFGEQ_KcvHA97x';
const BASE=new URL('./',location.href).pathname;           // /soullive-banner-maker/
const LIB='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.min.js';
window.LBM_WEB={ base:BASE, supaUrl:SUPA_URL };

// ---------- 로그인 화면 ----------
const css=`#lbmGate{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;background:#f6f4fb;font-family:system-ui,-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif}
#lbmGate .card{width:min(420px,90vw);background:#fff;border-radius:20px;padding:36px 32px;box-shadow:0 12px 40px rgba(60,40,120,.12);text-align:center}
#lbmGate h1{font-size:22px;margin:0 0 6px;color:#1d1640}#lbmGate p{color:#666;font-size:14px;line-height:1.6;margin:0 0 22px}
#lbmGate button{font:inherit;font-size:15px;border:0;border-radius:12px;padding:13px 18px;width:100%;cursor:pointer;background:#6f58cf;color:#fff;font-weight:700}
#lbmGate button.ghost{background:#efedf7;color:#4b3aa8;margin-top:10px}#lbmGate .err{color:#c0392b;font-size:13px;margin-top:14px;min-height:1em}`;
let gate=null;
function showGate(html){ if(!gate){ const s=document.createElement('style'); s.textContent=css; document.head.appendChild(s); gate=document.createElement('div'); gate.id='lbmGate'; document.documentElement.appendChild(gate); } gate.innerHTML='<div class="card">'+html+'</div>'; return gate; }
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
showGate('<h1>쏘울라이브 배너 메이커</h1><p>불러오는 중…</p>');

const loadScript=src=>new Promise((res,rej)=>{ const s=document.createElement('script'); s.src=src; s.onload=res; s.onerror=()=>rej(new Error('load '+src)); document.head.appendChild(s); });

// ---------- 서비스 워커 ----------
async function ensureSW(){
  if(!('serviceWorker' in navigator)) throw new Error('이 브라우저는 지원하지 않아요. 크롬이나 엣지에서 열어 주세요.');
  await navigator.serviceWorker.register(BASE+'sw.js',{scope:BASE});
  await navigator.serviceWorker.ready;
  if(!navigator.serviceWorker.controller){
    if(!sessionStorage.getItem('lbm:swReload')){ sessionStorage.setItem('lbm:swReload','1'); location.reload(); await new Promise(()=>{}); }
    await new Promise(r=>{ navigator.serviceWorker.addEventListener('controllerchange',r,{once:true}); setTimeout(r,3000); });
  }
  sessionStorage.removeItem('lbm:swReload');
}
function sendToken(token){
  return new Promise(res=>{ const c=navigator.serviceWorker.controller; if(!c){ res(false); return; }
    const ch=new MessageChannel(); ch.port1.onmessage=()=>res(true); c.postMessage({type:'token',token,supaUrl:SUPA_URL,key:SUPA_KEY},[ch.port2]); setTimeout(()=>res(false),3000); });
}

// ---------- 아티팩트 API 대신 ----------
let sb=null, me=null;
const snap=rows=>({ docs:rows.map(r=>({id:r.id,exists:true,data:()=>r.data})), size:rows.length, forEach(f){ this.docs.forEach(f); } });
function query(coll,filters){
  const run=async()=>{ let q=sb.from('docs').select('id,data').eq('collection',coll);
    for(const [f,op,v] of filters){ const col='data->>'+f; const val=typeof v==='object'?JSON.stringify(v):String(v);
      if(op==='=='||op==='eq') q=q.eq(col,val); else if(op==='!='||op==='ne') q=q.neq(col,val); else if(op==='>='||op==='gte') q=q.gte(col,val); else if(op==='>'||op==='gt') q=q.gt(col,val);
      else if(op==='<='||op==='lte') q=q.lte(col,val); else if(op==='<'||op==='lt') q=q.lt(col,val); else if(op==='in') q=q.in(col,v.map(String)); }
    const all=[]; for(let from=0;;from+=1000){ const {data,error}=await q.range(from,from+999); if(error) throw error; all.push(...data); if(data.length<1000) break; }
    return all; };
  return {
    where(f,op,v){ return query(coll,[...filters,[f,op,v]]); },
    async get(){ return snap(await run()); },
    onSnapshot(cb,errCb){ let alive=true, timer=null;
      const fire=async()=>{ try{ const rows=await run(); if(alive) cb(snap(rows)); }catch(e){ if(alive&&errCb) errCb(e); } };
      const soon=()=>{ clearTimeout(timer); timer=setTimeout(fire,250); };
      fire(); const ch=sb.channel('docs-'+coll+'-'+Math.random().toString(36).slice(2)).on('postgres_changes',{event:'*',schema:'public',table:'docs',filter:'collection=eq.'+coll},soon).subscribe();
      DBW.listeners.add(soon); const poll=setInterval(fire,60000);
      return ()=>{ alive=false; clearTimeout(timer); clearInterval(poll); DBW.listeners.delete(soon); try{ sb.removeChannel(ch); }catch(e){} }; }
  };
}
const DBW={ listeners:new Set(),
  collection(c){ return query(c,[]); },
  doc(path){ const i=path.indexOf('/'); const coll=path.slice(0,i), id=path.slice(i+1);
    return {
      async get(){ const {data,error}=await sb.from('docs').select('data').eq('collection',coll).eq('id',id).maybeSingle(); if(error) throw error; return {exists:!!data,id,data:()=>data?data.data:undefined}; },
      async set(obj){ const {error}=await sb.from('docs').upsert({collection:coll,id,data:obj}); if(error) throw error; DBW.listeners.forEach(f=>f()); },
      async delete(){ const {error}=await sb.from('docs').delete().eq('collection',coll).eq('id',id); if(error) throw error; DBW.listeners.forEach(f=>f()); }
    }; }
};
async function sha(blob){ const h=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()); return [...new Uint8Array(h)].slice(0,16).map(b=>b.toString(16).padStart(2,'0')).join(''); }
const ASW={ async upload(file,opts){ const type=(opts&&opts.type)||file.type||'application/octet-stream'; const id=await sha(file);
    const {error}=await sb.storage.from('assets').upload('blob/'+id,file,{contentType:type,upsert:true,cacheControl:'31536000'}); if(error&&!/exists|Duplicate/i.test(error.message||'')) throw error;
    return {id,url:BASE+'_blob/'+id}; } };
const DLW={ async save({filename,data}){ const blob=data instanceof Blob?data:new Blob([data]); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=filename||'download'; document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); },4000); return true; } };
let readyRes; const ready=new Promise(r=>readyRes=r);
window.claude={ use:async name=>{ await ready; return name==='db'?DBW:name==='assets'?ASW:name==='downloads'?DLW:null; } };
window.LBM_WEB.sb=()=>sb; window.LBM_WEB.me=()=>me;

// 저장된 데이터 속 '/_blob/…' 주소를 이 사이트 아래로 돌려 준다 (서비스 워커 범위 안)
const fix=v=>typeof v==='string'&&v.startsWith('/_blob/')?BASE+v.slice(1):v;
const d=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src'); Object.defineProperty(HTMLImageElement.prototype,'src',{get(){ return d.get.call(this); },set(v){ d.set.call(this,fix(v)); },configurable:true});
const of=window.fetch; window.fetch=function(u,o){ return of.call(this,typeof u==='string'?fix(u):u,o); };

// ---------- 시작 ----------
function startApp(){
  const t=document.getElementById('lbm-fonts'); if(t){ const s=document.createElement('style'); s.textContent=t.textContent; document.head.appendChild(s); }
  const m=document.getElementById('lbm-main'); const s=document.createElement('script'); s.textContent=m.textContent; document.body.appendChild(s);
  const w=document.getElementById('lbm-web'); if(w){ const s2=document.createElement('script'); s2.textContent=w.textContent; document.body.appendChild(s2); }
  readyRes(); setTimeout(()=>{ if(gate){ gate.remove(); gate=null; } },300);
}
async function boot(){
  try{ await ensureSW(); await loadScript(LIB); }catch(e){ showGate('<h1>쏘울라이브 배너 메이커</h1><p>'+esc(e.message||e)+'</p>'); return; }
  sb=window.supabase.createClient(SUPA_URL,SUPA_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:'pkce'}});
  sb.auth.onAuthStateChange((ev,s)=>{ if(s&&s.access_token) sendToken(s.access_token); });
  const {data:{session}}=await sb.auth.getSession();
  if(!session){ const g=showGate('<h1>쏘울라이브 배너 메이커</h1><p>회사에서 허용한 구글 계정으로 로그인해 주세요.</p><button id="lbmLogin">구글로 로그인</button><div class="err" id="lbmErr"></div>');
    g.querySelector('#lbmLogin').onclick=async()=>{ const {error}=await sb.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+BASE,queryParams:{prompt:'select_account'}}}); if(error) g.querySelector('#lbmErr').textContent='로그인을 시작하지 못했어요: '+error.message; };
    return; }
  me=session.user; const email=(me.email||'').toLowerCase();
  const {data:ok,error}=await sb.rpc('is_allowed');
  if(error||!ok){ const g=showGate('<h1>사용 권한이 없어요</h1><p>'+esc(email)+' 계정은 아직 허용 명단에 없어요.<br>관리자에게 이 이메일을 알려 주세요.</p><button class="ghost" id="lbmOut">다른 계정으로 로그인</button>');
    g.querySelector('#lbmOut').onclick=async()=>{ await sb.auth.signOut(); location.reload(); }; return; }
  await sendToken(session.access_token);
  if(location.search.includes('code=')) history.replaceState(null,'',BASE);
  startApp();
}
boot();
})();
