// 주말부산 — Kakao Maps 기반 지도 대시보드

const cfg = window.APP_CONFIG;
if (!cfg || !cfg.KAKAO_JS_KEY) {
  alert("config.js 가 없거나 KAKAO_JS_KEY 가 비어있어요.");
  throw new Error("Missing APP_CONFIG");
}

const CATEGORIES = {
  festival:    { label: "축제",   emoji: "🎪", icon: "ph-confetti",       color: "#ef4444", letter: "축" },
  exhibition:  { label: "전시",   emoji: "🎨", icon: "ph-palette",        color: "#8b5cf6", letter: "전" },
  performance: { label: "공연",   emoji: "🎭", icon: "ph-music-notes",    color: "#db2777", letter: "공" },
  attraction:  { label: "명소",   emoji: "🏛", icon: "ph-buildings",      color: "#3b82f6", letter: "명" },
  food:        { label: "맛집",   emoji: "🍜", icon: "ph-bowl-food",      color: "#f97316", letter: "맛" },
  cafe:        { label: "카페",   emoji: "☕", icon: "ph-coffee",         color: "#a16207", letter: "카" },
  blog:        { label: "블로그", emoji: "📝", icon: "ph-notebook",       color: "#ec4899", letter: "블" },
  // guide 는 visitbusan 매거진 가이드 글. 지도 마커 X, 읽을거리 탭 카드용 (CATEGORIES 에 두면 라벨/색 재사용 가능)
  guide:       { label: "가이드", emoji: "📖", icon: "ph-book-open-text", color: "#94a3b8", letter: "가" },
};

// Phosphor Bold 아이콘 SVG path (viewBox 0 0 256 256) — 지도 마커 내부에 inline 삽입.
// letter 기반 한글 1글자 대신 아이콘 경로를 직접 렌더해 폰트/플랫폼 의존 제거.
const PHOSPHOR_MARKER_PATHS = {
  festival:    'M114.32,49.8A19.79,19.79,0,0,0,81.72,57L29.22,201.41A19.82,19.82,0,0,0,47.75,228a20,20,0,0,0,6.84-1.22L199,174.28a19.79,19.79,0,0,0,7.24-32.6ZM104.19,183.21l-31.4-31.4L82.94,123.9l49.16,49.16Zm-52.42,26.4Zm12-32.91L79.3,192.26l-24.45,8.89ZM157,164,92,99l10-27.58L184.57,154ZM128,40V16a12,12,0,0,1,24,0V40a12,12,0,0,1-24,0Zm116.48,83.51a12,12,0,0,1-17,17l-16-16a12,12,0,0,1,17-17Zm-.69-40.13-24,8a12,12,0,0,1-7.59-22.77l24-8a12,12,0,1,1,7.59,22.77ZM156.6,65.93C159.83,47.47,173.39,36,192,36c6.45,0,8.69-2.49,10-4.92a18,18,0,0,0,2-7.22V24a12,12,0,0,1,24,0c0,14.47-9.59,36-36,36-4.94,0-10.21,1.19-11.76,10.06A12,12,0,0,1,168.43,80a12.35,12.35,0,0,1-2.08-.18A12,12,0,0,1,156.6,65.93Z',
  exhibition:  'M203.57,51A107.9,107.9,0,0,0,20,128c0,44.72,27.6,82.25,72,97.94A36,36,0,0,0,140,192a12,12,0,0,1,12-12h46.21a35.79,35.79,0,0,0,35.1-28A108.6,108.6,0,0,0,236,127.09,107.23,107.23,0,0,0,203.57,51Zm6.34,95.67a11.91,11.91,0,0,1-11.7,9.3H152a36,36,0,0,0-36,36,12,12,0,0,1-16,11.3c-16.65-5.88-30.65-15.76-40.48-28.56A76,76,0,0,1,44,128a84,84,0,0,1,83.13-84H128a84.35,84.35,0,0,1,84,83.29A84.72,84.72,0,0,1,209.91,146.71ZM144,76a16,16,0,1,1-16-16A16,16,0,0,1,144,76Zm-44,24A16,16,0,1,1,84,84,16,16,0,0,1,100,100Zm0,56a16,16,0,1,1-16-16A16,16,0,0,1,100,156Zm88-56a16,16,0,1,1-16-16A16,16,0,0,1,188,100Z',
  performance: 'M215.38,14.54a12,12,0,0,0-10.29-2.18l-128,32A12,12,0,0,0,68,56V159.35A40,40,0,1,0,92,196V113.37l104-26v40A40,40,0,1,0,220,164V24A12,12,0,0,0,215.38,14.54ZM52,212a16,16,0,1,1,16-16A16,16,0,0,1,52,212ZM92,88.63V65.37l104-26V62.63ZM180,180a16,16,0,1,1,16-16A16,16,0,0,1,180,180Z',
  attraction:  'M240,204H228V96a20,20,0,0,0-20-20H172V32a20,20,0,0,0-28.45-18.12l-104,48.54A20.06,20.06,0,0,0,28,80.55V204H16a12,12,0,0,0,0,24H240a12,12,0,0,0,0-24ZM204,100V204H172V100ZM52,83.09,148,38.3V204H52ZM132,112v12a12,12,0,0,1-24,0V112a12,12,0,0,1,24,0Zm-40,0v12a12,12,0,0,1-24,0V112a12,12,0,0,1,24,0Zm0,52v12a12,12,0,0,1-24,0V164a12,12,0,0,1,24,0Zm40,0v12a12,12,0,0,1-24,0V164a12,12,0,0,1,24,0Z',
  food:        'M224,100h-4.78a92,92,0,0,0-182.44,0H32a12,12,0,0,0-12,12,108.38,108.38,0,0,0,56,94.68V208a20,20,0,0,0,20,20h64a20,20,0,0,0,20-20v-1.32A108.38,108.38,0,0,0,236,112,12,12,0,0,0,224,100ZM170.29,60.06A92,92,0,0,0,127.19,100H106a68.27,68.27,0,0,1,62-40C168.76,60,169.52,60,170.29,60.06Zm17.22,19.08A67.66,67.66,0,0,1,194.92,100H156.13A67.91,67.91,0,0,1,187.51,79.14ZM128,44c.83,0,1.65,0,2.48.06A92.3,92.3,0,0,0,80.37,100H61.08A68.1,68.1,0,0,1,128,44Zm35,144.39a12,12,0,0,0-7,10.91V204H100v-4.7a12,12,0,0,0-7-10.91A84.32,84.32,0,0,1,44.87,124H211.13A84.32,84.32,0,0,1,163,188.39Z',
  cafe:        'M212,76H32A12,12,0,0,0,20,88v48a100.24,100.24,0,0,0,26.73,68H32a12,12,0,0,0,0,24H208a12,12,0,0,0,0-24H193.27a100.75,100.75,0,0,0,20-32A44,44,0,0,0,256,128v-8A44.05,44.05,0,0,0,212,76Zm-16,60a76.27,76.27,0,0,1-42,68H86a76.27,76.27,0,0,1-42-68V100H196Zm36-8a20,20,0,0,1-12.57,18.55A97.17,97.17,0,0,0,220,136V101.68A20,20,0,0,1,232,120ZM68,48V24a12,12,0,0,1,24,0V48a12,12,0,0,1-24,0Zm40,0V24a12,12,0,0,1,24,0V48a12,12,0,0,1-24,0Zm40,0V24a12,12,0,0,1,24,0V48a12,12,0,0,1-24,0Z',
  theme:       'M247,116.39l-20.47-5.34A100.27,100.27,0,0,0,145,29.44L139.61,9a12,12,0,0,0-23.22,0l-5.34,20.47a100.27,100.27,0,0,0-81.61,81.61L9,116.39a12,12,0,0,0,0,23.22L29.44,145a100.27,100.27,0,0,0,81.61,81.61L116.39,247a12,12,0,0,0,23.22,0L145,226.56A100.27,100.27,0,0,0,226.56,145L247,139.61a12,12,0,0,0,0-23.22Zm-46.88-12.23l-38.31-10-10-38.31A76.32,76.32,0,0,1,200.15,104.16Zm-82.8-3.78L128,59.54l10.65,40.84L128,111ZM128,145l10.65,10.65L128,196.46l-10.65-40.84Zm-27.62-27.62L111,128l-10.65,10.65L59.54,128Zm55.24,21.3L145,128l10.65-10.65L196.46,128Zm-51.46-82.8l-10,38.31l-38.31,10A76.32,76.32,0,0,1,104.16,55.85Zm-48.31,96l38.31,10l10,38.31A76.32,76.32,0,0,1,55.85,151.84Zm96,48.31l10-38.31l38.31-10A76.32,76.32,0,0,1,151.84,200.15Z',
  blog:        'M108,108a12,12,0,0,1,12-12h56a12,12,0,0,1,0,24H120A12,12,0,0,1,108,108Zm68,28H120a12,12,0,0,0,0,24h56a12,12,0,0,0,0-24Zm52-88V208a20,20,0,0,1-20,20H48a20,20,0,0,1-20-20V48A20,20,0,0,1,48,28H208A20,20,0,0,1,228,48ZM52,204H68V52H52ZM204,52H92V204H204Z',
};

// Phosphor Regular 아이콘 HTML helper — 장식 아이콘(옆에 글자가 있음)은 화면낭독기에서 숨긴다
// Decorative icon (text sits next to it) → aria-hidden.
function icon(name) {
  return `<i class="ph ${name}" aria-hidden="true"></i>`;
}
// 글자 없이 아이콘만 뜻을 전할 때(날씨·카테고리 표시) — 화면낭독기가 label 을 읽는다
// Meaningful icon with no adjacent text → role="img" + aria-label.
function iconLabeled(name, label) {
  return `<i class="ph ${name}" role="img" aria-label="${escape(label)}"></i>`;
}

// 기상청 단기예보 코드 → [Phosphor 아이콘, 글자]. SKY: 1 맑음·2 구름조금·3 구름많음·4 흐림 / PTY: 1 비·2 비/눈·3 눈·4 소나기
// KMA short-range codes → [icon, label].
const SKY_WX = { 1: ["ph-sun", "맑음"], 2: ["ph-cloud-sun", "구름조금"], 3: ["ph-cloud", "구름많음"], 4: ["ph-cloud", "흐림"] };
const PTY_WX = { 1: ["ph-cloud-rain", "비"], 2: ["ph-cloud-snow", "비/눈"], 3: ["ph-cloud-snow", "눈"], 4: ["ph-cloud-rain", "소나기"] };
// 강수(PTY)가 있으면 그것, 없으면 하늘 상태(SKY). 둘 다 없으면 null.
// Precipitation wins over sky state; null when neither is known.
function weatherIcon(f) {
  if (!f) return null;
  const hit = PTY_WX[f.pty] || SKY_WX[f.sky];
  return hit ? { icon: hit[0], label: hit[1] } : null;
}

const $status = document.getElementById("status");
const $list = document.getElementById("card-list");

let map;
let clusterers = {}; // category → MarkerClusterer
let allMarkers = {}; // category → [{marker, poi}]
let weatherIndex = null; // cellKey(`nx_ny`) → sorted list
let dailyWeather = null; // "YYYY-MM-DD" → 하루 예보 (weather-daily.json). 파일을 못 받았으면 null
let weatherOverlays = []; // CustomOverlay[] 현재 표시 중 날씨 배지
let currentTargetDate = new Date(); // 현재 선택된 날짜 (chip preset)
let coursesData = null; // courses.json
let activeCourseId = null; // 현재 활성 코스 uc_seq
let courseOverlay = { polyline: null, highlights: [] }; // 활성 코스 시각화

