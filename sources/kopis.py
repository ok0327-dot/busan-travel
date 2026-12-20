"""KOPIS 공연예술통합전산망 — 부산 공연의 날짜·공연시간·가격·**관람연령**·예매처.

출처 표기(이용조건) / attribution: (재)예술경영지원센터 공연예술통합전산망(www.kopis.or.kr)
키: kopis.or.kr 오픈API 에서 개인도 무료 발급 → 환경변수 KOPIS_API_KEY (data.go.kr 키와 별개).
     키가 없으면 조용히 0건으로 넘어간다 — 다봄(dabom) 목록은 그대로 쓴다.

왜 / Why: 다봄 목록에는 관람연령·시간·가격이 없어 '해밀턴'(중학생 이상)이 9세 아이와 볼 공연으로 추천됐다.

규격 (개발가이드 5.0, 2026-04-23):
  목록  /pblprfr?service&stdate&eddate&cpage&rows&signgucode   — 한 번에 최대 31일·100건
  상세  /pblprfr/{mt20id}?service
  오류도 HTTP 200 이다: <dbs><db><returncode>02</returncode><errmsg>…</errmsg></db></dbs>
"""
from __future__ import annotations

import os
import re
import sys
import time
import xml.etree.ElementTree as ET
from datetime import date, timedelta

from config import KOPIS_BUSAN_SIGNGU, KOPIS_ENDPOINT
from sources._adapter import HTTPSession, report
from sources._age import parse_min_age
from sources._kst import today_kst
from sources._venues import guess_venue_coords, is_major_venue
from storage.db import Event

SOURCE = "kopis"
MAX_WINDOW_DAYS = 31     # 목록 조회 기간 상한 (양 끝 포함) / API limit, inclusive
ROWS = 100               # 한 쪽 최대 건수 / API limit
DAYS_AHEAD = 62          # 두 달 앞까지 — 주말 계획·예매에 충분하다
MAX_PAGES = 10
TIME_BUDGET_S = 240      # 상세까지 다 못 받아도 여기서 멈춘다(받은 것만 저장)

session = HTTPSession(SOURCE, timeout=20, rate_limit_s=0.15, retries=1)
# 프로그램용 공식 API 라 브라우저인 척할 필요가 없다. 다만 기본 이름(python-requests)은 400 'Request Blocked' 로
# 막힌다 → 평범한 프로그램 이름을 쓴다 (2026-12-20 GitHub 해외 러너·국내 PC 모두 200 확인)
session.s.headers.update({"User-Agent": "event-collector/1.0", "Accept": "application/xml"})

_TITLE_REGION_RE = re.compile(r"\s*\[부산[^\]]*\]\s*$")


class KopisError(RuntimeError):
    """KOPIS 가 오류 코드를 돌려줬다(키 미등록·한도 초과 등)."""


def _text(el: ET.Element, tag: str) -> str | None:
    val = re.sub(r"\s+", " ", el.findtext(tag) or "").strip()
    return val or None


def _iso(value: str | None) -> str | None:
    """'2026.12.17' → '2026-12-17'."""
    m = re.fullmatch(r"(\d{4})\.(\d{2})\.(\d{2})", value or "")
    return "-".join(m.groups()) if m else None


def _showtimes(value: str | None) -> str | None:
    """'토요일 ~ 일요일(11:00,14:00), HOL(13:00)' → '토~일 11:00·14:00, 공휴일 13:00'."""
    if not value:
        return None
    s = re.sub(r"([월화수목금토일])요일", r"\1", value.replace("HOL", "공휴일"))
    s = re.sub(r"\s*~\s*", "~", s)
    return re.sub(r"\s*\(([^()]*)\)", lambda m: " " + re.sub(r"\s*,\s*", "·", m.group(1).strip()), s)


def _https(url: str | None) -> str | None:
    """포스터 주소는 http://www.kopis.or.kr/… 로 온다 → https 화면에서 막히지 않게 바꾼다."""
    if not url:
        return None
    return re.sub(r"^http://(?:www\.)?kopis\.or\.kr/", "https://kopis.or.kr/", url)


def parse_dbs(content: bytes) -> list[ET.Element]:
    """응답 XML → <db> 목록. 오류 코드가 들어 있으면 KopisError."""
    rows = ET.fromstring(content).findall(".//db")
    for db in rows:
        code = _text(db, "returncode")
        if code and code != "00":
            raise KopisError(f"{code} {_text(db, 'errmsg') or ''}".strip())
    return rows


