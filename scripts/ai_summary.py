"""AI 일일 요약 — Gemini 2.5 Flash 기반 (Phase D).

화면과 같은 행사 목록(export_json.load_event_rows) + 하루 단위 예보 + 제철 컨텍스트를 종합해
"부산에서 뭐할지" 한 문단 요약 + 페르소나별 반나절~1일 코스 3종을 생성.

모델이 지어내기 쉬운 것은 코드가 책임진다 (2026-12 조사: 예보가 없는데 "날씨 걱정 없이", 중학생 이상 공연을
"9세 아들과", 근거 없는 "사전예약 D-13"):
  - 후보에서 미리 뺀다 — 관람연령이 아이보다 높은 공연, 업계 박람회, 같은 행사의 중복
  - 답을 다시 검사한다(check_segment) — 후보에 없는 추천, 예보 없는 날의 날씨 문장, 연령 미확인 공연의 아이 언급
  - "⚠ 사전예약" 줄은 실제 마감일이 있는 축제로 코드가 붙인다 / facts are enforced in code, not left to the prompt

출력: frontend/public/data/ai-summary.json (latest, 매일 갱신)
호출: GitHub Actions cron 후처리 (또는 로컬 수동).
GEMINI_API_KEY 미설정 시 silent skip — 프론트는 ai-pick 카드 hidden.
"""
from __future__ import annotations

import json
import os
import re
import sqlite3
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import requests
from dotenv import load_dotenv

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT))
from scripts.export_json import load_event_rows  # noqa: E402
from sources._event_groups import title_core  # noqa: E402
from sources._family import CHILD_AGE, age_label, is_trade_event  # noqa: E402
from sources._kst import today_kst  # noqa: E402
from sources._weather_daily import build_daily  # noqa: E402
from storage.db import connect  # noqa: E402

DB_PATH = ROOT / "data" / "events.db"
OUT_PATH = ROOT / "frontend" / "public" / "data" / "ai-summary.json"
SEASONAL_PATH = ROOT / "frontend" / "public" / "data" / "seasonal.json"

GEMINI_MODEL = "gemini-2.5-flash"
GEMINI_URL = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent"

WEEKDAYS = ["월", "화", "수", "목", "금", "토", "일"]
SKY_MAP = {1: "맑음", 3: "구름많음", 4: "흐림"}
PTY_MAP = {1: "비", 2: "비/눈", 3: "눈", 4: "소나기"}

_SEG_SCHEMA = {
    "type": "object",
    "properties": {
        "summary": {"type": "string"},
        "picks": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "title": {"type": "string"},
                    "why": {"type": "string"},
                },
                "required": ["title", "why"],
            },
        },
    },
    "required": ["summary", "picks"],
}
SCHEMA = {
    "type": "object",
    "properties": {
        "today":         _SEG_SCHEMA,
        "tomorrow":      _SEG_SCHEMA,
        "weekend":       _SEG_SCHEMA,
        "next_weekend":  _SEG_SCHEMA,
        "courses": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "label": {"type": "string"},
                    "title": {"type": "string"},
                    "stops": {"type": "array", "items": {"type": "string"}},
                    "note": {"type": "string"},
                },
                "required": ["label", "title", "stops"],
            },
        },
    },
    "required": ["today", "tomorrow", "weekend", "next_weekend", "courses"],
}


# 정기·상설 행사 — 주말마다 새로 추천할 이유가 없다
_REGULAR_RE = re.compile(r"정기|매주|매달|월 공연|월 프로그램|월별 프로그램|상설|운영 ?안내")


def _days(e: dict) -> int:
    return (date.fromisoformat((e["end"] or e["start"])[:10]) - date.fromisoformat(e["start"][:10])).days