// ───────── SDK + 데이터 로딩 ─────────
function loadKakaoSDK() {
  return new Promise((resolve, reject) => {
    const url = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${cfg.KAKAO_JS_KEY}&libraries=clusterer,services&autoload=false`;
    const s = document.createElement("script");
    s.src = url;
    s.onload = () => {
      if (!window.kakao || !window.kakao.maps) {
        reject(new Error("Kakao SDK 스크립트는 로드됐으나 kakao.maps 네임스페이스 없음 (앱키 또는 도메인 등록 확인)"));
        return;
      }
      window.kakao.maps.load(resolve);
    };
    s.onerror = () => reject(new Error("Kakao SDK 스크립트 로드 실패 — 네트워크/도메인 등록 확인"));
    document.head.appendChild(s);
  });
}

async function fetchJson(path) {
  const res = await fetch(path, { cache: "no-cache" });
  if (!res.ok) throw new Error(`${path} → ${res.status}`);
  return res.json();
}

// ───────── SVG 마커 생성 — Phosphor Bold 아이콘 path + 별표 배지 ─────────
// Phosphor path viewBox=256 → 마커 원(반지름 12, 중심 20,20) 안에 크기 18 로 배치:
// scale 18/256 ≈ 0.0703, translate(11,11) 로 중앙 정렬.
function svgMarker(color, category, isFavorite = false) {
  const starBadge = isFavorite
    ? `<circle cx="33" cy="7" r="7" fill="#facc15" stroke="white" stroke-width="1.5"/><text x="33" y="10.5" text-anchor="middle" font-size="9" font-weight="700" fill="white">★</text>`
    : '';
  const iconPath = PHOSPHOR_MARKER_PATHS[category];
  const iconGroup = iconPath
    ? `<g transform="translate(11 11) scale(0.0703)" fill="${color}"><path d="${iconPath}"/></g>`
    : `<text x="20" y="25.5" text-anchor="middle" font-size="15" font-weight="700" fill="${color}" font-family="Pretendard, -apple-system, system-ui, sans-serif">${(CATEGORIES[category] || {}).letter || "?"}</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="52" viewBox="0 0 40 52">
    <path d="M20 0C9 0 0 9 0 20c0 14 20 32 20 32s20-18 20-32C40 9 31 0 20 0z" fill="${color}" stroke="white" stroke-width="2"/>
    <circle cx="20" cy="20" r="12" fill="white"/>
    ${iconGroup}
    ${starBadge}
  </svg>`;
  return "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(svg)));
}

// 이미지 캐시 — 카테고리 × 별표여부 조합별 1회만 생성
const _markerImageCache = {};
function markerImageFor(category, isFavorite = false) {
  const key = `${category}:${isFavorite ? 1 : 0}`;
  if (!_markerImageCache[key]) {
    const cat = CATEGORIES[category] || CATEGORIES.attraction;
    _markerImageCache[key] = new kakao.maps.MarkerImage(
      svgMarker(cat.color, category, isFavorite),
      new kakao.maps.Size(40, 52),
      { offset: new kakao.maps.Point(20, 52) }
    );
  }
  return _markerImageCache[key];
}

// ───────── 날씨 인덱스 빌드 ─────────
function buildWeatherIndex(weatherShort) {
  const idx = {};
  for (const [cellKey, list] of Object.entries(weatherShort.data || {})) {
    // fcst_ts 기준 정렬
    idx[cellKey] = [...list].sort((a, b) => a.ts.localeCompare(b.ts));
  }
  return idx;
}

function parseTs(ts) {
  // "20260425T15:00" → Date
  const m = ts.match(/(\d{4})(\d{2})(\d{2})T(\d{2}):?(\d{2})?/);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5] || 0));
}

// 시각 하나의 예보 — 3시간 넘게 떨어진 예보는 쓰지 않는다 (전엔 48시간까지 허용해 토요일에 목요일 날씨가 보였다).
// Hourly forecast closest to targetDate; never borrow one that is more than 3 hours away.
function nearestForecast(nx, ny, targetDate) {
  if (!weatherIndex) return null;
  const key = `${nx}_${ny}`;
  const list = weatherIndex[key];
  if (!list || !list.length) return null;
  const target = targetDate.getTime();
  let best = null, bestDiff = Infinity;
  for (const f of list) {
    const t = parseTs(f.ts);
    if (!t) continue;
    const diff = Math.abs(t.getTime() - target);
    if (diff < bestDiff) { bestDiff = diff; best = f; }
  }
  if (bestDiff > 3 * 3600 * 1000) return null;
  return best;
}

// ───────── 하루 예보 (weather-daily.json — 기상청 단기·중기, 빈 날만 Open-Meteo) ─────────
function buildDailyWeather(file) {
  if (!Array.isArray(file?.days)) return null;
  return Object.fromEntries(file.days.filter(d => d?.date).map(d => [d.date, d]));
}
// 화면에 보여 줄 날짜들 — 토요일을 고르면 주말 이틀 / Saturday means the whole weekend
function _targetDates(target) {
  const d0 = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  if (d0.getDay() !== 6) return [d0];
  const d1 = new Date(d0); d1.setDate(d1.getDate() + 1);
  return [d0, d1];
}
// 예보 한 마디의 조각들 {icon, label, temp, rain}. 모르는 값은 빈 글자.
function _dayWeatherParts(d) {
  const w = weatherIcon(d);
  const temp = d.tmin != null && d.tmax != null ? `${d.tmin}~${d.tmax}°` : "";
  const wet = d.pty && Array.isArray(d.wet) ? `${d.wet[0]}~${d.wet[1]}시` : "";
  return { icon: w?.icon || "", label: w?.label || "", temp, wet, pop: d.pop != null ? `${d.pop}%` : "" };
}
// Open-Meteo 는 CC BY 4.0 — 값 옆에 출처 링크가 있어야 한다 (https://open-meteo.com/en/license)
function _weatherCreditHTML(days) {
  return days.some(d => d?.source === "open_meteo")
    ? ` <a class="wx-src" href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>` : "";
}
// 상단 날짜 요약의 날씨. 하루면 "☀ 3~11°", 토요일이면 "토 ☀ 3~11°  일 🌧 4~8° 70%". 예보가 없는 날은 그렇다고 쓴다.
function _badgeWeatherHTML(target) {
  if (!dailyWeather) return "";
  const dates = _targetDates(target);
  const days = dates.map(d => dailyWeather[_localIso(d)] || null);
  if (!days.some(Boolean)) return "예보 없음";
  return dates.map((date, i) => {
    const name = dates.length > 1 ? `${_DOW[date.getDay()]} ` : "";
    if (!days[i]) return `${name}예보 없음`;
    const w = _dayWeatherParts(days[i]);
    // 강수확률은 우산을 생각할 만할 때만 (좁은 화면) / show rain chance only when it matters
    const rain = days[i].pty || (days[i].pop ?? 0) >= 30 ? ` ${iconLabeled("ph-drop", "강수확률")}${w.pop}` : "";
    return `<span class="db-day">${name}${w.icon ? iconLabeled(w.icon, w.label) : ""} ${w.temp}${rain}</span>`;
  }).join(" ") + _weatherCreditHTML(days);
}
// 상세 카드의 날씨 줄 — 고른 날짜(토요일이면 이틀) 예보. 오늘이면 그 장소의 지금 예보를 앞에 붙인다.
// 행사가 고른 날에 열리지 않으면 행사 첫날의 예보.
function _detailWeatherHTML(poi) {
  // 하루 예보는 부산 전체 값 → 좌표 없는 부산 행사에도 쓴다. 근교 행사(region)에는 쓰지 않는다.
  if (poi.region || (!poi.start && !(poi.nx && poi.ny))) return "";
  const now = new Date();
  let target = currentTargetDate || now;
  if (parseDate(poi.start) && !_inTargetWindow(poi, target)) target = parseDate(poi.start);
  const lines = [];
  if (poi.nx && poi.ny && _localIso(target) === _localIso(now)) {
    const f = nearestForecast(poi.nx, poi.ny, now);
    const badge = weatherBadge(f);
    if (badge) lines.push(`지금 ${badge}${f.tmp != null ? ` ${Math.round(f.tmp)}°` : ""}`);
  }
  const days = dailyWeather ? _targetDates(target).filter(d => !poi.start || _inTargetWindow(poi, d)) : [];
  const got = [];
  for (const date of days) {
    const d = dailyWeather[_localIso(date)];
    if (!d) continue;   // 예보가 없는 날은 줄을 만들지 않는다 (상단 요약이 '예보 없음'을 알린다)
    got.push(d);
    const w = _dayWeatherParts(d);
    lines.push([`${_mdw(date)}`, w.icon ? `${icon(w.icon)} ${w.label}${w.wet ? ` ${w.wet}` : ""}` : "", w.temp,
      w.pop ? `강수 ${w.pop}` : ""].filter(Boolean).join(" "));
  }
  return lines.length ? `<div class="card-meta">${lines.join(" · ")}${_weatherCreditHTML(got)}</div>` : "";
}

// 아이콘 + 글자 HTML ("☁ 흐림" 꼴). 날씨를 모르면 "".
function weatherBadge(f) {
  const w = weatherIcon(f);
  return w ? `${icon(w.icon)} ${w.label}` : "";
}

// ───────── 마커 렌더링 ─────────
function buildMarkerSet(items, cat) {
  const catDef = CATEGORIES[cat];
  if (!catDef) return { markers: [], clusterer: null };

  // per-POI 이미지 — 별표인 것만 배지 추가. 캐시되므로 cost 작음.
  const markers = items.map(poi => {
    const marker = new kakao.maps.Marker({
      position: new kakao.maps.LatLng(poi.lat, poi.lon),
      image: markerImageFor(cat, !!poi.is_favorite),
      title: poi.title,
    });
    kakao.maps.event.addListener(marker, "click", () => showDetail(poi));
    return { marker, poi };
  });

  const clusterer = new kakao.maps.MarkerClusterer({
    map,
    averageCenter: true,
    // Phase 2: 7→6 (더 빨리 개별 마커 표출). 2026-12 UI 리프레시: gridSize 80, 묶음 수 10·30 기준 3단 크기
    minLevel: 6,
    gridSize: 80,
    calculator: [10, 30],
    styles: [clusterStyle(34, catDef.color), clusterStyle(42, catDef.color), clusterStyle(50, catDef.color)],
  });
  return { markers, clusterer };
}

// 클러스터 원 — 흰 바탕 + 2px 카테고리색 테두리 + 진한 숫자 (Kakao 가 이 객체를 원 요소의 CSS 로 넣는다)
// Cluster bubble: white fill, 2px category-colour ring, dark tabular number. Kakao applies this object as CSS.
function clusterStyle(size, color) {
  return {
    width: `${size}px`, height: `${size}px`,
    lineHeight: `${size - 4}px`,   // border-box 안쪽 높이(테두리 2px × 2 제외)에 맞춰 숫자 세로 가운데
    boxSizing: "border-box",
    background: "#FFFFFF",
    border: `2px solid ${color}`,
    borderRadius: "50%",
    color: "#191F28",
    textAlign: "center",
    fontFamily: '"Pretendard Variable", Pretendard, -apple-system, BlinkMacSystemFont, system-ui, sans-serif',
    fontSize: "13px",
    fontWeight: "700",
    fontVariantNumeric: "tabular-nums",
    boxShadow: "0 2px 6px rgba(16, 24, 40, 0.18)",
  };
}

function renderMarkers(places, beaches, festivalEvents, blogMarkers = [], favorites = []) {
  // beaches → 명소(attraction) 로 병합. 수질 정보는 latest_water 로 detail 카드에 유지.
  const beachRows = (beaches.beaches || []).map(b => ({
    id: "beach:" + b.name,
    category: "attraction",
    subtype: "해변",
    title: b.name,
    lat: b.lat, lon: b.lon,
    address: "",
    latest_water: b.latest_water,
  }));

  // places + favorites (각 favorite 는 자기 실제 category 유지, is_favorite 플래그로 ★ 배지만)
  const all = [
    ...favorites,  // favorites 는 이미 category=cafe/food/attraction + is_favorite:true
    ...(places.places || []),
    ...beachRows,
    // festivalEvents 는 festival/exhibition/performance 섞여 있음 — 각자 자신의 category 유지
    ...festivalEvents,
    ...blogMarkers,  // 네이버 블로그 → category='blog'
  ];

  const byCategory = {};
  for (const p of all) {
    if (!p.lat || !p.lon) continue;
    (byCategory[p.category] ||= []).push(p);
  }

  for (const [cat, items] of Object.entries(byCategory)) {
    const { markers, clusterer } = buildMarkerSet(items, cat);
    if (clusterer) {
      clusterer.addMarkers(markers.map(m => m.marker));
      clusterers[cat] = clusterer;
      allMarkers[cat] = markers;
    }
  }
}

// ───────── 날짜 기반 축제 필터링 ─────────
function parseDate(s) {
  if (!s) return null;
  // YYYY-MM-DD
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function classifyFestival(poi, target) {
  // 반환: "active" | "upcoming" | "past" | "unknown"
  if (!poi.start) return "unknown";
  const start = parseDate(poi.start);
  if (!start) return "unknown";
  const end = parseDate(poi.end) || start;
  const t = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  if (start <= t && t <= end) return "active";
  const horizon = new Date(t); horizon.setDate(horizon.getDate() + 60);
  if (start > t && start <= horizon) return "upcoming";
  return "past";
}

// venue group 포함 통합 분류 — venue 내 이벤트 중 하나라도 active/upcoming 면 그 레벨
function classifyPoi(poi, target) {
  if (poi && poi.isVenueGroup) {
    let hasActive = false, hasUpcoming = false;
    for (const e of poi.events || []) {
      const k = classifyFestival(e, target);
      if (k === "active") { hasActive = true; break; }
      if (k === "upcoming") hasUpcoming = true;
    }
    if (hasActive) return "active";
    if (hasUpcoming) return "upcoming";
    return "unknown";
  }
  return classifyFestival(poi, target);
}

// render=false 면 마커·배지만 갱신하고 목록은 그리지 않는다 (init 이 setViewMode 로 한 번만 그리도록).
function applyDateFilter(target, { render = true } = {}) {
  const prevIso = currentTargetDate ? _localIso(currentTargetDate) : null;
  currentTargetDate = target;

  // 지도 마커 — festival/exhibition/performance 세 카테고리 모두 날짜 필터 적용 (_markersToShow)
  // exhibition/performance 는 venue 그룹이므로 classifyPoi 가 그룹 내 집계. 필터 칩이 꺼진 카테고리는 올리지 않는다.
  for (const cat of ["festival", "exhibition", "performance"]) {
    const clusterer = clusterers[cat];
    if (!clusterer) continue;
    const showMarkers = _markersToShow(cat, target);
    clusterer.clear();
    if (_categoryOn(cat)) clusterer.addMarkers(showMarkers);
  }

  // Phase 3: 시트·배지 카운트는 좌표 無 이벤트 포함 전체 기준
  const all = window.__data?.allEventPoi || [];
  let active = 0, upcoming = 0;
  for (const poi of all) {
    const kind = classifyFestival(poi, target);
    if (kind === "active") active++;
    else if (kind === "upcoming") upcoming++;
  }

  // 지도 탭 시트 머리글 한 줄 — 날짜는 상단바에 이미 있으므로 빼고 행사 수만(좁은 폰에서도 말줄임 없이). 낱말은 날짜 요약과 같게.
  // Map-tab header line: the date is already in the top bar → counts only, worded like the date badge.
  $status.innerHTML = `${icon("ph-confetti")} 진행중 ${active} · 임박 ${upcoming}`;

  renderDateBadge(target, active, upcoming);
  const isMapView = !document.body.classList.contains("view-read") && !document.body.classList.contains("view-course");
  if (render && isMapView) {
    renderTodayHighlights(target);
    _afterTodayListRender();   // 같은 날짜면 펼침 복원, 다른 날짜면 펼침 기억을 비움
    // 다른 날짜면 새 목록이니 맨 위부터, 같은 날짜면 보던 위치 그대로
    const view = _currentView();
    if (_localIso(target) !== prevIso) _scrollByView[view] = 0;
    _restoreScroll(_scrollByView[view] || 0);
  }
  _saveUiState();
}

// ───────── 날씨 배지 (지도 level <= 5 에서 festival/beach 에만) ─────────
function refreshWeatherBadges(targetDate) {
  // 오늘이면 지금, 다른 날이면 나들이 시간(14시) 예보 / now for today, 2pm for other days
  if (_localIso(targetDate) !== _localIso(new Date())) {
    targetDate = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), 14);
  }
  // 기존 overlay 제거
  for (const o of weatherOverlays) o.setMap(null);
  weatherOverlays = [];

  if (map.getLevel() > 5) return; // 너무 멀면 생략

  for (const cat of ["festival"]) {
    if (!clusterers[cat]) continue;
    for (const { marker, poi } of allMarkers[cat] || []) {
      if (!poi.nx || !poi.ny) continue;
      const f = nearestForecast(poi.nx, poi.ny, targetDate);
      const badge = weatherBadge(f);
      if (!badge) continue;
      const overlay = new kakao.maps.CustomOverlay({
        position: marker.getPosition(),
        content: `<div class="wx-badge">${badge}${f.pop ? " " + f.pop + "%" : ""}</div>`,
        yAnchor: 1,
        clickable: false,
      });
      overlay.setMap(map);
      weatherOverlays.push(overlay);
    }
  }
}

// ───────── 상세 드로어 (enriched) ─────────
// ───────── 데이터 freshness 가시화 (P0, v3.8) ─────────
function renderFreshness(manifest) {
  const ts = manifest?.generated_at;
  const dot = document.querySelector(".freshness-dot");
  const text = document.querySelector(".freshness-text");
  const detail = document.getElementById("freshness-detail");
  const btn = document.getElementById("freshness-toggle");
  if (!ts || !dot || !text) return;

  const generated = new Date(ts);
  const ageMin = (Date.now() - generated) / 60000;
  const ageH = ageMin / 60;
  const kst = new Date(generated.getTime() + 9 * 3600000);
  const ymd = kst.toISOString().slice(0, 10);
  const hm = kst.toISOString().slice(11, 16);

  let level, label, labelIcon;
  if (ageH >= 48) { level = "stale-error"; labelIcon = "ph-siren"; label = `${Math.floor(ageH)}시간 전 — 점검 필요`; }
  else if (ageH >= 24) { level = "stale-warn"; labelIcon = "ph-warning"; label = `${Math.floor(ageH)}시간 전 갱신`; }
  else if (ageMin < 60) { level = "fresh"; labelIcon = "ph-arrows-clockwise"; label = `${Math.max(1, Math.floor(ageMin))}분 전 갱신`; }
  else { level = "fresh"; labelIcon = "ph-arrows-clockwise"; label = `${ymd} ${hm} KST`; }
  dot.classList.remove("is-fresh", "is-stale-warn", "is-stale-error");
  dot.classList.add(`is-${level}`);
  text.innerHTML = `${icon(labelIcon)} ${escape(label)}`;

  // 어댑터별 detail 테이블
  const adapters = manifest.adapters || {};
  if (detail && Object.keys(adapters).length) {
    const sorted = Object.entries(adapters)
      .sort((a, b) => (b[1].last_seen || "").localeCompare(a[1].last_seen || ""));
    const rows = sorted.map(([src, info]) => {
      let cls = "";
      let ageLabel = "—";
      if (info.last_seen) {
        const aH = (Date.now() - new Date(info.last_seen)) / 3600000;
        if (aH < 24) ageLabel = "<24h";
        else if (aH < 48) { ageLabel = `${Math.floor(aH)}h`; cls = "fresh-warn"; }
        else { ageLabel = `${Math.floor(aH / 24)}d`; cls = "fresh-stale"; }
      }
      return `<tr class="${cls}"><td>${escape(src)}</td><td class="num">${info.rows ?? 0}</td><td>${ageLabel}</td></tr>`;
    }).join("");
    detail.innerHTML = `<table class="freshness-table">
      <thead><tr><th>소스</th><th class="num">건수</th><th>갱신</th></tr></thead>
      <tbody>${rows}</tbody></table>`;
  }
  if (btn) {
    btn.onclick = () => {
      const open = detail?.hidden;
      if (detail) detail.hidden = !open;
      btn.setAttribute("aria-expanded", String(open));
      setCaret(btn.querySelector(".freshness-caret"), open);
    };
  }
}

// 펼침 표시 캐럿 아이콘 위/아래 전환 (<i class="ph ph-caret-down …">) / flip a caret icon
function setCaret(el, open) {
  if (!el) return;
  el.classList.toggle("ph-caret-up", !!open);
  el.classList.toggle("ph-caret-down", !open);
}

function renderStars(rating) {
  if (!rating) return "";
  const n = Math.round(rating);
  return `<span class="rating-stars">${"★".repeat(n)}${"☆".repeat(5 - n)}</span> <span class="card-meta">${rating.toFixed(1)}</span>`;
}

// Naver 블로그 언급 수 (food/cafe 에만 enrich 됨) — 정확 일치 검색 기반
function renderExternalRatings(poi) {
  if (!poi.naver_reviews) return "";
  const n = poi.naver_reviews;
  const pretty = n >= 1000 ? `${(n / 1000).toFixed(1)}K` : n.toLocaleString();
  return `<div class="card-meta ext-rating-row"><span class="ext-rating ext-naver"><b>N</b> 블로그 언급 ${pretty}건</span></div>`;
}

function renderTags(tags) {
  if (!tags || !tags.length) return "";
  return `<div class="tag-chips">${tags.slice(0, 8).map(t => `<span class="tag-chip">#${escape(t)}</span>`).join("")}</div>`;
}

function infoRow(label, value) {
  if (!value) return "";
  return `<div class="info-row"><strong>${label}</strong>${escape(String(value).slice(0, 300))}</div>`;
}

// P0/P2 — 이미지 태그 생성 (onerror 로 자동 숨김). URL 이 없으면 빈 문자열.
// visitbusan.net thumbL 썸네일(417×320) → Worker 프록시로 원본(최대 4K) 로드.
function busanImgUrl(url) {
  if (!url) return url;
  const m = String(url).match(/visitbusan\.net\/uploadImgs\/files\/cntnts\/(\d{14,20})(?:_thumb[LMS])?/);
  if (m) return `/img-proxy/visitbusan/${m[1]}`;
  return url;
}
function imageTag(url, cls = "card-image") {
  if (!url) return "";
  const src = busanImgUrl(url);
  return `<img class="${cls}" src="${escape(src)}" loading="lazy" decoding="async" onerror="this.style.display='none'" alt="">`;
}

// 마커 클릭 → detail → 머리의 "목록" 버튼으로 카드 리스트 즉시 복귀
function _detailHeader() {
  return `<div class="detail-header"><button class="detail-back" type="button" aria-label="목록으로 돌아가기">${icon("ph-caret-left")}<span>목록</span></button></div>`;
}

// ───────── 상세 보기 · 방문 기록(history) · 보던 위치 기억 (2026-12 UI 리프레시 ②) ─────────
// 상세는 #detail-view 에 그리고 목록(#card-list = $list)은 hidden 으로 숨기기만 한다 → 닫으면 펼친 '더 보기'·스크롤이 그대로.
// 사용자가 연 상세는 history.pushState 로 엔트리를 남긴다 → 폰 뒤로가기 = 목록으로 (사이트를 떠나지 않음).
// 보던 탭·날짜·스크롤·펼침·상세는 sessionStorage(+ 30분짜리 localStorage) "bt:ui:v1" 에 저장해 새로고침·앱 재시작 후 복원.
// Details render into #detail-view while $list is only hidden; user-opened details push a history entry;
// view/date/scroll/expanded/detail persist in "bt:ui:v1" (sessionStorage, plus a 30-min localStorage copy).
const $detail = document.getElementById("detail-view");
const UI_STATE_KEY = "bt:ui:v1";
const UI_STATE_TTL_MS = 30 * 60 * 1000;   // localStorage 값은 30분 이내만 (홈 화면 앱이 다시 시작된 경우)
const _VIEWS = ["today", "map", "course", "read"];
// 열린 상세: key(history·복원용 식별자) · url · 연 뷰 · 닫을 때 포커스를 돌려줄 목록 요소 · seq(늦게 끝난 비동기 열기 무시)
const _detail = { open: false, key: null, url: null, view: null, opener: null, seq: 0 };
const _scrollByView = { today: 0, map: 0, course: 0, read: 0 };   // 뷰별 .sheet-body scrollTop
const _detailOpeners = new Map();      // key → 같은 상세를 다시 그리는 함수 (popstate 로 되돌아올 때)
const _detailObjKeys = new WeakMap();  // 경로가 없는 원본 객체 → "obj:n"
const _detailStrKeys = new Map();      // 경로가 없는 문자열 식별자(제철 항목) → "obj:n"
let _detailObjSeq = 0;
let _detailCtx = { origin: "user", keepScroll: false };  // 다음 상세 열기의 출처 — _withDetailCtx 로만 바꾼다
let _expanded = new Set();     // 오늘 목록에서 펼친 '더 보기' 버튼의 data-more-key
let _expandedFor = null;       // _expanded 가 속한 날짜 (YYYY-MM-DD) — 날짜가 바뀌면 비운다
let _uiReady = false;          // init 복원이 끝나기 전에는 저장하지 않는다 (복원 전 값으로 덮어쓰기 방지)
let _pendingAfterBack = null;  // push 한 상세를 history 로 닫은 뒤(popstate) 실행할 동작 — 탭 전환·날짜 변경
let _pendingTimer = 0;
let _backInFlight = false;     // 뒤로 버튼 연타로 history.back() 이 두 번 나가 사이트를 떠나는 것 방지
let _scrollGen = 0;            // 스크롤 복원 세대 — 늦게 도착한 rAF 가 더 새 복원을 덮지 않게
let _scrollLock = false;       // 복원 중에는 scroll 이벤트가 저장값을 덮지 않게
let _lastListTap = null;       // 목록에서 마지막으로 누른 요소 {el, t} (Safari 는 버튼 클릭에 포커스를 주지 않는다)

function _sheetBody() { return document.querySelector("#sheet .sheet-body"); }
function _currentView() { return document.body.dataset.view || "today"; }
// 목록 기본 URL — "/" + 뷰 해시 (지도 뷰는 해시 없음, 탭 핸들러와 같은 규칙) / list URL for a view
function _baseUrl(view = _currentView()) {
  return "/" + location.search + (view !== "map" ? "#" + view : "");
}
function _isDetailPath(p) {
  return /^\/(poi|festival)\/\d+$/.test(p) || /^\/content\/[a-z0-9_-]+$/.test(p);
}
// fn 안에서 열리는 상세의 출처를 정한다 — "user"(push) · "pop"(history 그대로) · "route"(직접 링크: replace).
// keepScroll=true 면 열 때 목록 스크롤 저장값을 덮지 않는다 (init 복원 — 저장된 값이 이미 들어 있음).
function _withDetailCtx(ctx, fn) {
  const prev = _detailCtx;
  _detailCtx = { origin: "user", keepScroll: false, ...ctx };
  try { return fn(); } finally { _detailCtx = prev; }
}

// .sheet-body 를 top 으로 — 바로 한 번, rAF 두 번 뒤 다시. top>0 이면 1.5초 동안 매 프레임 붙잡아 둔다:
// 새로고침 직후엔 이미지가 늦게 뜨거나 실패해(onerror 로 숨김) 위쪽 높이가 바뀌고, 브라우저 스크롤 앵커링이 위치를 옮긴다.
// 픽셀 값을 붙잡아 두면 레이아웃이 자리 잡았을 때 새로고침 전과 같은 화면이 된다. 사용자가 손대면(_cancelScrollRestore) 바로 놓는다.
// Set the scroller now and after two frames; for top>0 keep re-applying for 1.5s (late/failed images + scroll anchoring
// shift it), released immediately on any user input.
function _restoreScroll(top) {
  const body = _sheetBody();
  if (!body) return;
  const gen = ++_scrollGen;
  _scrollLock = true;
  body.scrollTop = top;
  const holdUntil = performance.now() + (top > 0 ? 1500 : 0);
  let frames = 0;
  const step = () => {
    if (gen !== _scrollGen) return;
    if (Math.abs(body.scrollTop - top) > 1) body.scrollTop = top;
    frames++;
    if (frames < 2 || performance.now() < holdUntil) requestAnimationFrame(step);
    else _scrollLock = false;
  };
  requestAnimationFrame(step);
}
// 사용자 입력(휠·터치·포인터·키) → 진행 중인 스크롤 복원을 놓는다 / user input releases a pending restore
function _cancelScrollRestore() {
  if (!_scrollLock) return;
  _scrollGen++;
  _scrollLock = false;
  const body = _sheetBody();
  if (body && !_detail.open) _scrollByView[_currentView()] = body.scrollTop;
}

// 상세의 history key·URL. 데이터에서 id 로 다시 찾을 수 있는 장소·행사만 /poi · /festival 경로(routeFromPath 가 처리),
// 그 밖(블로그·venue 묶음·미식·별표·해변 등)은 이 세션 메모리 레지스트리 키 obj:n + 현재 URL.
// History key/URL: routable places/events get /poi · /festival; everything else an in-memory obj:n key.
function _detailKeyFor(poi) {
  const id = poi?.id;
  if (Number.isInteger(id) && !poi.isVenueGroup && poi.category !== "blog" && poi.category !== "blog_post") {
    if (["festival", "exhibition", "performance"].includes(poi.category)) {
      if ((window.__data?.allEventPoi || []).some(x => x.id === id)) return { key: `festival:${id}`, url: `/festival/${id}` };
    } else if ((window.__data?.places?.places || []).some(x => x.id === id)) {
      return { key: `poi:${id}`, url: `/poi/${id}` };
    }
  }
  return { key: _memKey(poi), url: null };
}
function _memKey(ref) {
  const store = ref && typeof ref === "object" ? _detailObjKeys : _detailStrKeys;
  let key = store.get(ref);
  if (!key) { key = `obj:${++_detailObjSeq}`; store.set(ref, key); }
  return key;
}

// 상세 열기 — 모든 상세 렌더러(showDetail 의 모든 분기 · showSeasonalDetail · showContentDetail)가 거친다.
// opts: key · url(없으면 현재 URL 유지) · reopen(popstate 로 돌아올 때 다시 그리는 함수) · origin · keepScroll (생략 시 _detailCtx)
// Open a detail: hide the list (not re-rendered), show #detail-view at scrollTop 0, record history, focus the back button.
function openDetail(html, { key = null, url = null, reopen = null, origin, keepScroll } = {}) {
  if (!$detail) return;
  origin = origin || _detailCtx.origin;
  keepScroll = keepScroll ?? _detailCtx.keepScroll;
  const body = _sheetBody();
  const view = _currentView();
  const wasOpen = _detail.open;
  const prevKey = _detail.key;
  if (!wasOpen) {
    if (!keepScroll && body && !_scrollLock) _scrollByView[view] = body.scrollTop;
    const active = document.activeElement;
    const tap = _lastListTap && performance.now() - _lastListTap.t < 1500 ? _lastListTap.el : null;
    _detail.opener = active && active !== $list && $list.contains(active) ? active
      : tap && $list.contains(tap) ? tap : null;
    _detail.view = view;
  }
  _lastListTap = null;
  if (key && reopen) _detailOpeners.set(key, reopen);
  _detail.seq++;   // 진행 중이던 다른 비동기 열기(콘텐츠 fetch)는 무효
  _detail.open = true;
  _detail.key = key;
  _detail.url = url;
  $list.hidden = true;
  $detail.innerHTML = html;
  $detail.hidden = false;
  document.body.classList.add("detail-open");
  _restoreScroll(0);   // 상세는 맨 위부터 (진행 중이던 목록 스크롤 복원도 취소)
  $detail.querySelector(".detail-back")?.addEventListener("click", _onDetailBack);
  // 지도 탭 peek 이면 half 로 올려 상세가 보이게
  const sheet = document.getElementById("sheet");
  if (sheet?.classList.contains("sheet-peek")) sheet.classList.replace("sheet-peek", "sheet-half");

  if (key) {
    const st = history.state;
    if (origin === "user") {
      if (!(wasOpen && prevKey === key)) {   // 같은 상세를 다시 누른 경우엔 엔트리를 늘리지 않는다
        const depth = st?.bt === "detail" && st.pushed ? (st.depth || 1) + 1 : 1;
        history.pushState({ bt: "detail", key, pushed: true, depth }, "", url || location.href);
      }
    } else if (origin === "route") {
      // 직접 링크(/poi/123 등)로 들어옴 — 엔트리를 늘리지 않는다. 이미 push 된 엔트리 위였다면 그 표시는 유지.
      const keep = st?.bt === "detail" && st.pushed;
      history.replaceState({ bt: "detail", key, pushed: !!keep, depth: keep ? st.depth || 1 : 0 }, "", url || location.href);
    }
    // "pop": 이미 그 history 엔트리 위에 있다 — 건드리지 않는다
  }
  $detail.querySelector(".detail-back")?.focus({ preventScroll: true });
  _saveUiState();
}

// 상세 닫기 — 목록은 다시 그리지 않고 보이기만 한다(펼침 유지). 스크롤은 열기 전 값으로, 포커스는 연 카드로.
// Close the detail: unhide the untouched list, restore its scroll (now + after rAF), clear the map pin, refocus the opener.
function closeDetail({ restoreFocus = true } = {}) {
  if (!_detail.open || !$detail) return false;
  _detail.seq++;
  _detail.open = false;
  _detail.key = null;
  _detail.url = null;
  $detail.hidden = true;
  $detail.innerHTML = "";
  $list.hidden = false;
  document.body.classList.remove("detail-open");
  clearSelectedOnMap();   // 목록으로 돌아가면 선택 위치 핀 제거
  const sheet = document.getElementById("sheet");
  if (_currentView() === "map" && sheet?.classList.contains("sheet-full")) sheet.classList.replace("sheet-full", "sheet-half");
  _restoreScroll(_scrollByView[_currentView()] || 0);
  const opener = _detail.opener;
  _detail.opener = null;
  if (restoreFocus && opener?.isConnected && !$list.hidden) {
    try { opener.focus({ preventScroll: true }); } catch { /* 포커스 불가 요소 */ }
  }
  _saveUiState();
  return true;
}

// 목록을 새로 그리기 직전 — 열린 상세를 닫는다. push 된 상세 엔트리 위였다면 주소도 목록으로.
// Called before any list render (today/read/course/map hint): an open detail closes first.
function _closeDetailForListRender() {
  if (!_detail.open) return;
  closeDetail({ restoreFocus: false });
  if (history.state?.bt === "detail") history.replaceState({ bt: "list" }, "", _baseUrl());
}

// 상세 머리의 "목록" 버튼 — 우리가 push 한 엔트리면 history.back()(폰 뒤로가기와 같은 길),
// 직접 링크로 들어온 상세면 닫고 주소를 목록으로 바꾼다.
function _onDetailBack() {
  const st = history.state;
  if (st?.bt === "detail" && st.pushed) {
    if (_backInFlight) return;
    _backInFlight = true;
    setTimeout(() => { _backInFlight = false; }, 1000);
    history.back();
    return;
  }
  closeDetail();
  history.replaceState({ bt: "list" }, "", _baseUrl());
}

// 탭 전환·날짜 변경 같은 동작 전에 상세를 닫는다. push 한 상세면 history 로 그만큼 되돌아간 뒤(popstate) 실행 →
// 죽은 '뒤로' 엔트리를 남기지 않는다. / Run fn after the open detail is closed; pushed details are unwound via history.
function _runAfterDetailClosed(fn) {
  const st = history.state;
  if (_detail.open && st?.bt === "detail" && st.pushed) {
    const first = !_pendingAfterBack;
    _pendingAfterBack = fn;   // 연타면 마지막 동작만
    if (first) {
      clearTimeout(_pendingTimer);
      _pendingTimer = setTimeout(_flushPendingAfterBack, 700);   // popstate 가 오지 않으면(드묾) 그냥 진행
      history.go(-(st.depth || 1));
    }
    return;
  }
  if (_detail.open) {
    closeDetail({ restoreFocus: false });
    if (history.state?.bt === "detail") history.replaceState({ bt: "list" }, "", _baseUrl());
  }
  fn();
}
function _flushPendingAfterBack() {
  clearTimeout(_pendingTimer);
  const fn = _pendingAfterBack;
  _pendingAfterBack = null;
  if (!fn) return;
  if (_detail.open) closeDetail({ restoreFocus: false });
  // 아직 상세 엔트리 위라면(타이머로 진행했거나 depth 가 어긋남) 주소를 목록으로
  if (history.state?.bt === "detail") history.replaceState({ bt: "list" }, "", _baseUrl());
  fn();
}

// key 로 상세를 다시 연다 (이 세션 레지스트리 → 없으면 데이터에서 id 로). 못 열면 false.
// Reopen a detail by key: session registry first, then poi:/festival:/content: lookups.
function _reopenDetail(key, ctx) {
  if (!key) return false;
  const fn = _detailOpeners.get(key);
  if (fn) { _withDetailCtx(ctx, fn); return true; }
  let m = /^poi:(\d+)$/.exec(key);
  if (m) {
    const poi = (window.__data?.places?.places || []).find(x => x.id === Number(m[1]));
    if (!poi) return false;
    _withDetailCtx(ctx, () => showDetail(poi));
    return true;
  }
  m = /^festival:(\d+)$/.exec(key);
  if (m) {
    const id = window.__data?.eventAlias?.get(Number(m[1])) ?? Number(m[1]);
    const ev = (window.__data?.allEventPoi || []).find(x => x.id === id);
    if (!ev) return false;
    _withDetailCtx(ctx, () => showDetail(ev));
    return true;
  }
  m = /^content:([a-z0-9_-]+)$/.exec(key);
  if (m) {
    _withDetailCtx(ctx, () => showContentDetail(m[1]));
    return true;
  }
  return false;
}

// 뒤로/앞으로 — state 가 상세면 key 로 다시 열고(push 없이), 아니면 경로대로(routeFromPath: 상세 경로면 열고 그 밖은 닫기).
function _onPopState(e) {
  _backInFlight = false;
  if (_pendingAfterBack) { _flushPendingAfterBack(); return; }
  const st = e.state;
  if (st?.bt === "detail") {
    if (_reopenDetail(st.key, { origin: "pop" })) return;
    if (routeFromPath({ origin: "pop" })) return;
    closeDetail();   // 다시 열 수 없는 엔트리(새로고침으로 메모리 레지스트리가 비었음) → 목록으로
    history.replaceState({ bt: "list" }, "", _baseUrl());
    return;
  }
  routeFromPath({ origin: "pop" });
  const hashView = (location.hash || "").slice(1);
  if (_VIEWS.includes(hashView) && hashView !== _currentView()) setViewMode(hashView);
}

// 오늘 목록을 그린 직후 — 같은 날짜로 다시 그린 것이면 펼쳤던 '더 보기'를 다시 펼친다(버튼 프로그램 클릭), 날짜가 바뀌었으면 비운다.
// After a today-list render: re-expand remembered "show more" sections for the same date, else forget them.
function _afterTodayListRender() {
  const iso = _localIso(currentTargetDate);
  if (_expandedFor !== iso) {
    _expanded = new Set();
    _expandedFor = iso;
    return;
  }
  for (const k of [..._expanded]) {
    const btn = $list.querySelector(`.more-btn[data-more-key="${k}"]`);
    if (btn && btn.getAttribute("aria-expanded") !== "true") btn.click();
  }
}

// 지금 화면 상태를 sessionStorage 와 localStorage 에 같은 값으로 저장.
// 스크롤 값은 여기서 읽지 않는다 — 렌더 도중(새 목록, 아직 복원 전)에 불리면 0 으로 덮기 때문.
// _scrollByView 는 scroll 리스너·setViewMode·openDetail 이 그때그때 채운다.
function _saveUiState() {
  if (!_uiReady) return;
  const view = _currentView();
  const iso = currentTargetDate ? _localIso(currentTargetDate) : null;
  const state = {
    v: 1, t: Date.now(), view,
    preset: document.querySelector(".date-chip.active[data-preset]")?.dataset.preset || null,
    date: iso,
    scroll: { ..._scrollByView },
    detail: _detail.open && _detail.key ? { key: _detail.key, url: _detail.url } : null,
    expanded: _expandedFor === iso ? [..._expanded] : [],
  };
  const json = JSON.stringify(state);
  try { sessionStorage.setItem(UI_STATE_KEY, json); } catch { /* 저장 불가(사파리 개인정보 보호 등) */ }
  try { localStorage.setItem(UI_STATE_KEY, json); } catch { /* 저장 불가 */ }
}
// 복원할 상태 — sessionStorage 우선, 없으면 30분 이내의 localStorage. 형식이 다르면 null.
function _loadUiState() {
  const parse = (s) => {
    try { const o = JSON.parse(s); return o && o.v === 1 && typeof o === "object" ? o : null; } catch { return null; }
  };
  let st = null;
  try { st = parse(sessionStorage.getItem(UI_STATE_KEY)); } catch { /* 접근 불가 */ }
  if (!st) {
    let ls = null;
    try { ls = parse(localStorage.getItem(UI_STATE_KEY)); } catch { /* 접근 불가 */ }
    if (ls && Date.now() - (Number(ls.t) || 0) < UI_STATE_TTL_MS) st = ls;
  }
  return st;
}
// 첫 화면 날짜 — 저장된 preset 이 있으면 그것. 직접 고른 날짜는 같은 날 저장분이고 지나지 않았을 때만,
// 다른 날로 넘어갔으면 날짜는 버리고 preset 만 (직접 선택이면 기본 preset).
function _initialDate(saved) {
  const today = _localIso(new Date());
  const sameDay = !!saved?.t && _localIso(new Date(saved.t)) === today;
  const p = saved?.preset;
  if (p === "custom" && sameDay && /^\d{4}-\d{2}-\d{2}$/.test(saved.date || "") && saved.date >= today) {
    return { preset: "custom", target: parseDate(saved.date) };
  }
  if (p && p !== "custom" && resolvePreset(p)) return { preset: p, target: resolvePreset(p) };
  const d = defaultPreset();
  return { preset: d, target: resolvePreset(d) || new Date() };
}
// init 마지막 — 상세 복원: ① 새로고침된 상세 엔트리(history.state) ② 직접 링크 경로 ③ 저장된 poi:/festival:/content: key.
// 다시 열 수 없는 상세 엔트리면 주소를 목록으로 바꾼다.
function _restoreDetailAtInit(saved) {
  const st = history.state;
  let opened = false;
  if (st?.bt === "detail") opened = _reopenDetail(st.key, { origin: "pop", keepScroll: true });
  if (!opened) opened = routeFromPath({ origin: "route", keepScroll: true });   // /area 는 지도만 옮기고 false
  const savedKey = saved?.detail?.key || "";
  if (!opened && st?.bt !== "detail" && !_isDetailPath(location.pathname) && /^(poi|festival|content):/.test(savedKey)) {
    // 목록 엔트리 위에 push → 뒤로가기 = 목록 (앱을 닫지 않음)
    history.replaceState({ bt: "list" }, "", location.href);
    opened = _reopenDetail(savedKey, { origin: "user", keepScroll: true });
  }
  if (opened) return;
  if (st?.bt === "detail" || _isDetailPath(location.pathname)) history.replaceState({ bt: "list" }, "", _baseUrl());
  else if (st?.bt !== "list") history.replaceState({ bt: "list" }, "", location.href);
}
// 스크롤·펼침·상세를 기억하는 리스너들 (init 에서 한 번). unload/beforeunload 는 쓰지 않는다(bfcache).
function _bindUiState() {
  const body = _sheetBody();
  let timer = 0;
  body?.addEventListener("scroll", () => {
    if (_scrollLock) return;
    if (!_detail.open) _scrollByView[_currentView()] = body.scrollTop;
    clearTimeout(timer);
    timer = setTimeout(_saveUiState, 300);
  }, { passive: true });
  // 캡처 단계 — '더 보기' 버튼이 자기 클릭 핸들러에서 사라져도 그 전에 기록된다
  $list.addEventListener("click", e => {
    const tap = e.target.closest?.("button, a, [role='button'], [tabindex]");
    if (tap) _lastListTap = { el: tap, t: performance.now() };
    const more = e.target.closest?.(".more-btn[data-more-key]");
    if (!more) return;
    const k = more.dataset.moreKey;
    const opening = more.hasAttribute("aria-expanded") ? more.getAttribute("aria-expanded") !== "true" : true;
    if (opening) _expanded.add(k); else _expanded.delete(k);
    _expandedFor = _localIso(currentTargetDate);
    _saveUiState();
  }, true);
  for (const type of ["wheel", "touchstart", "pointerdown", "keydown"]) {
    document.addEventListener(type, _cancelScrollRestore, { capture: true, passive: true });
  }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") _saveUiState(); });
  window.addEventListener("pagehide", _saveUiState);
  window.addEventListener("popstate", _onPopState);
}

// 정보 출처 이름 — 공식 일정인지 블로그 글인지 알 수 있게. KOPIS 는 이용 조건상 이 문구로 표기해야 한다.
// Where the record came from; the KOPIS wording is required by its terms of use.
const SOURCE_NAMES = {
  kopis: "(재)예술경영지원센터 공연예술통합전산망(www.kopis.or.kr)",
  dabom: "부산문화포털 다봄", dureraum: "영화의전당", dureraum_film: "영화의전당", bexco: "벡스코",
  moca_busan: "부산현대미술관", art_busan: "부산시립미술관", festivalbusan: "부산축제조직위원회",
  busan_festival: "부산광역시 공공데이터", busan_food: "부산광역시 공공데이터", tour_api: "한국관광공사",
  naver_local: "네이버 지역 검색", naver_neighborhood: "네이버 지역 검색",
};
function _sourceName(p) {
  const src = p.source || "";
  if (src.startsWith("naver_blog")) return `${formatBlogSource(src)} (블로그 글 — 일정은 공식 공지로 확인)`;
  if (src.startsWith("vb_")) return "비짓부산(부산관광공사)";
  return SOURCE_NAMES[src.split(":")[0]] || "";
}
// 네이버 블로그 검색으로 붙인 발췌는 가게명이 같은 다른 글이 섞인다 → 글에 가게명이 있을 때만 쓴다.
// 비짓부산 글(vb_*)은 그 장소를 다룬 공식 소개라 그대로.
const _SEARCHED_EXCERPT_SOURCES = new Set(["busan_food", "naver_local", "naver_neighborhood"]);
function _storyText(p) {
  const squash = s => (s || "").replace(/\s/g, "");
  const name = squash((p.title || "").replace(/\([^)]*\)/g, ""));
  const text = squash(p.excerpt);
  // 두 글자 이름("모리"·"해쉬")은 다른 가게 글("모리에래쉬 부산남구점")에도 들어간다 → 구 이름까지 있어야 한다
  const area = (p.gugun || "").replace(/(?<=..)[구군]$/, "");
  const ok = text && (!_SEARCHED_EXCERPT_SOURCES.has(p.source)
    || (name && text.includes(name) && (name.length > 2 || (area && text.includes(area)))));
  // "[뮤지컬] 소향씨어터" 처럼 갈래와 장소만 적힌 설명은 이야기가 아니다 (장소는 따로 보여 준다)
  const desc = p.venue && squash((p.description || "").replace(/^\[[^\]]*\]/, "")) === squash(p.venue) ? "" : p.description;
  return ((ok ? p.excerpt : "") || desc || "").trim();
}
// "KBS홀 [부산] (KBS홀 [부산])" → "KBS홀 [부산]"
function _venueText(p) {
  const m = /^(.*\S)\s*\((.*)\)$/.exec(p.venue || "");
  return m && m[1].trim() === m[2].trim() ? m[1] : p.venue || "";
}
// 행사에만 있는 줄: 장소·시간·요금·관람연령·관람시간·예매
function _eventInfoRows(p) {
  if (!["festival", "exhibition", "performance"].includes(p.category)) return "";
  const isShow = p.category === "performance";
  const age = p.age_text || _ageLabel(p);
  const ageText = !age ? "" : _tooOldForChild(p) ? `${age} — ${CHILD_AGE}세는 볼 수 없어요`
    : p.min_age == null ? "미확인 — 예매 전에 확인하세요" : age;
  const todayIso = _localIso(new Date());
  const opens = p.booking_opens_at >= todayIso
    ? `${p.booking_opens_at}${p.booking_opens_estimated ? " 예상 (예년 기준 — 공식 공지 확인)" : ""}` : "";
  return infoRow(icon("ph-map-pin") + " 장소", _venueText(p))
    + infoRow(icon("ph-clock") + (isShow ? " 공연시간" : " 시간"), p.showtimes || p.hours)
    + infoRow(icon("ph-hourglass") + " 관람시간", p.runtime)
    + infoRow(icon("ph-users-three") + " 관람연령", ageText)
    + infoRow(icon("ph-calendar-check") + " 예매 시작", opens)
    + infoRow(icon("ph-calendar-check") + " 예매 마감", p.booking_deadline >= todayIso ? p.booking_deadline : "");
}

function showDetail(poi) {
  const catDef = CATEGORIES[poi.category] || {};
  const isBlog = poi.category === "blog" || poi.category === "blog_post";
  const isFavorite = !!poi.is_favorite;
  // history key·URL + popstate 로 돌아왔을 때 같은 객체로 다시 그리는 함수 (openDetail 이 push/replace 를 정한다)
  const { key: detailKey, url: detailUrl } = _detailKeyFor(poi);
  const detailOpts = { key: detailKey, url: detailUrl, reopen: () => showDetail(poi) };

  // 블로그는 별도 레이아웃 — 출처·날짜 + 발췌 + 원문 보기 중심으로 명확히
  if (isBlog) {
    openDetail(_detailHeader() + renderBlogDetail(poi), detailOpts);
    return;
  }

  // 전시/공연 venue 그룹 — 그 venue 에서 현재 열리는 행사 목록으로 렌더
  if (poi.isVenueGroup) {
    openDetail(_detailHeader() + renderVenueDetail(poi), detailOpts);
    markSelectedOnMap(poi.lat, poi.lon, poi.title);
    return;
  }

  // 별표는 카테고리 색 유지하면서 골드 kicker 로 "내가 별표한 곳" 표시
  const favKicker = isFavorite
    ? `<div class="favorite-kicker">${icon("ph-star")} 내가 별표한 곳${poi.subtype && poi.subtype !== "tentative_date" ? " · " + escape(poi.subtype) : ""}</div>`
    : "";
  const favNote = isFavorite && poi.note
    ? `<div class="favorite-note">${icon("ph-chat-circle-text")} ${escape(poi.note)}</div>`
    : "";

  const weatherLine = _detailWeatherHTML(poi);
  const _tentative = poi.subtype === "tentative_date";
  const _tentBadge = _tentative
    ? ` <span class="badge badge--warning">예정·잠정</span>`
    : "";
  const dateLine = poi.start
    ? `<div class="card-meta">${icon("ph-calendar-blank")} ${_tentative ? poi.start.slice(0, 7) + " 중 (추정)" : poi.start + (poi.end && poi.end !== poi.start ? " ~ " + poi.end : "")}${_tentBadge}</div>`
    : "";
  const beachLine = poi.latest_water?.comment
    ? `<div class="card-meta">${icon("ph-waves")} ${escape(poi.latest_water.comment)}</div>`
    : "";
  const ratingLine = poi.rating
    ? `<div class="card-meta rating-line">${renderStars(poi.rating)}${poi.views ? ` · 조회 ${poi.views.toLocaleString()}` : ""}${poi.reviews ? ` · 리뷰 ${poi.reviews}` : ""}</div>`
    : "";
  const externalRatingLine = renderExternalRatings(poi);
  const excerpt = _storyText(poi);
  const isEvent = ["festival", "exhibition", "performance"].includes(poi.category);
  // 길찾기 목적지 이름 — 행사는 행사명이 아니라 장소명이라야 카카오맵에서 알아볼 수 있다
  const placeName = (isEvent && _venueText(poi)) || poi.title;

  // 좌표 있으면 길찾기, 없으면(미식 가이드 등 좌표 미수록) 상호+구 키워드 검색으로 폴백 → 'undefined' 좌표 깨진 링크 방지
  const hasCoord = poi.lat != null && poi.lon != null;
  const mapLink = hasCoord
    ? `https://map.kakao.com/link/to/${encodeURIComponent(placeName)},${poi.lat},${poi.lon}`
    : `https://map.kakao.com/link/search/${encodeURIComponent(`${poi.gugun ? poi.gugun + " " : ""}${placeName}`)}`;
  const mapLinkLabel = hasCoord ? "카카오맵 길찾기" : "카카오맵에서 찾기";

  openDetail(_detailHeader() + `
    <div class="card detail-card${isFavorite ? " favorite-detail" : ""}" data-cat="${escape(poi.category || "")}">
      ${favKicker}
      ${imageTag(poi.image)}
      <div class="card-title">${icon(catDef.icon || "ph-map-pin")} ${escape(poi.title)}</div>
      ${favNote}
      <div class="card-meta">${catDef.label || poi.category}${poi.subtype && poi.subtype !== "tentative_date" ? " · " + escape(poi.subtype) : ""}${poi.address ? " · " + escape(poi.address) : ""}</div>
      ${ratingLine}
      ${externalRatingLine}
      ${dateLine}
      ${weatherLine}
      ${beachLine}
      ${poi.menu ? `<div class="card-meta foody-menu">${icon("ph-bowl-food")} 대표메뉴 · ${escape(poi.menu)}</div>` : ""}
      ${poi.gugun && !poi.address?.includes(poi.gugun) ? `<div class="card-meta">${icon("ph-map-pin")} ${escape(poi.gugun)}</div>` : ""}
      ${poi.galmaet_course ? `<div class="card-meta galmaet-badge">${icon("ph-person-simple-hike")} 갈맷길 ${poi.galmaet_course}코스${poi.galmaet_gugan ? ` ${poi.galmaet_gugan}구간` : ""} stop</div>` : ""}
      ${(() => { const fs = _foodieStoryFor(poi); return fs ? `<div class="card-meta foodie-story-link"><a href="${escape(fs.story_url || fs.url || '#')}" target="_blank" rel="noopener">${icon("ph-cooking-pot")} 향토음식 유래: <strong>${escape(fs.title.replace(/\([^)]*\)/g, '').trim())}</strong> 보기 →</a></div>` : ""; })()}
      ${excerpt ? `<div class="card-excerpt">${escape(excerpt.slice(0, 280))}</div>` : ""}
      ${renderTags(poi.tags)}
      ${_eventInfoRows(poi)}
      ${isEvent ? "" : infoRow(icon("ph-clock") + " 영업", poi.hours)}
      ${infoRow(icon("ph-prohibit") + " 휴무", poi.holiday)}
      ${infoRow(icon("ph-currency-krw") + " 요금", poi.fee || poi.price)}
      ${infoRow(icon("ph-bus") + " 교통", poi.transport)}
      ${infoRow(icon("ph-lightbulb") + " 팁", poi.tip)}
      ${infoRow(icon("ph-phone") + " 전화", poi.phone)}
      ${infoRow(icon("ph-info") + " 출처", _sourceName(poi))}
      <div class="btn-row">
        <a class="btn btn--kakao" href="${mapLink}" target="_blank" rel="noopener">${icon("ph-map-pin")} ${mapLinkLabel}</a>
        ${poi.story_url ? `<a class="btn btn--secondary" href="${escape(poi.story_url)}" target="_blank" rel="noopener">${icon("ph-book-open")} 비짓부산</a>` : ""}
        ${poi.url && poi.url !== poi.story_url ? `<a class="btn btn--ghost" href="${escape(poi.url)}" target="_blank" rel="noopener">${icon("ph-globe")} ${_bookingRequired(poi) && !poi.booking_url ? "공식 안내·예매" : "홈페이지"}</a>` : ""}
        ${/^https?:/.test(poi.booking_url || "") ? `<a class="btn btn--danger" href="${escape(poi.booking_url)}" target="_blank" rel="noopener">${icon("ph-ticket")} 예매하기 →</a>` : ""}
      </div>
    </div>
  `, detailOpts);   // 시트 peek → half 는 openDetail 이 올린다

  // Phase 2: 클릭 시 우리 지도에 선택 위치 핀 표시 + 시트 가림 방지 offset pan
  markSelectedOnMap(poi.lat, poi.lon, poi.title);
}

// ───────── 전시/공연 venue 그룹 상세 — 현재 열리는 행사 목록 ─────────
function renderVenueDetail(poi) {
  const target = currentTargetDate || new Date();
  const active = [], upcoming = [], past = [];
  for (const e of poi.events || []) {
    const k = classifyFestival(e, target);
    if (k === "active") active.push(e);
    else if (k === "upcoming") upcoming.push(e);
    else past.push(e);
  }
  active.sort((a, b) => (a.end || a.start || "").localeCompare(b.end || b.start || ""));
  upcoming.sort((a, b) => (a.start || "").localeCompare(b.start || ""));
  const catDef = CATEGORIES[poi.category] || {};
  const catLabel = poi.category === "exhibition" ? "전시" : "공연";
  const venueEventRow = (e, kind) => {
    const start = (e.start || "").slice(5);
    const end = (e.end || "").slice(5);
    const dateRange = start && end && end !== start ? `${start}~${end}` : (start || "");
    let dBadge = "";
    if (kind === "active") {
      const endD = parseDate(e.end) || parseDate(e.start);
      if (endD) {
        dBadge = _localIso(endD) === _localIso(new Date()) ? "오늘 종료" : `${endD.getMonth() + 1}/${endD.getDate()}까지`;
      } else dBadge = "진행중";
    } else if (kind === "upcoming") {
      const startD = parseDate(e.start);
      dBadge = _localIso(startD) === _localIso(new Date()) ? "오늘 시작" : `${_mdw(startD)} 시작`;
    }
    return `<div class="venue-event">
      <div class="venue-event-title">${escape(e.title || "")}</div>
      <div class="venue-event-meta">
        ${dBadge ? `<span class="venue-event-d${kind === "active" ? " is-active" : ""}">${escape(dBadge)}</span>` : ""}
        <span>${escape(dateRange)}</span>
        ${[e.showtimes, _ageLabel(e), e.price].filter(Boolean).map(x => `<span>${escape(String(x).slice(0, 60))}</span>`).join("")}
        ${e.url ? `<a href="${escape(e.url)}" target="_blank" rel="noopener">원문 →</a>` : ""}
      </div>
    </div>`;
  };
  const section = (title, items, kind) => items.length ? `
    <div class="venue-section">
      <div class="venue-section-title">${title}</div>
      ${items.map(e => venueEventRow(e, kind)).join("")}
    </div>` : "";
  const mapLink = `https://map.kakao.com/link/to/${encodeURIComponent(poi.title)},${poi.lat},${poi.lon}`;
  return `
    <div class="card detail-card venue-detail" data-cat="${escape(poi.category || "")}">
      <div class="card-title">${icon(catDef.icon || "ph-map-pin")} ${escape(poi.title)}</div>
      <div class="card-meta">${escape(catLabel)} 공간 · 진행 ${active.length} · 예정 ${upcoming.length}${past.length ? " · 지난 " + past.length : ""}</div>
      ${poi.address ? `<div class="card-meta">${icon("ph-map-pin")} ${escape(poi.address)}</div>` : ""}
      ${section(`${icon("ph-record")} 지금 진행중 ${active.length}건`, active, "active")}
      ${section(`${icon("ph-calendar-blank")} 예정 ${upcoming.length}건`, upcoming, "upcoming")}
      ${[...active, ...upcoming].some(e => e.source === "kopis") ? `<div class="card-meta">공연 정보 출처: ${escape(SOURCE_NAMES.kopis)}</div>` : ""}
      ${!active.length && !upcoming.length ? `<div class="card-meta venue-empty">현재/예정 행사 없음 ${past.length ? `(지난 행사 ${past.length}건)` : ""}</div>` : ""}
      <div class="btn-row">
        <a class="btn btn--kakao" href="${mapLink}" target="_blank" rel="noopener">${icon("ph-map-pin")} 카카오맵 길찾기</a>
      </div>
    </div>
  `;
}

// ───────── 블로그 상세 (출처·날짜 + 발췌 + 원문 링크 중심) ─────────
function renderBlogDetail(poi) {
  const sourceLabel = formatBlogSource(poi.source);
  const dateText = poi.start || poi.end || "";
  const excerpt = poi.excerpt || poi.description || "";
  const tags = renderTags(poi.tags);
  const fullUrl = poi.url || poi.story_url;

  const metaLine = [
    sourceLabel ? `<span>${icon("ph-notebook")} ${escape(sourceLabel)}</span>` : "",
    dateText ? `<span>${icon("ph-calendar-blank")} ${escape(dateText)}</span>` : "",
    poi.venue && !isBoilerplateVenue(poi.venue) ? `<span>${icon("ph-map-pin")} ${escape(poi.venue)}</span>` : "",
  ].filter(Boolean).join(" · ");

  return `
    <div class="card detail-card blog-detail" data-cat="blog">
      <div class="blog-kicker">블로그 포스트</div>
      <div class="card-title">${escape(poi.title || "(제목 없음)")}</div>
      ${metaLine ? `<div class="card-meta blog-meta">${metaLine}</div>` : ""}
      ${imageTag(poi.image)}
      ${excerpt ? `<div class="card-excerpt blog-excerpt">${escape(excerpt.slice(0, 600))}${excerpt.length > 600 ? "…" : ""}</div>` : ""}
      ${tags}
      <div class="blog-note">※ 발췌문은 네이버 블로그 원문에서 일부만 가져온 것입니다.</div>
      ${fullUrl ? `
        <div class="btn-row">
          <a class="btn btn--naver" href="${escape(fullUrl)}" target="_blank" rel="noopener">
            ${icon("ph-arrow-square-out")} 네이버 블로그 원문 보기 →
          </a>
        </div>` : ""}
    </div>
  `;
}

function formatBlogSource(source) {
  if (!source) return "";
  const map = {
    "naver_blog:cooolbusan": "네이버 블로그 · 부산광역시",
    "naver_blog:bscf2009":   "네이버 블로그 · 부산문화재단",
    "naver_blog:hudpr":      "네이버 블로그 · 해운대구청",
    "naver_blog:moca_busan": "네이버 블로그 · 부산현대미술관",
    "naver_blog:bsbukgusns": "네이버 블로그 · 북구청",
    "naver_blog:bsjunggu":   "네이버 블로그 · 중구청",
    "naver_blog:yeonjegu":   "네이버 블로그 · 연제구청",
    "naver_blog:bsdonggublog": "네이버 블로그 · 동구청",
  };
  return map[source] || (source.startsWith("naver_") ? "네이버 공식 콘텐츠" : source);
}

function isBoilerplateVenue(v) {
  const bp = new Set(["Busan City", "Busan Culture Fdn", "hudpr", "부산시", "부산광역시", "부산관광공사"]);
  return bp.has(v);
}

// ───────── Phase 2: 카테고리 가시성 토글 (cluster + 개별 marker 동시 제어) ─────────
// 켤 때는 마커를 클러스터러에 다시 맡긴다(clear → addMarkers) — 전엔 marker.setMap(map) 을 하나씩 불러
// 클러스터를 건너뛴 핀이 수백 개 떴다(맛집 켜면 +561). 행사 3종은 지금 날짜 필터를 따른다.
// 끌 때는 클러스터러를 비우고 개별 marker 도 명시적으로 내린다 — MarkerClusterer 가 minLevel 밖/직후에 놓치는 경우 즉시 숨김.
// Showing hands the markers back to the clusterer (date-filtered for event categories) instead of
// marker.setMap(map) one by one, which bypassed clustering. Hiding clears the clusterer and still hides each marker.
function toggleCategoryVisibility(cat, visible) {
  const clusterer = clusterers[cat];
  if (clusterer) {
    clusterer.clear();
    clusterer.setMap(visible ? map : null);
    if (visible) clusterer.addMarkers(_markersToShow(cat));
  }
  if (!visible) {
    for (const { marker } of allMarkers[cat] || []) marker.setMap(null);
  }
}
// 카테고리 필터 칩이 켜져 있는가 (칩이 없는 카테고리는 켜진 것으로) / is the category's filter chip on?
function _categoryOn(cat) {
  const chip = document.querySelector(`.filter-chip[data-cat="${cat}"]`);
  return !chip || (chip.getAttribute("aria-pressed") === "true" && !chip.disabled);
}
// 지도에 올릴 마커 — 행사 3종은 날짜 필터(지난 행사 제외, 예정·날짜 미상은 반투명), 나머지 카테고리는 전부.
// Markers to put on the map: event categories follow the date filter (past dropped, upcoming/unknown dimmed).
function _markersToShow(cat, target = currentTargetDate) {
  const items = allMarkers[cat] || [];
  if (!["festival", "exhibition", "performance"].includes(cat)) return items.map(m => m.marker);
  const show = [];
  for (const { marker, poi } of items) {
    const kind = classifyPoi(poi, target);
    if (kind === "active")        { show.push(marker); marker.setOpacity(1.0); }
    else if (kind === "upcoming") { show.push(marker); marker.setOpacity(0.55); }
    else if (kind === "unknown")  { show.push(marker); marker.setOpacity(0.55); }
  }
  return show;
}

// ───────── Phase 2: 클릭 피드백 펄스 ─────────
function pulseMarker(latlng) {
  const circle = new kakao.maps.Circle({
    center: latlng,
    radius: 120,
    strokeWeight: 3,
    strokeColor: "#60a5fa",
    strokeOpacity: 0.9,
    fillColor: "#60a5fa",
    fillOpacity: 0.25,
  });
  circle.setMap(map);
  setTimeout(() => circle.setMap(null), 650);
}

// ───────── 선택 위치 핀 — 카드 클릭 시 우리 지도에 "여기" 라벨 핀 지속 표시 ─────────
let _selOverlay = null;
function markSelectedOnMap(lat, lon, title) {
  if (lat == null || lon == null || typeof kakao === "undefined" || !map) return;
  if (_selOverlay) _selOverlay.setMap(null);
  const el = document.createElement("div");
  el.className = "sel-pin";
  el.innerHTML = `<div class="sel-pin-label">${escape(title || "여기")}</div><div class="sel-pin-dot"></div>`;
  _selOverlay = new kakao.maps.CustomOverlay({
    position: new kakao.maps.LatLng(lat, lon),
    content: el,
    yAnchor: 1,
    zIndex: 200,
  });
  _selOverlay.setMap(map);
  pulseMarker(new kakao.maps.LatLng(lat, lon));   // 진입 시 시선 유도 펄스
  panToWithSheetOffset(lat, lon, el);
}
function clearSelectedOnMap() {
  if (_selOverlay) { _selOverlay.setMap(null); _selOverlay = null; }
}

// ───────── Phase 2: 시트 가림 방지 offset pan ─────────
// 지도에서 실제로 보이는 세로 구간(뷰포트 px) — 위는 상단바 아래, 아래는 (모바일 지도 탭) 시트가 멈출 윗변.
// 시트 위치는 상태 클래스(peek/half/full)의 최종값으로 계산한다(전환 애니메이션 중간값이 아니라). 데스크톱은 시트가 지도 밖(오른쪽 패널).
// 모바일 다른 탭(지도가 가려짐)은 null → 예전 방식 보정.
// Visible map band: below the top bar, above where the sheet will settle (final state, not mid-transition). Desktop: no sheet.
function _mapVisibleBand() {
  const vh = window.innerHeight;
  const topbar = document.getElementById("topbar");
  const top = topbar && topbar.offsetHeight > 0 ? topbar.getBoundingClientRect().bottom : 0;
  if (_isDesktop()) return { top, bottom: vh };
  const sheet = document.getElementById("sheet");
  if (!sheet || document.body.dataset.view !== "map") return null;
  const h = sheet.offsetHeight;
  const peekH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sheet-peek-h")) || 120;
  const shift = sheet.classList.contains("sheet-full") ? 0 : sheet.classList.contains("sheet-half") ? h / 2 : h - peekH;
  return { top, bottom: sheet.offsetTop + shift };
}

// 선택 핀(라벨+점, 좌표 위로 그려짐)이 지도의 보이는 구간 한가운데 오도록 이동 (V9).
// 데스크톱은 시트 보정 없음(패널이 지도 옆) → 상단바 아래 영역의 가운데. 모바일 지도 탭은 시트가 멈출 윗변 기준.
// Pan so the selected pin (drawn above its coordinate) sits in the middle of the visible map band.
function panToWithSheetOffset(lat, lon, pinEl) {
  try {
    const proj = map.getProjection();
    const pt = proj.pointFromCoords(new kakao.maps.LatLng(lat, lon));
    const mapH = document.getElementById("map")?.clientHeight || window.innerHeight;
    const band = _mapVisibleBand();
    let offsetY;
    if (band && band.bottom - band.top >= 120) {
      const pinH = pinEl?.offsetHeight || 44;
      const wantY = (band.top + band.bottom) / 2 + pinH / 2;   // 좌표(핀 아래 끝)가 올 화면 y / screen y of the pin's anchor
      offsetY = Math.round(mapH / 2 - wantY);
    } else {
      offsetY = Math.max(120, Math.floor(window.innerHeight * 0.2));   // 모바일 다른 탭: 예전 보정 / legacy offset
    }
    const newPt = new kakao.maps.Point(pt.x, pt.y + offsetY);
    const newCoord = proj.coordsFromPoint(newPt);
    map.panTo(newCoord);
  } catch (e) {
    map.panTo(new kakao.maps.LatLng(lat, lon));
  }
}

// ───────── init ─────────
async function init() {
  observeLayoutVars();   // --topbar-h · --sheet-peek-h 먼저 기록 (시트 위치가 이 값을 쓴다)
  observeChipRowFade();  // 날짜 칩 줄이 화면보다 넓으면 잘린 끝을 흐리게 (V2)
  $status.textContent = "지도 로딩 중…";
  await loadKakaoSDK();

  const mapEl = document.getElementById("map");
  const center = new kakao.maps.LatLng(cfg.BUSAN_CENTER.lat, cfg.BUSAN_CENTER.lon);
  map = new kakao.maps.Map(mapEl, { center, level: cfg.DEFAULT_LEVEL });
  // Phase 3: 부산 전체가 딱 보이는 수준에서 더 축소 방지 (동아시아까지 넓어지는 것 차단)
  map.setMaxLevel(9);
  // 모바일 핀치 줌 / 더블탭 줌 / 마우스 휠 확대·축소 보장
  map.setZoomable(true);

  // 부산 bbox 외부로 panning 차단 (center_changed 시 강제 clamp)
  const BUSAN_PAN_BOUNDS = { swLat: 34.85, swLng: 128.65, neLat: 35.55, neLng: 129.45 };
  let _clamping = false;
  kakao.maps.event.addListener(map, "center_changed", () => {
    if (_clamping) return;
    const c = map.getCenter();
    let lat = c.getLat(), lng = c.getLng(), needClamp = false;
    if (lat < BUSAN_PAN_BOUNDS.swLat) { lat = BUSAN_PAN_BOUNDS.swLat; needClamp = true; }
    else if (lat > BUSAN_PAN_BOUNDS.neLat) { lat = BUSAN_PAN_BOUNDS.neLat; needClamp = true; }
    if (lng < BUSAN_PAN_BOUNDS.swLng) { lng = BUSAN_PAN_BOUNDS.swLng; needClamp = true; }
    else if (lng > BUSAN_PAN_BOUNDS.neLng) { lng = BUSAN_PAN_BOUNDS.neLng; needClamp = true; }
    if (needClamp) {
      _clamping = true;
      map.setCenter(new kakao.maps.LatLng(lat, lng));
      _clamping = false;
    }
  });

  window.__map = map;

  $status.textContent = "데이터 로딩 중…";
  const [manifest, places, weatherShort, beaches, courses, seasonal, favorites, guides, content, nearby, mishik, weatherDaily] = await Promise.all([
    fetchJson("./data/manifest.json"),
    fetchJson("./data/places.json"),
    fetchJson("./data/weather-short.json"),
    fetchJson("./data/beaches.json"),
    fetchJson("./data/courses.json").catch(() => ({ courses: [] })),
    fetchJson("./data/seasonal.json").catch(() => ({ months: {} })),
    fetchJson("./data/my-favorites.json").catch(() => ({ favorites: [] })),  // 구글 별표 import (파일 없으면 빈 배열)
    fetchJson("./data/guides.json").catch(() => ({ guides: [] })),  // visitbusan 매거진 가이드 (지도 마커 X, 읽을거리 카드)
    fetchJson("./data/content/index.json").catch(() => ({ count: 0, items: [] })),  // Step 2 — 자체 발행 콘텐츠
    fetchJson("./data/nearby-festivals.json").catch(() => ({ festivals: [] })),  // 부산 근교(경남·경주) 축제 — 별도 파이프라인
    fetchJson("./data/mishik-guide.json").catch(() => ({ restaurants: [] })),  // 부산 미식 가이드 — 정적 큐레이션 JSON (없으면 섹션 숨김)
    fetchJson("./data/weather-daily.json").catch(() => null),  // 하루 단위 예보 (없으면 날씨 칸을 비운다)
  ]);
  coursesData = courses;
  window.__seasonal = seasonal;
  window.__favorites = favorites;
  window.__guides = guides?.guides || [];
  window.__content = content?.items || [];  // Step 2 — 발행 콘텐츠 메타 list
  window.__nearby = nearby?.festivals || [];  // 부산 근교(경남·경주) 축제
  window.__mishik = mishik?.restaurants || [];  // 부산 미식 가이드 (2026 부산의 맛·미쉐린 2026)

  // 현재 월 ± 인접 월 축제 이벤트 로드 (manifest.events_by_month 기반)
  const monthsByCount = Object.entries(manifest.counts?.events_by_month || {})
    .filter(([k, n]) => n > 0 && /^\d{4}-\d{2}$/.test(k))
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([k]) => k);
  // 오늘 기준 과거 1개월 ~ 미래 6개월 범위의 월만 로드
  const today = new Date();
  const horizonMonths = new Set();
  for (let offset = -1; offset <= 6; offset++) {
    const d = new Date(today.getFullYear(), today.getMonth() + offset, 1);
    horizonMonths.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }
  const loadableMonths = monthsByCount.filter(m => horizonMonths.has(m));
  // 월별 파일은 '시작월' 기준이라 2개월+ 전에 시작해 아직 열리는 행사(부산비엔날레 등)가 위 범위에서 빠진다.
  // export 가 따로 내보내는 작은 진행 중 파일(events-ongoing.json, 수십 KB)을 함께 받아 id 로 중복 제거.
  // manifest 에 키가 없으면(다음 매일 export 전) 요청 자체를 건너뛴다.
  // Why: shards are keyed by start month, so long-running events that started 2+ months ago were never loaded.
  const hasOngoing = (manifest.counts?.events_ongoing || 0) > 0;
  const [ongoingFile, ...eventFiles] = await Promise.all([
    hasOngoing ? fetchJson("./data/events-ongoing.json").catch(() => ({ events: [] })) : { events: [] },
    ...loadableMonths.map(m => fetchJson(`./data/events-${m}.json`).catch(() => ({ events: [] }))),
  ]);
  const shardEvents = eventFiles.flatMap(f => f.events || []);
  const shardIds = new Set(shardEvents.map(e => e.id));
  const allEvents = shardEvents.concat(
    (ongoingFile.events || []).filter(e => e.id == null || !shardIds.has(e.id))
  );
  // festival 은 이벤트 단위 마커, exhibition/performance 는 venue 로 aggregate
  // → 한 venue(F1963, 영화의전당 등) 에 여러 전시가 있을 때 마커 1개로 묶고
  //   클릭 시 현재 열리는 전시/공연 목록을 보여주기 위함
  // dup_of 가 있으면 출처만 다른 같은 행사(sources/_event_groups.py) → 지도·목록에는 대표만
  const shownEvents = allEvents.filter(e => !e.dup_of);
  const festivalOnly = shownEvents.filter(e =>
    e.category === "festival" && e.lat && e.lon
  );
  const exhibPerfRaw = shownEvents.filter(e =>
    ["exhibition", "performance"].includes(e.category) && e.lat && e.lon
  );
  const venueGroupsMap = new Map();
  for (const e of exhibPerfRaw) {
    const latKey = e.lat.toFixed(4), lonKey = e.lon.toFixed(4);
    const key = `${e.category}|${latKey}_${lonKey}|${e.venue || ""}`;
    let g = venueGroupsMap.get(key);
    if (!g) {
      g = {
        id: `venue:${key}`,
        isVenueGroup: true,
        category: e.category,
        title: e.venue || e.title || "장소 미정",
        venue: e.venue,
        address: e.address,
        lat: e.lat,
        lon: e.lon,
        events: [],
      };
      venueGroupsMap.set(key, g);
    }
    g.events.push(e);
  }
  const venueGroups = [...venueGroupsMap.values()];
  const allFestivalEvents = [...festivalOnly, ...venueGroups];
  // 네이버 블로그 — category=blog_post/exhibition/performance 인 것만 (festival 은 위에 포함됨)
  const allBlogMarkers = allEvents
    .filter(e =>
      (e.source || "").startsWith("naver_blog") &&
      e.category !== "festival" &&
      e.lat && e.lon
    )
    .map(e => ({ ...e, category: "blog" }));
  // 읽을거리 탭 — 소스 신뢰도 반영된 blog_priority 기반 정렬 + 동일 제목군 디덕스
  const rawBlog = allEvents.filter(e =>
    (e.source && e.source.startsWith("naver_blog"))
  );
  // dedup: 제목 prefix 18자 normalize(공백/기호 제거) 같으면 blog_priority 최대 1건만
  const titleKey = (t) => (t || "")
    .replace(/[\[\]\(\)\{\}<>…·!?,.\-_~`'"'"#|:;/\\]/g, "")
    .replace(/\s+/g, "")
    .toLowerCase()
    .slice(0, 18);
  const bestByKey = new Map();
  for (const p of rawBlog) {
    const k = titleKey(p.title);
    if (!k) { bestByKey.set(Symbol(), p); continue; }
    const cur = bestByKey.get(k);
    const curBp = cur?.blog_priority ?? -99;
    const newBp = p.blog_priority ?? -99;
    if (!cur || newBp > curBp) bestByKey.set(k, p);
  }
  // 정렬: 하이브리드 점수 = blog_priority * 10 + recency_bonus(최근 14일 내).
  // 의미·중요도가 1차 키, 최신성은 같은 bp 안에서만 영향.
  // bp = -2 (의도적 차단 신호) 는 노이즈로 hide.
  const _todayMs = Date.now();
  const blogScore = (e) => {
    const bp = e.blog_priority ?? e.priority ?? 0;
    const startMs = Date.parse(e.start || "");
    const daysOld = isNaN(startMs) ? 999 : Math.max(0, (_todayMs - startMs) / 86400000);
    const recency = Math.max(0, 14 - daysOld);  // 14일 cap
    return bp * 10 + recency;
  };
  const allBlogPosts = [...bestByKey.values()]
    .filter(e => (e.blog_priority ?? 0) >= 0)  // bp = -2 등 negative 컷
    .sort((a, b) => blogScore(b) - blogScore(a));
  window.__blogPosts = allBlogPosts;

  // Phase 3: 좌표 없는 행사도 시트에 노출하기 위해 카테고리 기반 전체 수집
  const allEventPoi = shownEvents.filter(e =>
    ["festival", "exhibition", "performance"].includes(e.category)
  );
  // 묶여서 숨은 행사의 옛 주소(/festival/<id>)·저장된 상세는 대표 행사로 / old links to hidden duplicates
  const eventAlias = new Map(allEvents.filter(e => e.dup_of).map(e => [e.id, e.dup_of]));

  weatherIndex = buildWeatherIndex(weatherShort);
  dailyWeather = buildDailyWeather(weatherDaily);
  const favArr = favorites?.favorites || [];

  // Phase D — AI 요약 fetch (Gemini 2.5 Flash 매일 갱신, 미존재 시 무시)
  window.__aiSummary = await fetchJson("./data/ai-summary.json").catch(() => null);

  window.__data = { manifest, places, weatherShort, beaches, courses, favorites: favArr, festivalEvents: allFestivalEvents, blogMarkers: allBlogMarkers, allEventPoi, eventAlias };

  renderMarkers(places, beaches, allFestivalEvents, allBlogMarkers, favArr);

  const totalPoi = (places.places?.length || 0) + (beaches.beaches?.length || 0);
  $status.textContent = `${totalPoi}개 POI · 날씨 격자 ${weatherShort.cells || 0}개`;
  renderFreshness(manifest);

  // (첫 목록 렌더는 아래 "보던 상태 복원" 의 setViewMode 한 번뿐 — 기본값으로 먼저 그렸다 바꾸는 깜빡임 없음)

  // Phase E — 카테고리 필터 collapse 토글 (default 닫힘, 헤더 슬림화)
  const filterToggle = document.getElementById("filter-toggle");
  const filterRow = document.getElementById("filter-row");
  if (filterToggle && filterRow) {
    filterToggle.addEventListener("click", () => {
      const opening = filterRow.hidden;
      filterRow.hidden = !opening;
      filterToggle.setAttribute("aria-expanded", String(opening));
      setCaret(filterToggle.querySelector(".ft-caret"), opening);
    });
  }

  // 카테고리 필터 칩 — aria-pressed 가 켜짐/꺼짐 상태. Phase 2: toggleCategoryVisibility 로 즉시 반응 보장
  // Filter chips: aria-pressed holds on/off; click toggles marker visibility immediately.
  document.querySelectorAll(".filter-chip[data-cat]").forEach(btn => {
    btn.addEventListener("click", () => {
      if (btn.disabled) return;
      const on = btn.getAttribute("aria-pressed") !== "true";
      btn.setAttribute("aria-pressed", String(on));
      toggleCategoryVisibility(btn.dataset.cat, on);
    });
    // 초기: 꺼진 카테고리는 명시적으로 숨김 (cluster + 개별 marker 동시 제어)
    if (btn.getAttribute("aria-pressed") !== "true") {
      toggleCategoryVisibility(btn.dataset.cat, false);
    }
  });

  // 빈 카테고리 비활성화 (data=0 필터는 헛클릭 방지 위해 disabled + '준비 중' 툴팁)
  lockEmptyFilters();

  // 날짜 칩 토글 (날짜 preset → 축제 필터 + 날씨 배지). 목록 줄 .chip 과 섞이지 않게 .date-chip 만 잡는다 (B8)
  // 상세가 열려 있으면 먼저 닫고(push 한 상세면 history 로 되돌아간 뒤) 날짜를 바꾼다.
  document.querySelectorAll(".date-chip[data-preset]").forEach(btn => {
    btn.addEventListener("click", () => {
      if (btn.dataset.preset === "custom") {
        openCustomDatePicker(btn);
        return;
      }
      const target = resolvePreset(btn.dataset.preset);
      if (!target) return;
      _runAfterDetailClosed(() => {
        setActiveDateChip(btn);
        applyDateFilter(target);
        refreshWeatherBadges(target);
      });
    });
  });

  // (시트 핸들 탭 = peek → half → full 순환은 enableSheetDrag 가 드래그와 함께 처리)

  // FAB
  document.getElementById("fab-locate").addEventListener("click", () => {
    if (!navigator.geolocation) return alert("위치 서비스 미지원");
    navigator.geolocation.getCurrentPosition(
      pos => map.panTo(new kakao.maps.LatLng(pos.coords.latitude, pos.coords.longitude)),
      err => alert(`위치 오류: ${err.message}`),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  });

  // 지도 줌/이동 시 날씨 배지 재계산 (throttle)
  let zoomTimer = null;
  kakao.maps.event.addListener(map, "zoom_changed", () => {
    clearTimeout(zoomTimer);
    zoomTimer = setTimeout(() => refreshWeatherBadges(currentTargetDate), 200);
  });

  // ── 보던 상태 복원 ① 날짜 — 저장된 preset(같은 날이면 직접 고른 날짜까지), 없으면 요일 기본값(목~일 = 이번 주말) ──
  // Restore step 1 (date): saved preset/date, else the weekday default. Markers + badges only; the list renders once below.
  const savedUi = _loadUiState();
  const { preset: initPreset, target: initTarget } = _initialDate(savedUi);
  const initChip = document.querySelector(`.date-chip[data-preset="${initPreset}"]`);
  setActiveDateChip(initChip);
  if (initPreset === "custom" && initChip) {
    initChip.innerHTML = `${icon("ph-calendar-blank")} ${escape(_localIso(initTarget).slice(5))}`;
  }
  applyDateFilter(initTarget, { render: false });
  refreshWeatherBadges(initTarget);

  // Bottom sheet 드래그 (지도 탭·모바일: 손가락을 따라오고 속도·거리로 peek/half/full 스냅) + --sheet-visible
  enableSheetDrag();
  observeSheetVisible();

  // 탭 전환 (오늘 ↔ 지도 ↔ 코스 ↔ 읽을거리) — 하단 탭바 .bottom-nav 의 .tab[data-view].
  // 활성 표시(.active · aria-selected · tabindex)는 setViewMode → syncTabs 가 맞춘다.
  // 탭 전환은 replaceState(엔트리 안 늘림). 상세가 열려 있으면 먼저 닫는다(push 한 상세면 history 로 되돌아간 뒤).
  document.querySelectorAll(".tab[data-view]").forEach(btn => {
    btn.addEventListener("click", () => {
      const view = btn.dataset.view;
      _runAfterDetailClosed(() => {
        setViewMode(view);
        history.replaceState({ bt: "list" }, "", _baseUrl(view));
      });
    });
  });
  // 탭 키보드 이동 (WAI-ARIA tabs 패턴: ←/→/Home/End 로 옮기면서 바로 전환)
  // Keyboard support for the tablist (arrow keys / Home / End move focus and activate).
  const tabList = document.querySelector('.bottom-nav[role="tablist"]');
  if (tabList) {
    tabList.addEventListener("keydown", e => {
      const tabs = [...tabList.querySelectorAll(".tab[data-view]")];
      const i = tabs.indexOf(document.activeElement);
      if (i < 0) return;
      const next = e.key === "ArrowRight" ? (i + 1) % tabs.length
        : e.key === "ArrowLeft" ? (i - 1 + tabs.length) % tabs.length
        : e.key === "Home" ? 0
        : e.key === "End" ? tabs.length - 1
        : -1;
      if (next < 0) return;
      e.preventDefault();
      tabs[next].focus();
      tabs[next].click();
    });
  }

  // ── 보던 상태 복원 ② 뷰(URL 해시 우선 → 저장된 뷰 → 'today') ③ 렌더 ④ 펼침 ⑤ 스크롤(rAF 2회) ⑥ 상세 ──
  // Restore steps 2–6: view (hash wins) → render → expanded "more" → scroll (2× rAF) → detail.
  const hashView = (location.hash || "").replace("#", "");
  const initView = _VIEWS.includes(hashView) ? hashView : _VIEWS.includes(savedUi?.view) ? savedUi.view : "today";
  if (savedUi) {
    for (const v of _VIEWS) {
      const n = Number(savedUi.scroll?.[v]);
      if (Number.isFinite(n) && n >= 0) _scrollByView[v] = n;
    }
    _expanded = new Set((Array.isArray(savedUi.expanded) ? savedUi.expanded : []).filter(k => /^[\w-]+$/.test(k)));
    _expandedFor = typeof savedUi.date === "string" ? savedUi.date : null;
  }
  setViewMode(initView);              // 목록 렌더 + (같은 날짜면) 펼침 + 그 뷰의 스크롤
  _restoreDetailAtInit(savedUi);      // 상세: 새로고침된 상세 엔트리 → 직접 링크 경로 → 저장된 key
  _bindUiState();                     // 스크롤·펼침 기록, visibilitychange·pagehide 저장, popstate
  _uiReady = true;
  _saveUiState();
}

// 상단바 높이 · 지도 탭 peek 높이를 :root CSS 변수로 기록 (ResizeObserver 로 계속 갱신).
//   --topbar-h     = #topbar 의 실제 높이(border-box, px) — 시트가 상단바 밑에서 시작하도록 (B2)
//   --sheet-peek-h = 시트 윗변 ~ .sheet-header 아랫변 거리(px) = 핸들 영역 + 머리글. peek 에서 머리글 전부 보이게 (B3)
// Writes --topbar-h and --sheet-peek-h on :root and keeps them current via ResizeObserver.
function observeLayoutVars() {
  const root = document.documentElement;
  const topbar = document.getElementById("topbar");
  const sheet = document.getElementById("sheet");
  const handle = sheet?.querySelector(".sheet-handle");
  const header = sheet?.querySelector(".sheet-header");
  const write = () => {
    if (topbar && topbar.offsetHeight > 0) {
      root.style.setProperty("--topbar-h", `${Math.ceil(topbar.getBoundingClientRect().height)}px`);
    }
    // 머리글이 숨은 뷰(display:none)에서는 0 이 나오므로 이전 값을 유지한다
    if (sheet && header && header.offsetHeight > 0) {
      const peek = header.getBoundingClientRect().bottom - sheet.getBoundingClientRect().top;
      if (peek > 0) root.style.setProperty("--sheet-peek-h", `${Math.ceil(peek)}px`);
    }
  };
  write();
  if (typeof ResizeObserver === "function") {
    const ro = new ResizeObserver(write);
    for (const el of [topbar, handle, header]) if (el) ro.observe(el);
  }
}

// 날짜 칩 줄(가로 스크롤)에서 첫/마지막 칩이 실제로 잘릴 때만 그쪽 끝을 흐리게 → "옆으로 더 있음" 신호 (V2).
// 줄의 여백(padding)만 넘치는 경우는 칩이 다 보이므로 흐리지 않는다. 칩 글자('날짜 선택' → '12-20')가 바뀌어도 다시 잰다.
// Toggle .fade-start / .fade-end on the date-chip row only when the first/last chip is actually clipped.
function observeChipRowFade() {
  const row = document.querySelector("#topbar .chip-row");
  if (!row) return;
  let raf = 0;
  const update = () => {
    raf = 0;
    const chips = row.querySelectorAll(".date-chip");
    if (!chips.length) return;
    const box = row.getBoundingClientRect();
    row.classList.toggle("fade-start", chips[0].getBoundingClientRect().left < box.left - 1);
    row.classList.toggle("fade-end", chips[chips.length - 1].getBoundingClientRect().right > box.right + 1);
  };
  const schedule = () => { if (!raf) raf = requestAnimationFrame(update); };
  row.addEventListener("scroll", schedule, { passive: true });
  if (typeof ResizeObserver === "function") {
    const ro = new ResizeObserver(schedule);
    ro.observe(row);
    row.querySelectorAll(".date-chip").forEach(c => ro.observe(c));
  }
  update();
}

// 하단 탭바 활성 표시 동기화 — .active(기존 CSS 훅) + aria-selected + 로빙 tabindex
// Sync tab state: .active, aria-selected, roving tabindex.
function syncTabs(view) {
  document.querySelectorAll(".tab[data-view]").forEach(b => {
    const on = b.dataset.view === view;
    b.classList.toggle("active", on);
    b.setAttribute("aria-selected", String(on));
    b.tabIndex = on ? 0 : -1;
  });
}

// 날짜 칩 하나만 켜기 — .active + aria-pressed. btn 이 null 이면 전부 끈다.
// Exactly one date chip pressed (.active + aria-pressed).
function setActiveDateChip(btn) {
  document.querySelectorAll(".date-chip[data-preset]").forEach(b => {
    const on = b === btn;
    b.classList.toggle("active", on);
    b.setAttribute("aria-pressed", String(on));
  });
}

function setViewMode(mode) {
  if (!_VIEWS.includes(mode)) mode = "today";
  // 떠나는 뷰의 스크롤 기억 (열린 상세는 먼저 닫는다 — 닫히며 목록 스크롤이 돌아온 뒤 읽는다)
  // Remember the leaving view's scroll; an open detail closes first so the list scroll is what gets read.
  const prevView = document.body.dataset.view;
  _closeDetailForListRender();
  const sheetBody = _sheetBody();
  if (prevView && sheetBody && !_scrollLock) _scrollByView[prevView] = sheetBody.scrollTop;
  // body.dataset.view 가 "today/map/course/read" — CSS 가 #map hidden 등 자동 처리
  document.body.dataset.view = mode;
  syncTabs(mode);
  document.body.classList.toggle("view-read", mode === "read" || mode === "course");
  document.body.classList.toggle("view-blog", mode === "read");
  document.body.classList.toggle("view-course", mode === "course");
  document.body.classList.toggle("view-today", mode === "today");
  const sheet = document.getElementById("sheet");
  if (mode === "today") {
    // 핵심 정보 풀 — sheet 가 화면 전체 차지하도록 full 스냅
    ["sheet-peek", "sheet-half"].forEach(c => sheet.classList.remove(c));
    sheet.classList.add("sheet-full");
    renderTodayHighlights(currentTargetDate);
    clearCourseOverlay();
  } else if (mode === "read") {
    ["sheet-peek", "sheet-half"].forEach(c => sheet.classList.remove(c));
    sheet.classList.add("sheet-full");
    renderBlogFeed();
  } else if (mode === "course") {
    ["sheet-peek", "sheet-half"].forEach(c => sheet.classList.remove(c));
    sheet.classList.add("sheet-full");
    renderCourseList();
  } else {
    // map 뷰 — 마커 보기 위주, sheet 는 peek 으로 (상태 클래스는 하나만)
    ["sheet-full", "sheet-half"].forEach(c => sheet.classList.remove(c));
    sheet.classList.add("sheet-peek");
    // 마커 상호작용 위해 카드는 비워둠 (마커 클릭 시 detail 노출)
    $list.innerHTML = `<div class="map-hint card"><div class="card-meta">${icon("ph-cursor-click")} 지도 마커를 눌러 상세를 확인하세요.</div></div>`;
    clearCourseOverlay();
    // Kakao Map relayout — 숨겼다가 보이면 paint 갱신
    if (window.kakao?.maps?.Map && map) setTimeout(() => map.relayout(), 50);
  }
  // 같은 날짜로 다시 그린 오늘 목록이면 펼쳤던 '더 보기' 복원, 그리고 이 뷰에서 보던 스크롤 위치로
  if (mode === "today") _afterTodayListRender();
  _restoreScroll(mode === "map" ? 0 : (_scrollByView[mode] || 0));
  _saveUiState();
}

// ───────── Course 모드 ─────────
// 3 종 코스 통합: 🥾 갈맷길 (9코스, POI 그룹) / 🚶 도보 (매거진 51) / 🚗 종합 (vb_courses 48)
let _courseFilter = "all"; // all | galmaet | walking | vb

function _galmaetCoursesGrouped() {
  const places = window.__data?.places?.places || [];
  const stops = places.filter(p => p.galmaet_course);
  const grouped = {};
  for (const s of stops) {
    const c = s.galmaet_course;
    if (!grouped[c]) grouped[c] = [];
    grouped[c].push(s);
  }
  // 9개 코스 카드 생성
  return Object.keys(grouped).sort((a, b) => a - b).map(c => ({
    type: "galmaet",
    course_no: Number(c),
    title: `갈맷길 ${c}코스`,
    subtitle: `${grouped[c].length}개 stops 산책 코스`,
    duration: "도보",
    stops: grouped[c],
  }));
}

function _walkingTourCourses() {
  // 가이드 배열은 init 이 window.__guides 에 둔다(window.__data 엔 guides 가 없다 → 예전엔 늘 0건, V7). 읽을거리 탭과 같은 출처.
  // Guides live in window.__guides (set in init; __data has no guides key) — same source as the read tab.
  const guides = window.__guides || [];
  return guides.filter(g => g.subtype === "도보코스").map(g => ({
    type: "walking",
    title: g.title,
    subtitle: g.transport ? "대중교통 안내 포함" : null,   // 렌더 때 ph-bus 아이콘을 붙인다
    image: g.image,
    // 읽을거리 탭과 같은 description 우선 — excerpt 는 원문 HTML(<p class=…>)이 섞여 있어(도보 66건 중 28건) 글자로 보인다. 남은 태그도 벗긴다.
    // Prefer description (what the read tab shows); excerpt carries raw HTML in 28/66 walking guides. Strip any tags left.
    excerpt: (g.description || g.excerpt || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim(),
    transport: g.transport,
    tip: g.tip,
    story_url: g.story_url || g.url,
  }));
}

function _renderCourseFilter() {
  const galmaetCount = _galmaetCoursesGrouped().length;
  const walkingCount = _walkingTourCourses().length;
  const vbCount = (coursesData?.courses || []).length;
  const filters = [
    { key: "all", label: `전체 ${galmaetCount + walkingCount + vbCount}`, n: galmaetCount + walkingCount + vbCount },
    { key: "walking", icon: "ph-person-simple-walk", label: `도보 ${walkingCount}`, n: walkingCount },
    { key: "vb", icon: "ph-car", label: `종합 ${vbCount}`, n: vbCount },
    { key: "galmaet", icon: "ph-person-simple-hike", label: `갈맷길 ${galmaetCount}`, n: galmaetCount },
  ];
  // 0건 칩은 지도 필터 칩처럼 .is-empty + disabled (헛클릭 방지) / empty chips: .is-empty + disabled, like the map filter chips
  return `<div class="course-filter-row">${filters.map(f => {
    const empty = f.key !== "all" && f.n === 0;
    return `<button type="button" class="course-filter-chip${_courseFilter === f.key ? " active" : ""}${empty ? " is-empty" : ""}" data-filter="${f.key}" aria-pressed="${_courseFilter === f.key}"${empty ? " disabled" : ""}>${f.icon ? icon(f.icon) : ""}${escape(f.label)}</button>`;
  }).join("")}</div>`;
}

function renderCourseList() {
  _closeDetailForListRender();   // 목록을 새로 그리면 열린 상세는 닫는다
  const galmaetCourses = _galmaetCoursesGrouped();
  const walkingCourses = _walkingTourCourses();
  const vbCourses = (coursesData?.courses || []);

  if (!galmaetCourses.length && !walkingCourses.length && !vbCourses.length) {
    $list.innerHTML = `<div class="card"><div class="card-meta">코스 데이터가 아직 준비되지 않았습니다.</div></div>`;
    return;
  }

  // 갈맷길 카드 HTML
  const galmaetCardsHTML = galmaetCourses.map(g => {
    const titles = g.stops.slice(0, 3).map(s => s.title).join(" · ");
    return `<div class="card course-card galmaet-course" data-galmaet="${g.course_no}">
      <div class="course-body">
        <div class="card-title">
          <span class="course-badge galmaet-badge">${icon("ph-person-simple-hike")} ${g.course_no}코스</span>
          ${escape(g.title)}
        </div>
        <div class="card-meta">${g.stops.length}개 stops · 도보 산책</div>
        <div class="card-excerpt">${escape(titles)}${g.stops.length > 3 ? ` 외 ${g.stops.length - 3}곳` : ""}</div>
      </div>
    </div>`;
  }).join("");

  // 도보 매거진 카드 HTML
  const walkingCardsHTML = walkingCourses.map(w => {
    const thumb = w.image
      ? `<img class="course-thumb" src="${escape(busanImgUrl(w.image))}" loading="lazy" decoding="async" onerror="this.style.display='none'" alt="">`
      : "";
    const storyBtn = w.story_url
      ? `<a class="course-link" href="${escape(w.story_url)}" target="_blank" rel="noopener">${icon("ph-book-open-text")} 비짓부산에서 보기 →</a>`
      : "";
    return `<div class="card course-card walking-course${w.image ? " with-thumb" : ""}">
      ${thumb}
      <div class="course-body">
        <div class="card-title">
          <span class="course-badge walking-badge">${icon("ph-person-simple-walk")} 도보</span>
          ${escape(w.title || "")}
        </div>
        ${w.subtitle ? `<div class="card-meta">${icon("ph-bus")} ${escape(w.subtitle)}</div>` : ""}
        ${w.tip ? `<div class="card-meta">${icon("ph-wheelchair")} ${escape(w.tip.slice(0, 50))}</div>` : ""}
        ${w.excerpt ? `<div class="card-excerpt">${escape(w.excerpt.slice(0, 160))}</div>` : ""}
        ${storyBtn}
      </div>
    </div>`;
  }).join("");

  // 종합 코스 (기존)
  const vbCardsHTML = vbCourses.slice(0, 50).map(c => {
    const poisCount = (c.pois || []).length;
    const active = c.uc_seq === activeCourseId ? "active" : "";
    const hasThumb = !!c.image;
    const thumb = hasThumb
      ? `<img class="course-thumb" src="${escape(busanImgUrl(c.image))}" loading="lazy" decoding="async" onerror="this.style.display='none'" alt="">`
      : "";
    const storyBtn = c.story_url
      ? `<a class="course-link" href="${escape(c.story_url)}" target="_blank" rel="noopener">${icon("ph-book-open-text")} 비짓부산에서 보기 →</a>`
      : "";
    return `<div class="card course-card ${active}${hasThumb ? " with-thumb" : ""}" data-uc="${c.uc_seq}">
      ${thumb}
      <div class="course-body">
        <div class="card-title">
          <span class="course-badge">${icon("ph-car")} ${c.duration ? escape(c.duration) : "종합"}</span>
          ${escape(c.title || "")}
        </div>
        <div class="card-meta">${poisCount}개 POI${c.views ? ` · 조회 ${c.views.toLocaleString()}` : ""}${c.rating ? ` · ★${c.rating}` : ""}</div>
        ${c.excerpt ? `<div class="card-excerpt">${escape(c.excerpt.slice(0, 160))}</div>` : ""}
        ${(c.tags || []).length ? `<div class="tag-chips">${c.tags.slice(0, 5).map(t => `<span class="tag-chip">#${escape(t)}</span>`).join("")}</div>` : ""}
        ${storyBtn}
      </div>
    </div>`;
  }).join("");

  // filter 적용 — 순서: 도보 → 종합 → 갈맷길
  let bodyHTML = "";
  const f = _courseFilter;
  if (f === "all" || f === "walking") {
    if (walkingCardsHTML) bodyHTML += `<div class="course-section-header">${icon("ph-person-simple-walk")}<span>도보 코스 (테마 큐레이션)</span></div>${walkingCardsHTML}`;
  }
  if (f === "all" || f === "vb") {
    if (vbCardsHTML) bodyHTML += `<div class="course-section-header">${icon("ph-car")}<span>종합 코스 (1박2일·하루)</span></div>${vbCardsHTML}`;
  }
  if (f === "all" || f === "galmaet") {
    if (galmaetCardsHTML) bodyHTML += `<div class="course-section-header">${icon("ph-person-simple-hike")}<span>갈맷길 (영구 도보 인프라)</span></div>${galmaetCardsHTML}`;
  }

  $list.innerHTML = _renderCourseFilter() + bodyHTML;

  // 이벤트 바인딩
  $list.querySelectorAll(".course-filter-chip").forEach(btn => {
    btn.addEventListener("click", () => {
      _courseFilter = btn.dataset.filter;
      renderCourseList();
    });
  });
  $list.querySelectorAll(".course-link").forEach(a => {
    a.addEventListener("click", e => e.stopPropagation());
  });
  $list.querySelectorAll(".course-card[data-uc]").forEach(el => {
    el.addEventListener("click", () => {
      const uc = Number(el.dataset.uc);
      activateCourse(uc);
    });
  });
  $list.querySelectorAll(".galmaet-course").forEach(el => {
    el.addEventListener("click", () => {
      const courseNo = Number(el.dataset.galmaet);
      activateGalmaetCourse(courseNo);
    });
  });
}

function activateGalmaetCourse(courseNo) {
  // 갈맷길 N코스의 stops 만 지도에 highlight + 폴리라인
  clearCourseOverlay();
  const stops = (window.__data?.places?.places || []).filter(p => p.galmaet_course === courseNo);
  if (!stops.length) return;
  const path = stops.filter(s => s.lat && s.lon).map(s => new kakao.maps.LatLng(s.lat, s.lon));
  if (path.length < 2) return;
  const polyline = new kakao.maps.Polyline({
    path,
    strokeWeight: 4,
    strokeColor: "#16a34a",
    strokeOpacity: 0.85,
    strokeStyle: "solid",
    map,
  });
  courseOverlay.polyline = polyline;
  // 지도 영역을 코스 stops 에 맞춤
  const bounds = new kakao.maps.LatLngBounds();
  path.forEach(p => bounds.extend(p));
  map.setBounds(bounds);
}

function clearCourseOverlay() {
  if (courseOverlay.polyline) {
    courseOverlay.polyline.setMap(null);
    courseOverlay.polyline = null;
  }
  for (const h of courseOverlay.highlights) {
    h.setMap(null);
  }
  courseOverlay.highlights = [];
  activeCourseId = null;
}

function activateCourse(uc_seq) {
  clearCourseOverlay();
  const course = (coursesData?.courses || []).find(c => c.uc_seq === uc_seq);
  if (!course) return;
  activeCourseId = uc_seq;

  // POI 이름 기반으로 places 에서 매칭 시도 (loose: 앞 6글자 일치)
  const allPlaces = [...(window.__data.places.places || [])];
  const path = [];
  for (const p of course.pois || []) {
    const name = (p.name || "").trim();
    if (!name) continue;
    const key = name.slice(0, 6);
    const match = allPlaces.find(pl => pl.title && pl.title.includes(key));
    if (match && match.lat && match.lon) {
      path.push(new kakao.maps.LatLng(match.lat, match.lon));
      // Highlight circle
      const circle = new kakao.maps.Circle({
        center: new kakao.maps.LatLng(match.lat, match.lon),
        radius: 80,
        strokeWeight: 3,
        strokeColor: "#fbbf24",
        strokeOpacity: 0.9,
        fillColor: "#fbbf24",
        fillOpacity: 0.25,
      });
      circle.setMap(map);
      courseOverlay.highlights.push(circle);
    }
  }
  if (path.length >= 2) {
    courseOverlay.polyline = new kakao.maps.Polyline({
      path,
      strokeWeight: 4,
      strokeColor: "#fbbf24",
      strokeOpacity: 0.8,
      strokeStyle: "solid",
    });
    courseOverlay.polyline.setMap(map);
    // 지도 bounds 조정
    const bounds = new kakao.maps.LatLngBounds();
    path.forEach(p => bounds.extend(p));
    map.setBounds(bounds);
  } else if (path.length === 1) {
    map.panTo(path[0]);
  }
  renderCourseList(); // 선택 상태 반영 재렌더
}

// 매거진 chip filter — 전체 / 도보코스 / 향토음식 / 일반
let _blogFilter = "all";

// Step 2 Wave 2 — 자체 발행 콘텐츠 카드 (read 탭 상단)
function _contentCard(c) {
  const aiBadge = c.ai_assisted
    ? `<span class="ai-badge" title="${escape(c.ai_disclosure || 'AI 보조 작성')}">${icon("ph-robot")} AI 보조</span>`
    : "";
  const date = (c.published_at || "").slice(0, 10);
  const tags = (c.tags || []).slice(0, 3)
    .map(t => `<span class="blog-card-tag">${escape(t)}</span>`).join("");
  return `<a class="card content-card" href="/content/${escape(c.slug)}" data-content-slug="${escape(c.slug)}">
    <div class="card-meta">${icon("ph-pen-nib")} 발행 · ${escape(date)} ${aiBadge}</div>
    <div class="card-title">${escape(c.title)}</div>
    ${c.excerpt ? `<div class="card-excerpt">${escape(c.excerpt)}</div>` : ""}
    ${tags ? `<div class="blog-card-tags">${tags}</div>` : ""}
  </a>`;
}

function renderBlogFeed() {
  _closeDetailForListRender();   // 목록을 새로 그리면 열린 상세는 닫는다
  const blogs = window.__blogPosts || [];
  const guides = window.__guides || [];
  const contentItems = window.__content || [];
  // 가이드는 view_count(rating·views) 우선, 블로그는 blog_priority 정렬됨. 합쳐서 가이드 먼저 + 블로그.
  const guideItems = guides.map(g => ({ ...g, _kind: "guide" }));
  const blogItems = blogs.map(b => ({ ...b, _kind: "blog" }));
  const posts = [...guideItems, ...blogItems];
  if (!posts.length) {
    $list.innerHTML = `<div class="card"><div class="card-meta">읽을거리 데이터 없음</div></div>`;
    return;
  }

  // chip filter 적용
  const filtered = posts.filter(p => {
    if (_blogFilter === "all") return true;
    if (_blogFilter === "walking") return p._kind === "guide" && p.subtype === "도보코스";
    if (_blogFilter === "foodie") return p._kind === "guide" && p.subtype === "향토음식";
    if (_blogFilter === "general") return p._kind === "guide" && p.subtype !== "도보코스" && p.subtype !== "향토음식";
    return true;
  });

  // chip header
  const counts = {
    all: posts.length,
    walking: posts.filter(p => p._kind === "guide" && p.subtype === "도보코스").length,
    foodie: posts.filter(p => p._kind === "guide" && p.subtype === "향토음식").length,
    general: posts.filter(p => p._kind === "guide" && p.subtype !== "도보코스" && p.subtype !== "향토음식").length,
  };
  const chipsHTML = `<div class="blog-filter-row">${[
    { k: "all", l: `전체 ${counts.all}` },
    { k: "walking", i: "ph-person-simple-walk", l: `도보 ${counts.walking}` },
    { k: "foodie", i: "ph-cooking-pot", l: `향토음식 ${counts.foodie}` },
    { k: "general", i: "ph-book-open", l: `매거진 ${counts.general}` },
  ].map(c => `<button type="button" class="blog-filter-chip${_blogFilter === c.k ? " active" : ""}" data-filter="${c.k}" aria-pressed="${_blogFilter === c.k}">${c.i ? icon(c.i) : ""}${escape(c.l)}</button>`).join("")}</div>`;

  // 자체 발행 콘텐츠 섹션 — chip filter 무관하게 항상 상단 (있을 때만)
  const contentSectionHTML = contentItems.length
    ? `<div class="content-section">
        <div class="section-title">${icon("ph-pen-nib")}<span>주말부산 발행</span></div>
        ${contentItems.slice(0, 8).map(_contentCard).join("")}
      </div>`
    : "";

  // P3 — 중요도 정렬(priority → 이미지 → 날짜). Top 3 은 hero_tags 칩으로 규모 강조
  const cardsHTML = filtered.slice(0, 120).map((p, i) => {
    const isGuide = p._kind === "guide";
    const src = isGuide ? "비짓부산 매거진" : (p.source || "").replace("naver_blog:", "");
    const date = (p.start || "").slice(0, 10);
    const labelIcon = isGuide && p.subtype === "도보코스" ? "ph-person-simple-walk"
                    : isGuide && p.subtype === "향토음식" ? "ph-cooking-pot"
                    : "";
    const label = isGuide && p.subtype === "도보코스" ? "도보 코스 · 비짓부산"
                : isGuide && p.subtype === "향토음식" ? "향토음식 · 부산푸디투어"
                : isGuide ? "GUIDE · 비짓부산 매거진"
                : p.category === "festival" ? "FESTIVAL · 축제"
                : p.subtype === "performance" ? "PERFORMANCE · 공연"
                : p.subtype === "exhibition" ? "EXHIBITION · 전시"
                : "JOURNAL · 에디토리얼";
    const leadLen = i === 0 ? 240 : 140;
    const lead = p.description
      ? escape(p.description.slice(0, leadLen)) + (p.description.length > leadLen ? "…" : "")
      : "";
    const featured = i === 0 ? " blog-card-featured" : "";
    const tags = (p.hero_tags || []).slice(0, 2);
    const tagHTML = (i < 3 && tags.length)
      ? `<div class="blog-card-tags">${tags.map(t => `<span class="blog-card-tag">${escape(t)}</span>`).join("")}</div>`
      : "";
    const url = p.url || p.story_url;
    const linkLabel = isGuide ? `${icon("ph-book-open")} 비짓부산 →` : "원문 →";
    // url 없고 description 길면 클릭 시 inline expand
    const fullText = p.description || "";
    const expandable = !url && fullText.length > leadLen;
    const imgHTML = p.image
      ? `<img class="blog-card-image" src="${escape(busanImgUrl(p.image))}" loading="lazy" decoding="async" onerror="this.style.display='none'" alt="">`
      : "";
    return `<article class="blog-card${featured}${isGuide ? " blog-card-guide" : ""}${expandable ? " blog-card-expandable" : ""}${p.image ? " blog-card-with-image" : ""}" data-idx="${i}">
      ${imgHTML}
      <div class="blog-card-body">
        <div class="blog-card-category">${labelIcon ? icon(labelIcon) + " " : ""}${escape(label)}</div>
        ${tagHTML}
        <h3 class="blog-card-title">${escape(p.title)}</h3>
        ${lead ? `<p class="blog-card-lead">${lead}</p>` : ""}
        ${expandable ? `<div class="blog-card-fulltext" hidden>${escape(fullText)}</div>` : ""}
        <div class="blog-card-meta">
          <span>${escape(src)}${date ? " · " + escape(date) : ""}</span>
          ${url ? `<a class="blog-card-readmore" href="${escape(url)}" target="_blank" rel="noopener">${linkLabel}</a>` : (expandable ? `<button class="blog-card-readmore blog-card-expand-btn" type="button" aria-expanded="false">${icon("ph-caret-down")} 전체 보기</button>` : "")}
        </div>
      </div>
    </article>`;
  }).join("");

  $list.innerHTML = chipsHTML + contentSectionHTML + cardsHTML;
  $list.querySelectorAll(".blog-filter-chip").forEach(btn => {
    btn.addEventListener("click", () => {
      _blogFilter = btn.dataset.filter;
      renderBlogFeed();
    });
  });
  // url 없는 매거진 카드 inline expand (향토음식 등)
  $list.querySelectorAll(".blog-card-expandable").forEach(card => {
    const toggle = (e) => {
      e.stopPropagation();
      const full = card.querySelector(".blog-card-fulltext");
      const lead = card.querySelector(".blog-card-lead");
      const btn = card.querySelector(".blog-card-expand-btn");
      if (!full) return;
      const expanded = !full.hidden;
      full.hidden = expanded;
      if (lead) lead.style.display = expanded ? "" : "none";
      if (btn) {
        btn.innerHTML = expanded ? `${icon("ph-caret-down")} 전체 보기` : `${icon("ph-caret-up")} 접기`;
        btn.setAttribute("aria-expanded", String(!expanded));
      }
    };
    card.addEventListener("click", toggle);
  });
}

// P3 — 월간 내러티브 Hero (Faroe 스타일): 이번 달 부산 이야기 1건 큐레이션
// 시정 공고·모집 글은 나들이 이야기가 아니다 ("… 설계공모", "의견수렴", "서포터즈 모집") / civic notices are not stories
const _NOTICE_POST_RE = /의견\s*수렴|설계\s*공모|공모|모집|채용|입찰|공고|설문|간담회|보고회|위원회|업무협약|점검|통제/;
function renderNarrativeHero() {
  const posts = (window.__blogPosts || []).filter(p => !_NOTICE_POST_RE.test(p.title || ""));
  if (!posts.length) return "";
  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  // 이번 달 게시글 우선 → 없으면 가장 최근
  const pick = posts.find(p => (p.start || "").startsWith(ym)) || posts[0];
  if (!pick) return "";
  const lead = pick.description
    ? escape(pick.description.slice(0, 150)) + (pick.description.length > 150 ? "…" : "")
    : "";
  const monthLabel = `${now.getFullYear()}년 ${now.getMonth() + 1}월 · STORY OF THE MONTH`;
  return `<article class="narrative-hero" role="button" tabindex="0">
    <div class="narrative-hero-label">${escape(monthLabel)}</div>
    <h2 class="narrative-hero-title">${escape(pick.title)}</h2>
    ${lead ? `<p class="narrative-hero-lead">${lead}</p>` : ""}
    <span class="narrative-hero-cta">${icon("ph-book-open")} 이번 달의 부산 이야기 · 읽을거리에서 전체 보기 →</span>
  </article>`;
}

// ───────── 사전 예약 휴리스틱 ─────────
// 백엔드 (sources/_booking_extractor.py) 가 booking_required 채움 → 우선 사용.
// 백엔드 미적용 row 위한 fallback 키워드 (확장 동기화).
const _BOOKING_KEYWORDS = /예매|티켓팅|티켓 ?오픈|사전 ?예약|사전 ?신청|신청기간|접수기간|선착|예약 필수|예약필수|선예매|티켓 예매|예매하기|예매처/;
function _bookingRequired(p) {
  if (p.booking_required === 1 || p.booking_required === true) return true;
  // 0 = 예약이 필요 없다고 확인된 행사(무료 야외 축제 등) → 본문 낱말로 뒤집지 않는다. null 만 낱말로 짐작.
  if (p.booking_required === 0 || p.booking_required === false) return false;
  const blob = `${p.title || ""} ${p.description || ""} ${p.url || ""}`;
  return _BOOKING_KEYWORDS.test(blob);
}

// ───────── 향토음식 매거진 매핑 (Phase 6) ─────────
// food/cafe POI → 푸디투어 향토음식 매거진 lookup. title (가게명) 또는 menu (음식명) 매칭.
function _foodieStoryFor(poi) {
  if (poi.category !== "food" && poi.category !== "cafe") return null;
  const guides = window.__guides || [];
  const foodie = guides.filter(g => g.subtype === "향토음식");
  if (!foodie.length) return null;
  const stripParen = (s) => (s || "").replace(/\([^)]*\)/g, "").trim();
  const poiName = stripParen(poi.title).toLowerCase();
  // 1) 가게명 정확 매칭
  const exact = foodie.find(g => stripParen(g.title).toLowerCase() === poiName);
  if (exact) return exact;
  // 2) 음식명 매칭 (menu 필드에 향토음식 title 포함)
  if (poi.menu) {
    const menuLower = poi.menu.toLowerCase();
    for (const g of foodie) {
      const t = stripParen(g.title).toLowerCase();
      if (t.length >= 2 && menuLower.includes(t)) return g;
    }
  }
  return null;
}

// 카테고리 우선순위: 축제 > 전시 > 공연 (사용자 결정 2026-04-26)
const _BOOKING_CATEGORY_ORDER = { festival: 1, exhibition: 2, performance: 3 };
// icon = Phosphor 클래스, short = 아이콘만 보일 때 화면낭독기가 읽을 카테고리 이름
// icon is a Phosphor class; short is the spoken name when only the icon is shown.
function _bookingCategoryGroup(p) {
  if (p.category === "festival") return { key: "festival", label: "축제 사전 신청", icon: "ph-confetti", short: "축제" };
  if (p.category === "exhibition") return { key: "exhibition", label: "전시 도슨트·예약", icon: "ph-palette", short: "전시" };
  if (p.category === "performance" || p.subtype === "performance") return { key: "performance", label: "공연 예매", icon: "ph-mask-happy", short: "공연" };
  return { key: "other", label: "기타 사전 예약", icon: "ph-calendar-check", short: "기타" };
}

const _DOW = ["일", "월", "화", "수", "목", "금", "토"];
// Date → "12/27(일)"
function _mdw(d) {
  return `${d.getMonth() + 1}/${d.getDate()}(${_DOW[d.getDay()]})`;
}
// 로컬 날짜 → "YYYY-MM-DD" (toISOString 은 UTC 라 KST 자정 전후로 하루 밀림)
// Local date → "YYYY-MM-DD" (toISOString is UTC and shifts the day around KST midnight)
function _localIso(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// booking 임박 행사 추출 (D-N 이내, deadline 또는 start 기준)
// D-day 는 선택한 날짜(target)가 아니라 실제 오늘(now) 기준 — 예매 마감은 현실의 행동이라
// 목·금에 주말(토)을 보며 계획할 때 금요일 마감 건이 D-(-1) 로 사라지면 안 된다.
// D-day counts from the real today, not the selected target: booking is a real-world action,
// and the owner plans on Thu/Fri while the target defaults to Saturday.
function _bookingPool(combined, maxDays, now = new Date()) {
  const t = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const out = [];
  for (let i = 0; i < combined.length; i++) {
    const p = combined[i];
    if (!_bookingRequired(p)) continue;
    // deadline 우선, 없으면 start_date
    const refDate = parseDate(p.booking_deadline) || parseDate(p.start);
    if (!refDate) continue;
    const daysTo = Math.round((refDate - t) / 86400000);
    if (daysTo < 0 || daysTo > maxDays) continue;
    out.push({ poi: p, idx: i, daysTo, refKind: p.booking_deadline ? "마감" : "시작" });
  }
  // 정렬: 카테고리 우선순위 (축제>전시>공연) → daysTo 오름차순
  out.sort((a, b) => {
    const ca = _BOOKING_CATEGORY_ORDER[a.poi.category] || 9;
    const cb = _BOOKING_CATEGORY_ORDER[b.poi.category] || 9;
    if (ca !== cb) return ca - cb;
    return a.daysTo - b.daysTo;
  });
  return out;
}

// 출처만 다른 같은 행사인지 (예: bexco "국제게임전시회 지스타 2026" / visitbusan "G-STAR 2026").
// 보수적으로 판단: 시작·종료일이 모두 같고, ① 정규화 제목이 서로를 포함하거나
// ② 카테고리가 같고 출처가 다르며 장소명이 서로를 포함할 때만 같은 행사로 본다.
// 같은 출처끼리는 장소만으로 묶지 않는다 — 미술관·구청 블로그는 같은 날 시작하는 다른 행사를 여러 건 올린다.
// Same event collected from different sources? Conservative: same start AND end, and either the title
// cores contain each other, or same category + different source + venue names contain each other.
function _venueKey(v) {
  return (v || "").replace(/\((재|사|주)\)/g, "").replace(/[^0-9A-Za-z가-힣]/g, "").toLowerCase();
}
function _sameEventLikely(a, b) {
  if (a === b) return true;
  if (!a.start || a.start !== b.start || (a.end || a.start) !== (b.end || b.start)) return false;
  const ca = _eventTitleCore(a.title), cb = _eventTitleCore(b.title);
  if (ca.length >= 4 && cb.length >= 4 && (ca.includes(cb) || cb.includes(ca))) return true;
  if (a.category !== b.category || !a.source || !b.source || a.source === b.source) return false;
  const va = _venueKey(a.venue), vb = _venueKey(b.venue);
  return va.length >= 3 && vb.length >= 3 && (va.includes(vb) || vb.includes(va));
}
// 같은 행사로 보이는 항목은 앞의 것 하나만 남긴다 (순서 유지). / Keep the first of each same-event group.
function _uniqueEvents(pois) {
  const kept = [];
  for (const p of pois) if (!kept.some(k => _sameEventLikely(k, p))) kept.push(p);
  return kept;
}

// 🚨 긴급 박스 전용 순서·중복 정리 (D-30 섹션은 _bookingPool 의 카테고리순 결과를 그대로 쓴다).
// ① 실제 마감일이 있는 건("마감")을 먼저 daysTo 오름차순, ② 마감일 없이 시작일 기준인 건("시작")은 그 뒤.
//    같은 날이면 카테고리 순(축제>전시>공연). 마감일 없는 축제가 "오늘 시작"으로 5칸을 채워
//    진짜 마감 건을 "+N건 더" 뒤로 밀어내지 않게 한다.
// ② "🆕 오늘 발매"로 이미 보이는 행사의 "시작" 줄은 뺀다. ③ 출처만 다른 같은 행사는 앞의 것 하나만 남긴다.
// Urgent box only: real deadlines first (daysTo ASC), then start-date items; drop "시작" rows already shown
// as "opens today", and collapse cross-source duplicates of the same event.
function _urgentBookingList(urgentPool, opensToday = []) {
  const sorted = [...urgentPool].sort((a, b) => {
    const ka = a.refKind === "마감" ? 0 : 1, kb = b.refKind === "마감" ? 0 : 1;
    if (ka !== kb) return ka - kb;
    if (a.daysTo !== b.daysTo) return a.daysTo - b.daysTo;
    return (_BOOKING_CATEGORY_ORDER[a.poi.category] || 9) - (_BOOKING_CATEGORY_ORDER[b.poi.category] || 9);
  });
  const kept = [];
  for (const r of sorted) {
    if (r.refKind === "시작" && opensToday.some(o => _sameEventLikely(o, r.poi))) continue;
    if (kept.some(k => _sameEventLikely(k.poi, r.poi))) continue;
    kept.push(r);
  }
  return kept;
}

// ───────── AI Pick 카드 (Phase D) — ai-summary.json 4 segment ─────────
function _aiSegmentKey(target) {
  const ai = window.__aiSummary;
  if (!ai?.dates) return "today";
  const tStr = `${target.getFullYear()}-${String(target.getMonth()+1).padStart(2,"0")}-${String(target.getDate()).padStart(2,"0")}`;
  if (tStr === ai.dates.today) return "today";
  if (tStr === ai.dates.tomorrow) return "tomorrow";
  if (tStr === ai.dates.weekend) return "weekend";
  if (tStr === ai.dates.next_weekend) return "next_weekend";
  // AI 의 weekend 구간은 토요일 날짜 하나로 저장되지만 토~일 이틀을 다룬다 → 그 다음 날(일)도 같은 구간
  if (target.getDay() === 0) {
    const sat = new Date(target); sat.setDate(sat.getDate() - 1);
    const satStr = `${sat.getFullYear()}-${String(sat.getMonth()+1).padStart(2,"0")}-${String(sat.getDate()).padStart(2,"0")}`;
    if (satStr === ai.dates.weekend) return "weekend";
    if (satStr === ai.dates.next_weekend) return "next_weekend";
  }
  // 생성일이 지나 선택 날짜를 덮는 구간이 없음 → 남의 날짜 요약을 보여주지 않는다
  return null;
}

// 라벨은 AI 생성 시점이 아니라 "지금" 기준으로 붙인다.
// (전엔 어제 생성된 tomorrow 구간이 오늘 화면에 "내일의 부산"으로 떴다)
function _relDayLabel(target) {
  const now = new Date();
  const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const t = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  const diff = Math.round((t - t0) / 86400000);
  if (diff === 0) return "오늘";
  if (diff === 1) return "내일";
  const day = t.getDay();
  if ((day === 6 || day === 0) && diff > 0 && diff <= 7) return "이번 주말";
  if ((day === 6 || day === 0) && diff > 7 && diff <= 14) return "다음 주말";
  return `${t.getMonth() + 1}/${t.getDate()}`;
}

// AI 추천 제목 → 사이트 안의 실제 행사/장소 (클릭 시 상세로). 못 찾으면 null.
function _resolveAiTitle(title, events) {
  if (!title) return null;
  const core = _eventTitleCore(title);
  if (core.length < 2) return null;
  const ev = events.find(e => e.title === title || (e._dupTitles || []).includes(title))
    || (core.length >= 4 && events.find(e => {
      const c = _eventTitleCore(e.title);
      return c.length >= 4 && (c.includes(core) || core.includes(c));
    }));
  if (ev) return ev;
  const places = window.__data?.places?.places || [];
  const bare = title.replace(/\([^)]*\)/g, "").trim();
  return places.find(p => p.title === title || p.title === bare)
    || (window.__mishik || []).find(p => p.title === title || p.title === bare)
    || null;
}

// B3 — AI picks title → places 의 menu/gugun lookup
function _buildPlaceIndex() {
  if (window._placeMenuIdx) return window._placeMenuIdx;
  const idx = {};
  for (const p of (window.__data?.places?.places || [])) {
    if (p.title && (p.menu || p.gugun)) {
      idx[p.title] = { menu: p.menu, gugun: p.gugun, category: p.category };
    }
  }
  window._placeMenuIdx = idx;
  return idx;
}

// targets: 클릭 가능한 항목을 모으는 배열 (renderTodayHighlights 가 data-ai 인덱스로 showDetail)
function renderAiPickCard(target, events = [], targets = []) {
  const ai = window.__aiSummary;
  if (!ai) return "";
  const segKey = _aiSegmentKey(target);
  if (!segKey) return "";
  const seg = ai[segKey];
  if (!seg || !seg.summary) return "";
  const tag = _relDayLabel(target);
  // 날씨는 생성 때 적어 둔 글자 대신 지금 예보 파일에서 (상단 요약과 같은 값) / same forecast as the date badge
  const wxDays = dailyWeather ? _targetDates(target).map(d => dailyWeather[_localIso(d)]).filter(Boolean) : [];
  const wx = wxDays.map(d => {
    const w = _dayWeatherParts(d);
    return `${wxDays.length > 1 ? `${_DOW[parseDate(d.date).getDay()]} ` : ""}${w.label} ${w.temp}`.trim();
  }).join(", ");
  // 오늘 생성분이 아니면 생성일을 밝힌다 (매일 수집이 하루 실패해도 어제 요약이 그대로 남는다)
  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")}`;
  const staleNote = ai.valid_for && ai.valid_for !== todayIso
    ? `<span class="ai-pick-stale">${icon("ph-clock")} ${escape(ai.valid_for.slice(5).replace("-", "/"))} 생성</span>` : "";
  // 한 줄 = 버튼 하나(사이트 안에 상세가 있으면) 또는 글자만. 화살표는 눌리는 줄에만 붙는다
  const rowFor = (title, body) => {
    const hit = _resolveAiTitle(title, events);
    if (!hit) return `<div class="ai-row"><span class="ai-row-body">${body}</span></div>`;
    targets.push(hit);
    return `<button type="button" class="ai-row ai-link" data-ai="${targets.length - 1}"><span class="ai-row-body">${body}</span>${icon("ph-caret-right")}</button>`;
  };
  // 요약 끝의 "⚠ 사전예약: 행사명 D-N"(scripts/ai_summary.py 규칙)은 본문에서 떼어 따로 보여 준다
  const [, summary, alertText] = seg.summary.match(/^([\s\S]*?)\s*(?:⚠\uFE0F?\s*(사전예약:[\s\S]*))?$/);
  const placeIdx = _buildPlaceIndex();
  const picks = (Array.isArray(seg.picks) ? seg.picks : []).filter(p => p?.title).slice(0, 3);
  const picksHTML = picks.map(p => {
    const meta = placeIdx[p.title];
    const menuLine = meta?.menu ? `<span class="ai-pick-menu">${icon("ph-fork-knife")} ${escape(meta.menu.slice(0, 40))}</span>` : "";
    const gugunLine = meta?.gugun ? `<span class="ai-pick-gugun">${icon("ph-map-pin")} ${escape(meta.gugun)}</span>` : "";
    return `<li>${rowFor(p.title, `<strong>${escape(p.title)}</strong>${p.why ? `<span class="ai-row-why">${escape(p.why)}</span>` : ""}${menuLine}${gugunLine}`)}</li>`;
  }).join("");
  const courses = (Array.isArray(ai.courses) ? ai.courses : []).filter(Boolean).slice(0, 3);
  const coursesHTML = courses.map((c, i) =>
    `<details class="ai-course"${i === 0 ? " open" : ""}>
          <summary><span class="ai-course-head"><span class="ai-course-who">${escape(c.label || "코스")}</span>${c.title ? `<span class="ai-course-name">${escape(c.title)}</span>` : ""}</span>${icon("ph-caret-down")}</summary>
          ${(c.stops || []).length ? `<ol class="ai-stops">${c.stops.map(s => `<li>${rowFor(s, escape(s))}</li>`).join("")}</ol>` : ""}
          ${c.note ? `<p class="ai-course-note">${escape(c.note)}</p>` : ""}
        </details>`).join("");
  return `<article class="ai-pick" aria-label="AI ${escape(tag)}의 부산 추천">
    <div class="ai-pick-label">${icon("ph-robot")}<span>AI Pick · ${escape(tag)}의 부산${wx ? ` · ${escape(wx)}${_weatherCreditHTML(wxDays)}` : ""}${staleNote}</span></div>
    <p class="ai-pick-summary">${escape(summary)}</p>
    ${alertText ? `<p class="ai-pick-alert">${icon("ph-warning-circle")}<span>${escape(alertText)}</span></p>` : ""}
    ${picksHTML ? `<h3 class="ai-group-title">볼거리</h3>
    <ul class="ai-pick-list">${picksHTML}</ul>` : ""}
    ${coursesHTML ? `<h3 class="ai-group-title">추천 코스</h3>
    <div class="ai-courses">${coursesHTML}</div>` : ""}
  </article>`;
}

// ───────── 🆕 신규 추가 섹션 (Phase v3.5) — 식당/카페/공연/전시/축제 통합 ─────────
// 데이터: first_seen 최근 14일 모든 카테고리 (naver_local 출처는 '신상' 배지)
function _newItemsPool() {
  const places = window.__data?.places?.places || [];
  const events = window.__data?.allEventPoi || [];
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 14);
  const cutoffIso = cutoff.toISOString().slice(0, 10);
  const pool = [];
  // 모든 항목 first_seen 최근 14일만. (전엔 naver_local 이면 날짜 무관 "신상" — 4월 발견분까지 신규로 보였다)
  for (const p of places) {
    if ((p.first_seen || "").slice(0, 10) < cutoffIso) continue;
    pool.push({ ...p, _newKind: p.source === "naver_local" ? "신상" : "최근 추가" });
  }
  // events — first_seen 최근 + 아직 안 끝난 것만. 지난 행사 후기 글("[축제후기] … 현장 스케치")은 갈 수 없으니 제외.
  // 로컬 날짜로 (toISOString 은 UTC 라 KST 00~09시엔 어제 날짜가 된다)
  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")}`;
  for (const e of events) {
    if ((e.first_seen || "").slice(0, 10) < cutoffIso) continue;
    if ((e.end || e.start || "9999") < todayIso) continue;
    if (/후기|스케치|결과 ?보고/.test(e.title || "")) continue;
    pool.push({ ...e, _newKind: "최근 추가" });
  }
  // dedup by id
  const seen = new Set();
  const unique = [];
  for (const x of pool) {
    if (seen.has(x.id)) continue;
    seen.add(x.id);
    unique.push(x);
  }
  // 라운드로빈 다양화: 카테고리당 한 사이클 1개 → head 6 가 카페/식당으로 쏠리지 않음.
  // 사이클 우선순위: 공연 → 전시 → 축제 → 명소 → 식당 → 카페 → 술집
  const ORDER = ["performance", "exhibition", "festival", "attraction", "food", "cafe"];
  const buckets = Object.fromEntries(ORDER.map(k => [k, []]));
  for (const x of unique) {
    if (buckets[x.category]) buckets[x.category].push(x);
  }
  // 버킷 내 정렬: 신상 우선 → first_seen DESC
  const internalSort = (a, b) => {
    const sa = a._newKind === "신상" ? 1 : 0;
    const sb = b._newKind === "신상" ? 1 : 0;
    if (sa !== sb) return sb - sa;
    return (b.first_seen || "").localeCompare(a.first_seen || "");
  };
  for (const arr of Object.values(buckets)) arr.sort(internalSort);

  const result = [];
  let progress = true;
  while (progress) {
    progress = false;
    for (const k of ORDER) {
      if (buckets[k].length) {
        result.push(buckets[k].shift());
        progress = true;
      }
    }
  }
  return result;
}

function _newItemHTML(p, idx) {
  const cat = CATEGORIES[p.category] || {};
  const catIcon = cat.icon || "ph-push-pin";
  const venue = p.gugun || p.venue || (p.address || "").split(" ").slice(1, 2).join("") || "";
  // story_excerpt(p.excerpt) 우선 → description. naver_local 의 raw 카테고리 코드
  // ("음식점>카페,디저트")는 화면 노이즈라 노출 안 함.
  const isRawCategory = s => s && s.includes(">") && !/\s/.test(s);
  let meta = "";
  if (p.excerpt && p.excerpt.trim()) meta = p.excerpt.trim().slice(0, 35);
  else if (p.description && !isRawCategory(p.description)) meta = p.description.slice(0, 35);
  else if (p.start) meta = p.start.slice(5);
  return `<button class="new-card" data-idx="${idx}">
    <span class="new-badge ${p._newKind === "신상" ? "is-naver" : ""}">${icon("ph-sparkle")} ${escape(p._newKind)}</span>
    <div class="new-title">${icon(catIcon)} ${escape(p.title || "(제목 없음)")}</div>
    <div class="new-meta">${escape(venue)}${meta ? " · " + escape(meta) : ""}</div>
  </button>`;
}

// ───────── 🔥 인기 큐레이션 (popularity_score 기반, v3.7) ─────────

// ── 날짜 시드 결정적 PRNG (하루 단위 로테이션용) ──
// xmur3(시드 해시) → mulberry32(PRNG). 같은 날 = 같은 결과(리로드/재방문 안정),
// 날짜 바뀌면 다른 조합. 백엔드·Math.random() 없이 "매일 새로고침" UX + 테스트 가능.
// daily-seeded deterministic PRNG: stable within a day, fresh next day.
function _xmur3(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return h >>> 0;
  };
}
function _mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// 오늘(실제 날짜) 기준 시드 RNG. salt 로 섹션별 독립 시퀀스 분리.
// seed on real today (not navigated date) → food picks stay coherent as "오늘의" set.
function _dailyRng(salt = "") {
  const d = new Date();
  const key = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}|${salt}`;
  return _mulberry32(_xmur3(key)());
}
// 가중치 비복원 표집 — weight 클수록 자주 뽑히되 매번 다른 조합. weighted sampling w/o replacement.
function _weightedSampleNoReplace(items, weights, k, rng) {
  const pool = items.map((it, i) => ({ it, w: Math.max(weights[i] || 0, 1e-4) }));
  const out = [];
  k = Math.min(k, pool.length);
  for (let n = 0; n < k; n++) {
    let total = 0;
    for (const p of pool) total += p.w;
    let r = rng() * total, idx = 0;
    for (; idx < pool.length; idx++) { r -= pool[idx].w; if (r <= 0) break; }
    if (idx >= pool.length) idx = pool.length - 1;
    out.push(pool[idx].it);
    pool.splice(idx, 1);
  }
  return out;
}

// ───────── 쉬는 날 판정 ─────────
// 비짓부산·부산푸디의 휴무 글자("일, 월요일 휴무", "1, 3주 일요일", "격주 월요일", "토, 일요일 운영")와
// 영업시간 속 요일("월-금 : …", "*수요일 휴무")을 읽어 그날 여는지 본다. 명절 휴무는 날짜가 해마다 달라 판정하지 않는다.
// Returns "closed" | "maybe" (every-other-week etc.) | "open" for the given date.
const _DAY_LIST_RE = /(?<![가-힣0-9])[월화수목금토일](?:요일)?(?:\s*[,·/]\s*[월화수목금토일](?:요일)?)*(?![가-힣])/g;
function _closedOn(p, date) {
  const dow = _DOW[date.getDay()];
  const nth = Math.ceil(date.getDate() / 7);
  const isLast = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 7).getMonth() !== date.getMonth();
  const holiday = p.holiday || "", hours = p.hours || "";
  let verdict = "open";
  // "휴무" 글: 휴무 칸 전체 + 영업시간 칸의 "*… 휴무" 부분
  const closedTexts = [holiday, ...(hours.match(/[^*\n()]*휴무/g) || [])];
  for (const text of closedTexts) {
    const onlyOpen = /운영|영업/.test(text) && !/휴무/.test(text);   // "토, 일요일 운영" = 그날만 연다
    const listed = [...text.matchAll(_DAY_LIST_RE)].filter(m => m[0].includes("요일"));
    if (onlyOpen) {
      if (listed.length && !/격주/.test(text)) {
        if (!listed.some(m => m[0].replace(/요일/g, "").includes(dow))) return "closed";
      } else if (listed.some(m => m[0].replace(/요일/g, "").includes(dow))) verdict = "maybe";
      continue;
    }
    for (const m of listed) {
      if (!m[0].replace(/요일/g, "").includes(dow)) continue;
      const before = text.slice(0, m.index), after = text.slice(m.index + m[0].length);
      // 바로 앞의 몇째 주 목록: "1, 3주", "2,4번째", "1.3째주", "첫째,셋째", "두 번째, 네 번째", "마지막 주"
      const weeks = /(?:(?:\d|첫|두|둘|세|셋|네|넷|마지막)\s*(?:번째|째)?\s*주?\s*째?\s*[,.·]?\s*)+$/.exec(before)?.[0] || "";
      if (/격주\s*$/.test(before) || /^\s*격주/.test(after) || /한\s*번\s*$|비\s*정기/.test(before + after)) verdict = "maybe";
      else if (/[주째]/.test(weeks)) {
        const nths = [...weeks.matchAll(/\d|첫|두|둘|세|셋|네|넷|마지막/g)].map(([w]) =>
          w === "마지막" ? (isLast ? nth : 0) : Number(w) || { 첫: 1, 두: 2, 둘: 2, 세: 3, 셋: 3, 네: 4, 넷: 4 }[w]);
        if (nths.includes(nth)) return "closed";
      } else return "closed";
    }
    const day = /(\d{1,2})월\s*(\d{1,2})일/.exec(text);   // "1월 1일 휴무"
    if (day && Number(day[1]) === date.getMonth() + 1 && Number(day[2]) === date.getDate()) return "closed";
  }
  // 영업시간에 요일이 적혀 있는데 그날이 없으면 쉬는 날 ("월-금 : 11:00-20:00 토요일 : 11:00-17:00" → 일요일 휴무)
  if (!/매일|평일|주말|공휴일/.test(hours)) {
    const open = new Set();
    const order = "월화수목금토일";
    for (const m of hours.matchAll(/([월화수목금토일])(?:요일)?\s*[-~–]\s*([월화수목금토일])(?:요일)?(?![가-힣])/g)) {
      for (let i = order.indexOf(m[1]); ; i = (i + 1) % 7) { open.add(order[i]); if (order[i] === m[2]) break; }
    }
    if (open.size) {
      // "토요일 : …", "일 : …", "수,토 11:00…"
      for (const m of hours.matchAll(/(?<![가-힣])([월화수목금토일])(?:요일)?(?=\s*[:：,\d])/g)) open.add(m[1]);
      // 휴무 칸이 "연중무휴"면 두 칸이 서로 어긋난다 → 단정하지 않는다
      if (!open.has(dow)) return /연중\s*무휴/.test(holiday) ? "maybe" : "closed";
    }
  }
  return verdict;
}
// 고른 날짜(토요일이면 이틀) 기준 안내 글자. 전부 쉬면 null(추천에서 뺀다), 다 열면 "".
function _closedNoteFor(p, target) {
  const days = _targetDates(target).map(d => [d, _closedOn(p, d)]);
  if (days.every(([, v]) => v === "closed")) return null;
  return days.filter(([, v]) => v !== "open")
    .map(([d, v]) => `${_DOW[d.getDay()]}요일 ${v === "closed" ? "휴무" : "휴무일 수 있음"}`).join(", ");
}

// 🔥 인기 맛집·카페 — 날짜 시드 가중 로테이션 (v3.8)
// 기존: 점수 상위 10개 고정(매일 동일) → 변경: 품질 풀(상위 ~50) 중 매일 가중 표집해 10개.
// 점수 높을수록 자주 노출되되 날짜마다 조합이 바뀜 → 같은 화면도 매일 신선.
function _popularFoodPool(limit = 10, target = new Date()) {
  const places = window.__data?.places?.places || [];
  // naver_local(네이버 '신상' 검색 후보)은 제외 — 언급 수가 가게명 블로그 검색 총건수라 짧은 이름이
  // 엉뚱한 글로 부풀어(2관=영화관 2관 265만, 스테이트=힐스테이트 22만) 점수 상한 95를 독차지했다.
  // 신상은 🆕 신규 섹션에서 따로 보여준다.
  let ranked = places
    .filter(p => (p.category === "food" || p.category === "cafe") && (p.popularity_score || 0) > 0
      && p.source !== "naver_local")
    .map(p => ({ ...p, _closedNote: _closedNoteFor(p, target) }))
    .filter(p => p._closedNote !== null)   // 고른 날(주말이면 이틀 모두) 쉬는 곳은 추천하지 않는다
    .sort((a, b) => (b.popularity_score || 0) - (a.popularity_score || 0));
  // 제목+구 중복 제거(높은 점수 유지) — 같은 지점이 두 번 노출되는 것 방지.
  const seen = new Set();
  ranked = ranked.filter(p => {
    const key = `${(p.title || "").trim()}|${p.gugun || ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (ranked.length <= limit) return ranked;

  // 회전 대상 = 점수 상위 품질 풀(저품질 노출 차단). 후보 부족 시 자동 축소.
  const POOL = Math.min(ranked.length, Math.max(limit * 5, 50));
  const candidates = ranked.slice(0, POOL);
  const rng = _dailyRng("food");
  // 점수^1.5 가중: 우수 맛집을 가볍게 우대하되 80~95점대가 고르게 회전.
  const weights = candidates.map(p => Math.pow(p.popularity_score || 1, 1.5));
  const picked = _weightedSampleNoReplace(candidates, weights, limit, rng);
  // 표시는 점수 내림차순 → 랭크 배지(1..N)가 자연스럽게. 클릭 핸들러는 이 배열 idx 그대로 사용.
  return picked.sort((a, b) => (b.popularity_score || 0) - (a.popularity_score || 0));
}

function _popularEventsPool(target, limit = 10) {
  const events = (window.__data?.allEventPoi || []).filter(e => !_tooOldForChild(e));
  const t = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  const weekEnd = new Date(t);
  weekEnd.setDate(weekEnd.getDate() + 7);

  const isCultural = e => e.category === "exhibition" || e.category === "performance";
  const cand = events.filter(e => {
    if (!isCultural(e)) return false;
    const start = parseDate(e.start); if (!start) return false;
    const end = parseDate(e.end) || start;
    return !(end < t || start > weekEnd);
  });
  let pool = cand;
  if (pool.length < limit) {
    // 폴백: 향후 3개월 upcoming 공연/전시 TOP
    const horizon = new Date(t); horizon.setMonth(horizon.getMonth() + 3);
    const future = events.filter(e => {
      if (!isCultural(e)) return false;
      const start = parseDate(e.start); if (!start) return false;
      return start >= t && start <= horizon;
    });
    pool = future;
  }
  // 고른 날(토요일이면 주말)에 열리는 것 → 가족에게 맞는 것 → 점수 순
  return pool
    .sort((a, b) => _inTargetWindow(b, target) - _inTargetWindow(a, target)
      || _isFamilyEvent(b) - _isFamilyEvent(a)
      || (b.popularity_score || 0) - (a.popularity_score || 0))
    .slice(0, limit);
}

function _popularItemHTML(p, idx, kind) {
  const cat = CATEGORIES[p.category] || {};
  const catIcon = cat.icon || "ph-push-pin";
  // 맛집은 "📝 1499.5K" 같은 블로그 검색 총건수 대신 대표메뉴(없으면 업종) — 그 수치는 리뷰 수가 아니다
  const trailing = kind === "food"
    ? (p.menu ? `${icon("ph-fork-knife")} ${escape(p.menu.split(/[,/]|￦|₩/)[0].trim().slice(0, 18))}` : `${icon(catIcon)} ${cat.label || ""}`)
    : (p.start ? `${(p.start || "").slice(5)}${p.end && p.end !== p.start ? "~" + (p.end || "").slice(5) : ""}` : (p.venue || ""));
  const sub = kind === "food"
    ? [p._closedNote, p.gugun].filter(Boolean).map(escape).join(" · ")
    : [p.min_age != null ? _ageLabel(p) : "", _venueText(p)].filter(Boolean).map(escape).join(" · ");
  const thumb = p.image
    ? `<img class="popular-thumb" src="${escape(p.image)}" loading="lazy" onerror="this.style.display='none'" alt="">`
    : `<div class="popular-thumb popular-thumb-empty">${icon(catIcon)}</div>`;
  // 스토리/히스토리 — 30자 미만은 카테고리 텍스트라 noise → 생략
  const story = _storyText(p);
  const storyHTML = story.length >= 30
    ? `<div class="popular-story">${escape(story.slice(0, 90))}${story.length > 90 ? "…" : ""}</div>`
    : "";
  return `<button class="popular-card" data-idx="${idx}" data-kind="${kind}">
    ${thumb}
    <div class="popular-rank">${idx + 1}</div>
    <div class="popular-body">
      <div class="popular-title">${escape(p.title || "(제목 없음)")}</div>
      <div class="popular-meta">${trailing}${sub ? " · " + sub : ""}</div>
      ${storyHTML}
    </div>
  </button>`;
}

// ───────── 제철(음식/꽃/풍경) 클릭 → 관련 장소 + 검색 ─────────
// 항목 라벨에서 매칭 키워드 추출: 괄호/부가어 제거 후 첫 토큰. "민어 시작"→"민어",
// "자두·오디"→"자두", "수국 (태종대…)"→"수국", "태종대 수국길"→"태종대".
function _seasonalKey(label) {
  return (label || "")
    .replace(/\([^)]*\)/g, "")
    .replace(/[·,].*$/, "")
    .replace(/\s*(시작|끝물|제철|철)\s*$/, "")
    .trim()
    .split(/\s+/)[0] || "";
}

