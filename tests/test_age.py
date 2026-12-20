"""관람연령 문구 해석 (sources/_age.py) — 9세 아이가 들어갈 수 있는 공연인지 가르는 값."""
import unittest

from sources._age import age_from_title, find_age_text, parse_min_age


class ParseMinAge(unittest.TestCase):
    CASES = [
        ("만 7세 이상", 7), ("중학생 이상 관람가", 12), ("8세 이상 관람가(미취학아동 입장불가)", 8),
        ("전체 관람가", 0), ("36개월 이상", 3), ("만 48개월 이상", 4), ("초등학생 이상", 6),
        ("초등학교 3학년 이상", 8), ("고등학생이상", 15), ("청소년 관람불가", 19), ("만 19세 이상", 19),
        ("미취학아동입장불가", 6), ("14세이상관람가", 14), ("15세 관람가", 15), ("중학교 1학년 이상", 12),
        ("만 13세(중학생) 이상", 13), ("24개월이상 관람가", 2),
    ]

    def test_phrases(self):
        for text, want in self.CASES:
            with self.subTest(text=text):
                self.assertEqual(parse_min_age(text), want)

    def test_unknown_is_none_not_zero(self):
        for text in (None, "", "공연시간 100분", "R석 12만원"):
            with self.subTest(text=text):
                self.assertIsNone(parse_min_age(text))


class FindAgeText(unittest.TestCase):
    def test_only_labelled_phrases(self):
        self.assertEqual(find_age_text("관람연령 : 8세 이상\n요금 3만원"), "8세 이상")
        self.assertIsNone(find_age_text("초등학생 이상 자녀를 둔 부모를 위한 강연"))

    def test_adult_mark_in_title(self):
        self.assertEqual(parse_min_age(age_from_title("최현우 19+I")), 19)
        self.assertEqual(parse_min_age(age_from_title("심야 콘서트 [19금]")), 19)
        for title in ("2019+ 기획전", "12월 19금요일 음악회", "제19회 부산국제매직페스티벌", "성인영어강좌"):
            with self.subTest(title=title):
                self.assertIsNone(age_from_title(title))


if __name__ == "__main__":
    unittest.main()
