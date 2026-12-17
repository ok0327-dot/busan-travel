# 주말부산 UI 리프레시 명세 — 2026-12 / UI refresh spec

> 대상: `frontend/public/` (index.html · style.css · main.js · manifest.webmanifest).
> 3단계를 한 번에: ① 가려짐·고장 수정 ② 뒤로가기·보던 위치 기억 ③ 디자인 현대화(최신·심플·깔끔).
> 근거: 2026-12-15 라이브 점검(390×844 · 1440×900 실측) + 코덱스 독립 진단.

## 0. 지켜야 할 것 / Invariants (깨면 안 됨)

- 데이터 파이프라인·랭킹·선정 로직은 바꾸지 않는다. **보이는 모양·내비게이션·상태 기억만** 바꾼다.
- `tests/js/` 회귀 테스트가 계속 통과해야 한다 (`TZ=Asia/Seoul node --test tests/js/` → 기준선 64 pass · 1 skip · 0 fail).
  - `tests/js/replay_lib.mjs` 의 `REQUIRED_FUNCTIONS` 이름(`renderTodayHighlights` `heroCardHTML` `chipHTML` …)을 바꾸지 않는다.
  - `renderTodayHighlights` 안의 `$list.innerHTML =` 문장(캡처 지점)을 유지한다.
  - 오늘 탭 목록 줄 클래스 `.chip`(그 외 행사·사전예약)·`.hero-card`·`.urg-item` 을 유지한다. 목록 클릭은 계속 전역 `showDetail(poi)` 를 부른다(하네스가 이 이름을 가짜로 바꿔 검사한다).
  - 테스트 파일을 고쳐야 한다면 셀렉터·스텁만, **단언(assert)은 절대 약하게 하지 않는다.** 고쳤다면 보고한다.
- 외부 의존 추가 금지(빌드 도구·npm 패키지·새 CDN). 이미 쓰는 Pretendard·Phosphor CDN 만 쓴다.
- Kakao Maps SDK 사용 방식은 유지한다(마커·클러스터러·CustomOverlay).

## 1. 고칠 버그 (① 단계) — 전부 수치로 확인됨

| # | 증상 | 원인 |
|---|---|---|
| B1 | 데스크톱 오늘 탭: 패널이 **왼쪽**에 붙어 날짜 칩 5개를 전부 덮음. 지도는 보이지만 조작 불가 | `body.view-today #sheet{left:0}`(모바일 규칙)이 데스크톱에서 안 풀림 + `#map{pointer-events:none}` |
| B2 | 모바일 오늘 탭: 날짜 배지 둘째 줄 18px 가림 | 시트 `top:92px` 고정, 실제 상단바 118px |
| B3 | 지도 탭: 닫힌 필터 줄이 늘 보임(78px) → peek 에서 머리글 잘림 | `.filter-row{display:flex}` 가 `[hidden]` 무력화 |
| B4 | 지도 탭 시트 half/full 에서 '내 위치' FAB 가 시트 밑에 깔림 | FAB z-index 15 < 시트 20, 위치 고정 |
| B5 | 상세 열면 중간부터 보이고 '← 목록으로' 가 화면 밖 | 상세 렌더 시 스크롤 초기화 없음 |
| B6 | 데스크톱 추천 카드 176px 로 좁아져 제목 잘림 | 뷰포트 미디어쿼리로 2열, 패널은 420px |
| B7 | 19곳이 시스템 글꼴로 나옴 | CDN 은 `'Pretendard Variable'` 만 선언, CSS 는 `Pretendard, sans-serif` |
| B8 | `.chip` 이름 충돌 (날짜 칩 ↔ 목록 줄). JS 도 `.chip` 전체를 잡음(main.js 936·942·2618) | 같은 클래스 두 용도 |
| B9 | "+N건 더 보기"(`.new-more`) 가 기본 흰 버튼 | 스타일 없음 |
| B10 | `--surface-lo` 미정의 | 토큰 누락 |
| B11 | 탭에 `role="tab"`·`aria-selected` 없음, 장식 아이콘 `aria-hidden` 없음 | 마크업 |

## 2. 뒤로가기·보던 위치 기억 (② 단계)

