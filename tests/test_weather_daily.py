"""하루 단위 예보 — 날짜마다 하나, 없는 날은 비운다 (DB 는 임시 파일, 네트워크 0).

2026-12: 토요일 배지에 목요일 날씨가 보였고(48시간까지 떨어진 예보를 사용), 중기예보는 실행일 기준으로 하루 밀렸다.
"""
from __future__ import annotations

import tempfile
import unittest
from datetime import date, datetime
from pathlib import Path
from unittest import mock

from sources import weather_kma_mid as mid
from sources import weather_open_meteo as om
from sources._kst import KST
from sources._weather_daily import build_daily
from storage.db import connect

TODAY = date(2026, 12, 24)   # 목요일


class WeatherCase(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.conn = connect(Path(self._tmp.name) / "t.db")

    def tearDown(self):
        self.conn.close()
        self._tmp.cleanup()

    def short(self, ymd, hours, cell=(99, 75), **v):
        row = {"tmp": 5, "pty": 0, "sky": 1, "pop": 10, **v}
        for h in hours:
            self.conn.execute(
                "INSERT OR REPLACE INTO weather_fcst (nx, ny, fcst_ts, source, tmp, pty, sky, pop, updated_at) "
                "VALUES (?,?,?,'short',?,?,?,?,'x')",
                (*cell, f"{ymd}T{h:02d}:00", row["tmp"], row["pty"], row["sky"], row["pop"]))

    def day_row(self, source, ymd, lo, hi, sky=1, pty=0, pop=0):
        self.conn.execute(
            "INSERT OR REPLACE INTO weather_fcst (nx, ny, fcst_ts, source, tmp, tmn, tmx, pty, sky, pop, updated_at) "
            "VALUES (98,76,?,?,?,?,?,?,?,?,'x')", (f"{ymd}T12:00", source, (lo + hi) / 2, lo, hi, pty, sky, pop))

    def daily(self):
        return {d["date"]: d for d in build_daily(self.conn, TODAY)}


class BuildDailyTest(WeatherCase):
    def test_missing_day_is_absent_not_borrowed(self):
        self.short("20261224", range(9, 22))
        self.assertEqual(list(self.daily()), ["2026-12-24"])

    def test_priority_short_then_mid_then_open_meteo(self):
        self.short("20261225", range(9, 22), tmp=7)
        for src, hi in (("mid", 20), ("open_meteo", 30)):
            self.day_row(src, "20261225", 1, hi)
            self.day_row(src, "20261226", 1, hi)
        self.day_row("open_meteo", "20261227", 1, 30)
        d = self.daily()
        self.assertEqual([(d[k]["source"], d[k]["tmax"]) for k in ("2026-12-25", "2026-12-26", "2026-12-27")],
                         [("kma_short", 7), ("kma_mid", 20), ("open_meteo", 30)])

    def test_few_daytime_slots_fall_through(self):
        # 마지막 날은 새벽 몇 시간만 온다 → 그걸 '토요일 날씨'로 쓰지 않는다
        self.short("20261227", range(0, 10), tmp=-3)
        self.assertNotIn("2026-12-27", self.daily())

    def test_rain_window_and_worst_pop(self):
        self.short("20261226", range(9, 22))
        self.short("20261226", [15, 16, 17], pty=1, sky=4, pop=80)
        d = self.daily()["2026-12-26"]
        self.assertEqual((d["pty"], d["pop"], d["wet"]), (1, 80, [15, 17]))

    def test_other_cell_is_used_when_preferred_cells_are_empty(self):
        self.short("20261226", range(9, 22), cell=(100, 77), tmp=9)
        self.assertEqual(self.daily()["2026-12-26"]["tmax"], 9)


class MidForecastTest(WeatherCase):
    LAND = {f"wf{n}{p}": "맑음" for n in range(4, 8) for p in ("Am", "Pm")} | {"wf8": "흐리고 비", "rnSt8": "60"}
    TA = {f"taMin{n}": -1 for n in range(4, 9)} | {f"taMax{n}": 8 for n in range(4, 9)}

    def test_issue_candidates_newest_first(self):
        self.assertEqual(mid.issue_candidates(datetime(2026, 12, 24, 6, 23, tzinfo=KST)),
                         ["202612231800", "202612230600", "202612221800"])
        self.assertEqual(mid.issue_candidates(datetime(2026, 12, 24, 19, 0, tzinfo=KST))[0], "202612241800")

    def test_days_count_from_issue_date(self):
        rows = mid.parse_issue("202612231800", self.LAND, self.TA)
        self.assertEqual([r[0] for r in rows], ["20261227", "20261228", "20261229", "20261230", "20261231"])
        self.assertEqual(rows[-1][1:], (-1.0, 8.0, 4, 1, 60))

    def test_falls_back_to_previous_issue_on_no_data(self):
        def api(_id, op, tmFc=None, **_):
            if tmFc == "202612231800":
                return {"result_code": "03", "result_msg": "NO_DATA", "items": []}
            return {"result_code": "00", "items": [self.LAND if op == mid.OP_LAND else self.TA]}
        with mock.patch.object(mid, "call_api", api):
            n = mid.upsert_forecasts(self.conn, datetime(2026, 12, 24, 6, 23, tzinfo=KST))
        self.assertEqual(n, 5)
        self.assertEqual(self.daily()["2026-12-27"]["source"], "kma_mid")   # 23일 06시 발표 + 4일


class OpenMeteoTest(unittest.TestCase):
    def test_parse_daily_maps_weather_codes_and_skips_missing(self):
        rows = om.parse_daily({"daily": {
            "time": ["2026-12-26", "2026-12-27", "2026-12-28"], "weather_code": [0, 61, 3],
            "temperature_2m_min": [1.2, 2, None], "temperature_2m_max": [8.8, 6, 9],
            "precipitation_probability_max": [0, 70, 5]}})
        self.assertEqual(rows, [("20261226", 1.2, 8.8, 1, 0, 0), ("20261227", 2.0, 6.0, 4, 1, 70)])


if __name__ == "__main__":
    unittest.main()
