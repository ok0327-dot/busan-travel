"""SQLite events.db → frontend/public/data/ JSON export.

출력:
  places.json          고정 POI (맛집/명소/테마)
  beaches.json         해수욕장 (수질 정보 포함, 명소로 병합 렌더)
  events-YYYY-MM.json  월별 이벤트 (축제/공연, start_date 기준)
  events-ongoing.json  이번 달 이전 시작 + 아직 진행 중인 행사 (월별 파일 로드 범위 밖 보완)
  weather-short.json   단기예보 (모든 격자, 오늘(KST) 이후만)
  weather-daily.json   부산 하루 단위 예보 (단기 → 중기 → Open-Meteo, 날짜마다 하나) — 화면 배지·상세·AI 공용
  weather-mid.json     중기예보 (부산 단일, 오늘 이후)
  air-quality.json     대기질 측정소별 최신값
  manifest.json        version, generated_at, counts
"""
from __future__ import annotations

import json
import math
import re
import sqlite3
import sys
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).parent.parent
DB_PATH = ROOT / "data" / "events.db"
OUT_DIR = ROOT / "frontend" / "public" / "data"

sys.path.insert(0, str(ROOT))
from sources._booking_calendar import estimated_opens_at  # noqa: E402
from sources._event_groups import mark_duplicates  # noqa: E402
from sources._family import is_family_event  # noqa: E402
from sources._tour_filter import (  # noqa: E402
    importance_score,
    is_venue_maintenance,
    scale_keywords,
    NEGATIVE_KEYWORDS as TOUR_NEGATIVE_KEYWORDS,
)
from sources._kst import today_kst  # noqa: E402
from sources._venues import is_major_venue  # noqa: E402
from sources._weather_daily import build_daily  # noqa: E402
from storage.db import connect  # noqa: E402

# P1-7 (audit 2026-04-25): cross-source dedup — busan_* + vb_* 페어 외에도
# naver_local 과 visitbusan 의 같은 POI 가 title 길이/suffix 차이로 escape 하던 위험.
# 1차 매칭은 source_id contentid 일치 (visitbusan 계열), 2차는 정규화 키.
_TITLE_SUFFIX_RE = re.compile(
    r"\s*(본점|직영점|점|지점|매장|공항점|역점|광안점|해운대점|서면점|남포점|"
    r"광복점|중앙점|동래점|기장점|사상점|연산점|온천점)\s*$"
)
_TITLE_NOISE_RE = re.compile(r"[\s\-\(\)\[\]\.,·_/]+")


def _normalize_title(title: str | None) -> str:
    if not title:
        return ""
    t = title.strip()
    while True:
        nxt = _TITLE_SUFFIX_RE.sub("", t).strip()
        if nxt == t:
            break
        t = nxt
    return _TITLE_NOISE_RE.sub("", t).lower()


def _dedup_key(row) -> tuple:
    lat, lon = row["lat"], row["lon"]
    norm = _normalize_title(row["title"])[:8]
    return (round(lat, 3), round(lon, 3), norm)


# 읽을거리 탭 전용 소스 가중치 — 공식 블로그만 채택 (Phase A 정비, 2026-04-25)
BLOG_SOURCE_WEIGHTS = {
    "naver_blog:bscf2009":     +3,   # 부산문화재단
    "naver_blog:hudpr":        +3,   # 해운대구청
    "naver_blog:moca_busan":   +3,   # 부산현대미술관
    "naver_blog:bsbukgusns":   +2,   # 북구청
    "naver_blog:bsjunggu":     +2,   # 중구청
    "naver_blog:yeonjegu":     +2,   # 연제구청
    "naver_blog:bsdonggublog": +2,   # 동구청
    "naver_blog:cooolbusan":   +1,   # 부산광역시 공식
    "naver_blog:cooolbusan_travel": +2,  # 부산시청 '부산여행' 카테고리(여행탭) 전용
}


