"""9세 아이와 주말에 갈 만한 행사인가 — 화면 추천 순서와 AI 추천이 같은 판정을 쓴다.

왜 / Why (2026-12 조사): 화면은 제목의 '어린이·체험' 몇 낱말만 봐서 「루돌프와 산타클로스」·「80일간의 세계일주」는
  놓치고, 중학생 이상만 볼 수 있는 「해밀턴」을 AI 가 "9세 아들과 보기 좋은 공연"으로 추천했다.
  → ① 관람연령이 아이 나이보다 높으면 무조건 아님, ② KOPIS 의 아동공연 표시, ③ 제목 낱말 순으로 본다.
"""
from __future__ import annotations

import re

CHILD_AGE = 9   # 사용자 아이 나이 (만). 관람연령이 이보다 높으면 함께 볼 수 없다

_FAMILY_RE = re.compile(
    # 아이 대상이라고 적힌 것 (유아·베이비 박람회는 9세에게 맞지 않아 넣지 않는다)
    r"어린이|키즈|아이와|아이랑|아동|가족|체험|동물|놀이|과학(?:관|축|교실)|동화|그림책|인형극|소년소녀\s*합창"
    # 어린이·가족 공연에 쓰이는 이야기와 캐릭터
    r"|산타|루돌프|스크루지|호두까기|백설공주|빨간\s*모자|신데렐라|피노키오|헨젤|오즈의\s*마법사|80일간의"
    r"|과자\s*상점|렛잇고|뽀로로|핑크퐁|옥토넛|티니핑|타요|집사\s*TV|디즈니|지브리|애니메이션"
    r"|마술|매직|서커스|버블쇼|난타"
    # 온 가족이 보러 가는 야외 볼거리
    r"|빛\s*축제|트리\s*축제|루체\s*페스타|불꽃|드론|크리스마스\s*(?:빌리지|마켓|마을|이벤트|트리)"
)
# 업계 대상 박람회·행사 — 제목만으로 주말 나들이감이 아닌 것 / trade shows
_TRADE_RE = re.compile(
    r"산업전|산업대전|기계대전|기자재|수출|바이어|비즈니스|컨퍼런스|콘퍼런스|포럼|박람회|EXPO|엑스포|앵커주간", re.I)
_CONSUMER_SHOW_RE = re.compile(r"게임|지스타|식품|푸드|주류|와인|공예|캠핑|도서전|아트페어")


def is_family_event(title: str | None, *, for_kids=None, min_age: int | None = None) -> bool:
    if min_age is not None and min_age > CHILD_AGE:
        return False
    return bool(for_kids) or bool(_FAMILY_RE.search(title or ""))


def is_trade_event(title: str | None, category: str | None) -> bool:
    t = title or ""
    return category == "festival" and bool(_TRADE_RE.search(t)) \
        and not _CONSUMER_SHOW_RE.search(t) and not _FAMILY_RE.search(t)


def age_label(category: str | None, min_age: int | None) -> str | None:
    """공연 관람연령 한 마디. 공연이 아니면 None — 축제·전시는 대개 나이 제한이 없다."""
    if min_age is None:
        return "관람연령 미확인" if category == "performance" else None
    return "전체 관람" if min_age == 0 else f"만 {min_age}세 이상"
