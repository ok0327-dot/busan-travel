"""AI 추천이 지어낸 말을 코드가 막는다 — 후보 고르기와 답 검사 (모델 호출 0)."""
from __future__ import annotations

import unittest
from datetime import date

from scripts import ai_summary as A

SAT = date(2026, 12, 26)
TODAY = date(2026, 12, 24)


def ev(i, title, start="2026-12-26", end=None, category="performance", **kw):
    return {"id": i, "title": title, "start": start, "end": end or start, "category": category, "trust_tier": "S",
            "lat": 35.1, "subtype": None, "priority": 5, "venue": "공연장", "address": None, "min_age": None,
            "family": False, "price": None, "hours": None, "showtimes": None, **kw}


class CandidateTest(unittest.TestCase):
    def titles(self, *events, days=1, limit=10):
        return [e["title"] for e in A.events_for_window(list(events), SAT, days, limit)]

    def test_exclusions(self):
        self.assertEqual(self.titles(
            ev(1, "해밀턴", min_age=12), ev(2, "중복", dup_of=1), ev(3, "건강 박람회", category="festival"),
            ev(4, "상설전시"), ev(5, "지난 공연", "2026-12-20"), ev(6, "다음 주", "2027-01-02"),
            ev(7, "추정 축제", category="festival", subtype="tentative_date"), ev(8, "일요일 공연", "2026-12-27"),
        ), ["일요일 공연"])

    def test_family_first_and_shows_do_not_fill_the_list(self):
        shows = [ev(i, f"어린이극 {i}", family=True, min_age=4) for i in range(1, 11)]
        got = self.titles(*shows, ev(99, "빛축제", category="festival", family=False, priority=3))
        self.assertIn("빛축제", got)
        self.assertEqual(got[0], "어린이극 1")

    def test_line_tells_the_age(self):
        self.assertIn("관람연령 미확인", A.format_event_line(ev(1, "x"), SAT))
        self.assertIn("만 7세 이상", A.format_event_line(ev(1, "x", min_age=7), SAT))


class WeatherTextTest(unittest.TestCase):
    D = {"2026-12-26": {"tmin": 3, "tmax": 11, "sky": 1, "pty": 0, "pop": 10, "wet": None},
         "2026-12-27": {"tmin": 4, "tmax": 8, "sky": 4, "pty": 1, "pop": 70, "wet": [10, 21]}}

    def test_weekend_has_both_days(self):
        self.assertEqual(A.segment_weather(self.D, SAT, 1), "토 맑음 3~11° 강수 10% / 일 비(10~21시) 4~8° 강수 70%")
        self.assertTrue(A.is_wet(self.D, SAT, 1))

    def test_missing_is_said_not_guessed(self):
        self.assertEqual(A.segment_weather({"2026-12-26": self.D["2026-12-26"]}, SAT, 1), "토 맑음 3~11° 강수 10% / 일 예보 없음")
        self.assertIsNone(A.segment_weather({}, SAT, 1))