현재: 카드→상세가 방문 기록(history)을 안 남김 → 폰 뒤로가기 = 사이트 이탈 → 재진입 시 첫 화면.
'← 목록으로' 는 목록을 새로 그려 스크롤 0. 탭·스크롤·상세를 어디에도 저장 안 함.

목표 동작:
1. **상세는 별도 컨테이너** `#detail-view`(`.sheet-body` 안, `#card-list` 형제)에 그린다. 목록 DOM 은 지우지 않고 `hidden` 으로만 숨긴다
   → 닫으면 스크롤 위치·펼친 '더 보기'가 그대로. 열 때 `.sheet-body` scrollTop 을 뷰별로 저장하고 상세는 맨 위(0)부터.
   모든 상세 렌더러(`showDetail` · `showContentDetail` · 블로그·venue·근교·제철 매칭 등 `_detailHeader()` 쓰는 곳 전부)가 공통 `openDetail()` 을 거친다.
2. 사용자가 상세를 열면 `history.pushState({bt:"detail", key}, "", url)`.
   url = `/poi/{id}`(장소) · `/festival/{id}`(행사, 숫자 id) · `/content/{slug}` — 기존 `routeFromPath` 가 이미 처리하는 경로. 그 밖은 현재 URL 유지(엔트리만 추가).
3. `popstate`: state 가 detail 이면 key 로 다시 연다(메모리 레지스트리 · 경로 라우팅). 아니면 상세를 닫고 목록·스크롤 복원.
   현재 `routeFromPath` 는 `/` 처리 분기가 없어 `/content/x` 에서 뒤로가도 글이 남는다 → 함께 고친다.
4. 상세의 뒤로 버튼: 우리가 push 한 엔트리면 `history.back()`(폰 뒤로가기와 같은 동작), 직접 링크로 들어온 경우면 닫고 `replaceState` 로 기본 URL.
5. 탭 전환은 지금처럼 `replaceState`(엔트리 안 늘림). 상세가 열린 채 탭을 바꾸면 상세를 닫는다.
6. **세션 상태 저장**: `sessionStorage["bt:ui:v1"]` = `{v:1, view, preset, date, scroll:{today,course,read,map}, detail:{key,url}|null, expanded:[...]}`.
   `visibilitychange(hidden)`·`pagehide` 와 스크롤 디바운스(300ms)에서 저장, init 에서 복원(날짜 → 뷰 → 렌더 → 펼침 → 스크롤(rAF 2회) → 상세).
   '더 보기' 버튼에는 `data-more-key` 를 달아 펼침 상태를 기록·복원한다. `history.scrollRestoration = "manual"`. `unload` 리스너 금지(bfcache).

## 3. 디자인 방향 (③ 단계) — 최신·심플·깔끔

원칙: **중립 면 + 강조색 하나 + 글자 위계로 구분**. 섹션별 무지개 세로줄·그라데이션 배너·글로우를 없앤다.
라이트/다크는 **시스템 설정을 따른다**(`prefers-color-scheme`). 두 테마 모두 완성도 있게.

### 3.1 토큰 (`:root`, 다크는 `@media (prefers-color-scheme: dark)` 에서 재정의)

색 — 시작값(대비 검증 후 조정 가능):

| 토큰 | 라이트 | 다크 | 용도 |
|---|---|---|---|
| `--bg` | `#F4F5F7` | `#0E1014` | 페이지·섹션 사이 띠 |
| `--surface` | `#FFFFFF` | `#17191E` | 시트·카드 |
| `--surface-2` | `#F2F4F6` | `#20232A` | 칩·태그·보조 버튼 채움 |
| `--surface-3` | `#E8EBEE` | `#2A2E36` | 눌림 |
| `--border` | `#E5E8EB` | `rgba(255,255,255,.08)` | 1px 테두리 |
| `--border-strong` | `#D1D6DB` | `rgba(255,255,255,.16)` | 호버 |
| `--text` | `#191F28` | `#F2F4F6` | 본문·제목 |
| `--text-2` | `#4E5968` | `#B4BCC6` | 보조 |
| `--text-3` | `#6B7684` | `#8C96A2` | 메타·캡션 (≥4.5:1 유지) |
| `--accent` | `#E8590C` 근처 | `#FF7A45` 근처 | 강조(부산 노을). 흰 글자 채움 시 4.5:1 통과하도록 조정 |
| `--accent-text` | 흰 바탕 4.5:1 이상인 진한 주황 | 다크 바탕 4.5:1 | 강조색 글자 |
| `--accent-soft` | 연한 주황 면 | `rgba(255,122,69,.14)` | 선택된 칩 배경 |
| `--danger` / `--danger-soft` | 빨강 계열 | | 마감 임박(D-3 이내·오늘) |
| `--warning` / `--warning-soft` | 호박 계열 | | 이번주 마감 상자 |
| `--success` | 초록 계열 | | 갱신 정상 점 |

