"""이미 저장된 행사 정보의 틀린 값을 바로잡는다 / fix wrong values already stored in the DB.

수집기는 소스가 그 행사를 다시 돌려줄 때만 값을 덮어쓴다. 블로그 글처럼 목록에서 밀려난 행사는
옛 코드가 넣은 틀린 값(가짜 예매 마감일·어긋난 좌표·404 링크)이 DB 에 그대로 남는다.
main.py 가 모든 소스를 저장한 뒤 매번 부른다. 여러 번 돌려도 결과가 같다(idempotent).
"""
from __future__ import annotations

import re
import sqlite3
from datetime import date

from sources._age import age_from_title, find_age_text, parse_min_age
from sources._booking_calendar import calendar_entry, estimated_opens_at, is_estimated_start, needs_booking
from sources._booking_extractor import enrich_booking
from sources._kma_grid import latlon_to_grid
from sources._tour_filter import BOILERPLATE_VENUES
from sources._venues import guess_venue_coords
from storage.db import Event

# 2026-12-20 이전 _venues.py 가 쓰던 틀린 좌표 → 장소 이름. 행사·글의 좌표가 이 값과 완전히 같을 때만 바꾼다.
# / exact coordinates written by earlier versions of _venues.py
_OLD_COORDS: dict[tuple[float, float], str] = {
    (35.1021, 128.9991): "부산현대미술관",
    (35.1699, 129.1385): "부산시립미술관",
    (35.0829, 129.0848): "국립해양박물관",
    (35.1144, 129.0740): "부산시민회관",
    (35.1717, 129.1286): "영화의전당",
    (35.1682, 129.1313): "벡스코",
    (35.1693, 129.1342): "벡스코",          # sources/bexco.py 에 따로 적혀 있던 값
    (35.1489, 129.0848): "F1963",
    (35.1630, 129.1687): "해운대문화회관",
    (35.2452, 129.0902): "금정문화회관",
    (35.1581, 129.1416): "APEC나루공원",
    (35.1627, 129.0669): "송상현광장",
    (35.1516, 128.9705): "삼락생태공원",
    (35.1762, 128.9538): "대저생태공원",
    (35.0954, 129.1229): "오륙도",
}

# 좌표·구가 엉뚱하게 저장된 식당 (source, source_id) → (lat, lon, gugun) — 주소를 Kakao 로 조회해 확인
_PLACE_FIXES: dict[tuple[str, str], tuple[float, float, str]] = {
    ("vb_food", "2353"): (35.157582, 129.121534, "수영구"),    # 델리봉 — 수영구 민락로27번길 4
    ("vb_food", "1811"): (35.156525, 129.178360, "해운대구"),  # 팔레트 — 해운대구 달맞이길65번길 154
    ("vb_food", "1446"): (35.182306, 129.076405, "연제구"),    # 큐제 — 연제구 중앙대로1043번길 34
}

# 목록에는 관람연령이 없지만 예매처에서 확인한 공연 (제목에 들어 있는 말, 관람연령 문구, 확인한 곳)
# KOPIS 가 같은 공연을 주면 그쪽 값이 우선한다 / hand-checked age limits; KOPIS wins when present.
_AGE_FIXES: tuple[tuple[str, str, str], ...] = (
    ("해밀턴", "중학생 이상 관람가 (보호자 동반해도 미만은 입장 불가)", "https://nol.yanolja.com/ticket/products/26015651"),
)

_CALENDAR_PREFIX_RE = re.compile(r"^\[(?:🎪|🗓)[^\]]*\][^|]*\|\s*")
_HOURS_DATE_RE = re.compile(r"(20\d{2})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})")
_CLOCK_RANGE_RE = re.compile(r"(\d{1,2}:\d{2})\s*[~∼〜–-]\s*(\d{1,2}:\d{2})")


def _set_coords(conn: sqlite3.Connection, row_id: int, lat: float, lon: float) -> None:
    nx, ny = latlon_to_grid(lat, lon)
    conn.execute("UPDATE events SET lat=?, lon=?, nx=?, ny=? WHERE id=?", (lat, lon, nx, ny, row_id))


def _fix_links(conn: sqlite3.Connection) -> int:
    dup = "/kor/CMS/EventScheduleMgr/kor/CMS/EventScheduleMgr/"
    return conn.execute(
        "UPDATE events SET url=REPLACE(url, ?, '/kor/CMS/EventScheduleMgr/') WHERE source='bexco' AND url LIKE ?",
        (dup, f"%{dup}%"),
    ).rowcount


def _fix_coords(conn: sqlite3.Connection) -> int:
    n = 0
    for (lat, lon), name in _OLD_COORDS.items():
        _, new_lat, new_lon = guess_venue_coords(name)
        rows = conn.execute(
            "SELECT id FROM events WHERE lat=? AND lon=? "
            "AND category IN ('festival','performance','exhibition','blog_post')", (lat, lon)).fetchall()
        for r in rows:
            _set_coords(conn, r["id"], new_lat, new_lon)
        n += len(rows)
    for (source, sid), (lat, lon, gugun) in _PLACE_FIXES.items():
        row = conn.execute(
            "SELECT id, lat, lon, gugun FROM events WHERE source=? AND source_id=?", (source, sid)).fetchone()
        if row and (row["lat"], row["lon"], row["gugun"]) != (lat, lon, gugun):
            _set_coords(conn, row["id"], lat, lon)
            conn.execute("UPDATE events SET gugun=? WHERE id=?", (gugun, row["id"]))
            n += 1
    return n