def compute_popularity(row, priority: int | None = None) -> int:
    """카테고리별 0~100 popularity score.

    food/cafe   : naver_review_count log10 + vb rating ±10 + naver_local +8
    attraction  : view_count log10 + vb rating ±16
    festival/exhibition/performance : importance_score (priority) × 8
    """
    cat = row["category"]
    if cat in ("food", "cafe"):
        # 블로그 언급이 주 신호 (변별력), vb rating 은 거의 5.0 이라 보조만
        nrv = _col(row, "naver_review_count") or 0
        if nrv > 0:
            base = min(85.0, 20 * math.log10(nrv))  # 1K→60, 10K→80, 100K→85
        else:
            base = 0.0  # enrich 안 된 POI 는 후순위
        rating = _col(row, "rating") or 0
        if rating:
            base += (rating - 3) * 2  # 약한 보정
        if row["source"] == "naver_local":
            base += 10  # 신상 가산점
        return max(0, min(100, round(base)))
    if cat == "attraction":
        views = _col(row, "view_count") or 0
        base = min(80.0, 15 * math.log10(views + 1)) if views > 0 else 30.0
        rating = _col(row, "rating") or 0
        if rating:
            base += (rating - 3) * 8
        return max(0, min(100, round(base)))
    if cat in ("festival", "exhibition", "performance"):
        p = priority or 0
        return max(0, min(100, round(p * 8)))
    return 0


def _duration_days(start: str | None, end: str | None) -> int | None:
    """YYYY-MM-DD 문자열 페어 → 기간 일수 (포함). 미정 값은 None."""
    if not start:
        return None
    try:
        s = date.fromisoformat(start[:10])
        e = date.fromisoformat((end or start)[:10])
        return max(1, (e - s).days + 1)
    except ValueError:
        return None


def _hero_tags(title: str | None, description: str | None) -> list[str]:
    """제목/설명에 매칭되는 규모 태그 추출 ('국제', '전국', 'BIFF' 등)."""
    blob = f"{title or ''} {description or ''}"
    tags = scale_keywords(blob)
    # 중복 축소 + 최대 2개
    seen = set()
    out = []
    for t in tags:
        if t not in seen:
            seen.add(t)
            out.append(t)
        if len(out) >= 2:
            break
    return out

PLACE_CATEGORIES = {"food", "cafe", "attraction"}  # bar 는 food 에 흡수 (사용자 결정)
EVENT_CATEGORIES = {"festival", "blog_post"}
# guide = visitbusan 매거진 가이드 글. 지도 마커 X, 읽을거리 탭에 매거진 카드로 노출

# blog_post 필터 — TOUR_NEGATIVE_KEYWORDS 는 sources/_tour_filter.NEGATIVE_KEYWORDS 단일 소스 (P1-1).
# 원칙: 보수적 블랙리스트 — 애매하면 포함. festival/exhibition/performance 는 필터 대상 아님.


def _is_tour_friendly_blog(title: str | None, description: str | None) -> bool:
    """blog_post 가 여행 맥락에 적합한지 판정. 제외 키워드 매칭 시 False."""
    blob = f"{title or ''} {description or ''}"
    for kw in TOUR_NEGATIVE_KEYWORDS:
        if kw in blob:
            return False
    return True


def _col(row: sqlite3.Row, key: str, default=None):
    try:
        v = row[key]
        return v if v is not None else default
    except (IndexError, KeyError):
        return default


