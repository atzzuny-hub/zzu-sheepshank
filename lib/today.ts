"use client";
import { useEffect, useState } from "react";

type Parts = { y: number; m: number; d: number };
// 지금에서 shift 시간을 뺀 때의 날짜. shift 가 4 면 새벽 4시에 날이 바뀝니다 (m 은 0부터)
const partsNow = (shift: number): Parts => {
  const n = new Date(Date.now() - shift * 3600e3);
  return { y: n.getFullYear(), m: n.getMonth(), d: n.getDate() };
};
const PRESS = ["pointerdown", "keydown"] as const; // 누르거나 글쇠를 치기 시작하는 일들

// 오늘 날짜. 화면을 켜 둔 채 날이 바뀌어도 따라갑니다.
// - 화면에 들어올 때(다른 화면에 다녀왔을 때도)는 바로 지금 날짜로 맞춥니다
// - 화면이 떠 있는 동안에는 1분마다, 그리고 다른 앱이나 창에 다녀왔을 때 날짜를 다시 봅니다.
//   다만 방금까지 화면을 만지고 있었다면(idle 분 안에 누르거나 글자를 쳤다면) 그만큼 미룹니다.
//   쓰던 칸이나 누르려던 칸이 손 밑에서 다음 날 것으로 바뀌면 안 되기 때문입니다
// 날짜가 그대로면 같은 값을 돌려주므로, 이 값을 보고 기록을 다시 불러오는 일은 날이 바뀔 때만 일어납니다.
// - startHour: 하루가 시작하는 시각. 시간 기록처럼 새벽 4시에 날이 바뀌는 화면은 4 를 줍니다
// - idle: 화면을 만지지 않은 지 몇 분이 지나야 날짜를 바꿀지. 오래 글을 쓰는 화면은 길게 줍니다
export function useToday({ startHour = 0, idle = 2 }: { startHour?: number; idle?: number } = {}) {
  const [t, setT] = useState(() => partsNow(startHour));
  useEffect(() => {
    let touched = 0; // 마지막으로 화면을 만진 때
    const check = () => setT((p) => { const n = partsNow(startHour); return n.y === p.y && n.m === p.m && n.d === p.d ? p : n; });
    // (시계가 뒤로 돌아간 때에도 막히지 않게, 만진 때와의 차이는 크기만 봅니다)
    const later = () => { if (document.visibilityState === "visible" && Math.abs(Date.now() - touched) >= idle * 60_000) check(); };
    const touch = () => { touched = Date.now(); };
    // 오랜만에 누르거나 글쇠를 칠 때에도 먼저 날짜를 봅니다. 폰이 자는 동안 위의 확인이 한 번도 돌지 못했더라도,
    // 그 누름이 처리되기 전에 새 날짜로 바뀌어서 어제 날짜로 기록되는 일이 없습니다.
    // (input 에서는 날짜를 보지 않습니다. 글자가 이미 칸에 들어간 뒤라, 그때 화면을 바꾸면 방금 넣은 글자가 지워집니다)
    const press = () => { later(); touch(); };
    check();
    const id = setInterval(later, 60_000);
    PRESS.forEach((e) => document.addEventListener(e, press, true));
    document.addEventListener("input", touch, true);
    document.addEventListener("visibilitychange", later);
    window.addEventListener("focus", later);
    window.addEventListener("pageshow", later);
    return () => {
      clearInterval(id);
      PRESS.forEach((e) => document.removeEventListener(e, press, true));
      document.removeEventListener("input", touch, true);
      document.removeEventListener("visibilitychange", later);
      window.removeEventListener("focus", later);
      window.removeEventListener("pageshow", later);
    };
  }, [startHour, idle]);
  return t;
}