def windows(start: date, days_ahead: int) -> list[tuple[str, str]]:
    """[start, start+days_ahead] 를 31일 이하 구간으로 나눈다 → [(YYYYMMDD, YYYYMMDD)]."""
    out = []
    end = start + timedelta(days=days_ahead)
    cur = start
    while cur <= end:
        stop = min(cur + timedelta(days=MAX_WINDOW_DAYS - 1), end)
        out.append((f"{cur:%Y%m%d}", f"{stop:%Y%m%d}"))
        cur = stop + timedelta(days=1)
    return out


def parse_detail(db: ET.Element) -> Event:
    """상세(또는 목록) <db> → Event. 목록에는 없는 값은 None 으로 남는다."""
    pid = _text(db, "mt20id") or ""
    venue = _text(db, "fcltynm")
    _, lat, lon = guess_venue_coords(venue)
    age_text = _text(db, "prfage")
    booking_url = next(
        (u for n in db.findall(".//relateurl") if (u := (n.text or "").strip()).startswith("http")), None)
    child = _text(db, "child")
    story = _text(db, "sty")
    return Event(
        source=SOURCE,
        source_id=pid,
        category="performance",
        subtype=_text(db, "genrenm"),
        title=_TITLE_REGION_RE.sub("", _text(db, "prfnm") or ""),
        start_date=_iso(_text(db, "prfpdfrom")),
        end_date=_iso(_text(db, "prfpdto")),
        venue=venue,
        url=f"https://kopis.or.kr/por/db/pblprfr/pblprfrView.do?menuId=MNU_00020&mt20Id={pid}",
        booking_url=booking_url,
        image_url=_https(_text(db, "poster")),
        description=story,
        price=_text(db, "pcseguidance"),
        showtimes=_showtimes(_text(db, "dtguidance")),
        runtime=_text(db, "prfruntime"),
        age_text=age_text,
        min_age=parse_min_age(age_text),
        for_kids=1 if child == "Y" else (0 if child == "N" else None),
        lat=lat,
        lon=lon,
        trust_tier="S",
        raw={c.tag: c.text for c in db if not len(c)},
    )


def _list(key: str, stdate: str, eddate: str) -> list[ET.Element]:
    out: list[ET.Element] = []
    for page in range(1, MAX_PAGES + 1):
        r = session.get(KOPIS_ENDPOINT, params={
            "service": key, "stdate": stdate, "eddate": eddate,
            "cpage": page, "rows": ROWS, "signgucode": KOPIS_BUSAN_SIGNGU,
        })
        if r is None:
            break
        rows = parse_dbs(r.content)
        out.extend(rows)
        if len(rows) < ROWS:
            break
    return out


def fetch(days_ahead: int = DAYS_AHEAD, time_budget_s: float = TIME_BUDGET_S) -> list[Event]:
    key = (os.environ.get("KOPIS_API_KEY") or "").strip()
    if not key:
        print(f"[{SOURCE}] SKIP: KOPIS_API_KEY 미설정 (kopis.or.kr 오픈API 에서 발급)", file=sys.stderr)
        return []
    deadline = time.monotonic() + time_budget_s
    listed: dict[str, ET.Element] = {}
    for stdate, eddate in windows(today_kst(), days_ahead):
        for db in _list(key, stdate, eddate):
            if pid := _text(db, "mt20id"):
                listed.setdefault(pid, db)

    events: list[Event] = []
    n_detail = 0
    for pid, row in listed.items():
        # 화면에는 주요 공연장 공연만 나간다(export 의 is_major_venue) → 상세도 그만큼만 부른다
        if not is_major_venue(_text(row, "fcltynm")):
            continue
        detail = None
        if time.monotonic() < deadline:
            r = session.get(f"{KOPIS_ENDPOINT}/{pid}", params={"service": key})
            try:
                detail = next(iter(parse_dbs(r.content)), None) if r is not None else None
            except (KopisError, ET.ParseError) as exc:  # 한 건의 오류로 나머지 목록까지 버리지 않는다
                print(f"[{SOURCE}] detail {pid}: {exc}", file=sys.stderr)
            n_detail += detail is not None
        events.append(parse_detail(detail if detail is not None else row))
    return report(SOURCE, events, listed=len(listed), detail=n_detail)


if __name__ == "__main__":
    for e in fetch():
        print(f"  {e.start_date}~{e.end_date} {e.title} @ {e.venue} | {e.age_text}({e.min_age}) | {e.showtimes} | {e.price}")
