"""출처가 다른 같은 행사를 하나로 묶는다 / merge records of the same event from different sources.

왜 / Why (2026-12 조사): 해운대빛축제 7건·광복로 트리축제 9건처럼 비짓부산·부산시 API·구청 블로그가 같은 축제를
  저마다 다른 제목·시작일로 올려, 주말 화면 절반이 같은 축제였다. 프론트의 중복 판정은 시작일·제목이 거의 같아야
  해서 못 잡는다. 여기서는
    ① 연례 축제 캘린더(booking_calendar.json)의 같은 항목에 걸리고 기간이 겹치면, 또는
    ② 시작일이 같고 제목 핵심이 서로를 포함하면
  같은 행사로 보고, 대표 하나를 고른 뒤 빈 칸(장소·좌표·시간·요금·사진·관람연령)을 나머지에서 채운다.
  나머지에는 dup_of = 대표 id 를 달아 화면·AI 후보에서 뺀다(데이터는 지우지 않는다).
"""
from __future__ import annotations

import re
from datetime import date

from sources._booking_calendar import series_key
from sources._tour_filter import BOILERPLATE_VENUES

GROUP_CATEGORIES = ("festival", "exhibition", "performance")
# 대표로 고를 때의 출처 신뢰 순서 — 일정이 확정된 공식 일정판 > 큐레이션·정부 API > 구청 블로그 글
_SOURCE_RANK = {
    "kopis": 5, "vb_schedule": 4, "festivalbusan": 4, "dabom": 4, "dureraum_film": 4, "bexco": 4,
    "moca_busan": 4, "art_busan": 4, "dureraum": 3, "tour_api": 2, "vb_festival_curated": 2, "busan_festival": 2,
}
_FILL_FIELDS = (
    "venue", "address", "image", "price", "hours", "phone", "transport", "fee",
    "min_age", "age_text", "showtimes", "runtime", "booking_url", "for_kids",
)
_CORE_STRIP_RE = re.compile(r"\([^)]*\)|\[[^\]]*\]|20\d{2}년?|제?\s*\d+\s*회|부산|[^0-9A-Za-z가-힣一-龥]")


def title_core(title: str | None) -> str:
    return _CORE_STRIP_RE.sub("", title or "").lower()


def _period(e: dict) -> tuple[str, str] | None:
    s = (e.get("start") or "")[:10]
    if len(s) != 10:
        return None
    return s, (e.get("end") or s)[:10]


def _overlap(a: tuple[str, str], b: tuple[str, str]) -> bool:
    return a[0] <= b[1] and b[0] <= a[1]


def _source_rank(e: dict) -> int:
    src = e.get("source") or ""
    return _SOURCE_RANK.get(src.split(":")[0], 0 if src.startswith("naver_blog") else 1)


def _real_venue(e: dict) -> bool:
    v = (e.get("venue") or "").strip()
    return bool(v) and v not in BOILERPLATE_VENUES


def _rank(e: dict) -> tuple:
    filled = sum(bool(x) for x in (_real_venue(e), e.get("lat"), e.get("description"), e.get("hours"), e.get("image")))
    # KOPIS 끼리는 늦게 끝나고 일찍 시작하는 쪽이 대표 — 그래야 되풀이 등록의 남은 기간을 덮는다(_same_kopis_run)
    span = ("", 0)
    if e.get("source") == "kopis" and (p := _period(e)):
        span = (p[1], -int(re.sub(r"\D", "", p[0]) or 0))
    return (_source_rank(e), span, filled, -int(e.get("id") or 0))


def _venue_core(e: dict) -> str:
    v = re.sub(r"\((?:재|사|주)\)", "", e.get("venue") or "") if _real_venue(e) else ""
    return re.sub(r"[^0-9A-Za-z가-힣]", "", v).lower()


def _venues_conflict(a: dict, b: dict) -> bool:
    """둘 다 실제 장소가 있는데 서로 다르면 True — 같은 날 다른 곳에서 열리는 '송년음악회'를 묶지 않게."""
    va, vb = _venue_core(a), _venue_core(b)
    return bool(va and vb) and va not in vb and vb not in va


def _words(title: str | None) -> frozenset[str]:
    return frozenset(re.findall(r"[0-9a-z가-힣一-龥]+", (title or "").lower()))


def _same_by_title(a: dict, b: dict) -> bool:
    if a.get("category") != b.get("category") or _venues_conflict(a, b):
        return False
    same_start = (a.get("start") or "")[:10] == (b.get("start") or "")[:10]
    if a.get("source") == b.get("source"):
        # 같은 출처는 서로 다른 회차·프로그램일 수 있다 → 날짜·장소가 같고 낱말이 완전히 같을 때만
        # ("〈재해석된 언어들〉 김대훈 색소폰 독주회" = "김대훈 색소폰 독주회: 재해석된 언어들")
        return same_start and bool(_venue_core(a) and _venue_core(b)) and _words(a.get("title")) == _words(b.get("title"))
    # KOPIS 와 다봄은 같은 공연의 첫날을 다르게 적기도 한다 → 장소가 같고 기간이 겹치면 시작일은 안 본다
    kopis_pair = "kopis" in (a.get("source"), b.get("source")) and _venue_core(a) and _venue_core(b)
    if not same_start and not (kopis_pair and _overlap(_period(a), _period(b))):
        return False
    ca, cb = title_core(a.get("title")), title_core(b.get("title"))
    # 같은 공연장·겹치는 기간이면 짧은 제목도 앞머리로 맞춘다 — '해밀턴' = '해밀턴 내한공연 (Musical HAMILTON)'
    if kopis_pair and min(len(ca), len(cb)) >= 2 and (ca.startswith(cb) or cb.startswith(ca)):
        return True
    return min(len(ca), len(cb)) >= 4 and (ca in cb or cb in ca)