def events_for_window(events: list[dict], start_d: date, days: int, limit: int = 12) -> list[dict]:
    """start_d ~ start_d+days 사이에 실제로 열리는 행사 후보.

    - 공식 출처(trust_tier S/A)·좌표 있는 것만, 60일 넘는 상설·정기 행사 제외
    - 다른 출처의 같은 행사(dup_of), 업계 박람회, 관람연령이 아이보다 높은 공연 제외
    - 순서: 가족에게 맞는 것 → 중요도 → 그 주말에만 열리는 짧은 것. 공연은 후보의 60% 까지만
      (성탄절 주말엔 어린이 공연만 10편이라 빛축제·전시가 후보에 못 들었다)
    """
    s_iso, e_iso = start_d.isoformat(), (start_d + timedelta(days=days)).isoformat()
    out = []
    for e in events:
        if e["category"] not in ("festival", "exhibition", "performance") or e.get("dup_of") or not e["start"]:
            continue
        if e["trust_tier"] not in ("S", "A") or e["lat"] is None or e["subtype"] == "tentative_date":
            continue
        if e["start"][:10] > e_iso or (e["end"] or e["start"])[:10] < s_iso or _days(e) > 60:
            continue
        if _REGULAR_RE.search(e["title"]) or is_trade_event(e["title"], e["category"]):
            continue
        if e.get("min_age") is not None and e["min_age"] > CHILD_AGE:
            continue
        out.append(e)
    out.sort(key=lambda e: (-((e["priority"] or 0) + (2 if e.get("family") else 0)), _days(e), e["start"], e["id"]))
    shows, picked = 0, []
    for e in out:
        if e["category"] == "performance":
            if shows >= limit * 0.6:
                continue
            shows += 1
        picked.append(e)
    return picked[:limit]


def day_weather(d: dict | None) -> str | None:
    """하루 예보 한 마디 — '맑음 3~11° 강수 10%', '비(10~21시) 4~8° 강수 70%'."""
    if not d:
        return None
    bits = []
    if d["pty"]:
        wet = d.get("wet")
        bits.append(PTY_MAP.get(d["pty"], "비") + (f"({wet[0]}~{wet[1]}시)" if wet else ""))
    elif d["sky"] in SKY_MAP:
        bits.append(SKY_MAP[d["sky"]])
    if d["tmin"] is not None and d["tmax"] is not None:
        bits.append(f"{d['tmin']}~{d['tmax']}°")
    if d["pop"] is not None:
        bits.append(f"강수 {d['pop']}%")
    return " ".join(bits) or None


def segment_weather(daily: dict[str, dict], start_d: date, days: int) -> str | None:
    """구간 예보. 하루짜리는 그대로, 주말은 '토 … / 일 …'. 예보가 하나도 없으면 None."""
    dates = [start_d + timedelta(days=i) for i in range(days + 1)]
    texts = [day_weather(daily.get(d.isoformat())) for d in dates]
    if not any(texts):
        return None
    if len(dates) == 1:
        return texts[0]
    return " / ".join(f"{WEEKDAYS[d.weekday()]} {t or '예보 없음'}" for d, t in zip(dates, texts))


def is_wet(daily: dict[str, dict], start_d: date, days: int) -> bool:
    """실내를 권할 만한가 — 비·눈 예보가 있거나 강수확률 60% 이상인 날이 있다."""
    hits = [daily.get((start_d + timedelta(days=i)).isoformat()) for i in range(days + 1)]
    return any(d and (d["pty"] or (d["pop"] or 0) >= 60) for d in hits)


def load_season(month: int) -> dict | None:
    if not SEASONAL_PATH.exists():
        return None
    try:
        data = json.loads(SEASONAL_PATH.read_text(encoding="utf-8"))
    except (ValueError, OSError):
        return None
    return (data.get("months") or {}).get(f"{month:02d}")


# 비 오는 날 추천은 실내인지가 갈린다. 야외 광장 축제에 "비 와도 실내 관람 OK" 라고 쓴 적이 있다(2026-12-20)
_OUTDOOR_VENUE_RE = re.compile(r"야외|광장|해수욕장|해변|공원|일원")
_INDOOR_VENUE_RE = re.compile(r"벡스코|BEXCO|전시장|미술관|박물관|문화회관|공연장|극장|백화점|도서관|체육관", re.I)
_INDOOR_CLAIM_RE = re.compile(r"실내|비(?:가|도)?\s*(?:와도|오면|올 때)|우천")


def place_kind(e: dict) -> str | None:
    """'실내' / '야외' / None(모름) — 자료에 적힌 것만으로 판정하고 짐작하지 않는다."""
    venue = e.get("venue") or ""
    if _OUTDOOR_VENUE_RE.search(venue):
        return "야외"
    if e["category"] in ("performance", "exhibition") or _INDOOR_VENUE_RE.search(venue):
        return "실내"
    return "야외" if "야외" in f"{e['title']} {e.get('description') or ''}" else None


