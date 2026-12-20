"""Phase 4: 네이버 블로그 포스트 지오코딩 (Gemini + Kakao Places).

공식 부산 블로그 RSS 185 건(cooolbusan/bscf2009/hudpr) 에서 장소명을 추출해
지도 마커로 뜨게 한다.

파이프라인 / Pipeline:
  1) DB 에서 source LIKE 'naver_blog%' AND lat IS NULL 로드
  2) Gemini 2.5 Flash 로 제목+본문 → {place_name, confidence, reason} 구조화 추출
     - 행정 공지/건강정보는 null 반환 → 건너뜀
     - confidence < 0.6 은 버림
  3) Kakao Places keywordSearch 로 place_name → (lat, lon)
     - 부산 bbox 필터 (34.9~35.5, 128.7~129.4)
  4) DB UPDATE events SET lat/lon/geocoded_at WHERE id=?

비용 / Cost:
  - Gemini 2.5 Flash (AI Studio 무료 티어): 1,500 req/day, 15 RPM, 1M tok/min
  - Kakao Places REST: 일 10만 호출 무료
  - 185건 전체 실행: $0

필요 환경변수:
  - GEMINI_API_KEY (AI Studio 발급, AI... 로 시작)
  - KAKAO_REST_KEY (Kakao Developers REST 키, JS 키와 별개)
"""
from __future__ import annotations

import json
import os
import re
import sqlite3
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import requests
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from sources._kma_grid import latlon_to_grid  # noqa: E402
from sources._kst import today_kst  # noqa: E402
from sources._tour_filter import BOILERPLATE_VENUES  # noqa: E402

DB_PATH = ROOT / "data" / "events.db"

BUSAN_BBOX = (34.9, 35.5, 128.7, 129.4)  # lat_min, lat_max, lon_min, lon_max
GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent"
KAKAO_PLACES_URL = "https://dapi.kakao.com/v2/local/search/keyword.json"
RATE_LIMIT_S = 6.5  # 2.5 Flash 무료: 10 RPM 한도 기준 안전 마진 (실제 9.2 req/min)
CONFIDENCE_THRESHOLD = 0.6

EXTRACT_PROMPT = """다음 네이버 블로그 포스트에서 **부산 내 방문 가능한 구체적 장소(관광지/맛집/카페/공원/축제장소)** 하나만 추출해줘.

판단 기준:
- 관광 가치 있는 구체적 장소명만 (예: "해운대 모래축제" → "해운대해수욕장", "광안리 카페거리" → "광안리해수욕장")
- 행정 공지 (예: "반송보건지소 방사선 촬영 중단") → null
- 건강/복지 정보 (예: "봄 알레르기 예방법") → null
- 일반 시정 소식 (예: "하하캠퍼스 이용 가이드") → null, 단 구체 장소 언급 시 그 장소
- 모호한 일반 명사 (예: "부산 시내") → null

출력은 반드시 아래 JSON 스키마로:
{"place_name": string|null, "confidence": 0.0~1.0, "reason": string}

예시:
입력: "2026 해운대 모래축제 개최 안내"
출력: {"place_name": "해운대해수욕장", "confidence": 0.95, "reason": "모래축제는 해수욕장에서 개최"}

입력: "반송보건지소 방사선 촬영 일시중단"
출력: {"place_name": null, "confidence": 1.0, "reason": "보건소 행정 공지, 관광 장소 아님"}

포스트:
제목: {title}
본문: {description}
"""


# ─────────── Gemini 추출 ───────────


