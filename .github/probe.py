"""해외 러너 접속 시험 (읽기 전용, 임시) — 건수·제목만 출력하고 주소·키는 출력하지 않는다."""
import os, sys, time, traceback
from pathlib import Path
sys.path.insert(0, ".")
from sources._adapter import redact
from sources._kst import now_kst, today_kst
from storage.db import connect

def run(name, fn):
    t = time.monotonic()
    try:
        out = fn()
    except Exception as exc:
        out = f"ERROR {type(exc).__name__}: {redact(str(exc))[:200]}"
    print(f"== {name} [{time.monotonic()-t:.1f}s] {out}", flush=True)

conn = connect(Path("/tmp/probe.db"))
print("today", today_kst(), "kopis key set:", bool(os.environ.get("KOPIS_API_KEY")))

def kopis_reach():
    import requests
    r = requests.get("https://kopis.or.kr/openApi/restful/pblprfr", timeout=20, params={
        "service": "INVALID", "stdate": "20261226", "eddate": "20261227", "cpage": 1, "rows": 5, "signgucode": "26"})
    return r.status_code, r.text[:160].replace("\n", " ")
run("KOPIS reach (invalid key)", kopis_reach)

def kopis_real():
    from sources import kopis
    ev = kopis.fetch(days_ahead=30, time_budget_s=60)
    return len(ev), [(e.title[:20], e.min_age, e.age_text) for e in ev[:5]]
run("KOPIS real", kopis_real)

def meteo():
    from sources import weather_open_meteo as m
    return m.upsert_forecasts(conn)
run("Open-Meteo", meteo)

def mid():
    from sources import weather_kma_mid as m
    return m.upsert_forecasts(conn, now_kst())
run("KMA mid", mid)

def tour():
    from sources import gov_tour
    ev = gov_tour.fetch()
    return len(ev), [(e.title[:24], e.start_date, (e.address or "")[:12]) for e in ev[:12]]
run("TourAPI Busan festivals", tour)

def nearby():
    from sources import nearby_festival
    ev = nearby_festival.fetch()
    reg = {}
    for e in ev: reg[e["region"]] = reg.get(e["region"], 0) + 1
    return len(ev), reg, [(e["title"][:20], e["region"], e["start"], e.get("estimated")) for e in ev[:8]]
run("Nearby festivals", nearby)

from sources._weather_daily import build_daily
print([(d["date"], d["source"], d["tmin"], d["tmax"], d["sky"], d["pty"], d["pop"]) for d in build_daily(conn, today_kst())])
