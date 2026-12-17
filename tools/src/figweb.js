/* 웹판 전용: '피그마로 보내기' — 작업물을 팀 저장소에 올리면, 피그마의 쏘울라이브 플러그인 목록에 바로 나타난다 */
(function(){
const sb=()=>window.LBM_WEB.sb();
const sha=async b=>{ const h=await crypto.subtle.digest('SHA-256',await b.arrayBuffer()); return [...new Uint8Array(h)].slice(0,16).map(x=>x.toString(16).padStart(2,'0')).join(''); };
async function myPluginKey(){
  const email=(window.LBM_WEB.me().email||'').toLowerCase();
  let {data}=await sb().from('plugin_keys').select('key').eq('email',email).maybeSingle(); if(data&&data.key) return data.key;
  const a=new Uint8Array(18); crypto.getRandomValues(a); const key='lbm_'+[...a].map(x=>x.toString(36).padStart(2,'0')).join('').slice(0,28);
  const r=await sb().from('plugin_keys').insert({key,email}); if(r.error) throw r.error; return key;
}
function guideOf(t){
  const cols=t.cols.map(c=>({k:c.k,h:c.h,type:c.type}));
  const rows=(data[t.id]||[]).map(r=>cols.map(c=>{ const v=r[c.k]; if(c.type==='chk') return v?'○':''; return String(v==null?'':v).replace(/\*/g,''); }));
  const keep=cols.map((c,j)=>c.type==='chk'||rows.some(r=>r[j]));
  return {cols:cols.filter((c,j)=>keep[j]).map(c=>({h:c.h,type:c.type})),rows:rows.map(r=>r.filter((v,j)=>keep[j]))};
}
async function sendToFigma(all,log,prog){
  const types=all?TYPES.filter(t=>(data[t.id]||[]).length):[TYPES.find(t=>t.id===current)].filter(Boolean);
  const plan=types.map(t=>({t,outs:typeOutputs(t)})).filter(x=>x.outs.length); const total=plan.reduce((a,x)=>a+x.outs.length,0); if(!total) throw new Error('보낼 배너가 없어요');
  await ensureFonts().catch(()=>{});
  const id=crypto.randomUUID(); const title=`${cur.name||'방송'}`+(all?'':` · ${plan[0].t.label}`);
  const files=new Map(); let up=0;
  const put=async(canvas,jpg)=>{ const b=await new Promise(r=>canvas.toBlob(r,jpg?'image/jpeg':'image/png',0.93)); const h=await sha(b); const name=`${h}.${jpg?'jpg':'png'}`;
    if(!files.has(name)){ files.set(name,1); const {error}=await sb().storage.from('figma').upload(`${id}/${name}`,b,{contentType:b.type,upsert:true}); if(error) throw error; up++; } return name; };
  const pages=[]; let done=0;
  for(const {t,outs} of plan){
    const pg={type:t.label,title:`${cur.name||'방송'} · ${t.label}`,guide:guideOf(t),frames:[]}; const cnt={};
    for(const o of outs){ done++; log(`배너 나누는 중 ${done}/${total}`); prog(done/total*0.9);
      const X=await figExtract(o); cnt[o.tpl]=(cnt[o.tpl]||0)+1;
      const rowNo=Array.isArray(o.row)?cnt[o.tpl]:(data[t.id]||[]).indexOf(o.row)+1; const nm=String((o.row&&!Array.isArray(o.row)&&(o.row.file||o.row.name))||'').replace(/\*/g,'');
      const imgs=[]; for(const im of X.imgs) imgs.push({name:im.name,x:im.x,y:im.y,w:im.w,h:im.h,base:im.base,bg:!!im.bg,file:await put(im.canvas,im.opaque)});
      pg.frames.push({name:`${X.label.replace(/\s*·\s*/g,'_')}_${String(rowNo).padStart(2,'0')}${nm?'_'+nm:''}`,tpl:o.tpl,line:X.label,W:X.W,H:X.H,texts:X.texts,imgs});
      await new Promise(r=>setTimeout(r,0)); }
    pages.push(pg); }
  log('피그마로 보내는 중…');
  const manifest={v:1,id,title,brand,createdAt:new Date().toISOString(),by:window.LBM_WEB.me().email,pages};
  let r=await sb().storage.from('figma').upload(`${id}/manifest.json`,new Blob([JSON.stringify(manifest)],{type:'application/json'}),{contentType:'application/json',upsert:true}); if(r.error) throw r.error;
  r=await sb().from('figma_exports').insert({id,title,banner_count:done,manifest_path:`${id}/manifest.json`,status:'ready'}); if(r.error) throw r.error;
  prog(1); return {id,title,count:done};
}
function openFigmaWeb(){
  if(FIG.busy){ toast('보내는 중이에요'); return; }
  const lb=el('div',{class:'lightbox adjbox',role:'dialog','aria-label':'피그마로 보내기'}); const side=el('div',{class:'adjside',style:'width:470px;max-width:92vw'});
  const curT=TYPES.find(t=>t.id===current); const scope=el('select',{}, ...(curT?[el('option',{value:'cur'},`지금 탭 · ${curT.label} 배너`)]:[]), el('option',{value:'all'},'이 방송의 모든 배너'));
  const logEl=el('div',{class:'hint',style:'min-height:1.5em;white-space:pre-line'}); const bar=el('i',{}); const pr=el('div',{class:'progress',style:'width:100%'},bar);
  const go=el('button',{type:'button',class:'primary'},'피그마로 보내기'); const cancel=el('button',{type:'button',class:'ghost'},'닫기');
  const keyBox=el('div',{class:'hint'},'플러그인 키 불러오는 중…');
  const svg=el('button',{type:'button',class:'ghost',style:'margin-top:4px'},'SVG 파일로 받기 (플러그인 없이)');
  side.append(el('b',{},'피그마로 보내기'),
    el('div',{class:'hint'},'보내면 피그마에서 "쏘울라이브 배너 가져오기" 플러그인을 열었을 때 목록 맨 위에 나타나요. 고르면 엑셀 가이드 표와 배너가 레이어째로 만들어져요.'),
    el('label',{class:'f'},el('div',{class:'lbl'},'보낼 배너'),scope), pr, logEl, el('div',{class:'btns'},cancel,go), el('hr',{style:'border:0;border-top:1px solid #eee;margin:14px 0'}), keyBox, svg);
  lb.append(side); document.body.append(lb);
  myPluginKey().then(k=>{ keyBox.textContent=''; const inp=el('input',{type:'text',readonly:'readonly',value:k,style:'width:100%;font-family:monospace;margin-top:4px'}); inp.addEventListener('focus',()=>inp.select());
    keyBox.append('내 플러그인 키 (피그마 플러그인에 처음 한 번만 붙여 넣어요)',inp); }).catch(e=>{ keyBox.textContent='플러그인 키를 만들지 못했어요: '+(e.message||e); });
  cancel.onclick=()=>{ if(FIG.busy){ FIG.stop=true; logEl.textContent='멈추는 중…'; return; } lb.remove(); };
  lb.addEventListener('click',e=>{ if(e.target===lb&&!FIG.busy) lb.remove(); });
  svg.onclick=()=>{ lb.remove(); openFigmaExport(); };
  go.onclick=async()=>{ if(FIG.busy) return; FIG.busy=true; FIG.stop=false; go.disabled=true; bar.style.width='2%';
    try{ const r=await sendToFigma(scope.value==='all',m=>{ logEl.textContent=m; },p=>{ bar.style.width=Math.round(p*100)+'%'; });
      logEl.textContent=`보냈어요 · 배너 ${r.count}장\n피그마에서 플러그인을 열고 "${r.title}"을(를) 고르세요.`; try{ track('figma_send',r.count); }catch(e){} }
    catch(e){ logEl.textContent='보내지 못했어요: '+(e&&e.message||e); try{ console.error('[figma]',e); }catch(_){} }
    finally{ FIG.busy=false; go.disabled=false; } };
}
try{ const m=document.getElementById('btnMig'); if(m) m.remove(); }catch(e){}
const old=document.getElementById('btnFigma'); if(old){ const b=el('button',{id:'btnFigma',type:'button',class:'ghost',onclick:openFigmaWeb},'피그마로 보내기'); old.replaceWith(b); }
// 로그인 계정 표시 + 로그아웃
try{ const a=document.getElementById('topActions'); if(a){ const em=window.LBM_WEB.me().email||''; a.append(el('button',{type:'button',class:'ghost',title:em+' · 로그아웃',onclick:async()=>{ if(!confirm(em+' 계정에서 로그아웃할까요?')) return; await sb().auth.signOut(); location.reload(); }},'로그아웃')); } }catch(e){}
})();
/* 관리자: 아티팩트에서 받은 '웹 이전 백업' ZIP 가져오기 */
(function(){
  const sb=()=>window.LBM_WEB.sb();
  async function isAdmin(){ try{ const {data}=await sb().rpc('is_admin'); return !!data; }catch(e){ return false; } }
  async function importBackup(file,log){
    if(typeof JSZip==='undefined') throw new Error('압축 도구를 불러오는 중이에요. 잠시 후 다시 해 주세요.');
    const zip=await JSZip.loadAsync(file); const docs=JSON.parse(await zip.file('docs.json').async('string')); const types=JSON.parse(await (zip.file('types.json')?zip.file('types.json').async('string'):'{}'));
    let n=0; const keys=Object.keys(zip.files).filter(k=>(k.startsWith('static/')||k.startsWith('blob/'))&&!zip.files[k].dir);
    const queue=[...keys]; const work=async()=>{ while(queue.length){ const k=queue.shift(); const b=await zip.file(k).async('blob');
      const {error}=await sb().storage.from('assets').upload(k,new Blob([b],{type:types[k]||''}),{upsert:true,contentType:types[k]||undefined,cacheControl:'31536000'}); if(error) throw new Error(k+': '+error.message); n++; log(`파일 올리는 중 ${n}/${keys.length}`); } };
    await Promise.all([work(),work(),work(),work()]);
    let d=0; for(const [c,arr] of Object.entries(docs)){ for(let i=0;i<arr.length;i+=200){ const rows=arr.slice(i,i+200).map(x=>({collection:c,id:x.id,data:x.data})); const {error}=await sb().from('docs').upsert(rows); if(error) throw new Error(c+': '+error.message); d+=rows.length; log(`데이터 옮기는 중 ${d}`); } }
    return {files:n,docs:d};
  }
  isAdmin().then(ok=>{ if(!ok) return; const a=document.getElementById('topActions'); if(!a) return;
    const inp=el('input',{type:'file',accept:'.zip',style:'display:none'});
    inp.addEventListener('change',async()=>{ const f=inp.files[0]; if(!f) return; if(!confirm(`'${f.name}'을(를) 가져올까요? 같은 이름의 방송·파일은 백업 내용으로 덮어써요.`)) return;
      const st=$('#statusLine'); st.hidden=false; try{ const r=await importBackup(f,m=>{ st.textContent=m; }); toast(`가져오기 완료 · 데이터 ${r.docs}개 · 파일 ${r.files}개 · 새로고침하면 보여요`); }
      catch(e){ toast('가져오지 못했어요: '+(e&&e.message||e)); } finally{ st.hidden=true; inp.value=''; } });
    a.append(inp, el('button',{type:'button',class:'ghost',title:'관리자 · 아티팩트 백업 ZIP 가져오기',onclick:()=>inp.click()},'백업 가져오기')); });
})();
