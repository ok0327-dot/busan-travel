"""해외 러너 KOPIS 접속 시험 (읽기 전용, 임시)."""
import requests, time
P = {"service": "INVALID", "stdate": "20261226", "eddate": "20261227", "cpage": 1, "rows": 5, "signgucode": "26"}
t = time.monotonic()
r = requests.get("https://kopis.or.kr/openApi/restful/pblprfr", timeout=20, params=P, headers={"User-Agent": "event-collector/1.0"})
print(f"== plain client name: {r.status_code} {r.text[:170]!r} [{time.monotonic()-t:.1f}s]")
r = requests.get("https://kopis.or.kr/openApi/restful/pblprfr/PF000001", timeout=20, params={"service": "INVALID"}, headers={"User-Agent": "event-collector/1.0"})
print(f"== detail: {r.status_code} {r.text[:170]!r}")
