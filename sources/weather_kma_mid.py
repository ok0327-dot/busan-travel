"""기상청 중기예보 (data.go.kr 15059468, MidFcstInfoService) — 발표일 기준 D+3(4·5) ~ D+10.

부산 전역 단일 예보 (regId=11H20000 육상 / 11H20201 부산 기온). 발표 시각: 06:00, 18:00 (하루 2회).

2026-12 에 고친 것 / Fixed:
  - 최근 발표가 아직 없으면(resultCode 03 NO_DATA — 06시 발표분에서 실측) 조용히 0건으로 끝나 12/11~12/19 동안
    갱신이 멈췄다 → 이전 발표로 차례로 다시 시도하고, 그래도 0건이면 exit 1 로 알린다.
  - 'D+N' 을 발표일이 아니라 **실행일** 기준으로 셌다. 06:23 정기 실행은 전날 18시 발표를 쓰므로 날짜가 하루씩
    밀렸다 → 발표일(tmFc) 기준으로 계산한다.
  - 최저/최고를 평균 하나로 뭉갰다(-4°/4° → 0°) → 최저·최고를 따로 저장한다.
"""
from __future__ import annotations

import sqlite3
import sys
from datetime import date, datetime, timedelta, timezone

from sources._gov_api import CircuitOpenError, call_api
from sources._kst import now_kst

SOURCE = "weather_kma_mid"
API_ID = "15059468"
OP_LAND = "getMidLandFcst"
OP_TA = "getMidTa"

REG_LAND = "11H20000"  # 부산·울산·경남
REG_TA = "11H20201"    # 부산
ISSUE_HOURS = (18, 6)
MAX_ISSUES = 3         # 최근 3회 발표까지 (API 는 24시간 안의 발표만 준다)


def issue_candidates(now: datetime, n: int = MAX_ISSUES) -> list[str]:
    """now(KST) 기준 최근 발표 tmFc 목록, 최신 먼저 (YYYYMMDDHHMM). 발표 후 30분 여유를 둔다."""
    t = now - timedelta(minutes=30)
    out: list[str] = []
    day = t.date()
    while len(out) < n:
        for hh in ISSUE_HOURS:
            if (day < t.date() or t.hour >= hh) and len(out) < n:
                out.append(f"{day:%Y%m%d}{hh:02d}00")
        day -= timedelta(days=1)
    return out


def parse_wf(wf: str | None) -> tuple[int | None, int]:
    """'흐리고 비' 같은 예보 문구 → (SKY, PTY)."""
    if not wf:
        return None, 0
    sky = 1 if "맑음" in wf else 3 if "구름" in wf else 4 if "흐" in wf else None
    if "비/눈" in wf or ("비" in wf and "눈" in wf):
        pty = 2
    elif "소나기" in wf:
        pty = 4
    elif "눈" in wf:
        pty = 3
    elif "비" in wf:
        pty = 1
    else:
        pty = 0
    return sky, pty


def _num(v) -> float | None:
    try:
        return float(v) if v is not None and v != "" else None
    except (TypeError, ValueError):
        return None


def parse_issue(tm_fc: str, land: dict, ta: dict) -> list[tuple]:
    """발표 1회분 → [(YYYYMMDD, tmn, tmx, sky, pty, pop)]. 날짜는 **발표일** + N. 기온이 없는 날은 뺀다."""
    issued = date(int(tm_fc[:4]), int(tm_fc[4:6]), int(tm_fc[6:8]))
    out = []
    for n in range(3, 11):
        lo, hi = _num(ta.get(f"taMin{n}")), _num(ta.get(f"taMax{n}"))
        if lo is None or hi is None:
            continue
        # D+7 까지는 오전/오후로 나뉜다 — 낮 나들이 기준이라 둘 중 궂은 쪽을 쓴다
        parts = [p for p in (f"{n}Am", f"{n}Pm", f"{n}") if land.get(f"wf{p}")]
        parsed = [parse_wf(land[f"wf{p}"]) for p in parts]
        pops = [v for v in (_num(land.get(f"rnSt{p}")) for p in parts) if v is not None]
        skies = [s for s, _ in parsed if s is not None]
        wets = [p for _, p in parsed if p]
        out.append((
            f"{issued + timedelta(days=n):%Y%m%d}", lo, hi,
            max(skies) if skies else None, wets[-1] if wets else 0,
            int(max(pops)) if pops else None,
        ))
    return out


def _fetch_issue(tm_fc: str) -> list[tuple]:
    got = {}
    for op, reg in ((OP_LAND, REG_LAND), (OP_TA, REG_TA)):
        r = call_api(API_ID, op, pageNo=1, numOfRows=10, regId=reg, tmFc=tm_fc, dataType="JSON")
        if r["result_code"] != "00" or not r.get("items"):
            print(f"[{SOURCE}] tmFc={tm_fc} {op}: code={r['result_code']} {r.get('result_msg')}", file=sys.stderr)
            return []
        got[op] = r["items"][0]
    return parse_issue(tm_fc, got[OP_LAND], got[OP_TA])


def upsert_forecasts(conn: sqlite3.Connection, now: datetime | None = None) -> int:
    """최근 발표부터 시도해 처음 성공한 발표를 적재. Returns 적재한 날짜 수."""
    stamp = datetime.now(timezone.utc).isoformat(timespec="seconds")
    for tm_fc in issue_candidates(now or now_kst()):
        try:
            days = _fetch_issue(tm_fc)
        except CircuitOpenError as exc:
            print(f"[{SOURCE}] {exc}", file=sys.stderr)
            return 0
        except Exception as exc:  # 한 발표가 실패해도 다음 후보를 시도 / try the next issue
            print(f"[{SOURCE}] tmFc={tm_fc} 실패: {exc}", file=sys.stderr)
            continue
        if not days:
            continue
        for ymd, lo, hi, sky, pty, pop in days:
            # 격자 표기는 부산 대표(98,76) — 중기는 광역값이라 자리만 채운다
            conn.execute(
                """INSERT OR REPLACE INTO weather_fcst
                   (nx, ny, fcst_ts, source, tmp, tmn, tmx, pty, sky, pop, updated_at)
                   VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
                (98, 76, f"{ymd}T12:00", "mid", (lo + hi) / 2, lo, hi, pty, sky, pop, stamp),
            )
        conn.commit()
        print(f"[{SOURCE}] tmFc={tm_fc} days={len(days)}", file=sys.stderr)
        return len(days)
    return 0


def main() -> int:
    from config import DB_PATH
    from storage.db import connect
    n = upsert_forecasts(connect(DB_PATH))
    # 0건이면 exit 1 — 예전엔 0 이라 9일 동안 멈춰도 초록불이었다 / 0 rows used to look like success
    return 0 if n else 1


if __name__ == "__main__":
    sys.exit(main())
