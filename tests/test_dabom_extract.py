"""다봄 목록 영역 추출(_extract_list_section) 테스트 — 네트워크 0.

사이트 마크업이 조금 바뀌어도(클래스 순서·추가 클래스·따옴표 종류·태그 대소문자)
목록을 계속 찾는지, 목록이 아닌 것은 잡지 않는지 본다.
Regression tests for DABOM list-section extraction across markup variants.

    python -m unittest discover -s tests -t .
"""
from __future__ import annotations

import unittest

from sources.dabom import LI_RE, _extract_list_section

BODY = "<li>a</li><li>b</li>"


def _items(html: str) -> int:
    return len(LI_RE.findall(_extract_list_section(html)))


class ExtractListSectionFound(unittest.TestCase):
    """목록으로 인정해야 하는 표기 / markup that must be recognised."""

    CASES = {
        "legacy exact": f'<ul class="boardlist type1">{BODY}</ul>',
        "extra class after": f'<ul class="boardlist type1 new">{BODY}</ul>',
        "extra class between": f'<ul class="boardlist wide type1">{BODY}</ul>',
        "reversed order": f'<ul class="type1 boardlist extra">{BODY}</ul>',
        "single quotes": f"<ul class='boardlist type1'>{BODY}</ul>",
        "other attribute first": f'<ul id="list" class="boardlist type1">{BODY}</ul>',
        "uppercase tags": '<UL CLASS="boardlist type1"><LI>a</LI><LI>b</LI></UL>',
        "uppercase closing only": f'<ul class="boardlist type1">{BODY}</UL>',
        "space in closing tag": f'<ul class="boardlist type1">{BODY}</ul >',
    }

    def test_variants(self):
        for name, html in self.CASES.items():
            with self.subTest(name):
                self.assertEqual(_items(f"<div>{html}</div>"), 2)

    def test_stops_at_first_closing_tag(self):
        html = f'<ul class="boardlist type1">{BODY}</ul><ul class="paging"><li>1</li></ul>'
        self.assertEqual(_items(html), 2)

    def test_codex_review_repro_commands(self):
        # 리뷰가 준 재현 입력 2개 / the two inputs from the review
        self.assertTrue(_extract_list_section('<ul class="type1 boardlist extra"><li>x</li></ul>'))
        self.assertTrue(_extract_list_section('<UL class="boardlist type1"><li>x</li></UL>'))


class ExtractListSectionNotFound(unittest.TestCase):
    """목록이 아니거나 깨진 표기는 빈 문자열 / non-list or broken markup yields ''."""

    CASES = {
        "no such class": f'<ul class="other">{BODY}</ul>',
        "only boardlist": f'<ul class="boardlist">{BODY}</ul>',
        "only type1": f'<ul class="type1">{BODY}</ul>',
        "similar token type10": f'<ul class="boardlist type10">{BODY}</ul>',
        "similar token boardlist2": f'<ul class="boardlist2 type1">{BODY}</ul>',
        "hyphenated token": f'<ul class="boardlist-wrap type1">{BODY}</ul>',
        "unclosed list": f'<ul class="boardlist type1">{BODY}',
        "empty document": "",
    }

    def test_variants(self):
        for name, html in self.CASES.items():
            with self.subTest(name):
                self.assertEqual(_extract_list_section(html), "")


if __name__ == "__main__":
    unittest.main()
