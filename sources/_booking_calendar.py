"""부산 연례 축제 사전 예약 정적 캘린더 매칭.

`data/booking_calendar.json` 의 title_keywords 와 행사 title 을 매칭해서
booking_opens_at (= start_date - booking_offset_days) 를 자동 채움.

본행사 1~2개월 전 사전 예약이 시작되는 축제들을 미리 등록해두는 전략 —
description 에 "사전예약" 같은 키워드가 박힐 때 까지 기다리지 않고
선견지명으로 사용자에게 알림.

예약이 필요 없는 축제도 이 캘린더에 있다(booking_type "현장 관람"·"현장 행사"·"전시 관람").
전에는 매칭만 되면 전부 booking_required=1 이라 해운대빛축제·광복로 트리축제 같은 무료 야외 축제가
'사전예약'으로 보였다 → booking_type 에 예매·예약·신청 뜻이 있을 때만 1 로 둔다.
/ Only entries whose booking_type actually means booking set booking_required.
"""
from __future__ import annotations

import json
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any

CALENDAR_PATH = Path(__file__).parent.parent / "data" / "booking_calendar.json"

# booking_type 에 이 말이 있으면 미리 할 일(예매·예약·신청)이 있는 축제 / types that need action beforehand
_BOOKING_WORDS = ("예매", "예약", "신청", "모집", "등록", "유료")

_cache: list[dict] | None = None


def _load() -> list[dict]:
    global _cache
    if _cache is None:
        try:
            data = json.loads(CALENDAR_PATH.read_text(encoding="utf-8"))
            _cache = data.get("festivals", [])
        except (OSError, ValueError):
            _cache = []
    return _cache


def _match_calendar(title: str) -> dict | None:
    """행사 title 이 캘린더 title_keywords 매치되면 entry 반환."""
    if not title:
        return None
    blob = title.lower()
    for entry in _load():
        for kw in entry.get("title_keywords", []):
            if kw.lower() in blob:
                return entry
    return None


def needs_booking(entry: dict) -> bool:
    return any(w in (entry.get("booking_type") or "") for w in _BOOKING_WORDS)


def calendar_entry(title: str | None) -> dict | None:
    """title 에 맞는 캘린더 항목 (없으면 None). 중복 묶기·보정에서 쓴다."""
    return _match_calendar(title or "")


# 장소 이름이거나 여러 행사를 아우르는 이름 — 이 말이 겹친다고 같은 행사는 아니다
_NOT_A_SERIES = ("태종대", "수국", "페스티벌 시월", "페스티벌시월", "Festival Shiwol")


def series_key(title: str | None) -> str | None:
    """같은 연례 축제끼리 같은 값 — 출처마다 제목이 달라도('제13회 해운대빛축제' / '해운대 밤바다를…')
    한 축제로 묶는 데 쓴다 / stable key shared by every record of the same annual festival."""
    blob = (title or "").lower()
    for entry in _load():
        for kw in entry.get("title_keywords", []):
            if kw.lower() in blob:
                return None if kw in _NOT_A_SERIES else entry["title_keywords"][0]
    return None


def estimated_opens_at(title: str | None, start_date: str | None) -> str | None:
    """예매 시작 **추정일** = 시작일 − booking_offset_days. 예약이 필요 없는 축제는 None."""
    entry = _match_calendar(title or "")
    if not entry or not needs_booking(entry) or not start_date:
        return None
    try:
        sd = date.fromisoformat(start_date[:10])
    except ValueError:
        return None
    return (sd - timedelta(days=entry.get("booking_offset_days", 30))).isoformat()


def is_estimated_start(title: str | None, start_date: str | None) -> bool:
    """start_date 가 'annual_month 15일' 로 채운 잠정값인가 (정확 일정이 없는 축제만)."""
    entry = _match_calendar(title or "")
    if not entry or not entry.get("annual_month") or not start_date:
        return False
    return start_date[5:10] == f"{int(entry['annual_month']):02d}-15"


def _resolve_exact_dates(mapping: Any, anchor: date) -> tuple[str, str | None] | None:
    """exact_dates = {"2026": ["2026-06-26", "2026-06-28"], ...} 에서 아직 끝나지 않은
    (end >= 오늘) 가장 이른 회차를 (start, end) 로 반환. 없으면 None.

    visitbusan 큐레이션이 작년판 날짜를 보여줄 때, 우리가 아는 올해 정확 일정으로 덮어쓰기 위함.
    """
    if not isinstance(mapping, dict):
        return None
    today_iso = anchor.isoformat()
    best: tuple[str, str | None] | None = None
    for pair in mapping.values():
        if not pair:
            continue
        start = pair[0]
        end = pair[1] if len(pair) > 1 and pair[1] else start
        if end >= today_iso and (best is None or start < best[0]):
            best = (start, pair[1] if len(pair) > 1 else None)
    return best


