"""조용한 수집 실패 찾기 — 멈춘 소스·예보 빈 날 (네트워크 0)."""
from __future__ import annotations

import unittest
from datetime import date, datetime, timedelta

from scripts.check_health import stale_sources, weather_gaps
from sources._kst import KST

NOW = datetime(2026, 12, 20, 10, 0, tzinfo=KST)


class HealthTest(unittest.TestCase):
    def test_stale_sources(self):
        seen = {"dabom": "2026-12-20T00:54:50+00:00", "tour_api": "2026-12-04T10:43:53+00:00",
                "walking_tour": "2026-11-04T01:33:00+00:00", "broken": None}
        self.assertEqual(stale_sources({k: {"last_seen": v} for k, v in seen.items()}, NOW), ["tour_api 15일째 0건"])

    def test_weather_gaps(self):
        days = [{"date": (date(2026, 12, 20) + timedelta(days=i)).isoformat()} for i in range(8) if i != 6]
        self.assertEqual(weather_gaps(days, date(2026, 12, 20)), ["예보 없는 날 12/26"])
        self.assertEqual(weather_gaps(days + [{"date": "2026-12-26"}], date(2026, 12, 20)), [])


if __name__ == "__main__":
    unittest.main()