// places 에서 키워드 매칭(title/menu/tags/description/excerpt). popularity 순 상위 8.
function _seasonalMatches(key) {
  if (!key || key.length < 2) return [];
  const places = window.__data?.places?.places || [];
  return places
    .filter(p => {
      const tags = Array.isArray(p.tags) ? p.tags.join(" ") : (p.tags || "");
      const blob = `${p.title || ""} ${p.menu || ""} ${tags} ${p.description || ""} ${p.excerpt || ""}`;
      return blob.includes(key);
    })
    .sort((a, b) => (b.popularity_score || 0) - (a.popularity_score || 0))
    .slice(0, 8);
}

function showSeasonalDetail(label, kind) {
  const key = _seasonalKey(label);
  const matches = _seasonalMatches(key);
  const isFood = kind === "음식";
  const cleanLabel = label.replace(/\([^)]*\)/g, "").trim();
  const naverUrl = `https://search.naver.com/search.naver?query=${encodeURIComponent(`${cleanLabel} 부산${isFood ? " 맛집" : ""}`)}`;
  const kindIcon = isFood ? "ph-fork-knife" : (kind === "꽃·봄빛" ? "ph-flower" : "ph-mountains");
  const matchHTML = matches.length
    ? `<div class="card-meta season-match-head">${icon("ph-map-pin")} 부산에서 즐기기 · 관련 장소 ${matches.length}곳</div>
       <div class="popular-grid season-matches">${matches.map((p, i) => _popularItemHTML(p, i, "food")).join("")}</div>`
    : `<div class="card-excerpt">앱에 등록된 '${escape(key || cleanLabel)}' 관련 장소는 아직 없어요. 아래 검색에서 정보·후기를 확인하세요.</div>`;
  // 경로가 없는 상세 → 세션 메모리 키(obj:n). 뒤로가기로 돌아오면 reopen 으로 다시 그린다.
  openDetail(_detailHeader() + `
    <div class="card detail-card season-detail">
      <div class="card-title">${icon(kindIcon)} ${escape(label)}</div>
      <div class="card-meta">${escape(kind)} · 부산 제철·계절</div>
      ${matchHTML}
      <div class="btn-row">
        <a class="btn btn--naver" href="${naverUrl}" target="_blank" rel="noopener">${icon("ph-magnifying-glass")} 네이버에서 '${escape(key || cleanLabel)}' 더 보기 →</a>
      </div>
    </div>`, { key: _memKey(`season|${kind}|${label}`), reopen: () => showSeasonalDetail(label, kind) });
  // 관련 장소 카드 클릭 → 상세 (상세 컨테이너 기준으로 찾는다)
  $detail.querySelectorAll(".season-matches .popular-card").forEach(btn => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.idx);
      if (matches[idx]) showDetail(matches[idx]);
    });
  });
}

