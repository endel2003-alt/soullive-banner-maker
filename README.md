# 쏘울라이브 배너 메이커 · 웹판

엔진(배너 그리는 코드)은 지금처럼 **아티팩트 `쏘울라이브 배너 메이커 V0.3` 하나만** 고친다.
웹판은 그 index.html을 `build_web.py`로 변환해 GitHub Pages에 올린 것.

## 구성
| 부분 | 위치 | 하는 일 |
|---|---|---|
| 웹 | GitHub Pages `endel2003-alt/soullive-banner-maker` | `dist/` (index.html, platform.js, sw.js) |
| 로그인 | Supabase Auth (구글) + `allowed_users` 표 | 명단에 있는 계정만 사용 |
| 데이터 | Supabase `docs` 표 (collection/id/data) | 방송·양식·모션·사용 데이터 (아티팩트 DB와 같은 모양) |
| 파일 | Supabase Storage `assets` (비공개) | `static/…` 폰트·테마, `blob/…` 업로드 이미지 |
| 피그마 | Storage `figma` + `figma_exports` 표 + Edge Function `figma-feed` | '피그마로 보내기' → 플러그인 목록 |
| 플러그인 | `figma-plugin/` | 피그마에서 목록을 골라 가이드 표 + 배너를 레이어로 생성 |

Supabase 프로젝트: `soullive-banner-maker` (ap-northeast-2, ref `tlhyajsyrbiaautaglbw`)

## 아티팩트를 고친 뒤 웹판에 반영
1. 아티팩트 최신 index.html → `src/internal.html`
2. `python3 build_web.py` (기준점을 못 찾으면 멈춤)
3. `dist/` 를 저장소에 커밋·푸시 → GitHub Pages 자동 반영

Claude에게 "배너 메이커 웹판 업데이트해줘"라고 하면 이 순서대로 진행.

## 팀원 추가
Supabase SQL: `insert into allowed_users(email,name) values ('이메일','이름');` (소문자 이메일)
관리자는 role='admin' (웹에서 '백업 가져오기' 버튼이 보임)

## 피그마 플러그인 설치 (팀원마다 한 번)
피그마 데스크톱 앱 → 메뉴 Plugins → Development → Import plugin from manifest… → `figma-plugin/manifest.json`
처음 열면 '플러그인 키'를 묻는다: 웹 배너 메이커 → 피그마로 보내기 창 아래 '내 플러그인 키'를 복사해 붙여 넣기.

## 처음 한 번: 아티팩트 데이터 옮기기
1. 아티팩트 배너 메이커 → '웹 이전 백업' → ZIP 저장
2. 웹 배너 메이커(관리자 로그인) → '백업 가져오기' → 그 ZIP 선택
