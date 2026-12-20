"""출처가 다른 같은 행사 묶기 + 저장된 값 보정 (DB 는 임시 파일, 네트워크 0)."""
from __future__ import annotations

import tempfile
import unittest
from datetime import date
from pathlib import Path

from sources._event_groups import mark_duplicates
from sources._event_repair import repair_events
from sources._venues import guess_venue_coords
from storage.db import connect

TODAY = date(2026, 12, 20)


def e(i, source, title, start, end=None, **kw):
    return {"id": i, "source": source, "category": "festival", "title": title, "start": start, "end": end or start,
            "venue": None, "lat": None, "lon": None, "priority": 1, "popularity_score": 1, **kw}


class GroupTest(unittest.TestCase):
    def group(self, *events):
        events = list(events)
        mark_duplicates(events, TODAY)
        return {x["id"]: x.get("dup_of") for x in events}, {x["id"]: x for x in events}

    def test_same_annual_festival_with_different_titles(self):
        dup, by = self.group(
            e(1, "vb_schedule", "제13회 해운대빛축제", "2026-11-28", "2027-01-10"),
            e(2, "naver_blog:hudpr", "2026 제13회 해운대빛축제 개최", "2026-11-28", "2027-01-10", image="x.jpg"),
            e(3, "vb_festival_curated", "해운대 밤바다를 낭만으로 물들이는 해운대빛축제", "2026-11-28", "2027-01-10",
              hours="18:00~23:00", priority=9),
        )
        self.assertEqual(dup, {1: None, 2: 1, 3: 1})
        self.assertEqual((by[1]["hours"], by[1]["image"], by[1]["priority"]), ("18:00~23:00", "x.jpg", 9))

    def test_one_day_special_inside_long_festival_stays(self):
        dup, _ = self.group(
            e(1, "vb_schedule", "제13회 해운대빛축제", "2026-11-28", "2027-01-10"),
            e(2, "naver_blog:hudpr", "해운대빛축제 크리스마스 이벤트｜진짜 산타를 찾아라!", "2026-12-25"),
            e(3, "naver_blog:hudpr", "해운대빛축제 차 없는 거리 운영 안내", "2026-12-25"),
        )
        self.assertEqual(dup, {1: None, 2: None, 3: 1})

    def test_representative_must_cover_the_rest(self):
        # 대표보다 늦게 끝나는 행사를 숨기면 그 주말이 통째로 사라진다
        dup, _ = self.group(
            e(1, "vb_schedule", "제13회 해운대빛축제", "2026-11-28", "2026-12-31"),
            e(2, "naver_blog:hudpr", "해운대빛축제 연장", "2026-12-01", "2027-01-31"),
        )
        self.assertEqual(dup[2], None)

    def test_same_title_different_venue_is_kept(self):
        show = dict(category="performance")
        dup, _ = self.group(
            e(1, "dabom", "호두까기 인형 [부산]", "2026-12-25", venue="낙동아트센터", **show),
            e(2, "kopis", "호두까기 인형", "2026-12-25", venue="부산문화회관", **show),
        )
        self.assertEqual(dup, {1: None, 2: None})

    def test_kopis_wins_and_first_day_may_differ(self):
        show = dict(category="performance", venue="드림씨어터 [부산]")
        dup, by = self.group(
            e(1, "dabom", "해밀턴 내한공연 (Musical HAMILTON)", "2026-12-17", "2027-01-16", **show),
            e(2, "kopis", "해밀턴", "2026-12-18", "2027-01-16", category="performance", venue="드림씨어터", min_age=12),
        )
        self.assertEqual(dup, {1: 2, 2: None})

    def test_repeated_kopis_run_is_one_show_with_the_stricter_age(self):
        show = dict(category="performance", venue="가온아트홀 [부산] (2관)")
        dup, by = self.group(
            e(1, "kopis", "지금 우리는", "2026-10-15", "2026-12-27", min_age=7, age_text="만 7세 이상", **show),
            e(2, "kopis", "지금 우리는", "2026-11-05", "2026-12-27", min_age=12, age_text="만 12세 이상", **show),
        )
        self.assertEqual(dup, {1: None, 2: 1})
        self.assertEqual((by[1]["min_age"], by[1]["age_text"]), (12, "만 12세 이상"))

    def test_kopis_representative_covers_the_rest_whatever_is_filled(self):
        """설명이 채워진 짧은 일정이 먼저 정렬돼도, 나중 일정이 시작하기 전부터 한 건으로 보인다 (코덱스 지적)."""
        show = dict(source="kopis", category="performance", title="지금 우리는", venue="가온아트홀")
        short = dict(id=1, start="2026-11-05", end="2026-12-27", description="설명", lat=35.1, image="x.jpg", **show)
        long = dict(id=2, start="2026-10-15", end="2026-12-27", **show)
        later = dict(id=3, start="2026-11-20", end="2027-01-03", **show)
        for today, events, main in (
            (date(2026, 10, 20), (short, long), 2), (date(2026, 12, 20), (short, long), 2),
            (date(2026, 12, 20), (long, later), 3),   # 남은 기간만 보면 늦게 끝나는 쪽이 덮는다
        ):
            with self.subTest(today=today, main=main):
                rows = [dict(x) for x in events]
                self.assertEqual(mark_duplicates(rows, today), 1)
                self.assertEqual({x.get("dup_of") for x in rows}, {None, main})

    def test_kopis_runs_that_are_not_the_same_stay_apart(self):
        show = dict(category="performance")
        dup, _ = self.group(
            e(1, "kopis", "산타와 루돌프", "2026-12-25", venue="신세계 문화홀", **show),
            e(2, "kopis", "산타와 루돌프", "2026-12-25", venue="해운대문화회관", **show),   # 다른 공연장
            e(3, "kopis", "백설공주", "2026-12-26", venue="해운대문화회관", **show),
            e(4, "kopis", "백설공주", "2027-01-03", venue="해운대문화회관", **show),        # 다른 날 재공연
        )
        self.assertEqual(set(dup.values()), {None})

    def test_grouping_keeps_the_detailed_venue_and_the_entry_fee(self):
        """'크리스마스 빌리지' — 야외광장·유료 입장이라는 사실이 묶으면서 사라졌다 (2026-12-20)."""
        args = ("크리스마스 빌리지 부산 2026", "2026-11-26", "2026-12-25")
        dup, by = self.group(
            e(1, "vb_schedule", *args, venue="영화의 전당", description="광장: 대형 트리"),
            e(2, "tour_api", *args, venue="영화의전당 야외광장", description="[유료 입장] 목~일 운영"),
            e(3, "naver_blog:x", *args, venue="영화의전당 야외광장 3번 출구 앞", description="입장료 후기"),
        )
        self.assertEqual(dup, {1: None, 2: 1, 3: 1})
        self.assertEqual(by[1]["venue"], "영화의전당 야외광장")
        self.assertEqual(by[1]["description"], "광장: 대형 트리\n\n[유료 입장] 목~일 운영")