def format_event_line(e: dict, anchor: date) -> str:
    """LLM 이 title 만 깔끔히 추출하도록 파이프 구분: TITLE | 분류 | 진행 | 장소 | 기간 [| 실내/야외] [| 시간] [| 요금] [| 관람연령].

    title 을 첫 칼럼에 단독 배치 → 모델이 "[..]" 같은 부수 마커를 title 에 끌어오지 않음.
    """
    cat_label = {"festival": "축제", "exhibition": "전시", "performance": "공연"}[e["category"]]
    start, end = e["start"][:10], (e["end"] or e["start"])[:10]
    d = (date.fromisoformat(start) - anchor).days
    kind = "진행중" if d <= 0 <= (date.fromisoformat(end) - anchor).days else f"D-{d}"
    cols = [f"TITLE: {e['title']}", cat_label, kind, e["venue"] or e["address"] or "",
            start + (f"~{end}" if end != start else "")]
    if kind_of_place := place_kind(e):
        cols.append(kind_of_place)
    if e.get("showtimes") or e.get("hours"):
        cols.append(f"시간 {(e.get('showtimes') or e.get('hours'))[:60]}")
    if e.get("price"):
        cols.append(f"요금 {e['price'][:40]}")
    if age := age_label(e["category"], e.get("min_age")):
        cols.append(age)
    elif e.get("family"):
        cols.append("가족 나들이")
    return " | ".join(cols)


# 토·일요일이 쉬는 날인 가게 — 주말 추천에서 뺀다. '격주·1,3주 일요일'도 헛걸음이 될 수 있어 뺀다.
# '공휴일'·'명절 당일'·'월요일' 의 '일' 은 요일이 아니다 / weekday 일·토 only, not 공휴일·당일·월요일
_WEEKEND_CLOSED_RE = re.compile(r"(?<![가-힣0-9])[토일](?=\s*(?:[,·/]|요일))")


def closed_on_weekend(holiday: str | None) -> bool:
    h = holiday or ""
    return "운영" not in h and bool(_WEEKEND_CLOSED_RE.search(h))


def fetch_top_places(conn: sqlite3.Connection, category: str, limit: int = 8) -> list:
    """공식 출처(S) places 중 view_count 상위 — AI 후보 보강용 (행사 부족 시 명소 fallback). 주말에 쉬는 곳 제외."""
    rows = conn.execute(
        """SELECT title, venue, address, gugun, menu, rating, view_count, holiday
           FROM events WHERE category=? AND trust_tier='S' AND lat IS NOT NULL
           ORDER BY view_count DESC NULLS LAST""",
        (category,),
    )
    return [r for r in rows if not closed_on_weekend(r["holiday"])][:limit]


def booking_alert(events: list[dict], today: date, horizon_days: int = 30) -> str | None:
    """'⚠ 사전예약: <축제명> D-N' — 실제 마감일이 있는 축제만 (축제 우선·공연 제외는 사용자 결정 2026-04-26).

    예전엔 마감일이 없으면 시작일로 D-N 을 만들어, 예약이 필요 없는 무료 축제까지 '사전예약'으로 알렸다.
    """
    best = None
    for e in events:
        dl = (e.get("booking_deadline") or "")[:10]
        if e["category"] != "festival" or e.get("dup_of") or not e.get("booking_required") or len(dl) != 10:
            continue
        left = (date.fromisoformat(dl) - today).days
        if 0 <= left <= horizon_days and (best is None or left < best[0]):
            best = (left, e["title"])
    return f"⚠ 사전예약: {best[1]} {'오늘 마감' if best[0] == 0 else f'D-{best[0]}'}" if best else None


def format_place_line(row) -> str:
    where = row["gugun"] or row["venue"] or ((row["address"] or "").split() or [""])[0]
    extra = []
    if row["menu"]: extra.append(f"메뉴 {re.split(r'[￦₩,/\n]', row['menu'])[0].strip()[:20]}")
    if row["rating"]: extra.append(f"★{row['rating']}")
    if row["holiday"] and "무휴" not in row["holiday"]: extra.append(f"쉬는 날 {row['holiday'][:20]}")
    return f"- {row['title']}{' (' + where + ')' if where else ''}{' · ' + ' '.join(extra) if extra else ''}"


