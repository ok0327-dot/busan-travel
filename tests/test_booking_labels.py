"""예매·예약 표시는 근거가 있을 때만 / booking labels need evidence (네트워크 0).

2026-12 실측: 화면의 '예매 마감 D-N' 85건이 전부 시작일에서 거꾸로 만든 값이었고, 무료 빛축제에 '사전예약'이 붙었다.
"""
from __future__ import annotations

import unittest
from datetime import date

from sources._booking_calendar import (
    apply_calendar, estimated_opens_at, is_estimated_start, needs_booking, series_key,
)
from sources._booking_extractor import enrich_booking
from storage.db import Event

ANCHOR = date(2026, 12, 20)


def ev(**kw):
    return Event(**{"source": "vb_schedule", "source_id": "1", "category": "festival", "title": "t", **kw})


class ExtractorTest(unittest.TestCase):
    def test_no_deadline_is_invented_from_start_date(self):
        e = ev(source="dabom", category="performance", title="호두까기 인형", start_date="2026-12-25")
        enrich_booking(e, anchor=ANCHOR)
        self.assertEqual((e.booking_required, e.booking_deadline), (1, None))

    def test_written_deadline_is_kept(self):
        e = ev(title="장수탕", description="신청기간: 2026.12.01 ~ 12.22까지 접수 마감", start_date="2026-12-26")
        enrich_booking(e, anchor=ANCHOR)
        self.assertEqual(e.booking_deadline, "2026-12-22")

    def test_museum_exhibition_is_not_booking_by_source(self):
        e = ev(source="moca_busan", category="exhibition", title="공생 직조")
        enrich_booking(e, anchor=ANCHOR)
        self.assertFalse(e.booking_required)

    def test_free_show_is_not_booking_by_source(self):
        e = ev(source="dureraum", category="performance", title="야외 공연", price="무료")
        enrich_booking(e, anchor=ANCHOR)
        self.assertFalse(e.booking_required)


class CalendarTest(unittest.TestCase):
    def test_walk_in_festival_clears_booking(self):
        e = ev(title="제13회 해운대빛축제", start_date="2026-11-28", booking_required=1, booking_deadline="2026-12-21")
        apply_calendar(e, anchor=ANCHOR)
        self.assertEqual((e.booking_required, e.booking_deadline, e.booking_opens_at), (0, None, None))

    def test_real_description_is_not_prefixed(self):
        e = ev(title="제13회 해운대빛축제", start_date="2026-11-28", description="구남로 일원")
        apply_calendar(e, anchor=ANCHOR)
        self.assertEqual(e.description, "구남로 일원")

    def test_estimate_only_for_festivals_that_need_booking(self):
        self.assertIsNone(estimated_opens_at("제13회 해운대빛축제", "2026-11-28"))
        self.assertIsNotNone(estimated_opens_at("부산불꽃축제", "2026-11-07"))

    def test_estimated_start_is_only_the_15th_of_the_annual_month(self):
        self.assertFalse(is_estimated_start("제13회 해운대빛축제", "2026-11-28"))

    def test_series_key_joins_differently_worded_titles(self):
        a, b = series_key("제13회 해운대빛축제"), series_key("해운대 밤바다를 낭만으로 물들이는 해운대빛축제")
        self.assertEqual(a, b)
        self.assertIsNotNone(a)
        self.assertIsNone(series_key("태종대에서 만난 오색찬란 수국의 매력"))

    def test_needs_booking(self):
        self.assertTrue(needs_booking({"booking_type": "유료 예매"}))
        self.assertFalse(needs_booking({"booking_type": "현장 관람"}))


if __name__ == "__main__":
    unittest.main()