// ───────── Phase E 재배치: 한눈에 들어오는 "오늘/이번주말 뭐할지" ─────────
// 새 순서: ① AI Pick → ② Hero Top 3 → ③ 🆕 신규 → ④ D-30 사전예약 → ⑤ 제철 → ⑥ 그 외 → ⑦ STORY
// 근교(경남·경주) 축제 카드 — popular-card 스타일 재사용, 랭크 자리에 지역 배지
function _nearbyItemHTML(p, idx) {
  const thumb = p.image
    ? `<img class="popular-thumb" src="${escape(p.image)}" loading="lazy" onerror="this.style.display='none'" alt="">`
    : `<div class="popular-thumb popular-thumb-empty">${icon("ph-confetti")}</div>`;
  const est = p.estimated === true;   // 연례축제 추정 이월분(예년 일정 기준)
  const yr = est && p.start ? (p.start || "").slice(0, 4) + ". " : "";  // 추정은 연도 표기
  const dateStr = p.start
    ? `${yr}${(p.start || "").slice(5)}${p.end && p.end !== p.start ? "~" + (p.end || "").slice(5) : ""}`
    : "";
  const estTag = est ? `<span class="nearby-est">예상</span>` : "";
  const place = p.venue ? escape(p.venue) : (p.address ? escape(p.address) : "");
  // 추정 이월분은 제목의 작년 연도("2025 울산문화박람회")가 "예상 2026" 날짜와 충돌 → 연도 접두어 제거
  const title = est ? (p.title || "").replace(/^\s*(19|20)\d\d년?\s*/, "") : (p.title || "");
  return `<button class="popular-card nearby-card${est ? " nearby-estimated" : ""}" data-idx="${idx}" data-kind="nearby">
    ${thumb}
    <div class="nearby-region">${escape(p.region || "근교")}</div>
    <div class="popular-body">
      <div class="popular-title">${escape(title || "(제목 없음)")}</div>
      <div class="popular-meta">${estTag}${dateStr}${place ? " · " + place : ""}</div>
    </div>
  </button>`;
}

