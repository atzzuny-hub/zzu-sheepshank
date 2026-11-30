// 건강 화면이 쓰는 것들: 기록의 꼴, 잰 때의 이름, 날짜별로 묶는 계산
import { daysIn, p2, ymd } from "./util";

// 혈당 기록 하나. date 는 잰 날("2026-11-26"), at 은 잰 시각("13:20", 모르면 빈칸), kind 는 잰 때(공복, 식후 2시간 …)
export type Glucose = { id: string; date: string; at: string; value: number; kind: string; memo: string };
// 몸무게 기록 하나 (kg, 소수 한 자리)
export type Weight = { id: string; date: string; at: string; value: number; memo: string };
// 내가 정한 목표: 혈당 범위(mg/dL), 목표 몸무게(kg), 한 주 운동 시간(시간). 정하지 않은 것은 null
export type Goals = { glucose_low: number; glucose_high: number; weight_goal: number | null; move_goal: number | null };
export const NO_GOALS: Goals = { glucose_low: 70, glucose_high: 130, weight_goal: null, move_goal: null };

export const KINDS = ["공복", "식전", "식후 1시간", "식후 2시간", "취침 전", "기타"];
export const SPANS: [string, number][] = [["7일", 7], ["30일", 30], ["90일", 90]];
// 불러오는 날 수. 가장 긴 기간(90일)과, 견줄 때 쓰는 그 앞의 90일
export const KEEP = 180;

type Today = { y: number; m: number; d: number };
// 오늘에서 n일 앞의 날짜 (n 이 0 이면 오늘)
export const dayAgo = (t: Today, n: number) => {
  const d = new Date(t.y, t.m, t.d - n);
  return ymd(d.getFullYear(), d.getMonth(), d.getDate());
};
export const md = (date: string) => `${+date.slice(5, 7)}.${date.slice(8, 10)}`; // "2026-11-26" → "11.26"
// "13:20" → "오후 1:20"
export const clock12 = (at: string) => {
  if (!at) return "";
  const [h, m] = at.split(":").map(Number);
  return `${h < 12 ? "오전" : "오후"} ${h % 12 || 12}:${p2(m)}`;
};
export const nowAt = () => { const n = new Date(); return `${p2(n.getHours())}:${p2(n.getMinutes())}`; };
// 목록에 적는 날짜: 오늘, 어제, 그 밖에는 "11.24"
export const dayName = (date: string, t: Today) => (date === dayAgo(t, 0) ? "오늘" : date === dayAgo(t, 1) ? "어제" : md(date));
// 최근 기록부터 (날짜, 시각 순)
export const newestFirst = <T extends { date: string; at: string }>(rows: T[]) =>
  [...rows].sort((a, b) => (a.date + a.at < b.date + b.at ? 1 : a.date + a.at > b.date + b.at ? -1 : 0));
// 오늘에서 from 일 앞부터 span 일 동안의 기록 (from 이 0 이면 오늘까지의 span 일)
export const within = <T extends { date: string }>(rows: T[], t: Today, span: number, from = 0) => {
  const lo = dayAgo(t, from + span - 1), hi = dayAgo(t, from);
  return rows.filter((r) => r.date >= lo && r.date <= hi);
};
export const mean = (xs: number[]) => (xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : null);

// 혈당이 내가 정한 범위의 어디에 있는지
export type Band = "low" | "in" | "high";
export const bandOf = (v: number, g: Goals): Band => (v < g.glucose_low ? "low" : v > g.glucose_high ? "high" : "in");
export const BAND_NAME: Record<Band, string> = { low: "낮음", in: "범위 안", high: "높음" };

// 그래프에 그릴 하루하루. avg 는 그날을 대표하는 값이고, 기록이 없는 날은 null.
// 하루에 여러 번 잰 날은 평균을 내고(혈당), last 를 주면 그날 마지막으로 잰 값을 씁니다(몸무게)
export type Day = { date: string; label: string; values: number[]; avg: number | null };
export function daily(rows: { date: string; at: string; value: number }[], t: Today, span: number, last = false): Day[] {
  const by = new Map<string, { at: string; value: number }[]>();
  rows.forEach((r) => { const a = by.get(r.date); if (a) a.push(r); else by.set(r.date, [r]); });
  return Array.from({ length: span }, (_, i) => {
    const date = dayAgo(t, span - 1 - i);
    const values = [...(by.get(date) ?? [])].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)).map((r) => r.value);
    return { date, label: md(date), values, avg: last ? values[values.length - 1] ?? null : mean(values) };
  });
}