class RepairTest(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.conn = connect(Path(self._tmp.name) / "t.db")

    def tearDown(self):
        self.conn.close()
        self._tmp.cleanup()

    def add(self, **kw):
        row = {"source": "dabom", "source_id": str(len(kw)) + kw["title"], "category": "performance",
               "first_seen": "2026-12-01", "last_seen": "2026-12-19", **kw}
        cols = ",".join(row)
        return self.conn.execute(
            f"INSERT INTO events ({cols}) VALUES ({','.join('?' * len(row))})", tuple(row.values())).lastrowid

    def get(self, i):
        return self.conn.execute("SELECT * FROM events WHERE id=?", (i,)).fetchone()

    def test_repairs_and_is_idempotent(self):
        dup = "/kor/CMS/EventScheduleMgr/kor/CMS/EventScheduleMgr/view.do"
        bexco = self.add(source="bexco", category="festival", title="베이비페어", url="https://www.bexco.co.kr" + dup)
        hall = self.add(title="공연", venue="영화의전당", lat=35.1717, lon=129.1286)
        fake = self.add(title="송년음악회", start_date="2026-12-27", booking_required=1, booking_deadline="2026-12-26")
        hamilton = self.add(title="해밀턴 내한공연 (Musical HAMILTON)")
        light = self.add(source="vb_schedule", category="festival", title="제13회 해운대빛축제", start_date="2026-11-28",
                         subtype="tentative_date", hours="2025년 11월 29일 ~ 2026년 1월 18일, 점등시간 18:00~23:00")
        self.assertTrue(any(repair_events(self.conn, TODAY).values()))
        self.assertEqual(self.get(bexco)["url"].count("EventScheduleMgr"), 1)
        self.assertEqual((self.get(hall)["lat"], self.get(hall)["lon"]), guess_venue_coords("영화의전당")[1:])
        self.assertEqual((self.get(fake)["booking_required"], self.get(fake)["booking_deadline"]), (1, None))
        self.assertEqual(self.get(hamilton)["min_age"], 12)
        row = self.get(light)
        self.assertEqual((row["subtype"], row["trust_tier"]), (None, "S"))
        self.assertEqual(row["hours"], "18:00~23:00")
        self.assertFalse(any(repair_events(self.conn, TODAY).values()), "두 번째 실행은 아무것도 바꾸지 않는다")


if __name__ == "__main__":
    unittest.main()