// 🍜 부산 미식 가이드 카드 — popular-card 재사용, 배지 자리에 구·군(또는 '미쉐린 2026')
function _mishikItemHTML(p, idx) {
  const placeholderIcon = p.category === "cafe" ? "ph-cake" : "ph-bowl-food";
  const thumb = p.image
    ? `<img class="popular-thumb" src="${escape(p.image)}" loading="lazy" onerror="this.style.display='none'" alt="">`
    : `<div class="popular-thumb popular-thumb-empty">${icon(placeholderIcon)}</div>`;
  const genre = p.genre ? escape(p.genre) : (p.menu ? escape(p.menu) : "");
  const badge = p.badge || p.gugun || "미식";
  // 배지가 구·군을 이미 보여주면 meta엔 장르만, 아니면(동네·미쉐린 배지) 구를 덧붙임
  const gu = p.gugun && p.gugun !== badge ? escape(p.gugun) : "";
  const meta = [genre, gu].filter(Boolean).join(" · ");
  return `<button class="popular-card mishik-card" data-idx="${idx}" data-kind="mishik">
    ${thumb}
    <div class="nearby-region mishik-region">${escape(badge)}</div>
    <div class="popular-body">
      <div class="popular-title">${escape(p.title || "(제목 없음)")}</div>
      <div class="popular-meta">${meta}</div>
    </div>
  </button>`;
}