def build_prompt(today: date, tomorrow: date, weekend_start: date, next_weekend_start: date,
                 weather: dict, season: dict | None,
                 events_by_seg: dict, places_pool: dict, wet: dict | None = None) -> str:
    season_str = ""
    if season:
        foods = ", ".join(f.get("name", "") for f in (season.get("foods") or [])[:5])
        scenes = ", ".join((season.get("scenes") or [])[:3])
        bits = []
        if foods: bits.append(f"제철 음식 — {foods}")
        if scenes: bits.append(f"풍경 — {scenes}")
        season_str = " / ".join(bits)

    def evt_block(label: str, anchor: date, events: list) -> str:
        if not events:
            return f"[{label} ({anchor.isoformat()}) 행사 후보]\n- (없음 — 행사 한산. picks 는 명소·맛집 대안 후보에서 골라도 OK)"
        lines = "\n".join(f"- {format_event_line(r, anchor)}" for r in events)
        return f"[{label} ({anchor.isoformat()}) 행사 후보]\n{lines}"

    blocks = [
        evt_block("오늘", today, events_by_seg.get("today", [])),
        evt_block("내일", tomorrow, events_by_seg.get("tomorrow", [])),
        evt_block("이번 주말", weekend_start, events_by_seg.get("weekend", [])),
        evt_block("다음 주말", next_weekend_start, events_by_seg.get("next_weekend", [])),
    ]
    place_block = (
        "[명소·맛집·카페 인기 Top — 행사 부족 시 picks 또는 courses 에 활용]\n"
        + "\n".join(format_place_line(p) for p in places_pool.get("attractions", [])[:6])
        + "\n— 맛집:\n"
        + "\n".join(format_place_line(p) for p in places_pool.get("foods", [])[:6])
    )

    wet = wet or {}

    def wx(seg: str) -> str:
        if not weather.get(seg):
            return "정보 없음"
        return weather[seg] + (" (실내 권장)" if wet.get(seg) else " (야외 가능)")

    weekday = WEEKDAYS[today.weekday()]
    return f"""당신은 부산 여행 큐레이터입니다. 두 페르소나를 동시에 고려하세요:
A) 매주 금요일 서울에서 부산 가족(아내·9세 아들)을 만나러 오는 가장 — 가족 시간 우선
B) 부산 거주민으로 주말 뭐할지 고민하는 사람 — 평소 안 가본 동네 발굴 선호

오늘은 {today.isoformat()} ({weekday}요일).
부산 날씨:
- 오늘({today.isoformat()}): {wx('today')}
- 내일({tomorrow.isoformat()}): {wx('tomorrow')}
- 이번 주말({weekend_start.isoformat()}~): {wx('weekend')}
- 다음 주말({next_weekend_start.isoformat()}~): {wx('next_weekend')}
{today.month}월 부산 — {season_str or "(제철 정보 없음)"}

{chr(10).join(blocks)}

{place_block}

응답 규칙 (4 segment 모두 작성 필수: today / tomorrow / weekend / next_weekend):
- 4 segment 는 반드시 서로 다른 내용 — 같은 picks/summary 반복 금지.
- summary 는 110자 이내. 해당 segment 의 날씨 + 추천 1-2개를 한 문장으로.
- 날씨가 '정보 없음' 인 segment 에서는 날씨·비·우산·기온·맑음 이야기를 하지 않는다. '예보 없음' 인 요일도 마찬가지.
- 예매·사전예약·매진·무료 여부는 쓰지 않는다 (시간·요금은 위 줄에 적힌 값만 그대로).
- '관람연령 미확인' 공연에는 아이·가족·9세에게 좋다고 쓰지 않는다. '만 N세 이상' 이면 그 나이를 바꿔 쓰지 않는다.
- 아이와 갈 만한 추천은 '가족 나들이'·'전체 관람'·'만 N세 이상'(N≤9) 이라고 적힌 행사를 먼저 고른다.
- picks 는 위 [행사 후보] 또는 [명소·맛집 인기 Top] 에서만 선택 (창작 금지).
  행사가 한산한 segment 면 명소·맛집을 picks 로 골라도 됨.
- picks.title 은 'TITLE:' 다음 ' | ' 앞 부분 또는 명소/맛집 이름 그대로 복사.
  카테고리·진행상태·D-x·장소·날짜 메타는 title 에 포함 금지.
- picks.why 는 30자 이내. 액션 가이드 (예: "야경 보며 걷기 좋음" / "아침 일찍 가면 한산" / "구월 제철").
- 날씨 라인에 "(실내 권장)" 이 붙은 segment 는 '실내' 라고 적힌 행사를 먼저 고른다.
  '실내' 라고 적히지 않은 행사에는 실내·비 와도 괜찮다고 쓰지 않는다.
- courses 정확히 3개: label="가족(9세 아이)" / label="연인" / label="혼자/거주민".
  각 stops 3~4개. 위 데이터의 실제 부산 지명/명소만 사용.
  실내 활동 권장 기준: 강수확률 ≥ 60% (날씨 라인의 "(실내 권장)" 마커) 또는 PTY(비/눈/소나기) 표시될 때만.
  강수 60% 미만이거나 정보가 없으면 야외 활동 우선 추천 (부산 가족 시간의 핵심 가치 = 야외 — 의심스러우면 야외).
- courses[i].note 는 50자 이내 팁 (이동 동선, 식사 타이밍 등).
"""