// 건강 기록을 담을 표가 아직 없어서 난 오류인지 (supabase/health.sql 을 아직 실행하지 않았을 때)
export const noTable = (e: unknown) => e instanceof Error && /schema cache|does not exist|could not find the table/i.test(e.message);

/* ---------- 통계 화면: 한 달, 한 분기, 한 해 ---------- */
export type PeriodKind = "month" | "quarter" | "year";
export const KIND_NAME: Record<PeriodKind, string> = { month: "월간", quarter: "분기", year: "연간" };
// 묶음 하나: 그래프의 점이나 막대 하나가 맡는 날들 (하루, 한 주, 한 달 …)
export type Bucket = { key: string; label: string; from: string; to: string };
// 보는 기간. buckets 는 그래프를 그리는 묶음(달은 하루씩, 분기는 한 주씩, 해는 한 달씩),
// groups 는 '변화 요약'의 묶음(달은 네 주, 분기는 세 달, 해는 네 분기), prev 는 견줄 바로 앞의 기간
export type Period = {
  kind: PeriodKind; y: number; m: number; from: string; to: string;
  title: string; name: string; now: string; part: string; buckets: Bucket[]; groups: Bucket[];
  prev: { from: string; to: string; name: string };
};
const firstOf = (y: number, m: number) => ymd(y, m, 1), lastOf = (y: number, m: number) => ymd(y, m, daysIn(y, m));
// 달을 by 만큼 옮깁니다 (해를 넘어가도 됩니다)
export const shiftMonth = (y: number, m: number, by: number) => {
  const k = y * 12 + m + by;
  return { y: Math.floor(k / 12), m: ((k % 12) + 12) % 12 };
};
export const addDays = (date: string, n: number) => {
  const d = new Date(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10) + n);
  return ymd(d.getFullYear(), d.getMonth(), d.getDate());
};
export const monthDay = (date: string) => `${+date.slice(5, 7)}월 ${+date.slice(8, 10)}일`; // "2026-11-26" → "11월 26일"
// y년 m월(0부터)이 들어 있는 기간
export function periodOf(kind: PeriodKind, y: number, m: number): Period {
  if (kind === "month") {
    const n = daysIn(y, m), p = shiftMonth(y, m, -1);
    return {
      kind, y, m, from: firstOf(y, m), to: lastOf(y, m), title: `${m + 1}월`, name: `${y}년 ${m + 1}월`, now: "이번 달", part: "주간",
      buckets: Array.from({ length: n }, (_, i) => ({ key: ymd(y, m, i + 1), label: `${m + 1}/${i + 1}`, from: ymd(y, m, i + 1), to: ymd(y, m, i + 1) })),
      // 네 주: 1~7일, 8~14일, 15~21일, 22일~말일 (마지막 주가 조금 깁니다)
      groups: [[1, 7], [8, 14], [15, 21], [22, n]].map(([a, b], i) => ({ key: `w${i}`, label: `${i + 1}주차`, from: ymd(y, m, a), to: ymd(y, m, b) })),
      prev: { from: firstOf(p.y, p.m), to: lastOf(p.y, p.m), name: "지난달" },
    };
  }
  if (kind === "quarter") {
    const q = Math.floor(m / 3), m0 = q * 3, from = firstOf(y, m0), to = lastOf(y, m0 + 2), p = shiftMonth(y, m0, -3);
    const buckets: Bucket[] = [];
    for (let a = from; a <= to; a = addDays(a, 7)) {
      const b = addDays(a, 6);
      buckets.push({ key: a, label: `${+a.slice(5, 7)}/${+a.slice(8, 10)}`, from: a, to: b < to ? b : to });
    }
    return {
      kind, y, m: m0, from, to, title: `${q + 1}분기`, name: `${y}년 ${q + 1}분기`, now: "이번 분기", part: "월별", buckets,
      groups: [0, 1, 2].map((k) => ({ key: `m${k}`, label: `${m0 + k + 1}월`, from: firstOf(y, m0 + k), to: lastOf(y, m0 + k) })),
      prev: { from: firstOf(p.y, p.m), to: lastOf(p.y, p.m + 2), name: "지난 분기" },
    };
  }
  return {
    kind, y, m: 0, from: firstOf(y, 0), to: lastOf(y, 11), title: `${y}년`, name: `${y}년`, now: "올해", part: "분기별",
    buckets: Array.from({ length: 12 }, (_, k) => ({ key: `${y}-${p2(k + 1)}`, label: `${k + 1}월`, from: firstOf(y, k), to: lastOf(y, k) })),
    groups: [0, 1, 2, 3].map((k) => ({ key: `q${k}`, label: `${k + 1}분기`, from: firstOf(y, k * 3), to: lastOf(y, k * 3 + 2) })),
    prev: { from: firstOf(y - 1, 0), to: lastOf(y - 1, 11), name: "지난해" },
  };
}

