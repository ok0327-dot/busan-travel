"""부산 하루 단위 예보 — 단기예보 → 중기예보 → Open-Meteo 순서로 날짜마다 하나씩 고른다.

왜 / Why (2026-12 조사):
  화면 배지와 AI 추천이 격자 하나(97,74)의 시각 하나만 보고, 그 격자가 비면 **48시간까지 떨어진 다른 날
  예보**를 그대로 보여 줬다(토요일 배지에 목요일 날씨). 일요일은 아예 표시하지 않았고, AI 는 "정보 없음"인데도
  "날씨 걱정 없이"라고 썼다. → 날짜별 예보를 여기서 한 번만 만들고 화면·AI 가 같은 값을 쓴다.
  예보가 없는 날은 만들지 않는다(빈 날 = "예보 없음"). / One forecast per date; no row means "no forecast".

우선순위 / Priority per date:
  1) kma_short  — 그 날짜 낮(09~18시) 예보가 MIN_DAY_SLOTS 개 이상 있는 격자. 대표 격자 우선, 없으면 가장 많이 채운 격자
  2) kma_mid    — 기상청 중기예보(부산 최저/최고)
  3) open_meteo — 기상청이 러너에서 안 열리는 날의 대비책. CC BY 4.0 이라 화면에 출처 링크가 따라가야 한다
"""
from __future__ import annotations

import sqlite3
from collections import Counter, defaultdict
from datetime import date, timedelta

# 부산 대표 격자 — 해운대·광안리(99,75) → 서면(98,75) → 시청(98,76) → 남포동(97,74). 다 비면 아무 부산 격자.
PREFERRED_CELLS: tuple[tuple[int, int], ...] = ((99, 75), (98, 75), (98, 76), (97, 74))
DAY_HOURS = range(9, 19)       # 낮 시간대 — 하늘상태·채움 판정
OUTING_HOURS = range(9, 22)    # 나들이 시간대 — 비·강수확률 판정(저녁 축제까지)
MIN_DAY_SLOTS = 3              # 3시간 간격 예보만 있던 날도 통과하도록 3칸
FORECAST_DAYS = 11             # 오늘 포함 D+0 ~ D+10


def _mode(values: list) -> int | None:
    vals = [v for v in values if v is not None]
    return Counter(vals).most_common(1)[0][0] if vals else None


def _from_short(slots: dict[int, sqlite3.Row]) -> dict:
    temps = [r["tmp"] for r in slots.values() if r["tmp"] is not None]
    outing = [r for h, r in slots.items() if h in OUTING_HOURS]
    wet = sorted(h for h, r in slots.items() if h in OUTING_HOURS and r["pty"])
    pops = [r["pop"] for r in outing if r["pop"] is not None]
    return {
        "tmin": round(min(temps)) if temps else None,
        "tmax": round(max(temps)) if temps else None,
        "sky": _mode([r["sky"] for h, r in slots.items() if h in DAY_HOURS]),
        "pty": _mode([r["pty"] for r in outing if r["pty"]]) or 0,
        "pop": max(pops) if pops else None,
        # 비·눈이 예보된 첫/마지막 시각 (나들이 시간대 안) — "비 10~21시"
        "wet": [wet[0], wet[-1]] if wet else None,
        "source": "kma_short",
    }


def _short_days(conn: sqlite3.Connection, start: date, end: date) -> dict[str, dict]:
    by_day: dict[str, dict[tuple[int, int], dict[int, sqlite3.Row]]] = defaultdict(lambda: defaultdict(dict))
    for r in conn.execute(
        "SELECT nx, ny, fcst_ts, tmp, pty, sky, pop FROM weather_fcst "
        "WHERE source='short' AND fcst_ts >= ? AND fcst_ts < ?",
        (f"{start:%Y%m%d}T00:00", f"{end + timedelta(days=1):%Y%m%d}T00:00"),
    ):
        ymd, hh = r["fcst_ts"][:8], int(r["fcst_ts"][9:11])
        by_day[ymd][(r["nx"], r["ny"])][hh] = r
    out: dict[str, dict] = {}
    for ymd, cells in by_day.items():
        def day_slots(cell):
            return sum(1 for h in cells[cell] if h in DAY_HOURS)
        usable = [c for c in cells if day_slots(c) >= MIN_DAY_SLOTS]
        if not usable:
            continue
        best = next((c for c in PREFERRED_CELLS if c in usable), None) \
            or max(usable, key=lambda c: (day_slots(c), -c[0], -c[1]))
        out[ymd] = _from_short(cells[best])
    return out


def _daily_rows(conn: sqlite3.Connection, source: str, label: str, start: date, end: date) -> dict[str, dict]:
    out: dict[str, dict] = {}
    for r in conn.execute(
        "SELECT fcst_ts, tmn, tmx, pty, sky, pop FROM weather_fcst "
        "WHERE source=? AND tmn IS NOT NULL AND tmx IS NOT NULL AND fcst_ts >= ? AND fcst_ts < ? "
        "ORDER BY updated_at",
        (source, f"{start:%Y%m%d}T00:00", f"{end + timedelta(days=1):%Y%m%d}T00:00"),
    ):
        out[r["fcst_ts"][:8]] = {
            "tmin": round(r["tmn"]), "tmax": round(r["tmx"]),
            "sky": r["sky"], "pty": r["pty"] or 0, "pop": r["pop"], "wet": None, "source": label,
        }
    return out


def build_daily(conn: sqlite3.Connection, today: date, days: int = FORECAST_DAYS) -> list[dict]:
    """오늘부터 days 일 동안의 예보 목록. 예보가 없는 날짜는 빠진다."""
    conn.row_factory = sqlite3.Row
    end = today + timedelta(days=days - 1)
    layers = (
        _short_days(conn, today, end),
        _daily_rows(conn, "mid", "kma_mid", today, end),
        _daily_rows(conn, "open_meteo", "open_meteo", today, end),
    )
    out = []
    for i in range(days):
        d = today + timedelta(days=i)
        ymd = f"{d:%Y%m%d}"
        hit = next((layer[ymd] for layer in layers if ymd in layer), None)
        if hit:
            out.append({"date": d.isoformat(), **hit})
    return out
