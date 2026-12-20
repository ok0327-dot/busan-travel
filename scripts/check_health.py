"""수집이 '성공'으로 끝났지만 정보가 비거나 멈춘 곳을 찾아 한 줄로 출력한다 (알림 이슈 본문용).

왜 / Why (2026-12): 소스가 0건을 돌려주거나 중기예보가 9일 멈춰도 스텝은 초록불이라 아무도 몰랐다.
  - 소스별 마지막 수집이 STALE_DAYS 일 이상 지남 (manifest.json adapters.last_seen)
  - 오늘부터 8일 안에 예보 없는 날 (weather-daily.json) — 목·금에 주말 날씨를 보는 화면이라 8일이면 다음 주말까지 덮는다
  - AI 요약이 오늘 것이 아님 (ai-summary.json valid_for)
출력이 비어 있으면 이상 없음. 항상 exit 0 — 알림이 데이터 커밋을 막지 않게 한다.
"""
from __future__ import annotations

import json
import os
import sys
from datetime import date, datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from sources._kst import KST, now_kst  # noqa: E402

DATA = ROOT / "frontend" / "public" / "data"
STALE_DAYS = 3
WEATHER_DAYS = 8
# 일부러 더는 수집하지 않는 소스 — DB 에 옛 행만 남아 있다 / retired sources
RETIRED = {"naver_blog:cooolbusan", "walking_tour"}


def stale_sources(adapters: dict, now: datetime) -> list[str]:
    out = []
    for name, info in sorted(adapters.items()):
        try:
            age = (now - datetime.fromisoformat(info["last_seen"])).days
        except (KeyError, TypeError, ValueError):
            continue
        if name not in RETIRED and age >= STALE_DAYS:
            out.append(f"{name} {age}일째 0건")
    return out


def weather_gaps(days: list[dict], today: date) -> list[str]:
    have = {d.get("date") for d in days}
    missing = [d for i in range(WEATHER_DAYS) if (d := today + timedelta(days=i)).isoformat() not in have]
    return [f"예보 없는 날 {', '.join(f'{d:%m/%d}' for d in missing)}"] if missing else []


def _load(name: str) -> dict:
    try:
        return json.loads((DATA / name).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def main() -> int:
    now = now_kst()
    mode = os.environ.get("MODE", "all")
    found: list[str] = []
    if mode != "weather-only":
        adapters = _load("manifest.json").get("adapters") or {}
        found += stale_sources(adapters, now)
        if os.environ.get("KOPIS_KEY_SET") == "true" and "kopis" not in adapters:
            found.append("kopis 키는 있는데 0건")
    if mode != "events-only":
        found += weather_gaps(_load("weather-daily.json").get("days") or [], now.date())
    if mode == "all" and (valid := _load("ai-summary.json").get("valid_for")) != now.date().isoformat():
        found.append(f"AI 요약이 {valid or '없음'} 것")
    print(" · ".join(found))
    return 0


if __name__ == "__main__":
    sys.exit(main())
