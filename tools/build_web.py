#!/usr/bin/env python3
"""아티팩트 배너 메이커(index.html) → 웹판(dist/) 변환.
엔진은 아티팩트 한 곳에서만 고치고, 이 스크립트로 웹판을 다시 만든다.
- 로그인 층(platform.js)이 먼저 돌고, 허용된 계정일 때만 엔진 스크립트를 실행
- 폰트 선언은 로그인 뒤에 붙임 (폰트 파일이 비공개 저장소에 있으므로)
- 웹 전용 기능(figweb.js: 피그마로 보내기)을 엔진 뒤에 붙임
기준점을 못 찾으면 조용히 넘어가지 않고 멈춘다."""
import re, sys, shutil, pathlib, hashlib
ROOT = pathlib.Path(__file__).parent
src = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'src' / 'internal.html').read_text(encoding='utf-8')
out = ROOT / 'dist'; out.mkdir(exist_ok=True)

def must(cond, what):
    if not cond: sys.exit(f'기준점을 찾지 못했어요: {what}')

# 1) 폰트 선언을 <template>으로 옮김
style_open = src.index('<style>'); style_close = src.index('</style>', style_open)
css = src[style_open + 7:style_close]
faces = re.findall(r'@font-face\{[^}]*\}', css)
must(len(faces) >= 5, '@font-face')
for f in faces: css = css.replace(f, '', 1)
src = src[:style_open + 7] + css + src[style_close:]

# 2) 엔진 스크립트를 바로 실행하지 않게
m = re.search(r'\n<script>\n', src); must(m, '엔진 <script>')
end = src.index('\n</script>', m.end())
engine = src[m.end():end]
must('let booted=false;' in engine and 'function figExtract' in engine, '엔진 내용')
engine = engine.replace('</script', '<\\/script')
platform = (ROOT / 'src' / 'platform.js').read_text(encoding='utf-8')
figweb = (ROOT / 'src' / 'figweb.js').read_text(encoding='utf-8')
ver = hashlib.sha1(src.encode()).hexdigest()[:10]
block = ('\n<template id="lbm-fonts">' + '\n'.join(faces) + '</template>'
         + '\n<script type="text/plain" id="lbm-main">\n' + engine + '\n</script>'
         + '\n<script type="text/plain" id="lbm-web">\n' + figweb.replace('</script', '<\\/script') + '\n</script>'
         + f'\n<script src="platform.js?v={ver}"></script>')
src = src[:m.start()] + block + src[end + len('\n</script>'):]

# 3) 문자 인코딩 선언 (아티팩트 뷰어는 대신 알려 주지만 일반 웹서버는 아님)
if '<meta charset' not in src[:2000].lower():
    src = src.replace('<head>', '<head><meta charset="utf-8">', 1) if '<head>' in src[:500] else '<meta charset="utf-8">' + src
(out / 'index.html').write_text(src, encoding='utf-8')
sw = (ROOT / 'src' / 'sw.js').read_text(encoding='utf-8').replace("const VER='lbm-files-v1';", f"const VER='lbm-files-{ver}';")
(out / 'sw.js').write_text(sw, encoding='utf-8')
shutil.copy(ROOT / 'src' / 'platform.js', out / 'platform.js')
(out / '.nojekyll').write_text('')
# 누출 검사: 고객사 자산 파일이 dist에 들어가면 안 됨
bad = [p for p in out.rglob('*') if p.suffix.lower() in ('.png', '.jpg', '.jpeg', '.woff2', '.psd')]
must(not bad, f'dist에 자산 파일이 있어요: {bad[:3]}')
print('built', ver, round((out / 'index.html').stat().st_size / 1024), 'KB')