def apply_calendar(ev: Any, *, anchor: date | None = None) -> bool:
    """Event 에 정적 캘린더 매칭 → booking_opens_at 추정 채움.

    Returns True = 매칭됨. 예약이 필요한 유형이면 booking_required=1, 현장 관람형이면 0(= 예약 불필요 확인됨).
    """
    if getattr(ev, "category", None) != "festival":
        return False
    title = getattr(ev, "title", None)
    entry = _match_calendar(title)
    if not entry:
        return False
    anchor = anchor or date.today()
    start_date = getattr(ev, "start_date", None)
    offset = entry.get("booking_offset_days", 30)

    # booking_opens_at + 날짜 보강: start_date 있으면 -offset, 없으면
    #   (1) 올해 정확 일정(exact_dates) → (2) annual_month 추정 순.
    opens = None
    approx_start: date | None = None
    exact: tuple[str, str | None] | None = None
    if start_date:
        try:
            sd = date.fromisoformat(start_date[:10])
            opens = (sd - timedelta(days=offset)).isoformat()
        except ValueError:
            pass
        # end_date 보강: 소스가 end_date 를 주지 않았을 때 exact_dates 로 보완.
        # start_date 기준 ±7일 이내에 exact_dates 일치 → end_date 확정 채움.
        if not getattr(ev, "end_date", None) and entry.get("exact_dates"):
            exact_for_end = _resolve_exact_dates(entry["exact_dates"], anchor)
            if exact_for_end and exact_for_end[1]:
                try:
                    exact_sd = date.fromisoformat(exact_for_end[0])
                    event_sd = date.fromisoformat(start_date[:10])
                    if abs((event_sd - exact_sd).days) <= 7:
                        ev.end_date = exact_for_end[1]
                except ValueError:
                    pass
    else:
        # (1) 올해 정확 일정 — visitbusan 이 작년판이어도 정확한 날짜로 노출
        exact = _resolve_exact_dates(entry.get("exact_dates"), anchor)
        if exact:
            try:
                opens = (date.fromisoformat(exact[0]) - timedelta(days=offset)).isoformat()
            except ValueError:
                pass
        elif entry.get("annual_month"):
            # (2) 올해 또는 내년의 annual_month 15일 추정 (다가오는 회차)
            am = int(entry["annual_month"])
            for year in (anchor.year, anchor.year + 1):
                try:
                    cand = date(year, am, 15)
                    if cand >= anchor:
                        approx_start = cand
                        opens = (cand - timedelta(days=offset)).isoformat()
                        break
                except ValueError:
                    continue

    if needs_booking(entry):
        ev.booking_required = 1
        if opens and not getattr(ev, "booking_opens_at", None):
            ev.booking_opens_at = opens
    else:
        # 사람이 '현장 관람'으로 확인해 둔 축제 — 본문 키워드로 켜진 예약 표시를 되돌린다
        ev.booking_required = 0
        ev.booking_opens_at = None
        ev.booking_deadline = None
    # venue 보강: 소스가 venue 를 비워둔 경우(예: vb_schedule 모빌리티쇼)만 채움
    if entry.get("venue") and not getattr(ev, "venue", None):
        ev.venue = entry["venue"]

    # 날짜 보강: 공식 일정 미발표인 연례 축제도 월별 캘린더에 노출되도록.
    #   exact = 확정 일정(정확) / approx = annual_month 잠정(subtype=tentative_date).
    #   (정확한 일정이 추후 소스에서 들어오면 upsert 가 덮어씀.)
    tentative = False
    if not start_date and exact is not None:
        ev.start_date = exact[0]
        if exact[1] and not getattr(ev, "end_date", None):
            ev.end_date = exact[1]
    elif not start_date and approx_start is not None:
        ev.start_date = approx_start.isoformat()
        if not getattr(ev, "subtype", None):
            ev.subtype = "tentative_date"
        tentative = True
    # 설명이 없을 때만 캘린더 메모로 채운다. 진짜 설명이 있으면 건드리지 않는다 —
    # 전에는 "[🎪 현장 행사] 11월. | …" 꼬리표가 본문 앞에 붙어 화면에 그대로 보였다.
    if not getattr(ev, "description", None):
        note = entry.get("note", "")
        booking_type = entry.get("booking_type", "")
        tag = "[🗓 일정 예정]" if tentative else f"[🎪 {booking_type}]" if booking_type else ""
        if tag:
            ev.description = f"{tag} {note}".strip()
    return True


def backfill_calendar_dates(conn: "sqlite3.Connection", anchor: date | None = None) -> int:
    """소스가 더 이상 반환하지 않는 festival 이벤트의 null start_date 를 DB에서 직접 보강.

    apply_calendar 는 소스가 해당 이벤트를 반환할 때만 실행되므로,
    소스 API 가 행사를 제거하거나 변경한 경우 DB 의 null start_date 가 수정되지 않는다.
    이 함수는 DB 에서 category='festival' AND start_date IS NULL 인 행을 찾아
    booking_calendar.json exact_dates 로 직접 보강한다.

    Returns: updated row count.
    """
    import sqlite3

    anchor = anchor or date.today()
    rows = conn.execute(
        "SELECT id, title, end_date, booking_opens_at FROM events "
        "WHERE category='festival' AND start_date IS NULL"
    ).fetchall()

    updated = 0
    for row in rows:
        entry = _match_calendar(row["title"])
        if not entry:
            continue
        exact = _resolve_exact_dates(entry.get("exact_dates"), anchor)
        if not exact:
            continue
        start = exact[0]
        end = exact[1]
        booking = needs_booking(entry)
        opens = estimated_opens_at(row["title"], start)
        conn.execute(
            "UPDATE events SET start_date=?, end_date=COALESCE(end_date,?), "
            "booking_opens_at=COALESCE(booking_opens_at,?), booking_required=? "
            "WHERE id=?",
            (start, end, opens, 1 if booking else 0, row["id"]),
        )
        updated += 1

    if updated:
        conn.commit()
    return updated


__all__ = [
    "apply_calendar",
    "backfill_calendar_dates",
    "calendar_entry",
    "estimated_opens_at",
    "is_estimated_start",
    "needs_booking",
    "series_key",
]