- 카테고리 색(main.js `CATEGORIES.color`)은 **지도 마커·작은 카테고리 점에만**. 섹션·카드 배경에 쓰지 않는다.
- 하드코딩 hex/rgba 는 토큰으로 바꾼다(브랜드 버튼 Kakao `#FEE500`·Naver `#03C75A` 예외).

글자:
- 글꼴 하나: `--font-body: "Pretendard Variable", Pretendard, -apple-system, BlinkMacSystemFont, system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif, <컬러 이모지 폰트들>`.
  `--font-display` 는 같은 값(이름만 호환 유지). **GmarketSans 제거.** CSS 어디에도 `font: … Pretendard, sans-serif` 맨이름 금지.
- 크기: 12(최소·캡션) · 13(메타) · 15(본문) · 17(카드 제목) · 20(섹션 제목) · 26(페이지 제목). **12px 미만 금지.**
- 제목 `letter-spacing:-0.02em`, 본문 `line-height:1.5`, 한글 블록 `word-break:keep-all; overflow-wrap:anywhere`.
- D-day·날짜·숫자·순위 `font-variant-numeric: tabular-nums`.

간격 4·8·12·16·20·24·32 / 반경 `--r-sm 8 · --r-md 12 · --r-lg 16 · --r-xl 20 · --r-pill 999`.
그림자: 라이트는 아주 옅게(`0 1px 2px rgba(16,24,40,.05)`, 떠 있는 것만 `0 8px 24px rgba(16,24,40,.12)`), 다크는 그림자 대신 면 단계.
모션: 120/200/300ms, `cubic-bezier(.2,.8,.2,1)`. `prefers-reduced-motion: reduce` 면 전환 제거.

아이콘: **Phosphor Regular** (`@phosphor-icons/web@2.1.1/src/regular/style.css`, 클래스 `ph ph-<name>`). `icon()` 헬퍼·index.html 의 `ph-bold` → `ph`.
UI 크롬의 이모지(섹션 제목·바로가기 칩·날짜 요약·배지·버튼·신선도·설치 안내)는 Phosphor 로. **데이터 본문 속 이모지는 그대로.**
날씨는 `ph-sun · ph-cloud-sun · ph-cloud · ph-cloud-rain · ph-cloud-snow · ph-drop`(강수확률) 로 매핑.

### 3.2 레이아웃

모바일(<900px):
- **상단바**(지도 위 고정): 날짜 칩 줄 + 날짜 요약 한 줄(`#date-badge`). 높이는 JS `ResizeObserver` 가 `--topbar-h` 로 기록.
- **하단 고정 탭바**(신규 `<nav class="bottom-nav" role="tablist">`, 4탭: 오늘·지도·코스·읽을거리, 아이콘+라벨, 높이 `--nav-h:56px` + safe-area). 기존 `.tab-row` 는 시트에서 뺀다. 버튼은 계속 `.tab[data-view]`.
- **시트**: 상단바 아래 ~ 탭바 위. 높이 고정 `calc(100dvh - var(--topbar-h) - var(--nav-h) - safe-area)` (내용 길이와 무관).
  오늘·코스·읽을거리 = 꽉 참(핸들 없음). 지도 = peek(머리글만) / half(50%) / full, **손가락을 따라오는 드래그** + 속도 기반 스냅.
  상태 클래스 `sheet-peek/half/full` 은 그대로 단일 진실원(다른 코드가 `classList.replace` 로 씀). 드래그 중에만 인라인 transform.
- **FAB**: 시트 보이는 높이 + 12px 위에 떠 있음(`--sheet-visible`). 시트가 화면 55% 이상 차면 숨김(opacity 0 + pointer-events none).
- `#status` 줄은 오늘 탭에서 숨김(날짜 요약과 중복).