def _jsonable(row: sqlite3.Row) -> dict:
    """Whitelist-safe dict (raw_json/민감 필드 제외) + VisitBusan enrichment.

    이벤트 카테고리에는 Hero Top 3 용 priority 필드 추가 (importance_score 결과).
    """
    import json as _json
    tags = None
    tj = _col(row, "tags_json")
    if tj:
        try:
            tags = _json.loads(tj)
        except (ValueError, TypeError):
            tags = None

    # 이벤트 우선순위 스코어링 (festival/exhibition/performance/blog_post 에만 의미)
    priority = None
    blog_priority = None
    hero_tags: list[str] = []
    cat = row["category"]
    if cat in ("festival", "exhibition", "performance", "blog_post"):
        dur = _duration_days(row["start_date"], row["end_date"])
        priority = importance_score(
            title=row["title"],
            description=row["description"],
            venue=row["venue"],
            image_url=row["image_url"],
            lat=row["lat"],
            lon=row["lon"],
            rating=_col(row, "rating"),
            view_count=_col(row, "view_count"),
            duration_days=dur,
        )
        hero_tags = _hero_tags(row["title"], row["description"])
        # 읽을거리 전용 priority — 소스 가중치 반영
        blog_priority = priority + BLOG_SOURCE_WEIGHTS.get(row["source"], 0)

    popularity_score = compute_popularity(row, priority=priority)
    opens_at = _col(row, "booking_opens_at")
    opens_estimated = bool(
        opens_at and cat == "festival" and opens_at == estimated_opens_at(row["title"], row["start_date"]))
    return {
        "id": row["id"],
        "source": row["source"],
        "category": row["category"],
        "subtype": _col(row, "subtype"),
        "trust_tier": _col(row, "trust_tier"),
        "menu": _col(row, "menu"),
        "gugun": _col(row, "gugun"),
        "popularity_score": popularity_score,
        "title": row["title"],
        "venue": row["venue"],
        "address": row["address"],
        "url": row["url"],
        "image": row["image_url"],
        # guide 카테고리(매거진)는 description cap 없음 — 향토음식·도보 매거진 본문 전체 노출.
        # 그 외(food/cafe/festival 등)는 카드 lead 용 400자.
        "description": (row["description"] if row["category"] == "guide"
                        else ((row["description"] or "")[:400] if row["description"] else None)),
        "lat": row["lat"],
        "lon": row["lon"],
        "nx": row["nx"],
        "ny": row["ny"],
        "start": row["start_date"],
        "end": row["end_date"],
        "price": _col(row, "price"),
        "booking_required": _col(row, "booking_required"),
        "booking_deadline": _col(row, "booking_deadline"),
        "booking_opens_at": opens_at,
        # 캘린더로 어림한 예매 시작일(시작일 − N일)인가 — 화면은 '예상' 이라고 밝힌다
        "booking_opens_estimated": opens_estimated or None,
        "booking_url": _col(row, "booking_url"),
        # 공연 상세 (KOPIS·영화의전당) — min_age None 은 '제한 없음'이 아니라 모름
        "min_age": _col(row, "min_age"),
        "age_text": _col(row, "age_text"),
        "showtimes": _col(row, "showtimes"),
        "runtime": _col(row, "runtime"),
        "for_kids": _col(row, "for_kids"),
        # VisitBusan enrichment
        "rating": _col(row, "rating"),
        "views": _col(row, "view_count"),
        "reviews": _col(row, "review_count"),
        # Naver 블로그 리뷰 수 (food/cafe POI enrich)
        "naver_reviews": _col(row, "naver_review_count"),
        "tags": tags,
        "first_seen": _col(row, "first_seen"),
        "story_url": _col(row, "story_url"),
        "excerpt": _col(row, "story_excerpt"),
        "hours": _col(row, "hours"),
        "holiday": _col(row, "holiday"),
        "fee": _col(row, "fee"),
        "transport": _col(row, "transport"),
        "tip": _col(row, "tip"),
        "phone": _col(row, "phone"),
        # 갈맷길 enrich (15077606): course 1~9, gugan 1~3
        "galmaet_course": _col(row, "galmaet_course"),
        "galmaet_gugan": _col(row, "galmaet_gugan"),
        # Hero Top 3 재설계용 (이벤트에만 값, places 는 None)
        "priority": priority,
        "blog_priority": blog_priority,
        "hero_tags": hero_tags or None,
    }