class Gemini:
    def __init__(self, api_key: str, deadline: float | None = None):
        self.api_key = api_key
        self.last_t = 0.0
        # 5/9 22:05 사고: per-day quota 소진 시 매 row 5번 retry × 60s = 5분/row →
        # workflow 10분 timeout 에 막혀 강제종료. deadline 을 retry/wait 도중에도
        # 체크 + PerDay 시그널 즉시 종료 (24h 후 quota reset → 다음 cron 처리).
        self.deadline = deadline

    def _check_deadline(self) -> None:
        if self.deadline and time.monotonic() > self.deadline:
            print("  [budget] retry 도중 deadline 초과 — script 종료", file=sys.stderr)
            raise SystemExit(0)

    def extract_place(self, title: str, description: str | None) -> dict:
        now = time.monotonic()
        dt = now - self.last_t
        if dt < RATE_LIMIT_S:
            time.sleep(RATE_LIMIT_S - dt)
            self._check_deadline()
        self.last_t = time.monotonic()

        prompt = EXTRACT_PROMPT.replace("{title}", title).replace(
            "{description}", (description or "")[:500]
        )
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {
                "temperature": 0.1,
                "maxOutputTokens": 256,
                "responseMimeType": "application/json",
                "responseSchema": {
                    "type": "OBJECT",
                    "properties": {
                        "place_name": {"type": "STRING", "nullable": True},
                        "confidence": {"type": "NUMBER"},
                        "reason": {"type": "STRING"},
                    },
                    "required": ["confidence", "reason"],
                },
                # 2.5 Flash thinking 비활성화 — 단순 추출 태스크, 토큰 절약
                "thinkingConfig": {"thinkingBudget": 0},
            },
        }
        for attempt in range(5):
            try:
                r = requests.post(
                    GEMINI_URL,
                    headers={"x-goog-api-key": self.api_key, "Content-Type": "application/json"},
                    json=payload,
                    timeout=30,
                )
                if r.status_code == 429:
                    msg = ""
                    try:
                        msg = r.json().get("error", {}).get("message", "")
                    except (ValueError, AttributeError):
                        pass
                    # Daily quota 소진 시그널 — Google 표준 메시지 'PerDay'.
                    # 추가 retry 무의미 (24h 까지 회복 안 됨) → 즉시 graceful exit.
                    if "PerDay" in msg:
                        print(f"  [gemini] per-day quota 소진 — script 종료, "
                              "다음 cron 대기 (24h 내 reset)", file=sys.stderr)
                        raise SystemExit(0)
                    # Per-minute quota — 짧게 wait 후 retry. retry 도중 deadline 체크.
                    import re as _re
                    m = _re.search(r"retry in ([\d.]+)", msg)
                    wait_s = min(60, float(m.group(1)) + 2) if m else 15 * (attempt + 1)
                    print(f"  [gemini 429 RPM] wait {wait_s:.0f}s (attempt {attempt+1}/5)",
                          file=sys.stderr)
                    time.sleep(wait_s)
                    self._check_deadline()
                    continue
                r.raise_for_status()
                data = r.json()
                cand = data["candidates"][0]
                finish = cand.get("finishReason")
                parts = cand.get("content", {}).get("parts")
                if not parts:
                    return {"place_name": None, "confidence": 0.0, "reason": f"no-parts({finish})"}
                return json.loads(parts[0]["text"])
            except (requests.HTTPError, requests.Timeout, KeyError, ValueError) as exc:
                if attempt == 4:
                    print(f"  [gemini] FAILED: {exc}", file=sys.stderr)
                    return {"place_name": None, "confidence": 0.0, "reason": f"error: {exc}"}
                time.sleep(5)
        return {"place_name": None, "confidence": 0.0, "reason": "unreachable"}


# ─────────── Kakao Places 지오코딩 ───────────


def _kakao_docs(rest_key: str, query: str) -> list[dict]:
    try:
        r = requests.get(
            KAKAO_PLACES_URL,
            headers={"Authorization": f"KakaoAK {rest_key}"},
            params={"query": query, "size": 5},
            timeout=15,
        )
        r.raise_for_status()
        return r.json().get("documents", [])
    except (requests.RequestException, ValueError) as exc:
        print(f"  [kakao] {query}: {exc}", file=sys.stderr)
        return []


def kakao_search(rest_key: str, query: str) -> tuple[float | None, float | None]:
    """Kakao keywordSearch 로 장소명 → (lat, lon). 부산 bbox 밖은 None."""
    # 부산 bbox 안의 첫 결과 채택
    for doc in _kakao_docs(rest_key, query):
        try:
            lat = float(doc["y"])
            lon = float(doc["x"])
        except (KeyError, ValueError):
            continue
        if BUSAN_BBOX[0] <= lat <= BUSAN_BBOX[1] and BUSAN_BBOX[2] <= lon <= BUSAN_BBOX[3]:
            return lat, lon
    return None, None


# ─────────── 장소 이름이 있는 행사 — Gemini 없이 Kakao 만 ───────────

_VENUE_SPLIT = re.compile(r"[,/·~(\[{]|\s-\s| 및 | 외 ")
_VENUE_TAIL = re.compile(r"\s*(?:일원|일대|앞|인근|주변|하부|옆)\s*$")
_GENERIC_VENUE = re.compile(r"^(?:부산|부산시|부산광역시|부산\s*전역|온라인|미정|추후\s*공지|.{0,5}[구군])$")