// ───────── 가족 주말 관점 보정 (2026-10 사용자 관점 개선) ─────────
// 9세 아이와 갈 만한 행사는 가산, 업계 대상(B2B) 박람회는 감산 — 출처 priority 만으로는
// "패패부산(신발섬유패션전시회)·수산EXPO" 같은 업계 행사가 가족 추천 Top 에 올라왔다.
const _FAMILY_RE = /어린이|키즈|아이와|아이랑|가족|유아|동화|인형극|체험|베이비|그림책|과학관|동물|놀이/;
const _B2B_RE = /산업전|전시회|EXPO|Expo|엑스포|기자재|수출|바이어|비즈니스|컨퍼런스|포럼|박람회/;
// 일반 관람객 대상 박람회(게임쇼·먹거리·공예)는 감산하지 않는다
const _CONSUMER_SHOW_RE = /게임|지스타|식품|푸드|주류|와인|공예/;
// 같이 갈 아이의 나이(만). 관람연령(min_age)이 이보다 높은 공연은 추천하지 않는다.
const CHILD_AGE = 9;
function _tooOldForChild(p) {
  return p.min_age != null && p.min_age > CHILD_AGE;
}
// 관람연령 한 마디. 공연인데 모르면 '미확인' — 모르는 것을 '제한 없음'처럼 보이게 하지 않는다.
// Unknown is said out loud for shows; it never means "no limit".
function _ageLabel(p) {
  if (p.min_age == null) return p.category === "performance" ? "관람연령 미확인" : "";
  return p.min_age === 0 ? "전체 관람" : `만 ${p.min_age}세 이상`;
}
// 수집 때 판정해 둔 값(sources/_family.py)이 있으면 그것, 없으면(옛 JSON) 제목 낱말로
function _isFamilyEvent(p) {
  if (_tooOldForChild(p)) return false;
  if (typeof p.family === "boolean") return p.family;
  return _FAMILY_RE.test(`${p.title || ""} ${(p.hero_tags || []).join(" ")}`);
}
function _isTradeEvent(p) {
  // 벡스코 업계 박람회는 전부 festival 로 수집됨 — 전시/공연 카테고리는 건드리지 않는다
  const t = p.title || "";
  return p.category === "festival" && !_isFamilyEvent(p) && !_CONSUMER_SHOW_RE.test(t) && _B2B_RE.test(t);
}
// +3: 제목의 "페스티벌"·"국제" 낱말이 주는 가산(+2, export_json)보다 커야 아이 공연이 실내악 페스티벌보다 앞선다
function _familyPriority(p) {
  return (p.priority ?? 0) + (_isFamilyEvent(p) ? 3 : 0) - (_isTradeEvent(p) ? 3 : 0);
}

// 행사 기간 [start, end||start] 이 대상 날짜와 겹치는가. 대상이 토요일이면 토~일 이틀을 본다.
// 왜: 금요일 스냅샷 7주를 재생해 보니 Top 5 35칸 중 19칸이 그 주말에 열리지 않는 행사(최대 60일 뒤)였다.
// Why: replaying 7 Friday snapshots, 19/35 Top-5 slots were events not held on the target weekend.
function _inTargetWindow(p, target) {
  const s = parseDate(p.start);
  if (!s) return false;
  const e = parseDate(p.end) || s;
  const t0 = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  const t1 = new Date(t0);
  if (target.getDay() === 6) t1.setDate(t1.getDate() + 1);
  return s <= t1 && e >= t0;
}

// 31일 넘게 이어지는 행사의 '시기' — 0: 31일 이하 행사, 1: 장기 행사지만 시작 14일 이내 또는 마지막 7일,
// 2: 장기 행사의 한복판(상설전·반년 공연 등 — 이번 주말이 특별할 이유가 없음).
// 왜: events-ongoing.json 으로 몇 달째 열리는 행사가 후보에 들어오자 그 주말만 열리는 가족 행사
// (라라라 페스티벌·부산펫쇼)를 Top 5 에서 밀어냈다. 장기 행사는 개막 직후·막바지에만 '이번 주말' 가치가 있다.
// Why: once long-running events were loaded, mid-run ones pushed weekend-only family events out of the Top 5.
function _longRunPhase(p, target) {
  const s = parseDate(p.start);
  if (!s) return 0;
  const e = parseDate(p.end) || s;
  if ((e - s) / 86400000 + 1 <= 31) return 0;
  const t0 = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  const sinceStart = Math.round((t0 - s) / 86400000), untilEnd = Math.round((e - t0) / 86400000);
  return sinceStart < 14 || untilEnd < 7 ? 1 : 2;
}

