// 정보 정확성 테스트 — 날씨 표시·가족(만 9세) 판정·예매 표시·중복·쉬는 날.
// Information accuracy: weather text, family/age rules, booking labels, duplicates, closing days.
// main.js 의 최상위 함수를 replay_lib 로 꺼내 그대로 부른다 (가짜 행사 + 고정 시계).
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import * as R from "./replay_lib.mjs";

const app = R.loadMainJs();
let nextId = 1;
const ev = (o) => ({ id: nextId++, category: "performance", priority: 5, start: "2026-12-26", end: "2026-12-26",
  booking_required: null, source: "dabom", ...o });
// 12/24(목) 20:00 에 연 화면 / a Thursday evening
const view = (events, day = "2026-12-24") => app.render(
  { snapshot: day, replay_hour_kst: 20, events_by_month: { "2026-12": events.length }, shards: { "2026-12": events } },
  day, { includeOngoing: false });
const V = view([ev({ title: "아무 공연" })]);
const call = (name, ...a) => V.ctx[name](...a);
const at = (iso) => R.parseYmd(iso);
const run = (code, v = V) => vm.runInContext(code, v.ctx);   // let 으로 선언된 최상위 변수 바꾸기
const setWeather = (v, days) => {
  v.ctx.__days = { days };
  run("dailyWeather = buildDailyWeather(window.__days)", v);
};
const day = (date, o = {}) => ({ date, tmin: -1, tmax: 5, sky: 1, pty: 0, pop: 10, wet: null, source: "kma_short", ...o });
const text = (html) => html.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

describe("🌤 날씨 — 고른 날짜의 예보만 / weather of the selected day only", () => {
  test("토요일이면 이틀을, 비가 오면 강수확률까지", () => {
    setWeather(V, [day("2026-12-26"), day("2026-12-27", { pty: 1, pop: 70, tmin: 2, tmax: 8 })]);
    const html = call("_badgeWeatherHTML", at("2026-12-26"));
    assert.match(text(html), /토 -1~5° 일 2~8° 70%/);
    assert.match(html, /aria-label="맑음"/);
    assert.match(html, /aria-label="비"/);
    assert.ok(!/open-meteo/i.test(html), "기상청 값에 Open-Meteo 출처를 붙이지 않는다");
  });
  test("예보가 없으면 다른 날 값을 빌리지 않고 '예보 없음'", () => {
    setWeather(V, [day("2026-12-24"), day("2026-12-26")]);
    assert.match(text(call("_badgeWeatherHTML", at("2026-12-26"))), /토 -1~5° 일 예보 없음/);
    assert.equal(call("_badgeWeatherHTML", at("2027-01-09")), "예보 없음");
  });
  test("Open-Meteo 값 옆에는 출처 링크", () => {
    setWeather(V, [day("2026-12-26", { source: "open_meteo" })]);
    assert.match(call("_badgeWeatherHTML", at("2026-12-26")), /href="https:\/\/open-meteo\.com\/"/);
  });
  test("자료 파일이 없던 때(옛 JSON)에는 날씨 칸을 비운다", () => {
    run("dailyWeather = buildDailyWeather(null)");
    assert.equal(call("_badgeWeatherHTML", at("2026-12-26")), "");
  });
  test("상세: 좌표 없는 부산 행사에도 날씨가 나오고, 열리지 않는 날·근교 행사에는 안 나온다", () => {
    const v = view([]);
    setWeather(v, [day("2026-12-26"), day("2026-12-27", { tmin: 2, tmax: 8 })]);
    v.ctx.__target = new Date(2026, 11, 26);
    run("currentTargetDate = window.__target", v);
    const w = (p) => text(v.ctx._detailWeatherHTML({ start: "2026-12-11", end: "2027-03-28", ...p }));
    assert.match(w({}), /12\/26\(토\).*-1~5°.*12\/27\(일\).*2~8°/);
    assert.ok(!/12\/27/.test(w({ end: "2026-12-26" })));
    assert.equal(w({ region: "울산" }), "");
    assert.equal(text(v.ctx._detailWeatherHTML({ title: "좌표 없는 장소" })), "");
  });
  test("시각 예보는 3시간 넘게 떨어지면 쓰지 않는다", () => {
    run(`weatherIndex = buildWeatherIndex({ data: { "97_74": [{ ts: "20261224T18:00", tmp: 3, sky: 1 }] } })`);
    assert.equal(call("nearestForecast", 97, 74, new Date(2026, 11, 24, 20))?.tmp, 3);
    assert.equal(call("nearestForecast", 97, 74, new Date(2026, 11, 25, 14)), null);
  });
});