def _same_kopis_run(main: dict, other: dict, today_iso: str) -> bool:
    """KOPIS 는 같은 공연을 예매 회차마다 따로 올리기도 한다('지금 우리는' 10/15~·11/5~) → 장소·제목이 같고
    남은 기간을 대표가 덮으면 하나로 본다."""
    return (
        main.get("source") == other.get("source") == "kopis"
        and bool(_venue_core(main)) and _venue_core(main) == _venue_core(other)
        and _words(main.get("title")) == _words(other.get("title"))
        and _overlap(_period(main), _period(other)) and _covers(main, other, today_iso)
    )


# 긴 축제 안의 짧은 특별 행사("진짜 산타를 찾아라!" 12/25 하루)는 그 자체로 볼거리라 축제에 묻지 않는다.
# 교통 통제·안내 글만 축제에 묶는다 / short special events inside a long festival stay separate, notices don't.
_NOTICE_RE = re.compile(r"안내|공지|통제|차\s*없는|주차|후기|현장\s*(?:모습|스케치)|개막식|SNS|인스타그램|모집|결과")


def _days(p: tuple[str, str]) -> int:
    try:
        return (date.fromisoformat(p[1]) - date.fromisoformat(p[0])).days + 1
    except ValueError:
        return 1


def _is_special_day(main: dict, other: dict) -> bool:
    return (
        _days(_period(other)) <= 3 and _days(_period(main)) >= 14
        and not _NOTICE_RE.search(other.get("title") or "")
    )


def _covers(main: dict, other: dict, today_iso: str) -> bool:
    """대표의 기간이 다른 쪽의 '오늘 이후' 구간을 덮는가 — 덮지 못하면 숨기지 않는다."""
    m, o = _period(main), _period(other)
    return bool(m and o) and m[0] <= max(o[0], today_iso) and m[1] >= o[1]


def mark_duplicates(events: list[dict], today: date) -> int:
    """events(_jsonable dict 목록)를 제자리에서 고친다. Returns dup_of 를 단 건수."""
    today_iso = today.isoformat()
    live = [e for e in events if e.get("category") in GROUP_CATEGORIES and (p := _period(e)) and p[1] >= today_iso]
    live.sort(key=_rank, reverse=True)
    series = {id(e): series_key(e.get("title")) for e in live}
    mains: list[dict] = []
    n = 0
    for e in live:
        main = next((
            m for m in mains
            if _same_by_title(m, e) or _same_kopis_run(m, e, today_iso) or (
                series[id(e)] and series[id(e)] == series[id(m)]
                and _overlap(_period(m), _period(e)) and _covers(m, e, today_iso) and not _is_special_day(m, e)
            )
        ), None)
        if main is None:
            mains.append(e)
            continue
        e["dup_of"] = main["id"]
        n += 1
        _fill(main, e)
    return n


_PAID_RE = re.compile(r"유료|입장료|관람료|\d원")


def _fill(main: dict, other: dict) -> None:
    # 같은 출처끼리 관람연령이 다르면 엄한 쪽 — 9세가 못 들어갈 수도 있는 공연을 추천하지 않게
    if main.get("source") == other.get("source") and (other.get("min_age") or 0) > (main.get("min_age") or 0):
        main["min_age"], main["age_text"] = other["min_age"], other.get("age_text")
    if not _real_venue(main) and _real_venue(other):
        main["venue"] = other["venue"]
    official = _source_rank(other) >= 2
    # '영화의 전당' + '영화의전당 야외광장' → 더 자세한 쪽. 비 오는 날 야외인지가 여기서 갈린다
    if official and _real_venue(other) and _venue_core(main) != _venue_core(other) \
            and _venue_core(other).startswith(_venue_core(main)):
        main["venue"] = other["venue"]
    # 돈을 내는 행사인지는 묶으면서 사라지면 안 된다
    paid = _PAID_RE.search(other.get("description") or "")
    if official and paid and main.get("description") and not main.get("price") and not main.get("fee") \
            and not _PAID_RE.search(main["description"]):
        main["description"] = f"{main['description']}\n\n{other['description']}"
    for k in _FILL_FIELDS:
        if main.get(k) in (None, "") and other.get(k) not in (None, ""):
            if k == "venue" and not _real_venue(other):
                continue
            main[k] = other[k]
    if main.get("lat") is None and other.get("lat") is not None:
        for k in ("lat", "lon", "nx", "ny"):
            main[k] = other.get(k)
    if not main.get("description") and other.get("description"):
        main["description"] = other["description"]
    # 묶인 행사 중 가장 높은 점수 — 사진·설명이 다른 출처에 있다고 뒤로 밀리지 않게
    for k in ("priority", "popularity_score"):
        vals = [v for v in (main.get(k), other.get(k)) if v is not None]
        if vals:
            main[k] = max(vals)