class CheckSegmentTest(unittest.TestCase):
    CAND = [ev(1, "루돌프와 산타클로스 [부산 동래]"), ev(2, "제13회 해운대빛축제", category="festival", family=True)]

    def check(self, summary, picks=(), has_weather=True):
        return A.check_segment({"summary": summary, "picks": [{"title": t, "why": w} for t, w in picks]},
                               self.CAND, {"감천문화마을"}, has_weather)

    def test_invented_pick_is_dropped(self):
        got = self.check("x", [("없는 축제", "좋음"), ("감천문화마을", "산책"), ("TITLE: 제13회 해운대빛축제", "야경")])
        self.assertEqual([p["title"] for p in got["picks"]], ["감천문화마을", "제13회 해운대빛축제"])

    def test_weather_sentence_without_forecast(self):
        got = self.check("날씨 걱정 없이 즐겨요. 해운대빛축제를 걸어 보세요.", [("감천문화마을", "맑은 날 산책")], has_weather=False)
        self.assertEqual(got["summary"], "해운대빛축제를 걸어 보세요.")
        self.assertEqual(got["picks"][0]["why"], "")
        self.assertIn("날씨", self.check("날씨 걱정 없이 즐겨요.")["summary"])

    def test_child_claim_for_unknown_age_show(self):
        got = self.check("아이와 루돌프와 산타클로스를 보세요. 해운대빛축제는 가족과 좋아요.",
                         [("루돌프와 산타클로스 [부산 동래]", "9세 아이 좋아함")])
        self.assertEqual(got["summary"], "해운대빛축제는 가족과 좋아요.")
        self.assertEqual(got["picks"][0]["why"], "관람연령 확인 후 예매")

    def test_indoor_claim_needs_evidence(self):
        """야외광장 축제에 '비 와도 실내 관람 OK' 라고 쓴 실제 답 (2026-12-20)."""
        village = ev(3, "크리스마스 빌리지 부산 2026", category="festival", venue="영화의전당 야외광장")
        unknown = ev(4, "동네 겨울 축제", category="festival", venue="부산 북구")
        cand = [village, unknown, ev(5, "산타와 루돌프", venue="해운대문화회관 (해운홀)", min_age=2)]
        why = "비 와도 실내 관람 OK"
        got = A.check_segment({
            "summary": "오늘 비(3~7도)와 실내 권장 날씨로 영화의전당에서 따뜻한 시간을 보내기 좋습니다. "
                       "산타와 루돌프는 실내 공연이라 비가 와도 좋아요. 크리스마스 빌리지는 비가 와도 좋아요.",
            "picks": [{"title": t, "why": why} for t in
                      ("크리스마스 빌리지 부산 2026", "동네 겨울 축제", "산타와 루돌프", "감천문화마을")],
        }, cand, {"감천문화마을"}, True)
        self.assertEqual(got["summary"], "산타와 루돌프는 실내 공연이라 비가 와도 좋아요.")
        self.assertEqual([p["why"] for p in got["picks"]], ["야외 행사 — 날씨 확인", "", why, ""])

    def test_indoor_sentence_must_point_at_a_verified_indoor_event(self):
        """코덱스 지적 2건 — 근거 없는 일반 문장은 빼고, 같은 시설의 실내 공연 이야기는 남긴다."""
        out = ev(1, "겨울 빛 마을", category="festival", venue="영화의전당 야외광장")
        hall = ev(2, "호두까기 인형", venue="영화의전당 하늘연극장", min_age=4)
        bare = ev(3, "송년 음악회", venue="영화의전당", min_age=4)
        generic = "비가 와도 실내에서 즐기기 좋습니다."
        for sent, cand, picks, keep in (
            (generic, [out], [], False),
            (generic, [out, hall], ["겨울 빛 마을", "호두까기 인형"], False),
            (generic, [out, hall], ["호두까기 인형"], True),
            ("영화의전당 하늘연극장에서 실내 공연을 봐요.", [out, hall], [], True),
            ("호두까기 인형은 실내라 비가 와도 좋아요.", [out, hall], [], True),
            ("영화의전당은 실내라 비가 와도 좋아요.", [out, bare], ["송년 음악회"], False),
            ("겨울 빛 마을은 비가 와도 좋아요.", [out, hall], ["호두까기 인형"], False),
        ):
            with self.subTest(sent=sent, picks=picks):
                got = A.check_segment({"summary": sent, "picks": [{"title": t, "why": ""} for t in picks]}, cand, set(), True)
                self.assertEqual(got["summary"] == sent, keep)

    def test_place_kind_says_only_what_the_data_says(self):
        for e, want in (
            (ev(1, "트리축제", category="festival", venue="부산 중구 광복로 일원"), "야외"),
            (ev(2, "겨울 영화제", category="festival", venue="벡스코 제1전시장"), "실내"),
            (ev(3, "야외 조각전", category="exhibition", venue="부산시립미술관 야외전시장"), "야외"),
            (ev(4, "연극"), "실내"), (ev(5, "축제", category="festival", venue="부산 북구"), None),
            (ev(6, "축제", category="festival", venue=None, description="야외 무대 공연"), "야외"),
        ):
            with self.subTest(e["title"]):
                self.assertEqual(A.place_kind(e), want)
        self.assertIn(" | 실내", A.format_event_line(ev(4, "연극"), SAT))

    def test_model_written_booking_alert_is_removed_and_empty_summary_is_filled(self):
        self.assertEqual(self.check("빛축제 산책. ⚠ 사전예약: 해운대빛축제 D-13")["summary"], "빛축제 산책.")
        self.assertEqual(self.check("비 소식이 있어요.", [("감천문화마을", "")], has_weather=False)["summary"], "추천: 감천문화마을")


class BookingAlertTest(unittest.TestCase):
    def test_only_real_festival_deadlines(self):
        base = dict(category="festival", booking_required=1)
        self.assertIsNone(A.booking_alert([ev(1, "불꽃축제", **base, booking_deadline=None),
                                           ev(2, "공연", booking_required=1, booking_deadline="2026-12-25")], TODAY))
        self.assertEqual(A.booking_alert([ev(1, "겨울캠프", **base, booking_deadline="2026-12-27"),
                                          ev(2, "눈축제", **base, booking_deadline="2026-12-24")], TODAY),
                         "⚠ 사전예약: 눈축제 오늘 마감")


class ClosedTest(unittest.TestCase):
    def test_weekend_closures(self):
        for h in ("일요일 휴무", "일, 월요일 휴무", "토,일요일", "1, 3주 일요일 휴무", "일요일"):
            self.assertTrue(A.closed_on_weekend(h), h)
        for h in (None, "월요일 휴무", "명절 당일, 월요일", "토, 일요일 운영", "1월 1일 휴무", "공휴일 휴무", "휴무일: 설날"):
            self.assertFalse(A.closed_on_weekend(h), h)


if __name__ == "__main__":
    unittest.main()