def venue_query(venue: str | None) -> str | None:
    """장소 칸 → 검색어 하나. '온천천 도시철도 동래역 하부 ~ 수안초등학교 앞' → '온천천 도시철도 동래역'.
    구 이름만 있거나 '부산 일원'처럼 한 점으로 못 잡는 값은 None."""
    if not venue or venue in BOILERPLATE_VENUES:
        return None
    q = _VENUE_SPLIT.split(venue)[0].strip()
    while (t := _VENUE_TAIL.sub("", q)) != q:
        q = t
    return q if len(q) >= 3 and not _GENERIC_VENUE.match(q) else None


def _norm(s: str) -> str:
    return re.sub(r"[^0-9a-z가-힣]", "", s.lower())


def kakao_place(rest_key: str, query: str) -> tuple[float, float] | None:
    """검색 결과 중 **이름이 검색어와 맞는** 부산 안의 첫 장소. 비슷하지도 않은 첫 결과를 쓰면
    엉뚱한 곳에 마커가 찍힌다(2026-12 식당 3곳 사고) → 이름이 안 맞으면 좌표를 비워 둔다."""
    q = _norm(re.sub(r"^부산(?:광역시|시)?\s*", "", query))
    for doc in _kakao_docs(rest_key, query):
        name = _norm(doc.get("place_name") or "")
        if not name or not (q in name or name in q):
            continue
        lat, lon = float(doc["y"]), float(doc["x"])
        if BUSAN_BBOX[0] <= lat <= BUSAN_BBOX[1] and BUSAN_BBOX[2] <= lon <= BUSAN_BBOX[3]:
            return lat, lon
    return None


def geocode_event_venues(conn: sqlite3.Connection, rest_key: str) -> int:
    """좌표 없는 축제·공연·전시 중 장소 이름이 있는 것을 채운다 (지난 행사는 건너뛴다)."""
    today = today_kst().isoformat()
    n = 0
    for r in conn.execute(
        "SELECT id, title, venue FROM events WHERE lat IS NULL AND venue IS NOT NULL "
        "AND category IN ('festival','performance','exhibition') AND COALESCE(end_date, start_date, '9999') >= ?",
        (today,),
    ).fetchall():
        q = venue_query(r["venue"])
        hit = kakao_place(rest_key, q) if q else None
        if not hit:
            continue
        nx, ny = latlon_to_grid(*hit)
        conn.execute(
            "UPDATE events SET lat=?, lon=?, nx=?, ny=?, geocoded_at=? WHERE id=?",
            (*hit, nx, ny, datetime.now(timezone.utc).isoformat(timespec="seconds"), r["id"]))
        conn.commit()
        n += 1
        print(f"  [venue] {q} → ({hit[0]:.5f}, {hit[1]:.5f}) — {r['title'][:40]}", file=sys.stderr)
        time.sleep(0.15)
    return n


# ─────────── 메인 ───────────