def _fill_venue(conn: sqlite3.Connection) -> int:
    """좌표 없는 행사에 장소를 채운다: 장소 이름 → 좌표표, 없으면 연례 축제 캘린더의 장소."""
    n = 0
    for r in conn.execute(
        "SELECT id, category, title, venue FROM events "
        "WHERE lat IS NULL AND category IN ('festival','performance','exhibition')"
    ).fetchall():
        venue = r["venue"] if r["venue"] not in BOILERPLATE_VENUES else None
        if not venue and r["category"] == "festival" and (entry := calendar_entry(r["title"])):
            venue = entry.get("venue")
        _, lat, lon = guess_venue_coords(venue)
        if venue and venue != r["venue"]:
            conn.execute("UPDATE events SET venue=? WHERE id=?", (venue, r["id"]))
        if lat is not None:
            _set_coords(conn, r["id"], lat, lon)
            n += 1
    return n


def _fix_booking(conn: sqlite3.Connection, today: date) -> int:
    """예약 표시를 본문·캘린더에서 다시 계산한다 — 근거 없는 마감일·시작일을 지운다."""
    n = 0
    for r in conn.execute(
        "SELECT * FROM events WHERE category IN ('festival','performance','exhibition','blog_post') "
        "AND (booking_required=1 OR booking_deadline IS NOT NULL OR booking_opens_at IS NOT NULL)"
    ).fetchall():
        try:  # 'N월 N일까지' 의 연도는 그 글이 처음 들어온 날 기준으로 잡아야 한다
            anchor = date.fromisoformat((r["first_seen"] or "")[:10])
        except ValueError:
            anchor = today
        ev = Event(
            source=r["source"], source_id=r["source_id"], title=r["title"], category=r["category"],
            start_date=r["start_date"], venue=r["venue"], url=r["url"], price=r["price"],
            description=_CALENDAR_PREFIX_RE.sub("", r["description"] or ""),
        )
        enrich_booking(ev, anchor=anchor)
        entry = calendar_entry(r["title"]) if r["category"] == "festival" else None
        if entry and needs_booking(entry):
            ev.booking_required = 1
            ev.booking_opens_at = ev.booking_opens_at or estimated_opens_at(r["title"], r["start_date"])
        elif entry:
            ev.booking_required, ev.booking_deadline, ev.booking_opens_at = 0, None, None
        new = (ev.booking_required, ev.booking_deadline, ev.booking_opens_at)
        if new != (r["booking_required"], r["booking_deadline"], r["booking_opens_at"]):
            conn.execute(
                "UPDATE events SET booking_required=?, booking_deadline=?, booking_opens_at=? WHERE id=?",
                (*new, r["id"]))
            n += 1
    return n


def _fix_tentative(conn: sqlite3.Connection) -> int:
    """일정이 확정됐는데 '추정' 표시가 남은 행사 — 잠정값(그 달 15일)이 아니면 지운다."""
    ids = [r["id"] for r in conn.execute(
        "SELECT id, title, start_date FROM events WHERE subtype='tentative_date'").fetchall()
        if not is_estimated_start(r["title"], r["start_date"])]
    conn.executemany("UPDATE events SET subtype=NULL WHERE id=?", [(i,) for i in ids])
    return len(ids)


def _fix_hours(conn: sqlite3.Connection) -> int:
    """운영시간 칸에 작년 기간이 적힌 축제('2025년 11월 29일 ~ …, 점등시간 18:00~23:00') → 시간대만 남긴다."""
    n = 0
    for r in conn.execute(
        "SELECT id, hours, start_date FROM events WHERE category='festival' AND hours IS NOT NULL"
    ).fetchall():
        dates = [f"{y}-{int(m):02d}-{int(d):02d}" for y, m, d in _HOURS_DATE_RE.findall(r["hours"])]
        if not dates or not r["start_date"] or max(dates) >= r["start_date"]:
            continue
        m = _CLOCK_RANGE_RE.search(r["hours"])
        conn.execute("UPDATE events SET hours=? WHERE id=?", (f"{m.group(1)}~{m.group(2)}" if m else None, r["id"]))
        n += 1
    return n


def _fill_age(conn: sqlite3.Connection) -> int:
    n = 0
    for r in conn.execute(
        "SELECT id, title, description FROM events "
        "WHERE min_age IS NULL AND category IN ('festival','performance','exhibition')"
    ).fetchall():
        text = next((t for kw, t, _src in _AGE_FIXES if kw in (r["title"] or "")), None) \
            or find_age_text(r["description"]) or age_from_title(r["title"])
        if text and (age := parse_min_age(text)) is not None:
            conn.execute("UPDATE events SET min_age=?, age_text=? WHERE id=?", (age, text, r["id"]))
            n += 1
    return n


def _fix_tier(conn: sqlite3.Connection) -> int:
    """비짓부산(부산관광공사) 공식 일정인데 출처 등급이 비어 있는 행 — AI 추천 후보 조건이 S/A 다."""
    return conn.execute(
        "UPDATE events SET trust_tier='S' WHERE source='vb_schedule' AND trust_tier IS NULL").rowcount


def repair_events(conn: sqlite3.Connection, today: date) -> dict[str, int]:
    """전부 실행하고 고친 건수를 돌려준다."""
    stats = {
        "links": _fix_links(conn),
        "coords": _fix_coords(conn),
        "venue": _fill_venue(conn),
        "booking": _fix_booking(conn, today),
        "tentative": _fix_tentative(conn),
        "hours": _fix_hours(conn),
        "age": _fill_age(conn),
        "tier": _fix_tier(conn),
    }
    conn.commit()
    return stats
