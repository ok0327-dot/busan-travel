"""관람연령 문구 → 입장 가능한 최소 나이(만). 9세 아이와 볼 수 있는지 판단하는 데 쓴다.

'중학생 이상 관람가' → 12, '만 7세 이상' → 7, '36개월 이상' → 3, '전체 관람가' → 0, 모르면 None.
초등학생은 만 6세(1학년)부터, 중학생은 만 12세, 고등학생은 만 15세부터로 센다.
None 은 '제한 없음'이 아니라 **모름**이다 — 화면에서도 '관람연령 미확인'으로 다룬다.
"""
from __future__ import annotations

import re

_SCHOOL = {"초등": 6, "중학": 12, "고등": 15, "대학": 18}
_SCHOOL_RE = re.compile(r"(초등|중학|고등|대학)(?:학교|교)?\s*(?:(\d)\s*학년|학?생)?\s*(?:이상|부터)")
_YEARS_RE = re.compile(r"(?:만\s*)?(\d{1,2})\s*세\s*(?:\([^)]*\)\s*)?(?:이상|부터|↑|\+|관람)")
_MONTHS_RE = re.compile(r"(\d{1,3})\s*개월\s*(?:이상|부터)")
_ADULT_RE = re.compile(r"청소년\s*(?:관람|입장)\s*불가|성인\s*(?:전용|만)|미성년자\s*(?:관람|입장)\s*불가")
_PRESCHOOL_RE = re.compile(r"미취학\s*(?:아동|어린이)?[^.\n]{0,12}(?:불가|금지|제한)")
_ALL_RE = re.compile(r"전\s*체\s*관람|전\s*연령|누구나|연령\s*제한\s*없|모든\s*연령")


def parse_min_age(text: str | None) -> int | None:
    if not text:
        return None
    if _ADULT_RE.search(text):
        return 19
    found: list[int] = []
    for m in _SCHOOL_RE.finditer(text):
        found.append(_SCHOOL[m.group(1)] + (int(m.group(2)) - 1 if m.group(2) else 0))
    found += [int(m.group(1)) for m in _YEARS_RE.finditer(text)]
    found += [int(m.group(1)) // 12 for m in _MONTHS_RE.finditer(text)]
    if _PRESCHOOL_RE.search(text):
        found.append(6)
    if found:
        # 여러 개가 적혔으면 엄한 쪽 — '8세 이상(미취학 불가)' / the stricter one when several are given
        return min(19, max(found))
    return 0 if _ALL_RE.search(text) else None


# 설명 글에서는 '관람연령' 이라고 못박은 문장만 믿는다 — '초등학생 이상 자녀를 둔…' 같은 문장에 속지 않게
_LABEL_RE = re.compile(r"(?:관람\s*(?:연령|등급|가능\s*연령)|입장\s*연령|연령\s*제한)\s*[:：]?\s*([^\n/|]{1,40})")


def find_age_text(description: str | None) -> str | None:
    m = _LABEL_RE.search(description or "")
    if not m or parse_min_age(m.group(1)) is None:
        return None
    return m.group(1).strip()


# 제목에 붙은 성인 공연 표시: "최현우 19+I", "○○ 콘서트 [19금]" / adult-only marks in titles
_TITLE_ADULT_RE = re.compile(r"(?<!\d)(?:19\s*(?:\+|금(?![가-힣]))|성인\s*(?:전용|극))")


def age_from_title(title: str | None) -> str | None:
    return "만 19세 이상" if _TITLE_ADULT_RE.search(title or "") else None