// 같은 행사가 출처별로 여러 번 수집됨 ("부산불꽃축제" / "제21회 부산불꽃축제" / "아름다운 …, 부산불꽃축제").
// 시작일이 같고, 정규화 제목 하나가 다른 하나를 포함하면 같은 행사로 보고 priority 높은 쪽만 남긴다.
function _eventTitleCore(t) {
  return (t || "")
    .replace(/\[[^\]]*\]|\([^)]*\)/g, "")
    .replace(/제\s*\d+\s*회|20\d\d년?/g, "")
    .replace(/[^0-9A-Za-z가-힣]/g, "")
    .toLowerCase();
}
// 제목이 전혀 다른 출처별 중복(bexco "국제게임전시회 지스타 2026" / vb_schedule "G-STAR 2026",
// "영화로 물드는 부산의 9월, 부산국제영화제" / dureraum_film "2026 BIFF")은 위 제목 규칙으로 안 잡혀 Top 5 한 칸을
// 낭비했다 → 긴급 박스와 같은 _sameEventLikely(시작·종료일 동일 + 같은 카테고리·다른 출처·장소명 포함)도 본다.
// 정렬된 입력에서 앞(순위 높은) 것을 남기고 순서는 그대로.
// Also drop items _sameEventLikely to an already-kept one (cross-source duplicates with unrelated titles);
// the earlier (higher-ranked) item wins and order is preserved.
// 뺀 항목의 제목은 남는 쪽 _dupTitles 에 모은다 — AI 추천이 뺀 쪽 제목("2026 BIFF")을 써도 _resolveAiTitle 이 연결.
// Titles of dropped duplicates go to the kept item's _dupTitles so _resolveAiTitle still links them.
function _dedupeEvents(sorted) {
  const kept = [];
  for (const p of sorted) {
    const core = _eventTitleCore(p.title);
    const dup = kept.find(k =>
      (core.length >= 4 && k.start === p.start && k._core.length >= 4 &&
        (k._core.includes(core) || core.includes(k._core)))
      || _sameEventLikely(k, p));
    if (!dup) { kept.push({ ...p, _core: core }); continue; }
    if (p.title && p.title !== dup.title && !(dup._dupTitles || []).includes(p.title)) {
      (dup._dupTitles ||= []).push(p.title);
    }
  }
  return kept;
}

// '더 보기' 버튼 — 기존 JS 훅 클래스(hookClass) + 공통 모양 .more-btn + 펼침 상태 저장용 data-more-key
// "Show more" button: legacy hook class + shared .more-btn + data-more-key (section id for restore).
function moreBtnHTML(hookClass, moreKey, label) {
  return `<button class="${hookClass} more-btn" type="button" data-more-key="${moreKey}"><span>${escape(label)}</span>${icon("ph-caret-down")}</button>`;
}
// 미식 가이드 '전체 N곳 구별로 보기' ↔ '접기' 토글 안쪽 HTML / inner HTML of the mishik full-list toggle
function mishikAllToggleInner(open, total) {
  return open
    ? `<span>접기</span>${icon("ph-caret-up")}`
    : `<span>전체 ${total}곳 구별로 보기</span>${icon("ph-caret-down")}`;
}

function renderTodayHighlights(target) {
  _closeDetailForListRender();   // 목록을 새로 그리면 열린 상세는 닫는다 (상세가 없으면 아무것도 안 함)
  target = target || new Date();
  const month = String(target.getMonth() + 1).padStart(2, "0");

  const pool = window.__data?.allEventPoi || [];
  const active = [], upcoming = [];
  for (const poi of pool) {
    const kind = classifyFestival(poi, target);
    if (kind === "active") active.push({ ...poi, _k: "active" });
    else if (kind === "upcoming") upcoming.push({ ...poi, _k: "upcoming" });
  }
  // Hero 통합 정렬: ⓪ 관람연령이 아이보다 높은 공연은 맨 뒤 → ① 대상 날짜(토요일이면 토~일)에 열리는 행사 먼저 → ② 장기 행사 한복판은 뒤로
  // → ③ 가족 보정 priority DESC → ④ 같으면 짧은 행사가 장기 행사(개막·막바지)보다 앞
  // → ⑤ 종료일 ASC (곧 끝나는 것 우선), 같으면 시작일 ASC → 중복 행사 제거
  const combined = _dedupeEvents([...active, ...upcoming].sort((a, b) => {
    const oa = _tooOldForChild(a), ob = _tooOldForChild(b);
    if (oa !== ob) return oa ? 1 : -1;
    const wa = _inTargetWindow(a, target), wb = _inTargetWindow(b, target);
    if (wa !== wb) return wa ? -1 : 1;
    const la = _longRunPhase(a, target), lb = _longRunPhase(b, target);
    if ((la === 2) !== (lb === 2)) return la === 2 ? 1 : -1;
    const pa = _familyPriority(a), pb = _familyPriority(b);
    if (pa !== pb) return pb - pa;
    if (la !== lb) return la - lb;
    return (a.end || a.start || "").localeCompare(b.end || b.start || "")
      || (a.start || "").localeCompare(b.start || "");
  }));
  const hero = combined.slice(0, 5).filter(p => !_tooOldForChild(p));   // 맨 뒤로 밀렸으므로 앞에서부터 이어진다
  const tail = combined.slice(hero.length);

  // 사전 예약 — D-7 (urgent) + D-30 (full) 두 단계.
  // 기준일은 target(기본 토요일)이 아닌 실제 오늘 — 목·금 저녁에 주말을 계획할 때도
  // 금요일 마감 건이 보여야 하므로. / Reference is the real today, not the target Saturday.
  const today = new Date();
  const reservationsUrgent = _bookingPool(combined, 7, today);
  const reservations = _bookingPool(combined, 30, today);

  // 오늘 발매 ("🆕 오늘 티켓 오픈") — booking_opens_at == 실제 오늘 (target 날짜 아님)
  // 출처만 다른 같은 행사가 둘 다 오늘 발매면 한 줄·한 건으로 (앞쪽 = 정렬상 우선인 것 유지)
  // Collapse cross-source duplicates so one event counts and renders once.
  const todayIso = _localIso(today);
  const opensToday = _uniqueEvents(combined.filter(p => p.booking_opens_at === todayIso));

  const season = (window.__seasonal?.months || {})[month];
  const isToday = target.toDateString() === today.toDateString();
  const days = ["일", "월", "화", "수", "목", "금", "토"];
  // 토요일이면 주말 이틀을 함께 표기 (일요일 행사도 "곧 시작"으로 같이 보이므로)
  const sun = new Date(target); sun.setDate(sun.getDate() + 1);
  const heroDate = target.getDay() === 6
    ? `${isToday ? "오늘부터 " : ""}주말 ${target.getMonth() + 1}/${target.getDate()}(토)~${sun.getMonth() + 1}/${sun.getDate()}(일)`
    : isToday ? "오늘" : `${target.getMonth() + 1}월 ${target.getDate()}일 (${days[target.getDay()]})`;
  const heroSub = season?.title || "부산 여행";

  const topBar = `<div class="highlight-hero">
    <div class="hh-date">${escape(heroDate)} · 부산</div>
    <div class="hh-sub">${escape(heroSub)} · 추천 ${combined.length}건${reservations.length ? ` · ${icon("ph-calendar-check")} 사전예약 ${reservations.length}` : ""}</div>
  </div>`;

  // ⓪ 상단 긴급 알림 — D-7 이내 실제 마감 + 오늘 발매 (중복 제거)
  // 각 항목은 <button> 이라 탭·키보드(Tab/Enter)로 상세 열기 가능 (클릭 연결은 아래 .urg-item)
  // Each item is a <button> so it opens the detail on tap or keyboard (wired via .urg-item below).
  let urgentAlertHTML = "";
  // 실제 마감일이 확인된 것만 '마감' 상자에 — 시작일은 마감이 아니다(그건 아래 '사전 예약'에 있다)
  // Only confirmed deadlines here; start dates are not deadlines and stay in the reservation section.
  const urgentList = _urgentBookingList(reservationsUrgent.filter(x => x.refKind === "마감"), opensToday);
  if (urgentList.length || opensToday.length) {
    const itemHTML = ({ poi, idx, daysTo, refKind }) => {
      const grp = _bookingCategoryGroup(poi);
      const dLabel = daysTo === 0 ? "오늘" : `D-${daysTo}`;
      return `<li><button type="button" class="urg-item" data-idx="${idx}"><strong>${dLabel}</strong> <span class="urg-cat">${iconLabeled(grp.icon, grp.short)}</span> ${escape(poi.title.slice(0, 40))} <span class="urg-kind">${refKind}</span></button></li>`;
    };
    // 예매 시작일은 연례 축제 캘린더로 어림한 값이 많다(booking_opens_estimated) → 그때는 '예상'이라고 쓴다
    const top = urgentList.slice(0, 5);
    const deadlineHTML = top.map(itemHTML).join("");
    const opensHTML = opensToday.slice(0, 3).map(p =>
      `<li class="urg-opens"><button type="button" class="urg-item" data-idx="${combined.indexOf(p)}"><strong>${icon("ph-sparkle")} ${p.booking_opens_estimated ? "예매 시작 예상" : "오늘 발매"}</strong> ${escape(p.title.slice(0, 40))}</button></li>`
    ).join("");
    // 5건 밖의 나머지는 D-7 풀(reservationsUrgent) → D-30 풀(reservations)의 부분집합이라 아래 '사전 예약' 섹션에 전부 있다.
    // 그 섹션으로 이동하는 버튼(클릭 연결은 아래, 바로가기 칩과 같은 scrollIntoView). 섹션이 없으면 버튼도 없다.
    // The rest (D-7 pool ⊂ D-30 pool) all live in the reservation section → a button that scrolls there.
    const moreUrgent = urgentList.length - 5;
    const urgMoreHTML = moreUrgent > 0 && reservations.length
      ? `<button type="button" class="urg-more"><span>+${moreUrgent}건 더 — '사전 예약'에서 모두 보기</span>${icon("ph-caret-right")}</button>`
      : "";
    urgentAlertHTML = `<div class="urgent-alert">
      <div class="urg-title">${icon("ph-siren")}<span>이번주 마감·발매 ${urgentList.length + opensToday.length}건</span></div>
      <ul class="urg-list">${deadlineHTML}${opensHTML}</ul>
      ${urgMoreHTML}
    </div>`;
  }

  // ① AI Pick
  const aiTargets = [];
  const aiPickHTML = renderAiPickCard(target, combined, aiTargets);

  // ② Hero Top 3
  let heroHTML;
  if (hero.length) {
    heroHTML = `<div class="highlight-section hl-hero-section" data-nav="추천" data-nav-icon="ph-star">
      <div class="hs-title">${icon("ph-star")}<span>${isToday ? "오늘의" : "이 날의"} 추천 Top ${hero.length}</span></div>
      <div class="hero-grid">
        ${hero.map((p, i) => heroCardHTML(p, i, target)).join("")}
      </div>
    </div>`;
  } else {
    heroHTML = `<div class="highlight-section">
      <div class="hs-title">${icon("ph-confetti")}<span>이 날짜 주목할 행사 없음</span></div>
      <div class="hs-note">${icon("ph-calendar-blank")} 다른 날을 선택하거나 달력에서 다가오는 날짜를 눌러보세요.</div>
    </div>`;
  }

  // ③ 🔥 인기 맛집 TOP 10 (popularity_score 기반)
  const popularFood = _popularFoodPool(10, target);
  const _foodPoolSize = (window.__data?.places?.places || [])
    .filter(p => (p.category === "food" || p.category === "cafe") && (p.popularity_score || 0) > 0).length;
  const popularFoodHTML = popularFood.length >= 3
    ? `<div class="highlight-section popular-section" data-nav="맛집" data-nav-icon="ph-fire">
        <div class="hs-title">${icon("ph-fire")}<span>오늘의 인기 맛집·카페 ${popularFood.length}곳</span></div>
        <div class="hs-note">${icon("ph-arrows-clockwise")} 매일 새로 추천 · 부산 전역 ${_foodPoolSize}곳 중 · 네이버 블로그 언급 수 + 평점 기반 · ${target.getDay() === 6 ? "주말 이틀 다" : "이 날"} 쉬는 곳은 뺐어요</div>
        <div class="popular-grid">${popularFood.map((p, i) => _popularItemHTML(p, i, "food")).join("")}</div>
      </div>`
    : "";

  // ④ 🎭 이번주 공연/전시 TOP 10
  const popularEvents = _popularEventsPool(target, 10);
  const popularEventsHTML = popularEvents.length >= 2
    ? `<div class="highlight-section popular-section popular-events" data-nav="공연·전시" data-nav-icon="ph-mask-happy">
        <div class="hs-title">${icon("ph-mask-happy")}<span>이번주 공연·전시 TOP ${popularEvents.length}</span></div>
        <div class="hs-note">주요 공연장·미술관 중심 · 관람연령이 안 보이는 공연은 예매 전에 확인하세요 · ${popularEvents.some(e => parseDate(e.start) && parseDate(e.start) >= new Date(target.getFullYear(), target.getMonth(), target.getDate() + 7)) ? "다가오는 3개월 포함" : "이번주 진행 중"}${window.__data?.allEventPoi?.some(e => e.source === "kopis") ? ` · 공연 정보 출처: ${escape(SOURCE_NAMES.kopis)}` : ""}</div>
        <div class="popular-grid">${popularEvents.map((p, i) => _popularItemHTML(p, i, "event")).join("")}</div>
      </div>`
    : "";

  // ⑤ 🆕 신규 추가 (식당/카페/공연/전시/축제 통합)
  const newItems = _newItemsPool();
  let newHTML = "";
  if (newItems.length) {
    const initial = 6;
    const head = newItems.slice(0, initial);
    const extra = newItems.slice(initial);
    const extraHTML = extra.length
      ? `<div class="new-extra" hidden>${extra.map((p, i) => _newItemHTML(p, i + initial)).join("")}</div>
         ${moreBtnHTML("new-more", "new", `+${extra.length}건 더 보기`)}`
      : "";
    newHTML = `<div class="highlight-section new-section" data-nav="신규" data-nav-icon="ph-sparkle">
      <div class="hs-title">${icon("ph-sparkle")}<span>새로 추가된 곳 ${newItems.length}건 — 공연·전시·식당·카페</span></div>
      <div class="hs-note">최근 2주 신규 등록 행사 + 네이버 동네 신상 (카테고리별 라운드로빈 다양화)</div>
      <div class="new-grid">${head.map((p, i) => _newItemHTML(p, i)).join("")}</div>
      ${extraHTML}
    </div>`;
  }

  // ④ D-30 사전 예약 — 카테고리 그룹화 (축제 > 전시 > 공연)
  let reservationHTML = "";
  if (reservations.length) {
    const grouped = { festival: [], exhibition: [], performance: [], other: [] };
    for (const r of reservations) {
      const g = _bookingCategoryGroup(r.poi);
      grouped[g.key].push(r);
    }
    const groupHTML = ["festival", "exhibition", "performance", "other"].map(key => {
      const items = grouped[key];
      if (!items.length) return "";
      const grp = _bookingCategoryGroup(items[0].poi);
      const expanded = key !== "performance"; // 공연은 기본 접힘 (사용자 결정: 축제 위주)
      return `<details class="reservation-group" ${expanded ? "open" : ""}>
        <summary>${icon(grp.icon)} ${grp.label} · ${items.length}건</summary>
        <div class="chip-list">${items.map(({ poi, idx, daysTo, refKind }) =>
          reservationChipHTML(poi, idx, daysTo, refKind)
        ).join("")}</div>
      </details>`;
    }).join("");
    reservationHTML = `<div class="highlight-section reservation-section" data-nav="예약" data-nav-icon="ph-calendar-check">
      <div class="hs-title">${icon("ph-calendar-check")}<span>사전 예약 권장 · D-30 이내 ${reservations.length}건</span></div>
      <div class="hs-note">D-숫자는 시작일까지 남은 날 — 마감일이 확인된 것만 '마감'으로 적습니다. 공연은 접혀 있어요.</div>
      ${groupHTML}
    </div>`;
  }

  // ④ 제철
  let seasonHTML = "";
  if (season) {
    const foods = (season.foods || []).map(f =>
      `<li class="season-item" role="button" tabindex="0" data-kind="음식" data-label="${escape(f.name)}">${escape(f.name)}${f.where ? ` <span class="sm-where">@ ${escape(f.where)}</span>` : ""}</li>`
    ).join("");
    const blooms = (season.blooms || []).map(b => `<li class="season-item" role="button" tabindex="0" data-kind="꽃·봄빛" data-label="${escape(b)}">${escape(b)}</li>`).join("");
    const scenes = (season.scenes || []).map(s => `<li class="season-item" role="button" tabindex="0" data-kind="풍경" data-label="${escape(s)}">${escape(s)}</li>`).join("");
    seasonHTML = `<div class="highlight-section season-section" data-nav="제철" data-nav-icon="ph-fork-knife">
      <div class="hs-title">${icon("ph-fork-knife")}<span>${target.getMonth() + 1}월 부산 제철</span></div>
      ${foods ? `<ul class="sm-list"><li class="sm-sub">음식</li>${foods}</ul>` : ""}
      ${blooms ? `<ul class="sm-list"><li class="sm-sub">꽃·봄빛</li>${blooms}</ul>` : ""}
      ${scenes ? `<ul class="sm-list"><li class="sm-sub">계절 풍경</li>${scenes}</ul>` : ""}
    </div>`;
  }

  // 🎡 부산 근교 축제 (경남·경주) — 별도 파이프라인(window.__nearby)
  // 확정 일정 먼저, 예년 기준 추정은 뒤로 (각 그룹 안에서는 시작일 순)
  const nearbyItems = [...(window.__nearby || [])]
    .sort((a, b) => (a.estimated === true) - (b.estimated === true) || (a.start || "").localeCompare(b.start || ""))
    .slice(0, 12);
  const nearbyEstCount = nearbyItems.filter(p => p.estimated === true).length;
  const nearbyCountLabel = nearbyEstCount === 0 ? `${nearbyItems.length}곳`
    : nearbyEstCount === nearbyItems.length ? `예상 ${nearbyEstCount}곳`
    : `확정 ${nearbyItems.length - nearbyEstCount} · 예상 ${nearbyEstCount}곳`;
  let nearbyFestivalHTML = "";
  if (nearbyItems.length) {
    const initial = 6;
    const head = nearbyItems.slice(0, initial);
    const extra = nearbyItems.slice(initial);
    const extraHTML = extra.length
      ? `<div class="nearby-extra" hidden>${extra.map((p, i) => _nearbyItemHTML(p, i + initial)).join("")}</div>
         ${moreBtnHTML("nearby-more", "nearby", `+${extra.length}건 더 보기`)}`
      : "";
    nearbyFestivalHTML = `<div class="highlight-section popular-section nearby-section" data-nav="근교" data-nav-icon="ph-pinwheel">
      <div class="hs-title">${icon("ph-pinwheel")}<span>부산 근교 축제 · 경남·울산·경주 ${nearbyCountLabel}</span></div>
      <div class="hs-note">${icon("ph-map-pin")} 당일치기 여행 · 한국관광공사${nearbyEstCount ? ` · <span class="nearby-est">예상</span>은 작년 일정 기준 추정 — 가기 전 공식 공지 확인` : ""}</div>
      <div class="popular-grid">${head.map((p, i) => _nearbyItemHTML(p, i)).join("")}</div>
      ${extraHTML}
    </div>`;
  }

  // 🍜 부산 미식 가이드 (2026 부산의 맛 146곳 + 미쉐린 2026) — 별도 정적 JSON(window.__mishik)
  // data-idx 는 mishikAll 원본 인덱스(하이라이트·전체목록 공통) → 클릭 핸들러가 mishikAll[idx] 로 해석
  const mishikAll = window.__mishik || [];
  let mishikGuideHTML = "";
  if (mishikAll.length) {
    const guideUrl = "https://www.visitbusan.net/board/list.do?boardId=BBS_0000007&menuCd=DOM_000000203001000000&contentsSid=61";
    const indexed = mishikAll.map((p, i) => ({ p, i }));
    // 하이라이트: featured 우선(없으면 앞쪽) 12곳, 6 노출 + 더보기
    const hi = (indexed.filter(x => x.p.featured).length ? indexed.filter(x => x.p.featured) : indexed).slice(0, 12);
    const initial = 6;
    const head = hi.slice(0, initial);
    const extra = hi.slice(initial);
    const moreHTML = extra.length
      ? `<div class="mishik-extra" hidden>${extra.map(x => _mishikItemHTML(x.p, x.i)).join("")}</div>
         ${moreBtnHTML("mishik-more", "mishik", `+${extra.length}곳 더 보기`)}`
      : "";
    // 전체 목록: 구별 그룹 (열화 없이 확장 토글)
    const GU_ORDER = ["중구", "서구", "동구", "영도구", "부산진구", "동래구", "남구", "북구", "해운대구", "사하구", "금정구", "강서구", "연제구", "수영구", "사상구", "기장군"];
    const byGu = {};
    indexed.forEach(x => { (byGu[x.p.gugun] = byGu[x.p.gugun] || []).push(x); });
    const guKeys = GU_ORDER.filter(g => byGu[g]).concat(Object.keys(byGu).filter(g => !GU_ORDER.includes(g)));
    const fullHTML = guKeys.map(g =>
      `<div class="mishik-gu-group">
        <div class="mishik-gu-head">${escape(g)} <span>${byGu[g].length}곳</span></div>
        <div class="popular-grid">${byGu[g].map(x => _mishikItemHTML(x.p, x.i)).join("")}</div>
      </div>`).join("");
    mishikGuideHTML = `<div class="highlight-section popular-section mishik-section" data-nav="미식" data-nav-icon="ph-bowl-food">
      <div class="hs-title">${icon("ph-bowl-food")}<span>부산 미식 가이드 · 부산의 맛 ${mishikAll.length}곳</span></div>
      <div class="hs-note">${icon("ph-book-open")} 부산시 공식 '2026 부산의 맛'(146곳)·미쉐린 2026 선정 — 7/9부터 무료 배포 · <a href="${guideUrl}" target="_blank" rel="noopener">비짓부산 원본 →</a></div>
      <div class="popular-grid">${head.map(x => _mishikItemHTML(x.p, x.i)).join("")}</div>
      ${moreHTML}
      <button class="mishik-all-toggle more-btn" type="button" data-more-key="mishik-all" aria-expanded="false">${mishikAllToggleInner(false, mishikAll.length)}</button>
      <div class="mishik-all" hidden>${fullHTML}</div>
    </div>`;
  }

  // ⑤ 그 외 행사 — 기본 3건만, 나머지는 접기(더보기)
  let tailHTML = "";
  if (tail.length) {
    const initial = 3;
    // data-idx 는 combined 원본 인덱스 — tail 은 hero 바로 뒤에서 시작하므로 hero.length 만큼 밀어 준다
    const tailOffset = hero.length;
    const firstBatch = tail.slice(0, initial);
    const extra = tail.slice(initial);
    const extraHTML = extra.length
      ? `<div class="chip-extra" hidden>${extra.map((p, i) => chipHTML(p, i + initial + tailOffset, target)).join("")}</div>
         ${moreBtnHTML("chip-more", "today-tail", `+${extra.length}건 더 보기`)}`
      : "";
    tailHTML = `<div class="highlight-section tail-section">
      <div class="hs-title">${icon("ph-list-bullets")}<span>그 외 행사 ${tail.length}건</span></div>
      <div class="chip-list">${firstBatch.map((p, i) => chipHTML(p, i + tailOffset, target)).join("")}</div>
      ${extraHTML}
    </div>`;
  }

  // ⑥ STORY
  const storyHero = renderNarrativeHero();

  // 마감 알림은 주말 계획에 바로 영향 → 추천 Top 바로 아래. 섹션 바로가기 줄은 상단 요약 밑에 붙는다(sticky).
  // 페이지 제목(topBar)이 맨 위, AI 추천은 바로가기 줄 다음 첫 내용 — 제목보다 위에 그려지지 않게.
  // Page title first; the AI pick is the first content after the section nav (never above the title).
  const navSlot = `<nav class="today-nav" aria-label="섹션 바로가기"></nav>`;
  $list.innerHTML = topBar + navSlot + aiPickHTML + heroHTML + urgentAlertHTML + popularFoodHTML + popularEventsHTML + newHTML + reservationHTML + seasonHTML + nearbyFestivalHTML + mishikGuideHTML + tailHTML + storyHero;

  // 섹션 바로가기 — 실제로 렌더된 섹션만 칩으로 (데이터 없어 숨은 섹션은 자동 제외)
  const $nav = $list.querySelector(".today-nav");
  const navSections = [...$list.querySelectorAll("[data-nav]")];
  if ($nav && navSections.length >= 3) {
    $nav.innerHTML = navSections.map((s, i) =>
      `<button type="button" class="today-nav-chip" data-nav-i="${i}">${s.dataset.navIcon ? icon(s.dataset.navIcon) : ""}${escape(s.dataset.nav)}</button>`).join("");
    $nav.querySelectorAll(".today-nav-chip").forEach(btn => {
      btn.addEventListener("click", () => {
        navSections[Number(btn.dataset.navI)]?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
  } else if ($nav) {
    $nav.remove();
  }

  // 이번주 마감 상자의 '+N건 더' → '사전 예약' 섹션으로 이동(바로가기 칩과 같은 스크롤) + 접힌 묶음(공연 등)을 펼쳐 전부 보이게
  // "+N more" in the weekly box → scroll to the reservation section (same as the nav chips) and open its collapsed groups.
  const urgMore = $list.querySelector(".urg-more");
  const resSection = $list.querySelector(".reservation-section");
  if (urgMore && resSection) {
    urgMore.addEventListener("click", () => {
      resSection.querySelectorAll("details").forEach(d => { d.open = true; });
      resSection.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  // 🔥/🎭 인기 카드 클릭 → showDetail
  $list.querySelectorAll(".popular-card").forEach(btn => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.idx);
      const kind = btn.dataset.kind;
      const item = kind === "food" ? popularFood[idx] : kind === "nearby" ? nearbyItems[idx] : kind === "mishik" ? mishikAll[idx] : popularEvents[idx];
      if (item) showDetail(item);
    });
  });

  // 🆕 신규 카드 클릭 → showDetail (places/events 의 원래 객체 사용)
  $list.querySelectorAll(".new-card").forEach(btn => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.idx);
      const item = newItems[idx];
      if (item) showDetail(item);
    });
  });
  // 🤖 AI 추천·코스 항목 클릭 → 사이트 내 행사/장소 상세
  $list.querySelectorAll(".ai-link").forEach(btn => {
    btn.addEventListener("click", () => {
      const item = aiTargets[Number(btn.dataset.ai)];
      if (item) showDetail(item);
    });
  });
  // 신규 더보기
  const newMoreBtn = $list.querySelector(".new-more");
  if (newMoreBtn) {
    newMoreBtn.addEventListener("click", () => {
      const ext = $list.querySelector(".new-extra");
      if (ext) ext.hidden = false;
      newMoreBtn.remove();
    });
  }
  // 근교 축제 더보기
  const nearbyMoreBtn = $list.querySelector(".nearby-more");
  if (nearbyMoreBtn) {
    nearbyMoreBtn.addEventListener("click", () => {
      const ext = $list.querySelector(".nearby-extra");
      if (ext) ext.hidden = false;
      nearbyMoreBtn.remove();
    });
  }
  // 미식 가이드 더보기
  const mishikMoreBtn = $list.querySelector(".mishik-more");
  if (mishikMoreBtn) {
    mishikMoreBtn.addEventListener("click", () => {
      const ext = $list.querySelector(".mishik-extra");
      if (ext) ext.hidden = false;
      mishikMoreBtn.remove();
    });
  }
  // 미식 가이드 전체 146곳 구별 보기 토글
  const mishikAllToggle = $list.querySelector(".mishik-all-toggle");
  if (mishikAllToggle) {
    mishikAllToggle.addEventListener("click", () => {
      const full = $list.querySelector(".mishik-all");
      if (!full) return;
      const open = !full.hidden;
      full.hidden = open;
      mishikAllToggle.innerHTML = mishikAllToggleInner(!open, (window.__mishik || []).length);
      mishikAllToggle.setAttribute("aria-expanded", String(!open));
    });
  }


  // Hero + chip + 긴급 알림 항목 클릭 → POI 상세
  $list.querySelectorAll(".hero-card, .chip, .urg-item").forEach(btn => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.idx);
      const poi = combined[idx];
      if (poi) showDetail(poi);
    });
  });

  // 제철(음식/꽃/풍경) 클릭 → 관련 장소 + 검색
  $list.querySelectorAll(".season-item").forEach(el => {
    const open = () => showSeasonalDetail(el.dataset.label, el.dataset.kind);
    el.addEventListener("click", open);
    el.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); }
    });
  });

  // 칩 더 보기 펼치기
  const moreBtn = $list.querySelector(".chip-more");
  if (moreBtn) {
    moreBtn.addEventListener("click", () => {
      const extra = $list.querySelector(".chip-extra");
      if (extra) extra.hidden = false;
      moreBtn.remove();
    });
  }

  // 월간 STORY 클릭 → 읽을거리 탭
  const storyEl = $list.querySelector(".narrative-hero");
  if (storyEl) {
    const goBlog = () => {
      const btn = document.querySelector('.tab[data-view="read"]');
      if (btn) btn.click();
    };
    storyEl.addEventListener("click", goBlog);
    storyEl.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); goBlog(); }
    });
  }
}

