// 쏘울라이브 배너 가져오기 — 배너 메이커가 보낸 작업물을 레이어째로 만든다
figma.showUI(__html__, { width: 380, height: 560, themeColors: true });

(async () => {
  const key = await figma.clientStorage.getAsync('pluginKey');
  figma.ui.postMessage({ type: 'init', key: key || '' });
})();

const rgb = (h) => {
  h = String(h || '#000').trim();
  const m = h.match(/^rgba?\(([^)]+)\)/);
  if (m) { const a = m[1].split(',').map(Number); return { r: a[0] / 255, g: a[1] / 255, b: a[2] / 255 }; }
  h = h.replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return { r: (parseInt(h.slice(0, 2), 16) || 0) / 255, g: (parseInt(h.slice(2, 4), 16) || 0) / 255, b: (parseInt(h.slice(4, 6), 16) || 0) / 255 };
};
const WMAP = { '100': ['Thin'], '200': ['ExtraLight', 'Extra Light', 'Light'], '300': ['Light'], '400': ['Regular'], 'normal': ['Regular'], '500': ['Medium', 'Regular'], '600': ['SemiBold', 'Semi Bold', 'DemiBold', 'Bold'], 'bold': ['Bold'], '700': ['Bold'], '800': ['ExtraBold', 'Extra Bold', 'Black', 'Bold'], '900': ['Black', 'Heavy', 'ExtraBold', 'Bold'] };
const FAMILY_ALIAS = { 'Wanted Sans': ['Wanted Sans', 'WantedSans'], 'Spoqa': ['Spoqa Han Sans Neo', 'Spoqa Han Sans'], 'LTSoul': ['LTSoul', 'LT Soul'], 'LTAfficher': ['LTAfficher', 'LT Afficher'] };

// 자동 레이아웃 프레임 (플러그인 API에는 이런 도우미가 없어서 직접 만든다)
function autoLayout(dir, props) {
  const f = figma.createFrame(); f.layoutMode = dir; f.primaryAxisSizingMode = 'AUTO'; f.counterAxisSizingMode = 'AUTO';
  for (const [k, v] of Object.entries(props || {})) f[k] = v; return f;
}
let FAM = null; const used = new Map(); const missing = new Set();
async function fontsReady() {
  if (FAM) return;
  FAM = new Map();
  for (const f of await figma.listAvailableFontsAsync()) { const k = f.fontName.family; if (!FAM.has(k)) FAM.set(k, new Set()); FAM.get(k).add(f.fontName.style); }
}
function pick(fam, w) {
  const tries = [...(FAMILY_ALIAS[fam] || [fam]), 'Pretendard', 'Noto Sans KR', 'Inter'];
  for (const F of tries) { const S = FAM.get(F); if (!S) continue;
    for (const s of (WMAP[w] || ['Bold'])) if (S.has(s)) { if (F !== fam && fam) missing.add(fam); return { family: F, style: s }; }
    if (S.has('Regular')) { if (F !== fam && fam) missing.add(fam); return { family: F, style: 'Regular' }; } }
  return { family: 'Inter', style: 'Regular' };
}
async function fontOf(fam, w) {
  const k = fam + '|' + w; if (!used.has(k)) { const f = pick(fam, w); await figma.loadFontAsync(f); used.set(k, f); } return used.get(k);
}
function text(str, size, f, color) {
  const t = figma.createText(); t.fontName = f; t.fontSize = size; t.characters = String(str); t.fills = [{ type: 'SOLID', color: rgb(color) }]; return t;
}