def main(limit: int = 0, dry_run: bool = False, time_budget_min: int = 0):
    load_dotenv()
    gemini_key = os.environ.get("GEMINI_API_KEY", "").strip('"\'')
    kakao_key = os.environ.get("KAKAO_REST_KEY", "").strip('"\'')
    if not gemini_key:
        print("ERROR: GEMINI_API_KEY 미설정. .env 확인.", file=sys.stderr)
        return 1
    kakao_available = bool(kakao_key)
    if not kakao_available:
        print("WARNING: KAKAO_REST_KEY 미설정 → 장소명만 추출, 좌표 해소는 건너뜀.", file=sys.stderr)
    # deadline 을 Gemini 클래스에 위임 — retry/wait 도중에도 budget 체크.
    deadline_for_gemini = (
        time.monotonic() + time_budget_min * 60 if time_budget_min > 0 else None
    )
    gemini = Gemini(gemini_key, deadline=deadline_for_gemini)

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    if kakao_available and not dry_run:
        print(f"행사 장소 좌표: {geocode_event_venues(conn, kakao_key)}건", file=sys.stderr)
    # extraction 결과 캐시: tags_json 컬럼 재활용 (기존에 비어있음)
    rows = conn.execute(
        "SELECT id, source, title, description, tags_json FROM events "
        "WHERE source LIKE 'naver_blog%' AND lat IS NULL "
        "ORDER BY id"
    ).fetchall()
    if limit:
        rows = rows[:limit]
    print(f"대상: {len(rows)} 포스트", file=sys.stderr)

    stats = {"extracted": 0, "skipped_low_conf": 0, "skipped_no_place": 0, "geocoded": 0, "oob": 0, "awaiting_kakao": 0, "budget_exit": 0}
    now_iso = datetime.now(timezone.utc).isoformat(timespec="seconds")

    # Time budget guard — 5/7 사고 (Gemini 429 누적 6h hang) 재발 방지.
    # 0 = 무제한, >0 = N분 후 graceful exit (남은 row 는 다음 cron 에).
    # Gemini 의 deadline 과 동일 기준 (둘 다 monotonic 기준 계산).
    deadline = deadline_for_gemini

    for i, r in enumerate(rows):
        if deadline is not None and time.monotonic() > deadline:
            stats["budget_exit"] = len(rows) - i
            print(
                f"\n[budget] {time_budget_min}min 초과 — row {i}/{len(rows)} 에서 graceful exit "
                f"({stats['budget_exit']} 건은 다음 cron 에 처리)",
                file=sys.stderr,
            )
            break
        # 캐시 체크: 이미 Gemini 돌렸으면 재추출 건너뜀 (tags_json 에 저장)
        cached = None
        if r["tags_json"]:
            try:
                c = json.loads(r["tags_json"])
                if isinstance(c, dict) and "place_name" in c:
                    cached = c
            except (ValueError, TypeError):
                pass

        # 캐시는 성공 결과만 (error/unreachable reason 은 재시도)
        is_valid_cache = cached and not str(cached.get("reason", "")).startswith(("error", "unreachable", "no-parts"))
        if is_valid_cache:
            result = cached
        else:
            result = gemini.extract_place(r["title"] or "", r["description"])
            stats["extracted"] += 1
            # 성공 응답만 캐시 (재시도 가능하도록)
            reason = str(result.get("reason", ""))
            if not dry_run and not reason.startswith(("error", "unreachable", "no-parts")):
                conn.execute(
                    "UPDATE events SET tags_json=? WHERE id=?",
                    (json.dumps(result, ensure_ascii=False), r["id"]),
                )
                conn.commit()

        place = result.get("place_name")
        conf = result.get("confidence", 0.0)
        if not place:
            stats["skipped_no_place"] += 1
            print(f"  [{i+1:3d}/{len(rows)}] SKIP(no-place): {r['title'][:50]}", file=sys.stderr)
            continue
        if conf < CONFIDENCE_THRESHOLD:
            stats["skipped_low_conf"] += 1
            print(f"  [{i+1:3d}/{len(rows)}] SKIP(conf={conf:.2f}): {place} ← {r['title'][:40]}", file=sys.stderr)
            continue

        if not kakao_available:
            stats["awaiting_kakao"] += 1
            print(f"  [{i+1:3d}/{len(rows)}] {place} (Kakao 스킵)", file=sys.stderr)
            continue

        lat, lon = kakao_search(kakao_key, place)
        time.sleep(0.15)  # Kakao 정중 rate limit
        if lat is None:
            stats["oob"] += 1
            print(f"  [{i+1:3d}/{len(rows)}] OOB/miss: {place}", file=sys.stderr)
            continue

        stats["geocoded"] += 1
        print(f"  [{i+1:3d}/{len(rows)}] ✓ {place} → ({lat:.5f}, {lon:.5f}) — {r['title'][:40]}", file=sys.stderr)
        if not dry_run:
            conn.execute(
                "UPDATE events SET lat=?, lon=?, geocoded_at=? WHERE id=?",
                (lat, lon, now_iso, r["id"]),
            )
            conn.commit()

    print("\n=== 결과 ===", file=sys.stderr)
    for k, v in stats.items():
        print(f"  {k}: {v}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    import argparse
    p = argparse.ArgumentParser()
    p.add_argument("--limit", type=int, default=0, help="샘플링 (0=전체)")
    p.add_argument("--dry-run", action="store_true", help="DB 업데이트 안 함")
    p.add_argument("--time-budget-min", type=int, default=0,
                   help="시간 예산 (분, 0=무제한). 초과 시 graceful exit 후 남은 row 는 다음 호출에.")
    args = p.parse_args()
    sys.exit(main(limit=args.limit, dry_run=args.dry_run, time_budget_min=args.time_budget_min))