데스크톱(≥900px):
- 지도는 **모든 탭에서 조작 가능**(죽은 지도·노을 그라데이션 배경 제거).
- 오른쪽 패널 `--panel-w: 400px`(≥1280px `440px`), 전체 높이. 같은 `.bottom-nav` 를 패널 맨 위의 세그먼트 탭으로 표시.
  상단바·FAB 는 지도 영역 안(`right: var(--panel-w)`).
- 패널 속 그리드는 **컨테이너 쿼리**(`.sheet-body{container-type:inline-size}`). 패널 콘텐츠에 뷰포트 미디어쿼리 금지.

### 3.3 컴포넌트

- **섹션**(`.highlight-section` `.popular-section` `.new-section` `.reservation-section` `.nearby-section` `.mishik-section` …): 왼쪽 색줄·섹션 색 배경 제거.
  시트 바탕 `--surface`, 섹션 사이 8px `--bg` 띠. 제목 `.hs-title` = 아이콘(20px, `--text-2`) + 20px/700. 부제 `.hs-note` 13px `--text-3`.
- **페이지 머리**(`.highlight-hero`): 그라데이션 배너 → 깔끔한 제목 26px/700 + 한 줄 부제(`--text-2`).
- **카드**(`.hero-card` `.popular-card` `.new-card` `.blog-card` `.course-card` `.card` `.content-card` `.narrative-hero`): `--surface` + 1px `--border` + `--r-lg`, 왼쪽 색줄 없음.
- **AI 추천**(`.ai-pick`): `--accent-soft` 바탕 위에 묶음마다 `--surface` 상자. 소제목 `볼거리`(한 상자) · `추천 코스`(사람별 상자, 들르는 순서는 번호+선). 줄 전체가 버튼(44px 이상)이고 화살표는 상세로 이어지는 줄에만. 요약 끝 `⚠ 사전예약:` 은 따로 한 줄. — 한 면에 헤어라인만 쓰니 나열처럼 보인다는 사용자 의견(2026-12-17).
  누름 `:active{transform:scale(.98)}`(모션 허용 시). AI 추천·이달의 이야기·이번주 마감은 `--accent-soft`/`--warning-soft` 면 하나로만 구분.
- **목록 줄**(`.chip`(목록) · `.urg-item` · 제철 `li`): 최소 높이 48px, 헤어라인 구분, 오른쪽 `ph-caret-right`(`--text-3`).
- **순위 숫자**(`.popular-rank`): 15px/700 `--text-3` tabular (1~3위만 `--accent-text`).
- **D-day 배지**(`.hc-dbadge` `.chip-d` `.venue-event-d`): 12px/600 알약. 진행중 = accent-soft/accent-text, 오늘·D-3 이내 = danger-soft/danger, 기본 = surface-2/text-2. 사진 위에서는 `rgba(0,0,0,.6)`+흰 글자.
  `.chip-d-d-7/14/30` 같은 원색 `!important` 제거.
