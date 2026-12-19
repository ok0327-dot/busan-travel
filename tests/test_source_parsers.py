"""비짓부산 상세·영화의전당 시간·무대 점검·근교 축제 0건·가족 판정 (네트워크 0)."""
from __future__ import annotations

import tempfile
import unittest
from contextlib import redirect_stderr
from datetime import date
from io import StringIO
from pathlib import Path
from unittest import mock

from scripts import build_nearby
from sources._family import age_label, is_family_event, is_trade_event
from sources._tour_filter import importance_score, is_venue_maintenance, scale_keywords
from sources._venues import guess_venue_coords
from sources.dureraum import _leading_times, format_showtimes
from sources.visitbusan import parse_schedule_detail


class ScheduleDetailTest(unittest.TestCase):
    def test_place_time_fee(self):
        got = parse_schedule_detail(
            "제4회 온천천 빛 축제\n장소 : 온천천 동래역 하부\n점등시간 : 2026.12.18 ~ 2027.2.10, 17:00 ~ 23:00\n이용요금 : 무료")
        self.assertEqual((got["venue"], got["hours"], got["price"]), ("온천천 동래역 하부", "17:00~23:00", "무료"))

    def test_absent_values_stay_none(self):
        got = parse_schedule_detail("부산에서 만나요")
        self.assertEqual((got["venue"], got["hours"], got["price"]), (None, None, None))


class DureraumTest(unittest.TestCase):
    def test_showtimes(self):
        self.assertEqual(_leading_times("14:0018:00제44회 12:00 이야기"), ["14:00", "18:00"])
        self.assertEqual(format_showtimes({"2026-12-26": ["15:00"], "2026-12-27": []}), "12.26(토) 15:00")

    def test_maintenance_is_not_a_show(self):
        for t in ("무대,조명 점검", "무대 셋업", "하늘연극장 무대보수공사"):
            self.assertTrue(is_venue_maintenance(t), t)
        self.assertFalse(is_venue_maintenance("무대 위의 크리스마스"))


class NearbyTest(unittest.TestCase):
    def test_zero_rows_keep_previous_file_and_fail(self):
        with tempfile.TemporaryDirectory() as d:
            out = Path(d) / "nearby-festivals.json"
            out.write_text("어제 목록", encoding="utf-8")
            with mock.patch.object(build_nearby, "OUT", out), redirect_stderr(StringIO()), \
                    mock.patch.object(build_nearby.nearby_festival, "fetch", lambda: []):
                self.assertEqual(build_nearby.main(), 1)
            self.assertEqual(out.read_text(encoding="utf-8"), "어제 목록")


class FamilyTest(unittest.TestCase):
    def test_age_limit_beats_everything(self):
        self.assertFalse(is_family_event("어린이 뮤지컬", for_kids=1, min_age=12))
        self.assertTrue(is_family_event("어린이 뮤지컬", min_age=3))

    def test_kids_titles(self):
        for t in ("루돌프와 산타클로스", "80일간의 세계일주", "리온의 신비한 과자상점", "제13회 해운대빛축제",
                  "「광안리 M 드론 x 레이저쇼」 12월 공연", "크리스마스 빌리지 부산 2026"):
            self.assertTrue(is_family_event(t), t)
        for t in ("제39회 부산 드림 베이비페어", "김경호 전국투어 콘서트", "소프라노 조수미 리사이틀: 크리스마스의 선물"):
            self.assertFalse(is_family_event(t), t)

    def test_trade_shows(self):
        self.assertTrue(is_trade_event("2026 겨울맞이 우수중소기업 및 농특산품 건강 박람회", "festival"))
        self.assertFalse(is_trade_event("2027 국제게임전시회 지스타 엑스포", "festival"))

    def test_age_label(self):
        self.assertEqual([age_label("performance", a) for a in (None, 0, 7)],
                         ["관람연령 미확인", "전체 관람", "만 7세 이상"])
        self.assertIsNone(age_label("festival", None))

    def test_nationwide_tour_is_not_a_scale_signal(self):
        self.assertEqual(scale_keywords("김경호 전국투어 콘서트"), [])
        self.assertEqual(scale_keywords("전국 대회"), ["전국"])
        self.assertEqual(importance_score(title="박상민 전국투어 콘서트"), importance_score(title="박상민 콘서트"))


class VenueTest(unittest.TestCase):
    def test_known_places(self):
        for name, lat, lon in (("벡스코 (BEXCO) (오디토리움)", 35.169, 129.136), ("민락수변공원", 35.154, 129.133)):
            _, a, b = guess_venue_coords(name)
            self.assertLess(abs(a - lat) + abs(b - lon), 0.01, name)


if __name__ == "__main__":
    unittest.main()
