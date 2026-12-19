"""Entry point: fetch all sources → upsert to SQLite → print summary.

소스 수집 전략 (Phase A 정비, 2026-04-25):
- 공식만 채택: 정부 API + 부산관광공사(visitbusan) + 부산시 직속 공식 블로그 8개.
- 부산푸디(15063472) = '부산광역시_부산맛집정보' API 재활성화: visitbusan 큐레이션엔
  없는 대표메뉴(RPRSNTV_MENU)·구군(GUGUN_NM) 메타를 enrich 보강.
"""
from __future__ import annotations

import os
import sys

from dotenv import load_dotenv

from config import DB_PATH

# critical = 누락 시 silent skip 으로 데이터 결손 일으키는 키.
# DATA_GO_KR_KEY 누락 시 정부 API 어댑터 전부 fail.
# NAVER_CLIENT_ID/SECRET 누락 시 naver_local 신상 식당이 통째로 [] return.
REQUIRED_SECRETS = (
    "DATA_GO_KR_KEY",
    "NAVER_CLIENT_ID",
    "NAVER_CLIENT_SECRET",
)
from sources import (
    art_busan,
    bexco,
    busan_festival,
    busan_food,
    dabom,
    dureraum,
    dureraum_film,
    festivalbusan,
    foodie_tour,
    galmaet,
    gov_tour,
    kopis,
    moca_busan,
    naver_blogs,
    naver_local,
    naver_neighborhood,
    visitbusan,
    walking_tour,
)
from sources._booking_calendar import apply_calendar, backfill_calendar_dates
from sources._booking_extractor import enrich_booking
from sources._event_repair import repair_events
from sources._kst import today_kst
from sources._tour_filter import filter_events
from storage.db import Event, connect, upsert_events

# 해수욕장(gov_beach)은 측정 시계열이라 별도 cron, 기상/대기질도 별도
SOURCES = [
    ("busan_festival",         busan_festival.fetch),       # 정부 API: 부산축제정보
    ("busan_food",             busan_food.fetch),            # 정부 API: 부산푸디(부산맛집정보) 15063472 — 대표메뉴/구군 enrich
    ("tour_api",               gov_tour.fetch),              # 정부 API: TourAPI 4.0 부산 축제
    ("naver_blogs",            naver_blogs.fetch),           # 공식 지자체 블로그 8개 RSS
    # VisitBusan.net 큐레이션 (부산관광공사)
    ("vb_attraction",          visitbusan.fetch_attractions),
    ("vb_food_curated",        visitbusan.fetch_food_curated),
    ("vb_festival_curated",    visitbusan.fetch_festival_curated),
    ("vb_theme",               visitbusan.fetch_themes),
    ("vb_schedule_board",      visitbusan.fetch_schedule_board),
    # Phase v3.4 — 메인 venue + 부산축제조직위 직접 스크래핑
    ("moca_busan",             moca_busan.fetch),     # 부산현대미술관 전시
    ("dureraum",               dureraum.fetch),       # 영화의전당 공연 (rbsIdx=39)
    ("dureraum_film",          dureraum_film.fetch),  # 영화의전당 영화/기획전·특별전 (rbsIdx=26)
    ("festivalbusan",          festivalbusan.fetch),  # 부산축제조직위 8개 메인 축제
    # Phase v3.5 — 네이버 동네 신상 식당/카페
    ("naver_local",            naver_local.fetch),    # NAVER local API 신상 키워드
    # 네이버 '우리동네' 동(洞) 생활권 인기 맛집/카페 (대연동+인근, 체인 제외)
    ("naver_neighborhood",     naver_neighborhood.fetch),
    # Phase v3.6 — 부산시립미술관 추가 (Sprint 1 / A2)
    ("art_busan",              art_busan.fetch),      # 부산시립미술관 전시
    # Sprint 2 — 부산문화포털 다봄 (부산 전체 공연 통합, 159건)
    ("dabom",                  dabom.fetch),
    # 공연예술통합전산망 — 공연시간·가격·관람연령 (KOPIS_API_KEY 가 없으면 0건으로 넘어간다)
    ("kopis",                  kopis.fetch),
    # Phase v3.10 — 부산 푸디투어 향토음식 매거진 (92건, vb_* 매칭 0%, 완전 새 콘텐츠)
    ("foodie_tour",            foodie_tour.fetch),
    # 벡스코 전시·박람회 (모터쇼/보트쇼/엑스포 등 — 타 소스 미커버 카테고리)
    ("bexco",                  bexco.fetch),
]