describe("👨‍👩‍👦 가족 — 만 9세 기준 / family picks for a 9-year-old", () => {
  const events = [
    ev({ title: "해밀턴 내한공연", priority: 20, min_age: 12, age_text: "중학생 이상 관람가", family: false, end: "2027-01-16", start: "2026-12-18" }),
    ev({ title: "겨울 동화 뮤지컬", min_age: 3, family: true }),
    ev({ title: "송년 실내악 페스티벌", priority: 7, hero_tags: ["페스티벌"], family: false }),
    ev({ title: "산타 할아버지 이야기", family: true }),
    ev({ title: "강아지 그림 이야기", family: true, for_kids: 1 }),
    ev({ title: "누구나 음악회", min_age: 0, family: false }),
  ];
  const v = view(events);
  const hero = R.heroItems(v);
  const card = (t) => hero.find(h => h.title.includes(t)).el;
  const tags = (t) => card(t).querySelectorAll(".hc-tag").map(x => R.normText(x.textContent));

  test("만 10세 이상 공연은 추천 5위에 없다 (점수가 높아도)", () => {
    assert.deepEqual(hero.map(h => h.title).filter(t => /해밀턴/.test(t)), []);
    assert.ok(R.chipItems(v).some(c => /해밀턴/.test(c.title)), "목록에서 사라지지는 않는다");
  });
  test("추천할 것이 모자라도 나이 제한 공연으로 채우지 않는다", () => {
    const few = view([events[0], events[1]]);
    assert.deepEqual(R.heroItems(few).map(h => h.title), ["겨울 동화 뮤지컬"]);
    assert.ok(R.chipItems(few).every(c => c.poi && R.normText(c.poi.title) === c.title), "칩은 자기 행사를 연다");
  });
  test("아이 공연이 '페스티벌' 낱말 가산을 받은 공연보다 앞", () => {
    const t = hero.map(h => h.title);
    assert.ok(t.indexOf("산타 할아버지 이야기") < t.indexOf("송년 실내악 페스티벌"), t.join(" | "));
  });
  test("관람연령 표시: 모르면 '미확인', 그때는 '가족' 이라고 쓰지 않는다", () => {
    assert.ok(tags("겨울 동화").includes("만 3세 이상") && tags("겨울 동화").includes("가족"));
    assert.deepEqual(tags("산타 할아버지"), ["관람연령 미확인"]);
    assert.ok(tags("강아지 그림").includes("가족"), "KOPIS 아동 공연 분류는 믿는다");
    assert.ok(tags("누구나 음악회").includes("전체 관람"));
  });
  test("옛 JSON(family 없음)은 제목 낱말로 판정", () => {
    assert.equal(call("_isFamilyEvent", { title: "어린이 인형극" }), true);
    assert.equal(call("_isFamilyEvent", { title: "어린이 인형극", family: false }), false);
    assert.equal(call("_isFamilyEvent", { title: "어린이 인형극", min_age: 12 }), false);
  });
});

describe("🗓 예매 — 확인된 것만 '마감' / only confirmed deadlines are called deadlines", () => {
  test("시작일은 '마감' 상자에 올리지 않는다", () => {
    const v = view([ev({ title: "예매 공연", booking_required: 1 }),
      ev({ title: "마감 있는 공연", booking_required: 1, booking_deadline: "2026-12-25" })]);
    const items = R.urgentItems(v);
    assert.deepEqual(items.map(u => u.poi.title), ["마감 있는 공연"]);
    assert.equal(items[0].kind, "마감");
    const chips = v.list.querySelectorAll(".chip-reservation").map(c => R.normText(c.textContent));
    assert.ok(chips.some(c => /예매 공연/.test(c)), "사전 예약 목록에는 있다");
  });
  test("예매 불필요(0)는 본문 낱말로 뒤집지 않는다", () => {
    assert.equal(call("_bookingRequired", { title: "빛축제 사전예약 안내", booking_required: 0 }), false);
  });
  test("어림한 예매 시작일은 '예상' 이라고 쓴다", () => {
    const v = view([ev({ title: "겨울 축제", category: "festival", start: "2027-01-10", end: "2027-01-12", booking_required: 1,
      booking_opens_at: "2026-12-24", booking_opens_estimated: true })]);
    const li = R.urgentItems(v).find(u => u.opens);
    if (li) assert.match(li.text, /예매 시작 예상/);
    assert.ok(!/오늘 발매/.test(v.list.textContent));
  });
  test("배지는 실제 날짜로 — 고른 날에서 센 D-숫자를 쓰지 않는다", () => {
    const b = (p) => call("_dBadge", p, at("2026-12-26"));
    assert.equal(b({ start: "2026-12-27", end: "2026-12-27", _k: "upcoming" }), "12/27(일) 하루");
    assert.equal(b({ start: "2026-12-11", end: "2027-03-28", _k: "active" }), "3/28까지");
    assert.equal(b({ start: "2026-12-24", end: "2026-12-24", _k: "active" }), "오늘 하루");
  });
});