async function buildGuide(pg, x, y) {
  const g = autoLayout('VERTICAL', { name: '엑셀 가이드 · ' + pg.type, itemSpacing: 0, paddingLeft: 40, paddingRight: 40, paddingTop: 40, paddingBottom: 40 });
  g.fills = [{ type: 'SOLID', color: rgb('#ffffff') }]; g.cornerRadius = 16; g.x = x; g.y = y;
  const B = await fontOf('Pretendard', '700'), M = await fontOf('Pretendard', '500'), R = await fontOf('Pretendard', '400');
  g.appendChild(text('엑셀 가이드 · ' + pg.title, 40, B, '#111111'));
  g.appendChild(text(`배너 메이커에 올린 엑셀 내용 그대로 · ${pg.guide.rows.length}줄 · 배너 ${pg.frames.length}장`, 22, M, '#666666'));
  const sp = figma.createFrame(); sp.resize(10, 24); sp.fills = []; g.appendChild(sp);
  const widths = pg.guide.cols.map((c, j) => {
    if (c.type === 'chk') return 90;
    const longest = Math.max(c.h.length, ...pg.guide.rows.map((r) => String(r[j] || '').split('\n').reduce((a, l) => Math.max(a, l.length), 0)));
    return Math.min(520, Math.max(110, Math.round(longest * 21 + 28)));
  });
  const row = (vals, head, i) => {
    const r = autoLayout('HORIZONTAL', { name: head ? '머리줄' : '줄 ' + (i + 1), itemSpacing: 0 });
    r.fills = head ? [{ type: 'SOLID', color: rgb('#f2f0fb') }] : [];
    r.strokes = [{ type: 'SOLID', color: rgb('#e5e5e5') }]; r.strokeBottomWeight = 1; r.strokeTopWeight = 0; r.strokeLeftWeight = 0; r.strokeRightWeight = 0;
    pg.guide.cols.forEach((c, j) => {
      const cell = autoLayout('HORIZONTAL', { name: c.h, paddingLeft: 14, paddingRight: 14, paddingTop: 14, paddingBottom: 14 }); cell.fills = []; r.appendChild(cell);
      const v = head ? c.h : (vals[j] || '–');
      const t = text(v, 20, head ? B : R, head ? '#4b3aa8' : (v === '–' ? '#bbbbbb' : '#222222')); cell.appendChild(t);
      t.textAutoResize = 'HEIGHT'; t.resize(widths[j] - 28, t.height); cell.primaryAxisSizingMode = 'FIXED'; cell.resize(widths[j], cell.height);
    });
    return r;
  };
  g.appendChild(row([], true, 0)); pg.guide.rows.forEach((v, i) => g.appendChild(row(v, false, i)));
  return g;
}

const imgFill = (hash) => hash ? [{ type: 'IMAGE', imageHash: hash, scaleMode: 'FILL' }] : [{ type: 'SOLID', color: rgb('#d9d9d9') }];
const bgKey = (im) => im.file + '|' + im.w + 'x' + im.h;
const warns = [];

// 배경 원본(컴포넌트): 같은 배경을 쓰는 배너는 모두 이 원본의 인스턴스 → 원본의 이미지만 바꾸면 전부 바뀜
function makeBgComp(im, line, images) {
  const c = figma.createComponent(); c.name = '배경 원본 · ' + line; c.resize(Math.max(1, im.w), Math.max(1, im.h)); c.fills = []; c.clipsContent = true;
  c.description = '이 안의 "배경 이미지" Fill을 바꾸면 이 배경을 쓰는 배너가 모두 바뀌어요.';
  const r = figma.createRectangle(); r.name = '배경 이미지'; r.resize(c.width, c.height); c.appendChild(r); r.x = 0; r.y = 0; r.fills = imgFill(images[im.file]);
  return c;
}

async function buildFrame(fr, parent, x, y, images, comps) {
  const f = figma.createFrame(); f.name = fr.name; f.resize(fr.W, fr.H); f.clipsContent = true; f.fills = []; parent.appendChild(f); f.x = x; f.y = y;
  for (const im of fr.imgs) {
    const comp = im.bg && comps.get(bgKey(im));
    if (comp) { const inst = comp.createInstance(); inst.name = '배경'; f.appendChild(inst); inst.x = im.x; inst.y = im.y; inst.locked = true; continue; }
    const r = figma.createRectangle(); r.name = im.name; r.resize(Math.max(1, im.w), Math.max(1, im.h)); f.appendChild(r); r.x = im.x; r.y = im.y;
    r.fills = imgFill(images[im.file]);
    if (im.base) r.locked = true;
  }
  for (const tx of fr.texts) {
    const t = figma.createText(); f.appendChild(t); t.name = tx.name;
    try {
      const f0 = await fontOf(tx.parts[0].fam, tx.parts[0].w); t.fontName = f0; t.characters = tx.parts.map((p) => p.t).join('');
      let pos = 0, maxS = 0;
      for (const p of tx.parts) { const e = pos + p.t.length; if (e > pos) { t.setRangeFontName(pos, e, await fontOf(p.fam, p.w)); t.setRangeFontSize(pos, e, p.s); t.setRangeFills(pos, e, [{ type: 'SOLID', color: rgb(p.c) }]); } maxS = Math.max(maxS, p.s); pos = e; }
      if (tx.strike) t.textDecoration = 'STRIKETHROUGH';
      if (tx.op != null && tx.op < 1) t.opacity = tx.op;
      t.textAutoResize = 'WIDTH_AND_HEIGHT'; t.textAlignHorizontal = 'CENTER';
      const asc = (t.height / maxS) * 0.8; t.x = Math.round(tx.cx - t.width / 2); t.y = Math.round(tx.y - asc * maxS);
    } catch (e) { try { t.remove(); } catch (_) {} warns.push(`${fr.name} · ${tx.name}: ${e && e.message || e}`); }
  }
  return f;
}