- **태그**(`.hc-tag` `.blog-card-tag` `.tag-chip` `.content-tag`): 한 스타일 — 12px/500, `--surface-2`, `--text-2`.
- **버튼**: `.btn`(최소 높이 44px, `--r-md`, 15px/600) + `.btn--primary`(accent) `.btn--secondary`(surface-2) `.btn--ghost`
  `.btn--kakao`(#FEE500/#191919) `.btn--naver`(#03C75A/#fff) `.btn--danger`(예매) `.btn--sm`(36px·13px), 묶음 `.btn-row`.
  **main.js 의 인라인 `style="…"` 버튼·배지는 전부 이 클래스로.**
- **더 보기**: `.more-btn` — 전체 폭, 44px, surface-2, 가운데 라벨 + `ph-caret-down`. `.chip-more` `.nearby-more` `.mishik-more` `.new-more` `.mishik-all-toggle` 에 JS 가 `more-btn` 을 **추가**(기존 클래스는 JS 훅으로 유지).
- **날짜 칩** `.date-chip`(기존 상단 `.chip[data-preset]` 개명) + `aria-pressed`. 선택 = accent 채움/흰 글자. 지도 위에선 surface + blur.
- **필터 칩**: 라벨+체크박스 → `<button type="button" class="filter-chip" data-cat="…" aria-pressed="true|false">아이콘 라벨</button>`.
  선택 = accent-soft/accent-text + 테두리. 데이터 0 = `.is-empty` + `disabled`.
- **섹션 바로가기**(`.today-nav` `.today-nav-chip`): 높이 36px+, sticky 바탕 `--surface` + 아래 헤어라인.
- **상세**: `#detail-view` 안 맨 위 sticky `.detail-header`(뒤로 `ph-caret-left` + "목록", 44px). 제목 22px/700, 메타 줄 아이콘 `--text-3`,
  이미지 16:10 `--r-lg`(음수 마진 풀블리드 금지), 액션은 `.btn-row`.
- **지도 위 요소**: 날씨 배지(main.js 322 인라인 스타일) → 클래스 `.wx-badge`. `.sel-pin-label` = `--text` 바탕 알약 + 흰 글자(다크에선 반전).
- **클러스터**(MarkerClusterer `styles`): 흰 원 + 2px 카테고리색 테두리 + `#191F28` 13px/700 숫자 + 옅은 그림자. `calculator:[10,30]` 로 34/42/50px 3단, `gridSize:80`.
- **포커스**: `:focus-visible{outline:2px solid var(--accent);outline-offset:2px}` 전역.
- **터치 타깃**: 탭 56px, 날짜·필터·바로가기 칩 최소 36px 높이(인접 간격 8px), 버튼 44px.

### 3.4 메타·접근성

- `index.html`: `<meta name="color-scheme" content="light dark">`, `theme-color` 를 라이트/다크 `media` 두 개로.
  `apple-mobile-web-app-status-bar-style` 은 `default`(콘텐츠가 상태바 아래로 숨지 않게).
- 탭: `role="tab"` · `aria-selected` · `aria-controls="sheet"` (기존 `.active` 도 유지). 장식 아이콘 `aria-hidden="true"`.
- 본문·메타 글자 대비 4.5:1 이상, 큰 글자(20px+ 굵게)·UI 경계 3:1 이상 — 두 테마 모두.

## 4. 파일 담당 / Ownership

| 워커 | 파일 | 하는 일 |
|---|---|---|
| W-CSS | `frontend/public/style.css` 만 | 3절 디자인 시스템으로 재작성. 1절 CSS 버그(B1 B2 B3 B4 B6 B7 B9 B10) 해결. JS 가 쓰는 클래스는 그대로 스타일 |
| W-JS | `main.js` · `index.html` · `manifest.webmanifest` (+필요 시 `tests/js` 셀렉터) | 2절 전부, 3절 마크업(하단 탭바·필터 칩·날짜 칩 개명·인라인 스타일 제거·아이콘·클러스터·메타), B5 B8 B11, `--topbar-h`·`--sheet-visible` |

## 5. 완료 기준 / Acceptance (QA 가 수치로 확인)

1. 1440×900·1280×800·1024×768: 오늘 탭에서 날짜 칩 5개 모두 `elementFromPoint` 로 눌림, 패널 오른쪽, 지도 드래그 가능.
2. 390×844·360×740: 오늘 탭 시트 top ≥ 상단바 bottom, 마지막 콘텐츠가 탭바에 안 가려지게 스크롤 가능.
3. 지도 탭: peek 에서 머리글 전부 보임, 어떤 시트 상태에서도 FAB 가 깔린 채 보이는 일 없음.
4. 카드→상세: 상세 scrollTop 0·뒤로 버튼 보임 → `page.goBack()` → 같은 목록·같은 scrollTop(±8px)·펼친 '더 보기' 유지. 상세 URL `/poi/…`·`/festival/…`.
5. 새로고침 후 같은 탭·스크롤·(열려 있었다면) 상세 복원.
6. 보이는 글자 요소의 computed `font-family` 첫 항목이 `"Pretendard Variable"` 이 아닌 것 0(style.css 에 맨이름 `Pretendard, sans-serif` 0), 12px 미만 글자 0.
7. 라이트·다크 모두 스크린샷 검수 + 대비 표본 검사 통과. 콘솔 에러 0.
8. `TZ=Asia/Seoul node --test tests/js/` 통과(64 pass 이상 · 0 fail).