describe("🍜 쉬는 날 / closing days", () => {
  // 12/26 은 넷째 주 토요일, 12/27 은 넷째·마지막 주 일요일
  const CASES = [
    [{ holiday: "일요일 휴무" }, "open", "closed"],
    [{ holiday: "일, 월요일 휴무" }, "open", "closed"],
    [{ holiday: "일요일/명절", hours: "월-토 : 16:00-23:30" }, "open", "closed"],
    [{ holiday: "월, 화요일 휴무" }, "open", "open"],
    [{ holiday: "1, 3주 일요일 휴무" }, "open", "open"],
    [{ holiday: "2, 4주 일요일 휴무" }, "open", "closed"],
    [{ holiday: "첫째,넷째 일요일 휴무" }, "open", "closed"],
    [{ holiday: "매월 마지막 주 일요일 휴무" }, "open", "closed"],
    [{ holiday: "격주 일요일 정기 휴무" }, "open", "maybe"],
    [{ holiday: "토, 일요일 운영" }, "open", "open"],
    [{ holiday: "명절 당일 휴무" }, "open", "open"],
    [{ holiday: "연중무휴", hours: "월-일 : 09:00-22:00" }, "open", "open"],
    [{ holiday: "월요일 휴무", hours: "화-토 : 10:00-21:00 일 : 10:00-19:00" }, "open", "open"],
    [{ hours: "월-금 : 11:00-20:00 토요일 : 11:00-17:00" }, "open", "closed"],
    [{ hours: "월-금 11:00-20:00" }, "closed", "closed"],
    [{ holiday: "연중무휴", hours: "월-금 11:00-20:00" }, "maybe", "maybe"],
    [{ hours: "11:00-21:00 *일요일 휴무" }, "open", "closed"],
    [{ holiday: "공휴일", hours: "평일 11:00-20:00" }, "open", "open"],
    [{}, "open", "open"],
  ];
  for (const [p, sat, sun] of CASES) {
    test(JSON.stringify(p), () => {
      assert.deepEqual([call("_closedOn", p, at("2026-12-26")), call("_closedOn", p, at("2026-12-27"))], [sat, sun]);
    });
  }
  test("주말 이틀 모두 쉬면 추천에서 빼고, 하루만 쉬면 알려 준다", () => {
    assert.equal(call("_closedNoteFor", { hours: "월-금 11:00-20:00" }, at("2026-12-26")), null);
    assert.equal(call("_closedNoteFor", { holiday: "일요일 휴무" }, at("2026-12-26")), "일요일 휴무");
    assert.equal(call("_closedNoteFor", { holiday: "월요일 휴무" }, at("2026-12-26")), "");
  });
});

describe("📝 설명·장소·출처 / story, venue and source text", () => {
  test("검색으로 붙은 다른 가게 글은 쓰지 않는다", () => {
    const s = (p) => call("_storyText", { source: "busan_food", gugun: "해운대구", ...p });
    assert.equal(s({ title: "모리", excerpt: "모리에래쉬 부산남구점 방문 후기", description: "가이세키" }), "가이세키");
    assert.match(s({ title: "모리", excerpt: "해운대 모리 저녁 코스 후기" }), /코스/);
    assert.equal(s({ title: "동경밥상", excerpt: "전혀 다른 가게 이야기" }), "");
    assert.match(call("_storyText", { source: "vb_food", title: "연경재", excerpt: "철학이 느껴지는 공간" }), /철학/);
  });
  test("장소 이름 반복을 줄인다", () => {
    assert.equal(call("_venueText", { venue: "KBS홀 [부산] (KBS홀 [부산])" }), "KBS홀 [부산]");
    assert.equal(call("_venueText", { venue: "부산시민회관 (소극장)" }), "부산시민회관 (소극장)");
  });
  test("KOPIS 출처는 이용 조건이 정한 문구로", () => {
    assert.equal(call("_sourceName", { source: "kopis" }), "(재)예술경영지원센터 공연예술통합전산망(www.kopis.or.kr)");
  });
  test("상세에 시간·관람연령이 나오고 만 9세가 못 보면 알려 준다", () => {
    const html = call("_eventInfoRows", { category: "performance", venue: "드림씨어터", showtimes: "금 19:30, 토 14:00", min_age: 12, age_text: "중학생 이상 관람가" });
    assert.match(text(html), /금 19:30, 토 14:00/);
    assert.match(text(html), /중학생 이상 관람가 — 9세는 볼 수 없어요/);
    assert.match(text(call("_eventInfoRows", { category: "performance" })), /미확인 — 예매 전에 확인하세요/);
  });
});

describe("🔁 묶인 행사(dup_of) / grouped duplicates", () => {
  test("init 은 대표만 목록에 올리고 옛 주소는 대표로 잇는다", () => {
    const src = fs.readFileSync(R.mainJsPath(), "utf8");
    assert.match(src, /const shownEvents = allEvents\.filter\(e => !e\.dup_of\)/);
    for (const name of ["festivalOnly", "exhibPerfRaw", "allEventPoi"]) {
      assert.match(src, new RegExp(`const ${name} = shownEvents\\.filter`), name);
    }
    assert.match(src, /eventAlias\?\.get\(Number\(m\[1\]\)\)/);
  });
});