def call_gemini(api_key: str, prompt: str) -> dict:
    body = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "thinkingConfig": {"thinkingBudget": 0},
            "temperature": 0.6,
            "responseMimeType": "application/json",
            "responseSchema": SCHEMA,
        },
    }
    # 키는 헤더로 — URL 에 붙이면 오류 메시지(HTTPError)에 주소째 찍힌다
    r = requests.post(GEMINI_URL, headers={"x-goog-api-key": api_key}, json=body, timeout=60)
    r.raise_for_status()
    payload = r.json()
    text = payload["candidates"][0]["content"]["parts"][0]["text"]
    return json.loads(text)


_SENTENCE_RE = re.compile(r"(?<=[.!?。])\s+")
_WEATHER_WORD_RE = re.compile(r"날씨|맑은|맑고|맑아|화창|흐린|흐리|비\s*(?:소식|예보|가|와도|오는|내리)|눈\s*(?:소식|예보|이 내)|우산|기온|영하|\d+\s*(?:°|℃|도(?![가-힣]))|강수|포근|쌀쌀|따뜻한 날")
_CHILD_WORD_RE = re.compile(r"아이|아들|자녀|어린이|가족|\d+\s*세")
_ALERT_RE = re.compile(r"\s*⚠\ufe0f?.*$", re.S)


def _indoor_claim_ok(sent: str, candidates: list[dict], picks: list[dict]) -> bool:
    """'실내·비 와도 좋다' 는 문장이 실내로 확인된 행사를 가리키는가 — 가리키는 곳이 없으면 추천이 전부 실내일 때만 남긴다."""
    flat = title_core(sent)
    indoor = [e for e in candidates if place_kind(e) == "실내"]
    other = [e for e in candidates if place_kind(e) != "실내"]

    def named(value: str | None, size: int) -> bool:
        key = title_core(value)[:size]
        return len(key) >= 4 and key in flat

    if any(named(e["title"], 6) for e in other):
        return False
    # 같은 시설의 야외 행사와 헷갈리는 장소 이름('영화의전당')은 실내의 근거가 못 된다
    other_venues = [title_core(e.get("venue")) for e in other]
    if any(named(e["title"], 6) or (
        named(e.get("venue"), 8) and not any(v.startswith(title_core(e["venue"])[:8]) for v in other_venues)
    ) for e in indoor):
        return True
    if any(named(e.get("venue"), 5) for e in other):
        return False
    titles = {e["title"] for e in indoor}
    return bool(picks) and all(p["title"] in titles for p in picks)


