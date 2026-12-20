"""KOPIS 공연 목록·상세 해석과 조회 규격 (가짜 서버, 실제 키·네트워크 0)."""
from __future__ import annotations

import os
import unittest
import xml.etree.ElementTree as ET
from contextlib import redirect_stderr
from datetime import date, timedelta
from io import StringIO
from unittest import mock

from sources import kopis
from sources._adapter import redact

DETAIL = """<dbs><db>
<mt20id>PF280001</mt20id><prfnm>해밀턴 [부산]</prfnm><prfpdfrom>2026.12.17</prfpdfrom><prfpdto>2027.01.16</prfpdto>
<fcltynm>드림씨어터 [부산] (드림씨어터)</fcltynm><prfruntime>2시간 40분</prfruntime><prfage>중학생 이상</prfage>
<pcseguidance>VIP석 190,000원, R석 160,000원</pcseguidance>
<poster>http://www.kopis.or.kr/upload/pfmPoster/PF_1.jpg</poster><sty></sty><genrenm>뮤지컬</genrenm><child>N</child>
<dtguidance>화요일 ~ 금요일(19:30), 토요일(14:00,19:00)</dtguidance>
<relates><relate><relatenm>놀유니버스</relatenm><relateurl>https://nol.example/1</relateurl></relate></relates>
</db></dbs>""".encode()
ERROR = b"<dbs><db><returncode>02</returncode><errmsg>SERVICE KEY IS NOT REGISTERED ERROR</errmsg></db></dbs>"


def listing(*rows):
    return ("<dbs>" + "".join(
        f"<db><mt20id>{i}</mt20id><prfnm>{t}</prfnm><prfpdfrom>2026.12.26</prfpdfrom><prfpdto>2026.12.27</prfpdto>"
        f"<fcltynm>{v}</fcltynm><genrenm>뮤지컬</genrenm></db>" for i, t, v in rows) + "</dbs>").encode()


class ParseTest(unittest.TestCase):
    def test_detail_fields(self):
        e = kopis.parse_detail(kopis.parse_dbs(DETAIL)[0])
        self.assertEqual((e.title, e.start_date, e.end_date), ("해밀턴", "2026-12-17", "2027-01-16"))
        self.assertEqual((e.min_age, e.age_text, e.for_kids), (12, "중학생 이상", 0))
        self.assertEqual((e.runtime, e.booking_url), ("2시간 40분", "https://nol.example/1"))
        self.assertEqual(e.showtimes, "화~금 19:30, 토 14:00·19:00")
        self.assertTrue(e.image_url.startswith("https://kopis.or.kr/"))
        self.assertIsNotNone(e.lat)

    def test_error_code_inside_http_200_raises(self):
        with self.assertRaises(kopis.KopisError):
            kopis.parse_dbs(ERROR)

    def test_windows_stay_within_31_days_without_gaps(self):
        start, days = date(2026, 12, 20), 62
        ws = kopis.windows(start, days)
        covered = []
        for a, b in ws:
            d0, d1 = (date(int(x[:4]), int(x[4:6]), int(x[6:])) for x in (a, b))
            self.assertLessEqual((d1 - d0).days + 1, 31)
            covered += [d0 + timedelta(days=i) for i in range((d1 - d0).days + 1)]
        self.assertEqual(covered, [start + timedelta(days=i) for i in range(days + 1)])


class FetchTest(unittest.TestCase):
    def run_fetch(self, responses, key="SECRET"):
        calls = []

        def get(url, params=None, **_):
            calls.append((url, params))
            body = responses(url, params)
            return None if body is None else mock.Mock(content=body)
        with mock.patch.object(kopis.session, "get", get), \
                mock.patch.dict(os.environ, {"KOPIS_API_KEY": key}), redirect_stderr(StringIO()):
            return kopis.fetch(days_ahead=20), calls

    def test_no_key_is_a_quiet_skip(self):
        events, calls = self.run_fetch(lambda *_: self.fail("키 없이 부르면 안 된다"), key="")
        self.assertEqual((events, calls), ([], []))

    def test_details_only_for_major_venues_and_one_bad_detail_is_survivable(self):
        rows = [("PF1", "해밀턴", "드림씨어터 [부산]"), ("PF2", "동네 공연", "어느 카페"), ("PF3", "호두까기", "부산문화회관")]

        def respond(url, params):
            if url.endswith("/PF1"):
                return DETAIL
            if url.endswith("/PF3"):
                return ERROR
            return listing(*rows)
        events, calls = self.run_fetch(respond)
        self.assertEqual([e.title for e in events], ["해밀턴", "호두까기"])
        self.assertEqual([e.min_age for e in events], [12, None])
        self.assertEqual(sum("/PF" in u for u, _ in calls), 2)
        self.assertEqual(calls[0][1]["signgucode"], "26")

    def test_unregistered_key_is_an_error_not_zero_rows(self):
        with self.assertRaises(kopis.KopisError):
            self.run_fetch(lambda *_: ERROR)

    def test_key_is_masked_in_logs(self):
        self.assertNotIn("SECRET", redact("https://kopis.or.kr/openApi/restful/pblprfr?service=SECRET&rows=1"))



class Showtimes(unittest.TestCase):
    def test_compact_and_holiday_word(self):
        for raw, want in (
            ("토요일 ~ 일요일(11:00,13:30), HOL(13:00,15:00)", "토~일 11:00·13:30, 공휴일 13:00·15:00"),
            ("일요일(14:00)", "일 14:00"), (None, None), ("", None),
        ):
            with self.subTest(raw=raw):
                self.assertEqual(kopis._showtimes(raw), want)


if __name__ == "__main__":
    unittest.main()