def run() -> int:
    load_dotenv()
    missing = [k for k in REQUIRED_SECRETS if not os.environ.get(k)]
    if missing:
        print(
            f"[main] FAIL: required secrets missing: {missing} — silent skip 차단을 위해 즉시 종료",
            file=sys.stderr,
        )
        return 1
    conn = connect(DB_PATH)

    # Deprecated source cleanup (idempotent) — busan_attraction 은 vb_attraction 과
    # 100% title overlap (212/212). main SOURCES 에 없어 stale 잔재로 manifest 노이즈.
    deprecated_sources = ("busan_attraction",)
    for src in deprecated_sources:
        cur = conn.execute("DELETE FROM events WHERE source = ?", (src,))
        if cur.rowcount > 0:
            print(f"[cleanup] deprecated source '{src}' → {cur.rowcount} rows 제거")

    # 키워드 기반 노이즈 row 직접 삭제 (filter_events 의 NEGATIVE_KEYWORDS 와 동일 정책).
    # 다음 export 까지 기다리지 않고 DB 자체에서 즉시 정리 → R2 backup 도 깨끗.
    deprecated_keywords = ("청년내일저축계좌", "저축계좌", "신규 참여자 모집", "신규참여자 모집")
    for kw in deprecated_keywords:
        cur = conn.execute(
            "DELETE FROM events WHERE title LIKE ? OR description LIKE ?",
            (f"%{kw}%", f"%{kw}%"),
        )
        if cur.rowcount > 0:
            print(f"[cleanup] keyword '{kw}' → {cur.rowcount} rows 제거")
    conn.commit()

    total_new = total_upd = 0
    total_filter = {"keep": 0, "minor": 0, "drop": 0}
    for name, fetch_fn in SOURCES:
        try:
            events: list[Event] = fetch_fn()
        except Exception as exc:
            print(f"[{name}] FAILED: {exc}", file=sys.stderr)
            continue
        pre_count = len(events)
        events, fstats = filter_events(events)
        for k, v in fstats.items():
            total_filter[k] += v
        # 사전 예약 메타 자동 추출 (booking_required/deadline/opens_at)
        for ev in events:
            if ev.category in ("festival", "performance", "exhibition", "blog_post"):
                enrich_booking(ev)
            # 연례 축제 정적 캘린더 매칭 (선견지명 — 본행사 1~2개월 전 발매 추정)
            if ev.category == "festival":
                apply_calendar(ev)
        ins, upd = upsert_events(conn, events)
        total_new += ins
        total_upd += upd
        print(
            f"[{name}] fetched={pre_count} keep={fstats['keep']} "
            f"minor={fstats['minor']} drop={fstats['drop']} new={ins} updated={upd}"
        )

    # 소스가 반환 중단한 festival 이벤트의 null start_date 를 booking_calendar 로 직접 보강
    try:
        repaired = backfill_calendar_dates(conn)
        if repaired:
            print(f"[calendar_backfill] repaired={repaired}")
    except Exception as exc:
        print(f"[calendar_backfill] FAILED: {exc}", file=sys.stderr)

    # 옛 코드가 넣은 틀린 값(가짜 마감일·어긋난 좌표·404 링크 등)을 DB 에서 바로잡는다
    try:
        print(f"[repair] {repair_events(conn, today_kst())}")
    except Exception as exc:
        print(f"[repair] FAILED: {exc}", file=sys.stderr)

    # 일정여행 코스 — 별도 vb_courses 테이블 사용
    try:
        c_ins, c_upd = visitbusan.fetch_courses_as_table()
        print(f"[vb_courses] new={c_ins} updated={c_upd}")
    except Exception as exc:
        print(f"[vb_courses] FAILED: {exc}", file=sys.stderr)

    # 갈맷길 enrich — 9코스 85 stops, vb_* row 에 galmaet_course/gugan 메타만 머지
    try:
        g_enr, g_new = galmaet.enrich_and_upsert(conn)
        print(f"[galmaet] enriched={g_enr} new_standalone={g_new}")
    except Exception as exc:
        print(f"[galmaet] FAILED: {exc}", file=sys.stderr)

    # 도보여행 enrich — 51 코스 매거진. vb_theme row 에 transport/tip/story_excerpt 보강
    try:
        w_enr, w_new = walking_tour.enrich_and_upsert(conn)
        print(f"[walking_tour] enriched={w_enr} new_standalone={w_new}")
    except Exception as exc:
        print(f"[walking_tour] FAILED: {exc}", file=sys.stderr)

    today = today_kst().isoformat()
    upcoming = conn.execute(
        "SELECT title, start_date, venue FROM events "
        "WHERE start_date IS NULL OR start_date >= ? "
        "ORDER BY start_date LIMIT 20",
        (today,),
    ).fetchall()
    print(f"\n=== Upcoming / undated ({len(upcoming)}) ===")
    for row in upcoming:
        print(f"  {row['start_date'] or '?':<12} {row['title']}  @ {row['venue'] or '-'}")

    print(
        f"\n=== Filter totals === keep={total_filter['keep']} "
        f"minor={total_filter['minor']} drop={total_filter['drop']}"
    )
    print(f"Total new={total_new} updated={total_upd}  db={DB_PATH}")
    return 0


if __name__ == "__main__":
    sys.exit(run())