def check_segment(seg: dict, candidates: list[dict], place_titles: set[str], has_weather: bool) -> dict:
    """모델 답에서 근거 없는 부분을 걷어 낸다 (순수 함수).

    ① 후보에 없는 추천 제거 ② 예보가 없는 구간의 날씨 문장 제거 ③ 관람연령 미확인 공연을 아이에게 권하는 말 제거
    ④ 실내로 확인되지 않은 곳을 '실내'·'비 와도 OK' 라고 한 말 제거.
    """
    by_title = {e["title"]: e for e in candidates}
    unknown_age = [e["title"] for e in candidates if age_label(e["category"], e.get("min_age")) == "관람연령 미확인"]
    picks = []
    for p in seg.get("picks") or []:
        title = (p.get("title") or "").removeprefix("TITLE:").strip()
        if title not in by_title and title not in place_titles:
            print(f"[ai_summary] 후보에 없는 추천 제거: {title[:40]}")
            continue
        why = (p.get("why") or "").strip()
        if title in unknown_age and _CHILD_WORD_RE.search(why):
            why = "관람연령 확인 후 예매"
        if not has_weather and _WEATHER_WORD_RE.search(why):
            why = ""
        if _INDOOR_CLAIM_RE.search(why) and (title not in by_title or place_kind(by_title[title]) != "실내"):
            why = "야외 행사 — 날씨 확인" if title in by_title and place_kind(by_title[title]) == "야외" else ""
        picks.append({"title": title, "why": why})
    kept = []
    for sent in _SENTENCE_RE.split(_ALERT_RE.sub("", seg.get("summary") or "").strip()):
        if not has_weather and _WEATHER_WORD_RE.search(sent):
            continue
        # 제목을 짧게 줄여 쓰기도 한다 → 제목 앞 6글자가 들어 있으면 그 공연 이야기로 본다
        flat = re.sub(r"\W", "", sent)
        if _CHILD_WORD_RE.search(sent) and any(re.sub(r"\W", "", t)[:6] in flat for t in unknown_age):
            continue
        if _INDOOR_CLAIM_RE.search(sent) and not _indoor_claim_ok(sent, candidates, picks):
            continue
        kept.append(sent)
    summary = " ".join(x for x in kept if x).strip()
    if not summary and picks:
        summary = f"추천: {', '.join(p['title'] for p in picks[:2])}"
    return {"summary": summary, "picks": picks}


def main() -> int:
    load_dotenv(ROOT / ".env")
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        # silent skip 금지 — workflow 가 통과한 채 ai-summary.json 이 stale 로 남는 위험 차단.
        print("[ai_summary] FAIL: GEMINI_API_KEY 미설정", file=sys.stderr)
        return 1

    today = today_kst()
    tomorrow = today + timedelta(days=1)
    weekend_start = today + timedelta(days=(5 - today.weekday()) % 7)
    next_weekend_start = weekend_start + timedelta(days=7)
    # 구간: (시작일, 더할 날 수, 후보 상한) — 주말은 토·일 이틀
    segments = {
        "today": (today, 0, 8), "tomorrow": (tomorrow, 0, 8),
        "weekend": (weekend_start, 1, 10), "next_weekend": (next_weekend_start, 1, 10),
    }

    conn = connect(DB_PATH)
    events = load_event_rows(conn, today)
    daily = {d["date"]: d for d in build_daily(conn, today)}
    events_by_seg = {k: events_for_window(events, d, n, limit) for k, (d, n, limit) in segments.items()}
    weather = {k: segment_weather(daily, d, n) for k, (d, n, _) in segments.items()}
    wet = {k: is_wet(daily, d, n) for k, (d, n, _) in segments.items()}
    places_pool = {
        "attractions": fetch_top_places(conn, "attraction", 8),
        "foods":       fetch_top_places(conn, "food", 8),
    }
    season = load_season(today.month)

    prompt = build_prompt(today, tomorrow, weekend_start, next_weekend_start,
                          weather, season, events_by_seg, places_pool, wet=wet)
    counts = {k: len(v) for k, v in events_by_seg.items()}
    print(f"[ai_summary] events={counts} weather={sum(bool(w) for w in weather.values())}/4 "
          f"places=attr:{len(places_pool['attractions'])} food:{len(places_pool['foods'])} prompt={len(prompt)}c")

    try:
        result = call_gemini(api_key, prompt)
    except Exception as exc:
        print(f"[ai_summary] FAILED: {exc}", file=sys.stderr)
        return 1

    place_titles = {r["title"] for rows in places_pool.values() for r in rows}
    for k in segments:
        result[k] = check_segment(result.get(k) or {}, events_by_seg[k], place_titles, bool(weather[k]))
    if alert := booking_alert(events, today):
        result["today"]["summary"] = f"{result['today']['summary']} {alert}".strip()

    out = {
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "valid_for": today.isoformat(),
        "dates": {k: d.isoformat() for k, (d, _, _) in segments.items()},
        "weather": weather,
        **result,
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[ai_summary] wrote {OUT_PATH}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
