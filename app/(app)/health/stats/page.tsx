"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/Shell";
import Icon from "@/components/Icons";
import { SheepArt } from "@/components/Sheep";
import TrendGraph, { BarGraph, GroupBars } from "@/components/HealthCharts";
import { Missing } from "@/components/HealthParts";
import { getGlucose, getGoals, getTimelogs, getWeights } from "@/lib/data";
import {
  KIND_NAME, NO_GOALS, addDays, bandOf, between, bucketed, dayAgo, healthCsv, mean, monthDay, noTable, periodOf, shiftMonth, summary,
  type Glucose, type Goals, type Period, type PeriodKind, type Weight,
} from "@/lib/health";
import { MIN, MOVE, MOVE_AREA, cellsOf, fmt } from "@/lib/time";
import { useToday } from "@/lib/today";

const KINDS: PeriodKind[] = ["month", "quarter", "year"];
const r1 = (v: number) => Math.round(v * 10) / 10;
const signed = (v: number, digits = 0) => `${v > 0 ? "+" : "−"}${Math.abs(v).toFixed(digits)}`; // +5, −0.3
const daysFromTo = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1; // 두 날을 모두 넣어 센 날 수

// 건강 통계: 한 달(또는 한 분기, 한 해)의 혈당·몸무게·운동을 바로 앞의 같은 기간과 견주어 보여 줍니다
export default function HealthStats() {
  const { setStatus } = useApp();
  const t = useToday();
  const today = dayAgo(t, 0);
  const [kind, setKind] = useState<PeriodKind>("month");
  const [at, setAt] = useState({ y: t.y, m: t.m }); // 고른 기간 안의 한 달
  const [goals, setGoals] = useState<Goals>(NO_GOALS);
  // 불러온 기록에는 그것이 어느 기간의 것인지(P)를 같이 둡니다. 기간을 바꾸면 새 기록이 올 때까지 앞의 것을 흐리게 보여 줍니다
  const [data, setData] = useState<{ P: Period; glucose: Glucose[]; weights: Weight[] } | null>(null);
  const [moves, setMoves] = useState<{ P: Period; by: Map<string, number> } | null>(null); // 날짜마다 운동한 칸 수(한 칸은 MIN 분)
  const [missing, setMissing] = useState(false);
  const P = useMemo(() => periodOf(kind, at.y, at.m), [kind, at]);
  // 화면을 켜 둔 채 달(분기, 해)이 넘어가면, 지금 기간을 보고 있던 때에만 새 기간으로 옮깁니다 (지난 기간을 보던 중이면 그대로 둡니다)
  const [seen, setSeen] = useState(t);
  if (seen !== t) {
    setSeen(t);
    const was = periodOf(kind, seen.y, seen.m), now = periodOf(kind, t.y, t.m);
    if (P.y === was.y && P.m === was.m && (now.y !== was.y || now.m !== was.m)) setAt({ y: t.y, m: t.m });
  }

  useEffect(() => {
    let live = true;
    getGoals().then((g) => live && setGoals(g)).catch(() => {});
    return () => { live = false; };
  }, []);
  // 고른 기간과, 견줄 바로 앞 기간의 기록을 한꺼번에 불러옵니다. 운동은 시간 화면의 기록이라 따로 불러옵니다
  useEffect(() => {
    let live = true;
    Promise.all([getGlucose(P.prev.from, P.to), getWeights(P.prev.from, P.to)])
      .then(([glucose, weights]) => { if (live) { setData({ P, glucose, weights }); setMissing(false); } })
      .catch((e) => { if (!live) return; if (noTable(e)) setMissing(true); else setStatus("불러오지 못했어요. 새로고침해 보세요."); });
    getTimelogs(P.prev.from, P.to)
      .then((logs) => { if (live) setMoves({ P, by: new Map(logs.map((l) => [l.date, cellsOf(l.tasks, l.slots, MOVE)])) }); })
      .catch(() => live && setMoves({ P, by: new Map() }));
    return () => { live = false; };
  }, [P, setStatus]);

  // 고를 수 있는 기간: 이번 달부터 거꾸로 두 해, 분기는 여덟 분기, 해는 다섯 해
  const options = useMemo(() => {
    const list = kind === "month" ? Array.from({ length: 24 }, (_, k) => shiftMonth(t.y, t.m, -k))
      : kind === "quarter" ? Array.from({ length: 8 }, (_, k) => shiftMonth(t.y, Math.floor(t.m / 3) * 3, -3 * k))
      : Array.from({ length: 5 }, (_, k) => ({ y: t.y - k, m: 0 }));
    return list.some((o) => o.y === P.y && o.m === P.m) ? list : [...list, { y: P.y, m: P.m }];
  }, [kind, t, P]);

  const head = (
    <>
      <header className="top">
        <div className="month">
          <Link className="nav" href="/health" aria-label="건강으로 돌아가기">‹</Link>
          <h1>{P.title} 통계</h1>
        </div>
        <div className="tools">
          <select className="he-pick" aria-label="볼 기간 고르기" value={`${P.y}-${P.m}`}
            onChange={(e) => { const [y, m] = e.target.value.split("-").map(Number); setAt({ y, m }); }}>
            {options.map((o) => <option key={`${o.y}-${o.m}`} value={`${o.y}-${o.m}`}>{periodOf(kind, o.y, o.m).name}</option>)}
          </select>
          <span className="seg" role="group" aria-label="기간의 길이">
            {KINDS.map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{KIND_NAME[k]}</button>)}
          </span>
        </div>
      </header>
      <p className="motto he-cheerline">{P.from <= today && today <= P.to ? `${P.now}도, ` : ""}꾸준히 해낸 당신을 응원해요!</p>
    </>
  );
  if (missing) return <section className="he">{head}<Missing /></section>;
  if (!data) return <section className="he">{head}</section>;

  const D = data.P, end = D.to < today ? D.to : today; // end: 그 기간 가운데 지나간 마지막 날
  const elapsed = D.from <= end ? daysFromTo(D.from, end) : 0; // 그 기간에서 오늘까지 지나간 날 수
  // 아직 지나는 중인 기간의 '모은 양'(운동 시간)은 앞 기간 전체가 아니라, 앞 기간의 같은 날 수만큼과 견줍니다.
  // 12월 3일에 보는 12월은 11월 한 달이 아니라 11월 1~3일과 견주어야, 달 초마다 크게 줄어든 것처럼 보이지 않습니다
  const running = D.from <= today && today < D.to;
  const sameDays = addDays(D.prev.from, elapsed - 1), prevTo = running && sameDays < D.prev.to ? sameDays : D.prev.to;
  const versus = running ? `${D.prev.name} 이맘때` : D.prev.name;
  /* ----- 혈당 ----- */
  const g = between(data.glucose, D.from, D.to), gs = summary(g), gPrev = summary(between(data.glucose, D.prev.from, D.prev.to));
  const gDelta = gs.avg != null && gPrev.avg != null ? Math.round(gs.avg) - Math.round(gPrev.avg) : null;
  const inRange = g.length ? g.filter((r) => bandOf(r.value, goals) === "in").length / g.length : null;
  /* ----- 몸무게 ----- */
  const w = between(data.weights, D.from, D.to).sort((a, b) => (a.date + a.at < b.date + b.at ? -1 : 1));
  const ws = summary(w), wPrev = summary(between(data.weights, D.prev.from, D.prev.to));
  const wDelta = ws.avg != null && wPrev.avg != null ? r1(ws.avg - wPrev.avg) : null;
  const wChange = w.length > 1 ? r1(w[w.length - 1].value - w[0].value) : null; // 기간의 첫 기록에서 마지막 기록까지
  /* ----- 운동: 시간 화면에서 운동 영역의 색으로 적은 시간 ----- */
  const by = moves?.P === D ? moves.by : null; // 아직 불러오는 중이면 null
  const cellsIn = (from: string, to: string) => { let s = 0; by?.forEach((c, d) => { if (d >= from && d <= to) s += c; }); return s; };
  const mNow = cellsIn(D.from, D.to), mPrev = cellsIn(D.prev.from, prevTo), mDelta = mNow - mPrev;
  let best = { date: "", cells: 0 }; // 가장 많이 운동한 날
  by?.forEach((c, d) => { if (d >= D.from && d <= D.to && c > best.cells) best = { date: d, cells: c }; });
  // 한 주에 몇 칸꼴인지. 지나간 날로만 세고, 이레가 지나기 전에는 내지 않습니다 (하루치에 7을 곱한 숫자가 되기 때문에)
  const perWeek = elapsed >= 7 ? Math.round(mNow / (elapsed / 7)) : null;
  const pct = mPrev > 0 ? Math.round((mDelta / mPrev) * 100) : null;

  /* ----- 변화 요약: 묶음마다 혈당 평균, 몸무게 평균, 하루에 운동한 분 ----- */
  const series = [
    { name: "혈당", unit: "mg/dL", tone: "pen", values: D.groups.map((b) => mean(between(g, b.from, b.to).map((r) => r.value))), text: (v: number) => String(Math.round(v)) },
    { name: "몸무게", unit: "kg", tone: "violet", values: D.groups.map((b) => mean(between(w, b.from, b.to).map((r) => r.value))), text: (v: number) => v.toFixed(1) },
    { name: "운동", unit: "하루 평균", tone: "up", text: (v: number) => `${Math.round(v)}분`,
      values: D.groups.map((b) => (!by || b.from > end ? null : (cellsIn(b.from, b.to < end ? b.to : end) * MIN) / daysFromTo(b.from, b.to < end ? b.to : end))) },
  ];

  /* ----- 한마디: 앞 기간과 견준 것을 있는 그대로 적습니다 ----- */
  const tips: string[] = [];
  if (gs.avg != null) tips.push(gDelta == null ? `혈당 평균은 ${Math.round(gs.avg)} mg/dL이에요.`
    : gDelta === 0 ? `혈당 평균이 ${D.prev.name} 그대로예요 (${Math.round(gs.avg)} mg/dL).`
    : `혈당 평균이 ${D.prev.name}보다 ${Math.abs(gDelta)} mg/dL ${gDelta < 0 ? "낮아졌어요" : "높아졌어요"}.`);
  if (inRange != null) tips.push(`혈당 기록 ${gs.n}번 가운데 ${Math.round(inRange * 100)}%가 내 범위(${goals.glucose_low}~${goals.glucose_high}) 안이었어요.`);
  if (ws.avg != null) tips.push(wDelta == null ? `몸무게 평균은 ${ws.avg.toFixed(1)}kg이에요.`
    : wDelta === 0 ? `몸무게 평균이 ${D.prev.name} 그대로예요 (${ws.avg.toFixed(1)}kg).`
    : `몸무게 평균이 ${D.prev.name}보다 ${Math.abs(wDelta).toFixed(1)}kg ${wDelta < 0 ? "줄었어요" : "늘었어요"}.`);
  if (by && mNow > 0) tips.push(pct == null ? `운동 시간은 모두 ${fmt(mNow)}이에요.`
    : pct === 0 ? `운동 시간이 ${versus} 그대로예요 (${fmt(mNow)}).`
    : `운동 시간이 ${versus}보다 ${Math.abs(pct)}% ${pct > 0 ? "늘었어요" : "줄었어요"} (${fmt(mNow)}).`);
  else if (by && mPrev > 0) tips.push(`${running ? "운동 기록은 아직 없어요" : "운동 기록은 없어요"}. ${versus}에는 ${fmt(mPrev)}이었어요.`);
  const noted = new Set([...g, ...w].map((r) => r.date)).size; // 혈당이나 몸무게를 적은 날의 수

  /* ----- 내려받기: 이 기간의 기록을 엑셀에서 열 수 있는 파일(CSV)로 ----- */
  const exportable = g.length + w.length + mNow > 0;
  function download() {
    const moved = by ? [...by].filter(([d]) => d >= D.from && d <= D.to).map(([date, cells]) => ({ date, minutes: cells * MIN })) : [];
    const url = URL.createObjectURL(new Blob([healthCsv(g, w, moved)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `sheepshank-건강-${D.kind === "month" ? `${D.y}-${String(D.m + 1).padStart(2, "0")}` : D.kind === "quarter" ? `${D.y}-${D.m / 3 + 1}분기` : D.y}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // 그래프 아래의 세 칸: 이름, 값, 덧붙임(날짜 같은 것)
  const trio = (items: [string, React.ReactNode, string?][]) => (
    <dl className="he-trio">{items.map(([k, v, sub]) => <div key={k}><dt>{k}</dt><dd>{v}</dd>{sub && <small>{sub}</small>}</div>)}</dl>
  );
  const none = <span className="none">–</span>;

  return (
    <section className="he">
      {head}

      <div className="he-body" inert={D !== P}>
        <div className="he-stats">
          <section className="blk he-stat">
            <span className="lbl"><Icon name="drop" />혈당 평균</span>
            <p className="he-num">
              {gs.avg != null ? Math.round(gs.avg) : "–"}<small>mg/dL</small>
              {gDelta != null && gDelta !== 0 && <span className="hgain mute" aria-label={`${D.prev.name}보다 ${Math.abs(gDelta)} ${gDelta > 0 ? "높음" : "낮음"}`}>{gDelta > 0 ? "▲" : "▼"} {signed(gDelta)}</span>}
            </p>
            <span className="he-side"><span>최고 <b>{gs.max ? gs.max.value : "–"}</b></span><span>최저 <b>{gs.min ? gs.min.value : "–"}</b></span></span>
          </section>
          <section className="blk he-stat">
            <span className="lbl"><Icon name="scale" />몸무게 평균</span>
            <p className="he-num">
              {ws.avg != null ? ws.avg.toFixed(1) : "–"}<small>kg</small>
              {wDelta != null && wDelta !== 0 && <span className="hgain mute" aria-label={`${D.prev.name}보다 ${Math.abs(wDelta).toFixed(1)}kg ${wDelta > 0 ? "늘었음" : "줄었음"}`}>{wDelta > 0 ? "▲" : "▼"} {signed(wDelta, 1)}</span>}
            </p>
            <span className="he-side"><span>최고 <b>{ws.max ? ws.max.value.toFixed(1) : "–"}</b></span><span>최저 <b>{ws.min ? ws.min.value.toFixed(1) : "–"}</b></span></span>
          </section>
          <section className="blk he-stat">
            <span className="lbl"><Icon name="move" />운동 시간 <small>{MOVE_AREA}</small></span>
            <p className="he-num">
              {by ? fmt(mNow) : "–"}
              {by && mDelta !== 0 && (
                <span className={`hgain${mDelta < 0 ? " mute" : ""}`} title={`견준 것: ${versus} ${fmt(mPrev)}`}
                  aria-label={`${versus}보다 ${fmt(Math.abs(mDelta))} ${mDelta > 0 ? "더" : "덜"}`}>{mDelta > 0 ? "▲ +" : "▼ −"}{fmt(Math.abs(mDelta))}</span>
              )}
            </p>
            <span className="he-side"><span>하루 최대 <b>{best.cells ? fmt(best.cells) : "–"}</b></span></span>
          </section>
          <section className="blk he-stat">
            <span className="lbl"><Icon name="flag" />혈당 범위 안 <small>{goals.glucose_low}~{goals.glucose_high}</small></span>
            <p className="he-num">{inRange != null ? Math.round(inRange * 100) : "–"}<small>%</small></p>
            <span className="he-side"><span>기록 <b>{gs.n}</b>번</span></span>
          </section>
        </div>

        <div className="he-g3">
          <section className="blk">
            <h2><Icon name="drop" />혈당 통계</h2>
            <TrendGraph days={bucketed(g, D.buckets)} unit="mg/dL" band={[goals.glucose_low, goals.glucose_high]} name={`${D.name} 혈당`} />
            {trio([
              ["최고값", gs.max ? <>{gs.max.value}<small>mg/dL</small></> : none, gs.max ? monthDay(gs.max.date) : undefined],
              ["최저값", gs.min ? <>{gs.min.value}<small>mg/dL</small></> : none, gs.min ? monthDay(gs.min.date) : undefined],
              ["변동폭", gs.max && gs.min ? <>{gs.max.value - gs.min.value}<small>mg/dL</small></> : none],
            ])}
          </section>
          <section className="blk">
            <h2><Icon name="scale" />몸무게 통계</h2>
            <TrendGraph days={bucketed(w, D.buckets, true)} unit="kg" digits={1} goal={goals.weight_goal} violet many="가운데 마지막" name={`${D.name} 몸무게`} />
            {trio([
              ["최고값", ws.max ? <>{ws.max.value.toFixed(1)}<small>kg</small></> : none, ws.max ? monthDay(ws.max.date) : undefined],
              ["최저값", ws.min ? <>{ws.min.value.toFixed(1)}<small>kg</small></> : none, ws.min ? monthDay(ws.min.date) : undefined],
              ["처음과 끝", wChange != null ? <>{wChange === 0 ? "0.0" : signed(wChange, 1)}<small>kg</small></> : none],
            ])}
          </section>
          <section className="blk">
            <h2><Icon name="move" />운동 시간 통계</h2>
            {by ? <BarGraph bars={D.buckets.map((b) => ({ key: b.key, label: b.label, minutes: cellsIn(b.from, b.to) * MIN }))} name={`${D.name} 운동 시간`} />
              : <div className="bgraph" style={{ minHeight: 200 }}><p className="msg">불러오는 중…</p></div>}
            {trio([
              ["총 운동 시간", by && mNow ? fmt(mNow) : none],
              ["주 평균", by && mNow && perWeek != null ? fmt(perWeek) : none, by && mNow && perWeek == null ? "7일 지나면 보여요" : undefined],
              ["하루 최대", best.cells ? fmt(best.cells) : none, best.cells ? monthDay(best.date) : undefined],
            ])}
          </section>
        </div>

        <div className="he-g3">
          <section className="blk he-insight">
            <h2><Icon name="bulb" />{KIND_NAME[D.kind]} 인사이트</h2>
            {tips.length ? <ul>{tips.map((s) => <li key={s}><Icon name="done" />{s}</li>)}</ul> : <p className="msg">이 기간에는 적은 기록이 없어요.</p>}
            {noted > 0 && <p className="he-noted">혈당이나 몸무게를 적은 날은 {noted}일이에요.</p>}
            <SheepArt />
          </section>
          <section className="blk">
            <h2><Icon name="bars" />{D.part} 변화 요약</h2>
            <GroupBars groups={D.groups.map((b) => b.label)} series={series} />
          </section>
          <section className="blk he-data">
            <h2><Icon name="note" />데이터 관리</h2>
            <p>{D.name}의 혈당·몸무게·운동 기록을 엑셀에서 열 수 있는 파일(CSV)로 내려받아요.</p>
            <button type="button" className="btn primary" disabled={!exportable} onClick={download}>엑셀로 내려받기</button>
          </section>
        </div>
      </div>
    </section>
  );
}
