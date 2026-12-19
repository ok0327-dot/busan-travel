"""Open-Meteo 일별 예보 — 기상청 예보를 못 받은 날의 대비책(fallback).

왜 / Why: GitHub 러너(해외 IP)에서 apis.data.go.kr 이 며칠에 한 번 통째로 안 열린다. 목·금에 걸리면 주말 예보가
  비는데, Open-Meteo 는 키 없이 어디서나 열린다. 같은 날짜에 기상청 예보가 있으면 화면에는 기상청 것을 쓴다
  (sources/_weather_daily.py 의 우선순위).

이용 조건 / Terms: 비상업적 이용 무료, CC BY 4.0 → **값 옆에 출처 링크**가 있어야 한다
  (https://open-meteo.com/en/license). 프론트가 source == "open_meteo" 일 때 링크를 붙인다. "기상청 예보"로 부르지 않는다.
"""
from __future__ import annotations

import sqlite3
import sys
from datetime import datetime, timezone

from sources._adapter import HTTPSession

SOURCE = "weather_open_meteo"
URL = "https://api.open-meteo.com/v1/forecast"
LAT, LON = 35.1531, 129.1188      # 광안리해수욕장
NX, NY = 99, 75                   # weather_fcst 의 격자 칸 자리만 채운다(같은 지점의 기상청 격자)
FORECAST_DAYS = 11
session = HTTPSession(SOURCE, timeout=20, retries=2)


def wmo_to_kma(code: int | None) -> tuple[int | None, int]:
    """WMO 날씨 코드 → 기상청 (SKY, PTY). SKY 1 맑음·3 구름많음·4 흐림 / PTY 0 없음·1 비·2 비/눈·3 눈·4 소나기."""
    if code is None:
        return None, 0
    if code in (0, 1):
        return 1, 0
    if code == 2:
        return 3, 0
    if code in (3, 45, 48):
        return 4, 0
    if code in (56, 57, 66, 67):           # 어는 비 / freezing drizzle·rain
        return 4, 2
    if 51 <= code <= 65:
        return 4, 1
    if 71 <= code <= 77 or code in (85, 86):
        return 4, 3
    if 80 <= code <= 82 or 95 <= code <= 99:
        return 4, 4
    return None, 0


def parse_daily(payload: dict) -> list[tuple]:
    """응답 → [(YYYYMMDD, tmn, tmx, sky, pty, pop)]. 기온이 없는 날은 버린다."""
    d = payload.get("daily") or {}
    out = []
    for day, code, lo, hi, pop in zip(
        d.get("time") or [], d.get("weather_code") or [], d.get("temperature_2m_min") or [],
        d.get("temperature_2m_max") or [], d.get("precipitation_probability_max") or [],
    ):
        if lo is None or hi is None:
            continue
        sky, pty = wmo_to_kma(code)
        out.append((day.replace("-", ""), float(lo), float(hi), sky, pty, pop))
    return out


def upsert_forecasts(conn: sqlite3.Connection) -> int:
    r = session.get(URL, params={
        "latitude": LAT, "longitude": LON, "timezone": "Asia/Seoul", "forecast_days": FORECAST_DAYS,
        "daily": "weather_code,temperature_2m_min,temperature_2m_max,precipitation_probability_max",
    })
    if not r:
        return 0
    try:
        days = parse_daily(r.json())
    except ValueError as exc:
        print(f"[{SOURCE}] 응답 해석 실패: {exc}", file=sys.stderr)
        return 0
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    for ymd, lo, hi, sky, pty, pop in days:
        conn.execute(
            """INSERT OR REPLACE INTO weather_fcst
               (nx, ny, fcst_ts, source, tmp, tmn, tmx, pty, sky, pop, updated_at)
               VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
            (NX, NY, f"{ymd}T12:00", "open_meteo", (lo + hi) / 2, lo, hi, pty, sky, pop, now),
        )
    conn.commit()
    return len(days)


def main() -> int:
    from config import DB_PATH
    from storage.db import connect
    n = upsert_forecasts(connect(DB_PATH))
    print(f"[{SOURCE}] days={n}", file=sys.stderr)
    return 0 if n else 1


if __name__ == "__main__":
    sys.exit(main())