async function build(manifest, files) {
  await fontsReady(); missing.clear(); warns.length = 0;
  const images = {}; for (const [name, bytes] of Object.entries(files)) { try { images[name] = figma.createImage(bytes).hash; } catch (e) {} }
  const page = figma.createPage(); page.name = manifest.title + ' · 배너';
  await figma.setCurrentPageAsync(page);
  try {
  let y0 = 0; const all = [];
  for (const pg of manifest.pages) {
    figma.ui.postMessage({ type: 'progress', text: pg.type + ' 만드는 중…' });
    const g = await buildGuide(pg, 0, y0); all.push(g);
    const GAP = 120; const sec = figma.createSection(); sec.name = `${pg.type} · 배너 ${pg.frames.length}장`; sec.x = g.width + 240; sec.y = y0;
    const lines = new Map(); let lineY = GAP, maxW = 0;
    // 1) 배경 원본 줄: 섹션 맨 위
    const comps = new Map(); const bgs = [];
    for (const fr of pg.frames) for (const im of fr.imgs) if (im.bg && !comps.has(bgKey(im))) { comps.set(bgKey(im), null); bgs.push({ im, line: fr.line || fr.tpl }); }
    if (bgs.length) {
      const note = text('배경 원본 · 여기서 "배경 이미지"의 Fill을 바꾸면 아래 배너의 배경이 모두 바뀌어요', 28, await fontOf('Pretendard', '700'), '#5b3fd6');
      note.name = '배경 원본 안내'; sec.appendChild(note); note.x = GAP; note.y = GAP;
      let cx = GAP, rowH = 0; const cy = GAP + note.height + 24;
      for (const { im, line } of bgs) { const c = makeBgComp(im, line, images); sec.appendChild(c); c.x = cx; c.y = cy; comps.set(bgKey(im), c); cx += c.width + GAP; rowH = Math.max(rowH, c.height); }
      maxW = Math.max(maxW, cx, GAP + note.width + GAP); lineY = cy + rowH + GAP * 2;
    }
    // 2) 배너
    for (const fr of pg.frames) {
      let L = lines.get(fr.tpl); if (!L) { L = { y: lineY, col: 0 }; lines.set(fr.tpl, L); lineY += fr.H + GAP; }
      const x = GAP + L.col * (fr.W + GAP); L.col++;
      await buildFrame(fr, sec, x, L.y, images, comps); maxW = Math.max(maxW, x + fr.W + GAP);
    }
    sec.resizeWithoutConstraints(Math.max(maxW, 400), Math.max(lineY, 400)); all.push(sec);
    y0 += Math.max(g.height, sec.height) + 400;
  }
  figma.viewport.scrollAndZoomIntoView(all);
  } catch (e) { if (page.children.length === 0) { try { page.remove(); } catch (_) {} } throw e; }
  return { missing: [...missing], warns: [...warns] };
}

figma.ui.onmessage = async (msg) => {
  if (msg.type === 'saveKey') { await figma.clientStorage.setAsync('pluginKey', msg.key || ''); return; }
  if (msg.type === 'build') {
    try {
      const res = await build(msg.manifest, msg.files);
      figma.ui.postMessage({ type: 'built', id: msg.manifest.id, missing: res.missing, warns: res.warns });
      figma.notify(`배너 ${msg.manifest.pages.reduce((a, p) => a + p.frames.length, 0)}장을 만들었어요`);
    } catch (e) { figma.ui.postMessage({ type: 'error', text: String(e && e.message || e) }); }
  }
};