// from 부터 to 까지(두 날 모두 넣어서)의 기록
export const between = <T extends { date: string }>(rows: T[], from: string, to: string) => rows.filter((r) => r.date >= from && r.date <= to);
// 기록들의 요약: 몇 번, 평균, 가장 높은 기록과 가장 낮은 기록
export function summary<T extends { value: number }>(rows: T[]) {
  let max: T | null = null, min: T | null = null;
  rows.forEach((r) => { if (!max || r.value > max.value) max = r; if (!min || r.value < min.value) min = r; });
  return { n: rows.length, avg: mean(rows.map((r) => r.value)), max: max as T | null, min: min as T | null };
}
// 그래프에 그릴 묶음들. 묶음 안의 기록은 평균을 내고, lastOfDay 를 주면 하루짜리 묶음에서는 그날 마지막으로 잰 값을 씁니다(몸무게)
export function bucketed(rows: { date: string; at: string; value: number }[], buckets: Bucket[], lastOfDay = false): Day[] {
  return buckets.map((b) => {
    const mine = between(rows, b.from, b.to).sort((x, y) => (x.date + x.at < y.date + y.at ? -1 : x.date + x.at > y.date + y.at ? 1 : 0));
    const values = mine.map((r) => r.value);
    return { date: b.key, label: b.label, values, avg: lastOfDay && b.from === b.to ? values[values.length - 1] ?? null : mean(values) };
  });
}

// 엑셀에서 열 수 있는 파일(CSV)의 내용. 혈당, 몸무게, 운동(하루에 몇 분)을 한 표에 날짜순으로 적습니다.
// 맨 앞의 표식(BOM)은 엑셀이 한글을 제대로 읽게 하는 것이고, 메모가 = + - @ 로 시작하면 수식으로 읽히지 않게 앞에 ' 를 붙입니다
export function healthCsv(glucose: Glucose[], weights: Weight[], moves: { date: string; minutes: number }[]) {
  const cell = (v: string | number) => { const s = String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const text = (s: string) => (/^[=+\-@]/.test(s) ? `'${s}` : s);
  const rows: (string | number)[][] = [
    ...glucose.map((r) => ["혈당", r.date, r.at, r.value, "mg/dL", r.kind, text(r.memo)]),
    ...weights.map((r) => ["몸무게", r.date, r.at, r.value.toFixed(1), "kg", "", text(r.memo)]),
    ...moves.filter((r) => r.minutes > 0).map((r) => ["운동", r.date, "", r.minutes, "분", "", ""]),
  ].sort((a, b) => (`${a[1]} ${a[2]}` < `${b[1]} ${b[2]}` ? -1 : `${a[1]} ${a[2]}` > `${b[1]} ${b[2]}` ? 1 : 0));
  return "\uFEFF" + [["구분", "날짜", "시각", "값", "단위", "잰 때", "메모"], ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