// 행사 배지 — 실제 날짜로 쓴다: "12/26(토) 하루" / "12/27(일) 시작" / "1/10까지" / "오늘 종료".
// 전엔 고른 날짜(토요일)에서 센 "D-1" 이라 목요일에 보면 하루 뒤로 읽혔다.
// Real dates instead of D-x counted from the selected day (which misread on Thu/Fri).
function _dBadge(p, target) {
  const start = parseDate(p.start);
  const end = parseDate(p.end) || start;
  if (!start) return "";
  const todayIso = _localIso(new Date());
  if (+start === +end) return _localIso(start) === todayIso ? "오늘 하루" : `${_mdw(start)} 하루`;
  if (p._k === "active") {
    return _localIso(end) === todayIso ? "오늘 종료" : `${end.getMonth() + 1}/${end.getDate()}까지`;
  }
  return _localIso(start) === todayIso ? "오늘 시작" : `${_mdw(start)} 시작`;
}

function heroCardHTML(p, idx, target) {
  const img = p.image;
  const tags = (p.hero_tags || []).slice(0, 2);
  const age = _ageLabel(p);
  // 관람연령을 모르는 공연에는 '가족' 이라고 쓰지 않는다 (KOPIS 가 아동 공연으로 분류한 것은 예외)
  // Don't call a show family-friendly when its age limit is unknown, unless KOPIS files it under children's shows.
  const familyKnown = p.category !== "performance" || p.min_age != null || p.for_kids;
  const familyTag = familyKnown && _isFamilyEvent(p) ? `<span class="hc-tag hc-tag-family">${icon("ph-users-three")} 가족</span>` : "";
  const ageTag = age ? `<span class="hc-tag">${escape(age)}</span>` : "";
  const tagHTML = tags.length || familyTag || ageTag
    ? `<div class="hc-tags">${familyTag}${ageTag}${tags.map(t => `<span class="hc-tag">${escape(t)}</span>`).join("")}</div>`
    : "";
  const dBadge = _dBadge(p, target);
  const venue = _venueText(p) || p.address || "";
  const times = p.showtimes || p.hours;
  const start = (p.start || "").slice(5);
  const end = (p.end || "").slice(5);
  const dateRange = start && end && end !== start ? `${start}~${end}`
                  : start ? start : "";
  const imgHTML = img
    ? `<img class="hc-img" src="${escape(img)}" alt="" loading="lazy" onerror="this.style.display='none'">`
    : `<div class="hc-img hc-img-placeholder">${icon("ph-confetti")}</div>`;
  const activeClass = p._k === "active" ? " is-active" : "";
  return `<button class="hero-card${activeClass}" data-idx="${idx}">
    <div class="hc-media">
      ${imgHTML}
      ${dBadge ? `<span class="hc-dbadge">${escape(dBadge)}</span>` : ""}
    </div>
    <div class="hc-body">
      ${tagHTML}
      <h3 class="hc-title">${escape(p.title || "(제목 없음)")}</h3>
      <div class="hc-meta">${escape(dateRange)}${venue ? " · " + escape(venue) : ""}</div>
      ${times ? `<div class="hc-meta">${icon("ph-clock")} ${escape(String(times).slice(0, 60))}</div>` : ""}
    </div>
  </button>`;
}

// 진행 중 행사의 남은 날(종료일 − 기준일, 0 = 오늘 종료). 진행 중이 아니거나 날짜가 없으면 null.
// Days left for an ongoing event (0 = ends today); null when not ongoing or undated.
function _activeDaysLeft(p, target) {
  if (p._k !== "active") return null;
  const start = parseDate(p.start);
  const end = parseDate(p.end) || start;
  if (!end) return null;
  const t = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  return Math.max(0, Math.round((end - t) / 86400000));
}

function chipHTML(p, idx, target) {
  const dBadge = _dBadge(p, target);
  const activeClass = p._k === "active" ? " is-active" : "";
  // 진행 중인데 남은 날 0~3(오늘 종료·D-1~D-3) → 마감 임박 배지(danger 톤, 명세 3.3)
  const left = _activeDaysLeft(p, target);
  const endingClass = left !== null && left <= 3 ? " chip-d--ending" : "";
  return `<button class="chip${activeClass}" data-idx="${idx}">
    ${dBadge ? `<span class="chip-d${endingClass}">${escape(dBadge)}</span>` : ""}
    <span class="chip-title">${escape(p.title || "(제목 없음)")}</span>
  </button>`;
}

// Phase C — D-30 마일스톤 색상 차별화 (D-7 빨강 / D-14 주황 / D-30 마젠타)
function reservationChipHTML(p, idx, daysTo, refKind) {
  const mile = daysTo <= 7 ? "d-7" : daysTo <= 14 ? "d-14" : "d-30";
  return `<button class="chip chip-reservation chip-${mile}" data-idx="${idx}">
    <span class="chip-d chip-d-${mile}">${daysTo === 0 ? "오늘" : `D-${daysTo}`}${refKind === "마감" ? " 마감" : ""}</span>
    <span class="chip-title">${escape(p.title || "(제목 없음)")}</span>
  </button>`;
}

// ───────── Phase 2: 선택 날짜 헤드라인 배지 (날씨 + 행사·제철 카운트) ─────────
function renderDateBadge(target, active, upcoming) {
  const $badge = document.getElementById("date-badge");
  if (!$badge) return;
  const label = `${target.getMonth() + 1}/${target.getDate()} (${_DOW[target.getDay()]})`;

  const parts = [`<span class="db-date">${icon("ph-calendar-blank")} ${escape(label)}</span>`];
  // 날씨 아이콘은 글자 없이 뜻을 전하므로 role=img + aria-label
  const wx = _badgeWeatherHTML(target);
  if (wx) parts.push(`<span class="db-sep">·</span><span class="db-weather">${wx}</span>`);
  const month = String(target.getMonth() + 1).padStart(2, "0");
  const season = (window.__seasonal?.months || {})[month];
  const seasonCount = season
    ? ((season.foods?.length || 0) + (season.blooms?.length || 0) + (season.scenes?.length || 0))
    : 0;
  // C1: 라벨 명확화 — 진행중 / 임박(2개월내) / 제철 분리 표시
  const activeN = active || 0, upcomingN = upcoming || 0;
  const bits = [];
  if (activeN) bits.push(`진행중 ${activeN}`);
  if (upcomingN) bits.push(`임박 ${upcomingN}`);
  if (!bits.length) bits.push("행사 0");
  const eventsStr = `${icon("ph-confetti")} ${bits.join(" · ")}`;
  const seasonStr = seasonCount ? ` · ${icon("ph-fork-knife")} 제철 ${seasonCount}가지` : "";
  parts.push(`<span class="db-sep">·</span><span class="db-stats">${eventsStr}${seasonStr}</span>`);

  $badge.innerHTML = parts.join("");
  $badge.hidden = false;
}

function openCustomDatePicker(chipBtn) {
  const input = document.createElement("input");
  input.type = "date";
  const t = new Date();
  input.min = _localIso(t);   // toISOString 은 UTC 라 오전 9시 전엔 어제가 된다
  const max = new Date(t); max.setDate(t.getDate() + 10);
  input.max = _localIso(max);
  input.className = "date-picker-input";   // 위치·모양은 style.css (.date-picker-input)
  input.setAttribute("aria-label", "날짜 선택");
  document.body.appendChild(input);
  input.focus();
  if (typeof input.showPicker === "function") input.showPicker();
  input.addEventListener("change", () => {
    if (!input.value) return;
    const [y, m, d] = input.value.split("-").map(Number);
    const target = new Date(y, m - 1, d);
    const label = input.value.slice(5);
    input.remove();
    _runAfterDetailClosed(() => {   // 상세가 열려 있으면 먼저 닫고 날짜를 바꾼다
      setActiveDateChip(chipBtn);
      chipBtn.innerHTML = `${icon("ph-calendar-blank")} ${escape(label)}`;
      applyDateFilter(target);
      refreshWeatherBadges(target);
    });
  });
  input.addEventListener("blur", () => setTimeout(() => input.remove(), 200));
}

// ───────── 지도 탭 시트 — 손가락을 따라오는 드래그 + --sheet-visible (모바일 <900px) ─────────
// 상태 클래스 sheet-full / sheet-half / sheet-peek 이 단일 진실원(다른 코드는 classList 로 바꾼다).
// 드래그 중에만 인라인 transform, 놓으면 지우고 클래스만 바꾼다 → 이동 애니메이션은 CSS transition.
// Map-tab sheet: finger-following drag; classes stay the source of truth, inline transform only while dragging.
const _SHEET_STATES = ["sheet-full", "sheet-half", "sheet-peek"];   // 위 → 아래 (translateY 작은 순)
let _desktopMql = null;
let _svRaf = 0, _svUntil = 0;
function _isDesktop() {
  if (!_desktopMql && typeof window.matchMedia === "function") _desktopMql = window.matchMedia("(min-width: 900px)");
  return !!_desktopMql?.matches;
}
function _setSheetState(sheet, cls) {
  for (const c of _SHEET_STATES) if (c !== cls) sheet.classList.remove(c);
  sheet.classList.add(cls);
}

// --sheet-visible = 화면 아래 끝 ~ 시트 윗변 거리(px) — CSS 가 FAB 를 그 위 12px 에 띄운다.
// 지도 탭에서 그 값이 화면 55% 를 넘으면 body.sheet-tall (CSS 가 FAB 숨김). 데스크톱은 0px · sheet-tall 없음.
// --sheet-visible: viewport bottom → sheet top (px). body.sheet-tall when > 55% on the map tab. Desktop: 0, never tall.
function _writeSheetVisible() {
  const sheet = document.getElementById("sheet");
  if (!sheet) return;
  const root = document.documentElement;
  const b = document.body;
  if (_isDesktop()) {
    root.style.setProperty("--sheet-visible", "0px");
    b.classList.remove("sheet-tall");
    return;
  }
  const vh = window.innerHeight;
  const vis = Math.max(0, Math.round(vh - sheet.getBoundingClientRect().top));
  root.style.setProperty("--sheet-visible", `${vis}px`);
  b.classList.toggle("sheet-tall", b.dataset.view === "map" && vis > vh * 0.55);
}
// ms 동안 매 프레임 갱신 (상태 클래스가 바뀐 뒤 CSS transition 이 도는 동안 FAB 가 따라오게)
function _followSheetVisible(ms = 450) {
  _svUntil = Math.max(_svUntil, performance.now() + ms);
  if (_svRaf) return;
  const tick = () => {
    _svRaf = 0;
    _writeSheetVisible();
    if (performance.now() < _svUntil) _svRaf = requestAnimationFrame(tick);
  };
  _svRaf = requestAnimationFrame(tick);
}
function observeSheetVisible() {
  const sheet = document.getElementById("sheet");
  if (!sheet) return;
  if (typeof MutationObserver === "function") {
    new MutationObserver(() => _followSheetVisible()).observe(sheet, { attributes: true, attributeFilter: ["class"] });
    new MutationObserver(() => _followSheetVisible()).observe(document.body, { attributes: true, attributeFilter: ["data-view"] });
  }
  sheet.addEventListener("transitionend", e => { if (e.target === sheet) _writeSheetVisible(); });
  window.addEventListener("resize", () => _followSheetVisible(150));
  // 시트 높이 자체가 바뀌는 경우(상단바 높이 --topbar-h 변화 등)
  if (typeof ResizeObserver === "function") new ResizeObserver(() => _writeSheetVisible()).observe(sheet);
  _isDesktop();
  _desktopMql?.addEventListener?.("change", _writeSheetVisible);
  _writeSheetVisible();
}

// 핸들·머리글 빈 곳에서 끌기(버튼·링크·입력·필터 칩 위는 무시). 6px 넘게 움직여야 드래그 시작.
// 놓을 때 최근 ~80ms 속도가 0.5px/ms 넘으면 그 방향 다음 단계, 아니면 가장 가까운 단계(full 0 · half 50% · peek 높이−--sheet-peek-h).
// 핸들을 톡 누르면 peek → half → full → peek. pointercancel·lostpointercapture(손가락이 화면 밖) 도 놓은 것으로 처리.
function enableSheetDrag() {
  const sheet = document.getElementById("sheet");
  const handle = sheet?.querySelector(".sheet-handle");
  const header = sheet?.querySelector(".sheet-header");
  if (!sheet || !handle) return;
  // 세로 제스처를 브라우저 스크롤·당겨서 새로고침이 가져가지 않게 (머리글의 가로 칩 스크롤은 유지)
  handle.style.touchAction = "none";
  if (header) header.style.touchAction = "pan-x";
  const SKIP = "button, a, input, select, textarea, label, summary, [role='button'], .filter-row";
  let drag = null;

  const canDrag = () => !_isDesktop() && document.body.dataset.view === "map";
  const snapOffsets = () => {
    const h = sheet.offsetHeight;
    let peekH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sheet-peek-h")) || 0;
    if (!peekH && header) peekH = header.getBoundingClientRect().bottom - sheet.getBoundingClientRect().top;
    const peek = Math.max(0, Math.round(h - peekH));
    return { "sheet-full": 0, "sheet-half": Math.min(peek, Math.round(h * 0.5)), "sheet-peek": peek };
  };
  const currentOffset = () => {
    const t = getComputedStyle(sheet).transform;
    if (!t || t === "none") return 0;
    try { return new DOMMatrixReadOnly(t).m42; } catch { return 0; }
  };

  function onDown(e) {
    if (drag || !canDrag()) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (e.target.closest?.(SKIP)) return;
    drag = { id: e.pointerId, el: e.currentTarget, y0: e.clientY, base: 0, y: 0, offs: null, moved: false,
             samples: [{ t: e.timeStamp, y: e.clientY }] };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* 캡처 불가 — 이동은 그대로 처리 */ }
    if (e.pointerType === "mouse") e.preventDefault();   // 마우스로 끌 때 글자 선택 방지
  }
  function onMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const dy = e.clientY - drag.y0;
    if (!drag.moved) {
      if (Math.abs(dy) < 6) return;
      drag.moved = true;
      drag.offs = snapOffsets();
      drag.base = currentOffset();   // transition 도중이면 그 위치에서 잡는다
      sheet.style.transition = "none";
    }
    drag.y = Math.min(drag.offs["sheet-peek"], Math.max(0, drag.base + dy));
    sheet.style.transform = `translate3d(0, ${drag.y}px, 0)`;
    drag.samples.push({ t: e.timeStamp, y: e.clientY });
    while (drag.samples.length > 2 && e.timeStamp - drag.samples[0].t > 120) drag.samples.shift();
    _followSheetVisible(0);
  }
  function onEnd(e, cancelled) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    try { if (d.el.hasPointerCapture?.(d.id)) d.el.releasePointerCapture(d.id); } catch { /* 이미 풀림 */ }
    if (!d.moved) {
      if (!cancelled && d.el === handle && canDrag()) {
        const cur = _SHEET_STATES.find(c => sheet.classList.contains(c)) || "sheet-peek";
        _setSheetState(sheet, cur === "sheet-peek" ? "sheet-half" : cur === "sheet-half" ? "sheet-full" : "sheet-peek");
      }
      return;
    }
    if (!cancelled) d.samples.push({ t: e.timeStamp, y: e.clientY });
    // 최근 ~80ms 속도 (px/ms, + = 아래로)
    const last = d.samples[d.samples.length - 1];
    const first = d.samples.find(s => last.t - s.t <= 80) || last;
    const dt = last.t - first.t;
    const v = !cancelled && dt > 0 ? (last.y - first.y) / dt : 0;
    const offs = d.offs;
    let target;
    if (Math.abs(v) > 0.5) {
      target = v > 0
        ? (_SHEET_STATES.find(c => offs[c] > d.y + 1) || "sheet-peek")
        : ([..._SHEET_STATES].reverse().find(c => offs[c] < d.y - 1) || "sheet-full");
    } else {
      target = _SHEET_STATES.reduce((a, c) => (Math.abs(offs[c] - d.y) < Math.abs(offs[a] - d.y) ? c : a), "sheet-full");
    }
    // 인라인 스타일을 지우고 클래스만 → CSS transition 이 지금 위치에서 목표 단계로 이어 준다
    sheet.style.transform = "";
    sheet.style.transition = "";
    _setSheetState(sheet, target);
    _followSheetVisible();
  }
  for (const el of [handle, header].filter(Boolean)) {
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", e => onEnd(e, false));
    el.addEventListener("pointercancel", e => onEnd(e, true));
    el.addEventListener("lostpointercapture", e => onEnd(e, true));
  }
}

function resolvePreset(preset) {
  const now = new Date();
  const d = new Date(now);
  if (preset === "today") return d;
  if (preset === "tomorrow") { d.setDate(d.getDate() + 1); return d; }
  if (preset === "weekend") {
    // 이번 주말 = 이번 주 토요일. 일요일엔 "오늘(일)"이 아직 이번 주말이다 (전엔 다음 주 토요일로 넘어갔음).
    const day = d.getDay();
    if (day !== 0) d.setDate(d.getDate() + (6 - day));
    return d;
  }
  if (preset === "next-weekend") {
    // 다음 주말 = 이번 주말 토요일 + 7일 (일요일 기준이면 바로 다음 토요일)
    const day = d.getDay();
    d.setDate(d.getDate() + (day === 0 ? 6 : 6 - day + 7));
    return d;
  }
  return null;
}

// 첫 화면 기본 날짜 — 목~일에 열면 "이번 주말"부터 보여준다.
// 주인은 서울 근무 후 금요일 밤 부산 귀가 → 목·금에 주말 계획을 세우고, 토·일엔 당일 결정.
// Default to "this weekend" Thu–Sun: the owner plans the weekend on Thu/Fri.
function defaultPreset(now = new Date()) {
  const day = now.getDay();
  return day === 0 || day >= 4 ? "weekend" : "today";
}

function escape(s) {
  return String(s || "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

// ───────── Phase 1: 빈 카테고리 필터 비활성 ─────────
function lockEmptyFilters() {
  document.querySelectorAll(".filter-chip[data-cat]").forEach(btn => {
    const cat = btn.dataset.cat;
    const arr = allMarkers[cat];
    const n = arr ? arr.length : 0;
    if (n === 0) {
      btn.classList.add("is-empty");
      btn.title = "데이터 준비 중";
      btn.setAttribute("aria-pressed", "false");
      btn.disabled = true;
      if (clusterers[cat]) clusterers[cat].setMap(null);
    }
  });
}

// ─── PWA 앱 설치 (v3.9) ────────────────────────────────────────────
// 1) Service Worker 등록 — Chrome installable 판정 조건
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).catch(err => {
      console.warn("[busan-travel] SW register failed:", err);
    });
  });
}

// 2) Install 버튼 — Chrome/Edge 는 beforeinstallprompt, iOS 는 모달 가이드
// 카톡/네이버앱/페북/인스타 webview 는 install API 자체가 없어서 헛 instruction 안내 회피.
function isInAppBrowser() {
  const ua = navigator.userAgent || "";
  return /KAKAOTALK|FB_IAB|FBAN|FBAV|Instagram|Line\/|NAVER\(inapp/i.test(ua);
}

function setupInstallButton() {
  const btn = document.getElementById("install-app");
  if (!btn) return;

  // 이미 설치된 사용자 (PWA standalone 모드) 에서는 표시 X
  const isStandalone = window.matchMedia("(display-mode: standalone)").matches
    || window.navigator.standalone === true;
  if (isStandalone) return;

  // 카톡 등 인앱 브라우저 — install 불가 → 버튼 숨기고 hint 표시
  if (isInAppBrowser()) {
    btn.hidden = true;
    const hint = document.getElementById("install-hint");
    if (hint) hint.hidden = false;
    return;
  }

  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;

  if (isIOS) {
    // iOS Safari — beforeinstallprompt 미지원, 시각 가이드 모달
    btn.hidden = false;
    btn.addEventListener("click", showIosInstallModal);
    return;
  }

  // Chrome/Edge/Samsung Internet — beforeinstallprompt
  let deferredPrompt = null;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    btn.hidden = false;
  });

  btn.addEventListener("click", async () => {
    if (!deferredPrompt) {
      // 이벤트가 아직 없거나 이미 소비됨 — Chrome 의 native UI 가이드
      showGenericInstallModal();
      return;
    }
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    deferredPrompt = null;
    if (outcome === "accepted") btn.hidden = true;
  });

  // 설치 완료 → 버튼 숨김
  window.addEventListener("appinstalled", () => {
    btn.hidden = true;
    deferredPrompt = null;
  });
}

function showIosInstallModal() {
  const modal = document.createElement("div");
  modal.className = "ios-install-modal";
  modal.innerHTML = `
    <div class="iim-backdrop"></div>
    <div class="iim-card">
      <h3>${icon("ph-device-mobile")} 홈 화면에 추가하기</h3>
      <ol>
        <li>Safari 하단 <strong>공유 버튼 (${icon("ph-export")})</strong> 탭</li>
        <li>목록에서 <strong>"홈 화면에 추가"</strong> 선택</li>
        <li><strong>"추가"</strong> 탭 — 끝!</li>
      </ol>
      <p class="iim-hint">${icon("ph-push-pin")} Chrome 등 다른 브라우저는 Safari 로 열어야 설치 가능해요.</p>
      <button class="iim-close" type="button">알겠어요</button>
    </div>
  `;
  document.body.appendChild(modal);
  const close = () => modal.remove();
  modal.querySelector(".iim-close").addEventListener("click", close);
  modal.querySelector(".iim-backdrop").addEventListener("click", close);
}

function showGenericInstallModal() {
  const modal = document.createElement("div");
  modal.className = "ios-install-modal";
  modal.innerHTML = `
    <div class="iim-backdrop"></div>
    <div class="iim-card">
      <h3>${icon("ph-device-mobile")} 앱처럼 설치하기</h3>
      <ol>
        <li>주소창 우측의 <strong>설치 아이콘</strong> 또는 메뉴 (${icon("ph-dots-three-vertical")})</li>
        <li><strong>"앱 설치"</strong> 또는 <strong>"홈 화면에 추가"</strong> 선택</li>
        <li>확인 — 별도 창/아이콘으로 사용 가능</li>
      </ol>
      <p class="iim-hint">${icon("ph-push-pin")} 안드로이드 Chrome 또는 데스크톱 Chrome/Edge 권장.</p>
      <button class="iim-close" type="button">알겠어요</button>
    </div>
  `;
  document.body.appendChild(modal);
  const close = () => modal.remove();
  modal.querySelector(".iim-close").addEventListener("click", close);
  modal.querySelector(".iim-backdrop").addEventListener("click", close);
}

// (setupInstallButton 은 파일 끝 init() 바로 앞에서 한 번만 부른다 — 두 번 부르면 클릭 핸들러가 2개 붙어 안내 창이 겹쳐 뜬다)
// setupInstallButton runs once, just before init() at the end of the file (twice = two click handlers).

// Step 2 Wave 2 — content detail view (read 탭에서 진입 또는 /content/{slug} deep link)
async function showContentDetail(slugOrContent) {
  const slug = typeof slugOrContent === "string" ? slugOrContent : slugOrContent?.slug;
  if (!slug) return;
  // 출처(push/pop/route)는 await 전에 잡아 둔다. 기다리는 사이 다른 상세가 열리거나 닫히면 이 결과는 버린다.
  // Capture the open context before awaiting; drop the result if another detail opened/closed meanwhile.
  const opts = { ..._detailCtx, key: `content:${slug}`, url: `/content/${slug}`, reopen: () => showContentDetail(slug) };
  const token = ++_detail.seq;
  let detail;
  try {
    detail = await fetchJson(`./data/content/${slug}.json`);
  } catch {
    if (token !== _detail.seq) return;
    openDetail(_detailHeader() + `<div class="card"><div class="card-meta">콘텐츠를 찾을 수 없습니다 — '${escape(slug)}'</div></div>`, opts);
    return;
  }
  if (token !== _detail.seq) return;
  const aiPanel = detail.ai_assisted
    ? `<div class="ai-disclosure-panel" role="note">${icon("ph-robot")} <strong>AI 보조 작성</strong> — ${escape(detail.ai_disclosure || "AI 가 다중 출처를 합성해 작성")}. <a href="/ai-disclosure">정책</a></div>`
    : "";
  const tagsHTML = (detail.tags || []).map(t => `<span class="content-tag">${escape(t)}</span>`).join(" ");
  const date = (detail.published_at || "").slice(0, 10);
  openDetail(_detailHeader() + `
    <article class="content-detail">
      ${aiPanel}
      <h1 class="content-title">${escape(detail.title)}</h1>
      <div class="content-meta">${icon("ph-calendar-blank")} ${escape(date)}${tagsHTML ? " · " + tagsHTML : ""}</div>
      <div class="content-body">${detail.html || ""}</div>
    </article>`, opts);
}

// content card 클릭 → SPA navigation (default page reload 차단). history 기록은 openDetail 이
// 공통 형식 {bt:"detail", key:"content:<slug>"} 로 남긴다. 새 탭으로 열기(⌘/Ctrl·가운데 버튼)는 막지 않는다.
document.addEventListener("click", e => {
  const a = e.target.closest?.("a[data-content-slug]");
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  const slug = a.dataset.contentSlug;
  if (_detail.open && _detail.key === `content:${slug}`) return;
  showContentDetail(slug);
});

// === Wave 2 — Path-based deep link router (Step 3) ===
// /poi/{id}, /festival/{id}, /area/{slug}, /content/{slug} — Worker SPA fallback 로 들어오면 init 후 자동 처리.
const _AREA_TO_CENTER = {
  haeundae: [35.163, 129.163], suyeong: [35.145, 129.114], busanjin: [35.163, 129.053],
  jung: [35.106, 129.032], gijang: [35.245, 129.222], dongnae: [35.205, 129.083],
  dong: [35.130, 129.045], nam: [35.137, 129.084], yeongdo: [35.091, 129.068],
  gangseo: [35.212, 128.981], yeonje: [35.176, 129.080], sasang: [35.151, 128.991],
  geumjeong: [35.243, 129.092], saha: [35.105, 128.974], buk: [35.197, 129.012], seo: [35.097, 129.024],
};

// ctx.origin: "route"(직접 링크·새로고침 — 엔트리를 늘리지 않고 replace) · "pop"(뒤로/앞으로 — history 그대로).
// 상세를 열었으면 true. 상세 경로가 아니면(목록 "/" 등) 열린 상세를 닫는다 — /content/x 에서 뒤로가면 글이 닫힌다.
// Returns true when a detail was opened; any non-detail path closes an open detail.
function routeFromPath(ctx = { origin: "route" }) {
  if (!window.__data) return false;
  const p = location.pathname;

  let m = p.match(/^\/poi\/(\d+)$/);
  if (m) {
    if (_reopenDetail(`poi:${parseInt(m[1], 10)}`, ctx)) return true;
    closeDetail();
    return false;
  }

  m = p.match(/^\/festival\/(\d+)$/);
  if (m) {
    if (_reopenDetail(`festival:${parseInt(m[1], 10)}`, ctx)) return true;
    closeDetail();
    return false;
  }

  m = p.match(/^\/area\/([a-z]+)$/);
  if (m) {
    closeDetail();
    const center = _AREA_TO_CENTER[m[1]];
    if (center && window.__map && window.kakao?.maps) {
      window.__map.setCenter(new kakao.maps.LatLng(center[0], center[1]));
      window.__map.setLevel(5);
    }
    return false;
  }

  m = p.match(/^\/content\/([a-z0-9_-]+)$/);
  if (m) return _reopenDetail(`content:${m[1]}`, ctx);

  // 그 밖의 경로(목록) — 열린 상세 닫기
  closeDetail();
  return false;
}

setupInstallButton();

// 스크롤 위치는 앱이 직접 기억·복원한다 (브라우저 자동 복원과 다투지 않게)
if ("scrollRestoration" in history) history.scrollRestoration = "manual";

// init 안에서 날짜 → 뷰 → 렌더 → 펼침 → 스크롤 → 상세(URL 경로 포함) 순으로 복원하고 popstate 를 건다.
init()
  .catch(err => {
    console.error("[busan-travel] init failed:", err);
    const msg = err?.message || err?.toString() || "알 수 없는 에러 (DevTools Console 확인)";
    $status.textContent = `로딩 실패: ${msg}`;
  });
