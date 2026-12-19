"""한국 시간(KST) 기준 '오늘' — 수집기는 UTC 로 도는 GitHub 러너에서 실행된다.

`date.today()` 는 러너에서 UTC 날짜라 KST 00:00~09:00 에는 어제를 돌려준다(정기 실행이 KST 06:23).
"오늘 이후 예보", "며칠 뒤" 처럼 날짜 경계가 중요한 곳은 이 함수를 쓴다.
/ KST "today" — the collector runs on UTC runners, where date.today() is yesterday until 09:00 KST.
"""
from __future__ import annotations

from datetime import date, datetime, timedelta, timezone

KST = timezone(timedelta(hours=9))


def now_kst() -> datetime:
    return datetime.now(KST)


def today_kst() -> date:
    return now_kst().date()