def export_places(conn: sqlite3.Connection) -> int:
    """Places: food + cafe + attraction + theme. (해변은 beaches.json 으로 별도 export)

    중복 제거 (dedup): 같은 POI 를 여러 source (KTO + VisitBusan) 에서 수집할 수 있음.
    → 좌표 근접성(소수 3자리) + 제목 첫 4글자 로 dedup. visitbusan 소스 우선(스토리 풍부).
    """
    rows_raw = list(conn.execute(
        # bar 카테고리 폐기 (2026-04-26) — 술집은 food 로 통합. 옛 bar row 가 잔존해도 export 에서 자동 제외 (UPDATE 후 cron 정합).
        "SELECT * FROM events WHERE category IN ('food','cafe','attraction') "
        "AND lat IS NOT NULL "
        # vb_* + galmaet (단독 추가) 도 명소로 export. 정렬: vb_* > galmaet > 기타
        "ORDER BY CASE WHEN source LIKE 'vb_%' THEN 0 WHEN source='galmaet' THEN 1 ELSE 2 END, category, title"
    ))
    # 카테고리 specificity (낮을수록 specific). 같은 좌표·제목 충돌 시
    # 더 specific 한 카테고리(cafe/bar)가 generic(food/attraction)을 덮어쓴다.
    # v3.9 override 이후 새 데이터가 들어와도 silent bug 재발 방지.
    SPEC_RANK = {"cafe": 0, "food": 1, "attraction": 2}

    seen: dict[tuple, dict] = {}
    for r in rows_raw:
        if r["lat"] is None or r["lon"] is None:
            continue
        # P1-7 dedup key — title prefix(4) → 정규화(suffix/공백 제거 후 [:8])
        key = _dedup_key(r)
        if key in seen:
            existing = seen[key]
            # Phase B — 부산푸디(busan_food) 의 menu/gugun 을 vb_food 레코드에 머지
            # vb_food_curated 가 우선 채택돼도 부산푸디 고유 메타(대표메뉴/구군)는 보존
            menu = _col(r, "menu")
            gugun = _col(r, "gugun")
            if menu and not existing.get("menu"):
                existing["menu"] = menu
            if gugun and not existing.get("gugun"):
                existing["gugun"] = gugun
            # 카테고리 promotion (specific > generic)
            new_cat = r["category"]
            if SPEC_RANK.get(new_cat, 9) < SPEC_RANK.get(existing.get("category"), 9):
                existing["category"] = new_cat
            continue
        seen[key] = _jsonable(r)
    rows = list(seen.values())
    (OUT_DIR / "places.json").write_text(
        json.dumps({"count": len(rows), "places": rows}, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    return len(rows)


def export_guides(conn: sqlite3.Connection) -> int:
    """guide 카테고리(visitbusan 매거진) → guides.json. 좌표가 있어도 마커 X, 읽을거리 탭 카드용.

    dedup: title 정규화. 우선순위: vb_theme > 기타.
    정렬: visitbusan 게시 ID(raw.list_item.uc_seq) DESC = 최신순. 없으면 view_count DESC.
    """
    import json as _json
    seen_titles: set = set()
    items = []
    for r in conn.execute(
        "SELECT * FROM events WHERE category='guide' "
        "ORDER BY CASE WHEN source='vb_theme' THEN 0 ELSE 1 END, title"
    ):
        title = (r["title"] or "").strip()
        if not title or title in seen_titles:
            continue
        seen_titles.add(title)
        # visitbusan 게시 ID 추출
        uc = 0
        try:
            raw = _json.loads(r["raw_json"] or "{}")
            uc = int((raw.get("list_item") or {}).get("uc_seq") or 0)
        except (ValueError, TypeError):
            uc = 0
        rec = _jsonable(r)
        rec["_uc"] = uc
        items.append(rec)
    # 최신 게시 ID(uc_seq) 우선, 없으면 view_count
    items.sort(key=lambda x: (x.get("_uc") or 0, x.get("views") or 0), reverse=True)
    rows = []
    for x in items:
        x.pop("_uc", None)
        rows.append(x)
    (OUT_DIR / "guides.json").write_text(
        json.dumps({"count": len(rows), "guides": rows}, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    return len(rows)


def export_courses(conn: sqlite3.Connection) -> int:
    """vb_courses → courses.json. 일정여행 코스 + 포함 POI 리스트.

    정렬: uc_seq DESC = visitbusan 게시 ID 최신순 (사용자 요청).
    """
    import json as _json
    rows = []
    for r in conn.execute(
        "SELECT uc_seq, title, subtitle, duration, rating, view_count, image_url, "
        "       story_url, story_excerpt, tags_json, pois_json "
        "FROM vb_courses ORDER BY uc_seq DESC"
    ):
        rows.append({
            "uc_seq": r[0],
            "title": r[1],
            "subtitle": r[2],
            "duration": r[3],
            "rating": r[4],
            "views": r[5],
            "image": r[6],
            "story_url": r[7],
            "excerpt": r[8],
            "tags": _json.loads(r[9]) if r[9] else [],
            "pois": _json.loads(r[10]) if r[10] else [],
        })
    (OUT_DIR / "courses.json").write_text(
        json.dumps({"count": len(rows), "courses": rows}, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    return len(rows)


# 진행 중 행사 보조 파일 — 프론트는 시작월 기준 월별 파일 중 (오늘-1개월)~(오늘+6개월)만 받는다.
# 그래서 2개월 이상 전에 시작해 아직 열리는 행사(예: 8월 시작·11/1 종료 부산비엔날레)는 10월 주말에 통째로 빠졌다.
# 이번 달 1일 이전에 시작했고 오늘(KST) 이후 끝나는 행사만 따로 모아 작은 파일 하나로 내보낸다.
# 지난달 시작분까지 넣는 이유: 월이 바뀐 직후(다음 export 전) 프론트의 로드 범위가 한 달 밀려도 빠지지 않게.
# Why: shards are keyed by START month and the frontend only loads (today-1mo)..(today+6mo), so events that
# started 2+ months ago but are still running were never loaded. This small file carries them; ids overlap
# with the previous-month shard on purpose (month-rollover safety) and the frontend dedupes by id.
ONGOING_CATEGORIES = ("festival", "exhibition", "performance")  # 프론트 allEventPoi 와 동일


def select_ongoing_events(events, today: date) -> list[dict]:
    """export 된 이벤트 dict 들 중 '이번 달 이전 시작 + 오늘 이후 종료' 인 행사만 골라 반환 (순수 함수).

    events: _jsonable() 결과 dict 의 iterable (월별 파일의 events 배열과 같은 스키마)
    today:  기준일 (KST). start < 이번 달 1일 AND end >= today 인 festival/exhibition/performance.
    end 가 없으면 단일일 행사로 보고 제외 (이미 지난 달에 끝남).
    정렬: (start, id) — 매일 CI 커밋 diff 를 안정적으로 유지.
    """
    month_start = today.replace(day=1).isoformat()
    today_iso = today.isoformat()
    out = []
    for e in events:
        if e.get("category") not in ONGOING_CATEGORIES:
            continue
        start = (e.get("start") or "")[:10]
        end = (e.get("end") or "")[:10]
        if len(start) != 10 or len(end) != 10:
            continue
        if start < month_start and end >= today_iso:
            out.append(e)
    out.sort(key=lambda e: (e.get("start") or "", str(e.get("id"))))
    return out


def load_event_rows(conn: sqlite3.Connection, today: date) -> list[dict]:
    """화면에 나갈 행사·블로그 목록 — export_events 와 ai_summary.py 가 같은 목록을 쓴다.

    blog_post 는 TOUR_NEGATIVE_KEYWORDS 로 1차 필터링해 관광 무관 시정 공지 제거.
    exhibition/performance 는 sources/_venues.py 의 is_major venue 통과 건만 keep
    (동네 갤러리·카페 전시·지역명만 있는 소규모 건 drop).
    festival 은 전부 keep (축제 성격이라 규모 무관 관광 가치).

    P3 노이즈 정리: end_date 가 today-14일 이전인 종료 행사는 제외.
    """
    expired_cutoff = (today - timedelta(days=14)).isoformat()
    blog_kept = blog_dropped = 0
    minor_dropped = 0
    expired_dropped = 0
    kept_rows: list[dict] = []
    for r in conn.execute(
        "SELECT * FROM events WHERE category IN ('festival','blog_post','exhibition','performance') "
        "ORDER BY start_date"
    ):
        row = _jsonable(r)
        cat = row["category"]
        # P3: 종료된 행사 drop (end_date 명시 + 14일 지난 것만. blog_post 는 게시일이라 제외)
        if cat != "blog_post":
            end = row.get("end") or ""
            if end and end < expired_cutoff:
                expired_dropped += 1
                continue
        if cat == "blog_post" and not _is_tour_friendly_blog(row["title"], row.get("description")):
            blog_dropped += 1
            continue
        # 규모 필터 — 전시/공연만 is_major venue 화이트리스트 통과분만
        if cat in ("exhibition", "performance") and not is_major_venue(row.get("venue")):
            minor_dropped += 1
            continue
        # 공연장 점검·공사 일정 — 이제 수집 때 거르지만 이미 저장된 것도 싣지 않는다
        if cat == "performance" and is_venue_maintenance(row["title"]):
            minor_dropped += 1
            continue
        if cat == "blog_post":
            blog_kept += 1
        kept_rows.append(row)
    # 출처가 다른 같은 행사는 대표 하나만 화면에 나간다(나머지에 dup_of) — 나눠 담기 전에 묶어야
    # 월별 파일과 진행 중 파일이 같은 결과를 싣는다
    n_dup = mark_duplicates(kept_rows, today)
    # 묶은 뒤에 판정 — 관람연령·아동공연 표시가 다른 출처에서 채워졌을 수 있다
    for row in kept_rows:
        if row["category"] != "blog_post":
            row["family"] = is_family_event(row["title"], for_kids=row["for_kids"], min_age=row["min_age"])
    print(f"[dup] 같은 행사로 묶음={n_dup}")
    print(f"[blog filter] kept={blog_kept} dropped={blog_dropped}")
    print(f"[venue filter] exhibition/performance minor dropped={minor_dropped}")
    print(f"[expired filter] end_date<{expired_cutoff} dropped={expired_dropped}")
    return kept_rows


def export_events(conn: sqlite3.Connection, today: date | None = None) -> tuple[dict[str, int], int]:
    """월별 분할 + 날짜 없는 것은 events-undated.json + 진행 중 보조 파일 events-ongoing.json.

    반환: (월별 건수 dict → manifest counts.events_by_month, events-ongoing.json 건수).
    """
    today = today or today_kst()
    kept_rows = load_event_rows(conn, today)
    by_month: dict[str, list] = defaultdict(list)
    for row in kept_rows:
        key = row["start"][:7] if row["start"] and len(row["start"]) >= 7 else "undated"  # YYYY-MM
        by_month[key].append(row)
    result = {}
    for key, rows in by_month.items():
        fname = f"events-{key}.json"
        (OUT_DIR / fname).write_text(
            json.dumps({"count": len(rows), "events": rows}, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )
        result[key] = len(rows)
    # 진행 중 보조 파일은 0건이어도 매번 덮어쓴다 (어제 내용이 남아 끝난 행사가 계속 보이지 않게)
    ongoing = select_ongoing_events(kept_rows, today)
    (OUT_DIR / "events-ongoing.json").write_text(
        json.dumps({"count": len(ongoing), "as_of": today.isoformat(), "events": ongoing},
                   ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    print(f"[ongoing] start<{today.replace(day=1)} & end>={today} → {len(ongoing)}")
    return result, len(ongoing)


def export_weather_short(conn: sqlite3.Connection, today: date | None = None) -> int:
    """격자별 시간순 예보 그룹 — 오늘(KST) 이후만.

    예전엔 조건이 없어 4월부터의 지난 예보를 전부 실었다(2026-12-17 실측 16MB, 하루 ~60KB 씩 증가 —
    Cloudflare 파일 하나 상한 25MiB). 화면은 오늘 이후만 쓴다. / Past forecasts are never shown.
    """
    since = f"{today or today_kst():%Y%m%d}T00:00"
    by_cell: dict[str, list] = defaultdict(list)
    for r in conn.execute(
        "SELECT nx, ny, fcst_ts, tmp, pty, sky, pop, reh, wsd FROM weather_fcst "
        "WHERE source='short' AND fcst_ts >= ? ORDER BY nx, ny, fcst_ts",
        (since,),
    ):
        key = f"{r[0]}_{r[1]}"
        by_cell[key].append({
            "ts": r[2], "tmp": r[3], "pty": r[4], "sky": r[5],
            "pop": r[6], "reh": r[7], "wsd": r[8],
        })
    (OUT_DIR / "weather-short.json").write_text(
        json.dumps({"cells": len(by_cell), "data": by_cell}, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    return sum(len(v) for v in by_cell.values())


def export_weather_daily(conn: sqlite3.Connection, today: date | None = None) -> int:
    """부산 하루 단위 예보. 예보가 없는 날짜는 싣지 않는다 → 화면은 '예보 없음'."""
    days = build_daily(conn, today or today_kst())
    (OUT_DIR / "weather-daily.json").write_text(
        json.dumps({"count": len(days), "days": days}, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    return len(days)


def export_weather_mid(conn: sqlite3.Connection, today: date | None = None) -> int:
    # 중기예보 응답은 D+3·D+4 를 비워 준다(단기예보 영역) — tmp 없는 row 는 싣지 않는다.
    since = f"{today or today_kst():%Y%m%d}T00:00"
    rows = [
        {"ts": r[0], "tmp": r[1], "pty": r[2], "sky": r[3], "pop": r[4]}
        for r in conn.execute(
            "SELECT fcst_ts, tmp, pty, sky, pop FROM weather_fcst "
            "WHERE source='mid' AND tmp IS NOT NULL AND fcst_ts >= ? ORDER BY fcst_ts",
            (since,),
        )
    ]
    (OUT_DIR / "weather-mid.json").write_text(
        json.dumps({"count": len(rows), "data": rows}, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    return len(rows)


def export_air_quality(conn: sqlite3.Connection) -> int:
    """측정소별 최근 24시간 시계열."""
    by_station: dict[str, list] = defaultdict(list)
    for r in conn.execute(
        "SELECT station, ts, pm10, pm25, o3, grade_pm10, grade_pm25 FROM air_quality "
        "ORDER BY station, ts DESC"
    ):
        if len(by_station[r[0]]) >= 24:
            continue
        by_station[r[0]].append({
            "ts": r[1], "pm10": r[2], "pm25": r[3], "o3": r[4],
            "grade_pm10": r[5], "grade_pm25": r[6],
        })
    # 측정소 좌표
    stations = [
        {"code": s[0], "name": s[1], "lat": s[2], "lon": s[3], "recent": by_station.get(s[0], [])}
        for s in conn.execute("SELECT code, name, lat, lon FROM air_station")
    ]
    (OUT_DIR / "air-quality.json").write_text(
        json.dumps({"count": len(stations), "stations": stations}, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    return sum(len(v) for v in by_station.values())


def export_beaches(conn: sqlite3.Connection) -> int:
    """beach_poi + 최신 수질 요약."""
    rows = []
    for r in conn.execute("SELECT name, lat, lon, inspec_key FROM beach_poi"):
        latest = conn.execute(
            "SELECT inspec_ym, water01, water02, comment FROM beach_water "
            "WHERE beach=? ORDER BY inspec_ym DESC LIMIT 1",
            (r[0],),
        ).fetchone()
        rows.append({
            "name": r[0], "lat": r[1], "lon": r[2],
            "latest_water": {
                "ym": latest[0], "water01": latest[1], "water02": latest[2], "comment": latest[3]
            } if latest else None,
        })
    (OUT_DIR / "beaches.json").write_text(
        json.dumps({"count": len(rows), "beaches": rows}, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    return len(rows)


def export_adapter_health(conn: sqlite3.Connection) -> dict:
    """소스별 health 메타 — last_seen, row count, freshness staleness 판정용.

    last_seen 은 어댑터가 마지막으로 해당 row 를 갱신한 UTC ISO. 모든 소스가
    매 cron 마다 upsert 하므로 최근값이 어댑터 마지막 성공 시점에 해당.
    """
    rows = conn.execute(
        "SELECT source, COUNT(*) as cnt, MAX(last_seen) as last_seen "
        "FROM events GROUP BY source ORDER BY source"
    ).fetchall()
    return {r["source"]: {"rows": r["cnt"], "last_seen": r["last_seen"]} for r in rows}


def main():
    """--scope all|events|weather (default all).

    weather scope 는 cron 3시간마다 weather-only 빌드 전용:
    weather-short / weather-mid / air-quality / manifest 의 weather 카운트만 갱신.
    places.json / events-*.json 은 절대 건드리지 않음 → silent overwrite 차단.
    events scope 는 weather 측정 데이터를 만지지 않음 (수동 백필 시나리오).
    """
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--scope",
        choices=["all", "events", "weather"],
        default="all",
        help="all=전체 / events=POI/이벤트만 / weather=날씨·대기만",
    )
    args = parser.parse_args()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    conn = connect(DB_PATH)  # 새 칸(migration)까지 맞춘 연결 / applies schema migrations
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")

    # 기존 manifest 읽기 (부분 빌드 시 머지용)
    manifest_path = OUT_DIR / "manifest.json"
    prev = {}
    if manifest_path.exists():
        try:
            prev = json.loads(manifest_path.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError):
            prev = {}
    counts = dict(prev.get("counts") or {})
    adapters = prev.get("adapters") or {}

    if args.scope in ("all", "events"):
        counts["places"] = export_places(conn)
        # events_ongoing 은 events_by_month 와 별도 키 — 월 키(YYYY-MM)만 기대하는 소비자를 건드리지 않는다
        counts["events_by_month"], counts["events_ongoing"] = export_events(conn)
        counts["courses"] = export_courses(conn)
        counts["guides"] = export_guides(conn)
        counts["beaches"] = export_beaches(conn)
        adapters = export_adapter_health(conn)

    if args.scope in ("all", "weather"):
        counts["weather_short_rows"] = export_weather_short(conn)
        counts["weather_mid_rows"] = export_weather_mid(conn)
        counts["weather_daily_days"] = export_weather_daily(conn)
        counts["air_quality_rows"] = export_air_quality(conn)

    manifest = {
        "generated_at": now,
        "version": now.replace(":", "").replace("-", "")[:15],
        "scope": args.scope,
        "counts": counts,
        "adapters": adapters,
    }
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(json.dumps(manifest, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
