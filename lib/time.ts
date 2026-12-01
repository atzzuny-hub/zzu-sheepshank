// 시간 화면과 메인이 같이 쓰는 것들: 하루를 칸으로 나누는 방법, 영역의 색, 하루치 기록을 묶는 계산
import type { TimeTask } from "./data";
import { p2, type Area } from "./util";

export const START = 4; // 하루가 시작하는 시각 (새벽 4시부터 다음 날 새벽 3시까지)
export const PER = 12; // 한 시간을 5분씩 열두 칸으로
export const MIN = 60 / PER; // 한 칸의 길이 (분)
export const ALL = 24 * PER; // 하루의 칸 수
export const NEXT = (24 - START) * PER; // 이 칸부터는 다음 날 새벽입니다
// 초록은 건강관리의 색입니다. 예전에 쓰던 초록(#5FCB8E)과 눈으로는 거의 같지만 일부러 다른 값입니다.
// 예전 값으로 저장된 것은 운동이 건강관리 안에 있던 때의 기록이라 하얀색(운동)으로 바꿔 읽으므로(아래 OLD_COLORS), 새 초록은 그 값과 달라야 합니다
export const WHITE = "#FFFFFF", GREEN = "#62CC90", YELLOW = "#FFC533", BLUE = "#8FB8F0", RED = "#FF8F8F", GRAY = "#B9C0C8";
export const COLORS = [WHITE, GREEN, YELLOW, BLUE, RED, GRAY];
// 계획 탭의 영역 이름마다 정해 둔 색. 영역 이름을 바꾸거나 영역을 새로 만들면 여기도 같이 고쳐 주세요 (없는 이름은 회색 '기타'가 됩니다).
// 한 색에 이름을 여럿 적으면 앞의 것이 그 색의 이름입니다
export const AREA_COLORS: Record<string, string> = {
  "운동": WHITE,
  "건강관리": GREEN,
  "꾸준한성장": YELLOW,
  "경제적성장": BLUE,
  "자기계발": RED,
};
export const areaColor = (name: string) => AREA_COLORS[name.replace(/\s/g, "")] ?? GRAY;
// 예전에 쓰던 색: 운동이 건강관리 안에 있던 때에는 건강관리가 초록색(#5FCB8E)이었고, 그 색으로 적은 시간을 운동 시간으로 셌습니다.
// 그 색으로 저장된 할 일은 불러올 때 하얀색(운동)으로 바꿔 읽습니다. 그래야 예전 기록이 건강 화면의 운동 시간으로 계속 세어집니다
const OLD_COLORS: Record<string, string> = { "#5FCB8E": WHITE };
export const unpackTasks = (raw: unknown): TimeTask[] =>
  (Array.isArray(raw) ? (raw as TimeTask[]) : []).map((t) => ({ ...t, color: OLD_COLORS[String(t.color).toUpperCase()] ?? t.color }));
// 색의 이름은 그 색을 쓰는 영역의 이름입니다. 회색과 주인 없는 색은 기타.
// 한 색을 쓰는 이름이 여럿이면, 계획에 지금 있는 영역 가운데 AREA_COLORS 에 먼저 적힌 것을 고릅니다
export const colorName = (color: string, areas: Area[]) => {
  if (color === GRAY) return "기타";
  const names = Object.keys(AREA_COLORS).filter((k) => AREA_COLORS[k] === color);
  for (const n of names) { const a = areas.find((x) => x.name.replace(/\s/g, "") === n); if (a) return a.name; }
  return names[0] ?? "기타";
};
// 집중 시간으로 세는 영역. 이 영역의 색으로 적은 시간을 집중 시간으로 봅니다
export const FOCUS_AREA = "자기계발", FOCUS = areaColor(FOCUS_AREA);

export const fmt = (cells: number) => {
  const h = Math.floor(cells / PER), m = (cells % PER) * MIN;
  return h ? `${h}시간${m ? ` ${m}분` : ""}` : `${m}분`;
};
export const hourOf = (i: number) => (START + Math.floor(i / PER)) % 24;
export const clock = (i: number) => `${p2(hourOf(i))}:${p2((i % PER) * MIN)}`; // 칸 번호를 07:30 같은 시각으로

// 칸을 저장하는 꼴. 칸마다 그 칸이 시작하는 시각으로 적습니다: { "07:05": 할 일 id, "07:10": 할 일 id }
// 화면 안에서는 { 칸 번호: 할 일 id } 로 다루고, 저장하고 불러올 때에만 아래 두 함수로 바꿉니다
export const packSlots = (slots: Record<string, string>) =>
  Object.fromEntries(Object.entries(slots).map(([i, id]) => [clock(+i), id]));
// 예전에는 한 칸이 10분이었고 { "19": 할 일 id } 처럼 10분 칸의 번호로 적었습니다.
// 그렇게 저장된 날도 그대로 읽습니다: 10분 칸 하나가 5분 칸 둘이 됩니다
export function unpackSlots(raw: unknown) {
  const out: Record<string, string> = {}, old: [number, string][] = [];
  if (!raw || typeof raw !== "object") return out;
  for (const [k, id] of Object.entries(raw)) {
    if (typeof id !== "string") continue;
    const hm = /^(\d\d):(\d\d)$/.exec(k);
    if (hm) { const i = ((+hm[1] - START + 24) % 24) * PER + Math.floor(+hm[2] / MIN); if (i < ALL) out[i] = id; }
    else if (/^\d+$/.test(k)) old.push([+k, id]);
  }
  // 예전 꼴의 칸은 나중에 얹습니다. 새 꼴로 저장된 날에 예전 화면(새로고침하지 않고 열어 둔 창)이 덧붙인 것일 수 있어서입니다
  for (const [k, id] of old) if (2 * k + 1 < ALL) { out[2 * k] = id; out[2 * k + 1] = id; }
  return out;
}

// 운동 시간으로 세는 영역. 건강 화면이 이 영역의 색으로 적은 시간을 운동 시간으로 봅니다
export const MOVE_AREA = "운동", MOVE = areaColor(MOVE_AREA);

// 하루치 기록에서 어느 색으로 적은 칸의 수
export function cellsOf(tasks: TimeTask[], slots: Record<string, string>, color: string) {
  const ids = new Set(tasks.filter((t) => t.color === color).map((t) => t.id));
  return Object.values(slots).filter((id) => ids.has(id)).length;
}
// 하루치 기록에서 집중 시간으로 세는 칸의 수 (집중 영역의 색으로 적은 칸)
export const focusCells = (tasks: TimeTask[], slots: Record<string, string>) => cellsOf(tasks, slots, FOCUS);

export type Block = { id: string; from: number; len: number }; // 같은 일로 이어진 칸 한 덩어리
// 하루치 기록을 그리기 좋게 정리합니다: 칸마다 어느 일인지(at), 일마다 쓴 칸 수(totals), 모두 쓴 칸 수(used),
// 같은 일로 이어진 덩어리(blocks). 지워진 일을 가리키는 칸은 빈칸으로 봅니다
export function dayLayout(tasks: TimeTask[], slots: Record<string, string>) {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const at = (i: number) => (byId.has(slots[i]) ? slots[i] : "");
  const totals = new Map<string, number>(), blocks: Block[] = [];
  let used = 0;
  for (let i = 0; i < ALL; ) {
    const id = at(i); let e = i + 1;
    if (id) {
      while (e < ALL && at(e) === id) e++;
      blocks.push({ id, from: i, len: e - i });
      totals.set(id, (totals.get(id) ?? 0) + e - i); used += e - i;
    }
    i = e;
  }
  return { byId, at, totals, used, blocks };
}

/* ----- 그날의 할 일을 계획의 지킬 일과 맞추기 ----- */
// 계획에서 온 할 일은 ref 로 그 지킬 일을 가리키고, ✓ 는 그날의 체크(노트와 메인에서 긋는 X)와 같이 움직입니다
export type Habit = { id: string; text: string; color: string }; // 계획의 지킬 일 하나와, 그 일이 속한 영역의 색
// 이어져 있는 일의 ✓ 를 그날의 체크에 맞춥니다: 체크돼 있으면 ✓, 체크가 풀렸으면 ✓ 를 지움
export const synced = (t: TimeTask, done: Set<string>): TimeTask =>
  !t.ref ? t : done.has(t.ref) ? { ...t, state: 1 } : t.state === 1 ? { ...t, state: 0 } : t;
// 계획이 바뀐 것을 할 일에 반영합니다.
// - 가리키던 지킬 일이 계획에서 지워졌으면: 같은 이름의 지킬 일이 있으면 그 일에 다시 잇고(지웠다가 새로 만든 경우),
//   없으면 계획과 이어지지 않은 일로 남깁니다. 다시 이은 일에 그날 한 기록(✓ 나 적은 시간)이 남아 있으면 체크도 되살립니다
// - add (오늘의 할 일을 열 때): 아직 할 일에 없는 지킬 일을 넣고, 지워진 일 가운데 기록이 없는 것은 뺍니다. 이름만 같은 일도 지킬 일에 잇습니다.
//   그날 할 일에서 직접 뺀 지킬 일(off)은 다시 넣지 않습니다. 계획에서 온 일의 색은 그 영역의 색을 따라가고, 색을 직접 골라 둔 일(own)만 그대로 둡니다
// - align ('계획의 지킬 일 불러오기'를 눌렀을 때): 이어진 일의 이름과 색을 모두 계획대로 맞추고(직접 고른 색도), 직접 뺐던 지킬 일도 다시 넣습니다
// done 은 그날 체크된 지킬 일들, busy 는 그날 시간을 적은 할 일인지.
// 돌려주는 것: 맞춘 할 일들, 체크를 되살릴 지킬 일들(restore), 저장해야 할 만큼 달라졌는지(changed)
export function reconcile(tasks: TimeTask[], habits: Habit[], o: { done: Set<string>; busy: (taskId: string) => boolean; add: boolean; align: boolean }) {
  const byId = new Map(habits.map((k) => [k.id, k])), byText = new Map<string, Habit>();
  habits.forEach((k) => { const name = k.text.trim(); if (name && !byText.has(name)) byText.set(name, k); });
  const taken = new Set(tasks.map((t) => t.ref ?? "").filter((r) => byId.has(r))); // 이미 할 일이 가리키고 있는 지킬 일
  const out: TimeTask[] = [], restore: string[] = [];
  let changed = false;
  for (const t of tasks) {
    const mine = t.ref ? byId.get(t.ref) : undefined; // 지금 가리키는 지킬 일 (지워졌으면 없음)
    if (t.off) { // 그날 할 일에서 뺀 지킬 일의 자리 표시
      if (!mine) changed = true; // 그 지킬 일이 계획에서도 지워졌으면 자리 표시는 버립니다
      else if (o.align) { changed = true; out.push({ id: t.id, text: mine.text.trim() || t.text, color: mine.color, state: o.done.has(mine.id) ? 1 : 0, ref: mine.id }); }
      else out.push(t);
      continue;
    }
    let k = mine;
    if (!k && (t.ref || o.add)) { const same = byText.get(t.text.trim()); if (same && !taken.has(same.id)) { k = same; taken.add(same.id); } }
    if (!k) {
      if (!t.ref) { out.push(t); continue; } // 계획과 상관없이 적어 둔 일
      changed = true; // 가리키던 일이 계획에서 지워졌고, 같은 이름의 일도 없음
      if (o.add && t.state !== 1 && !o.busy(t.id)) continue; // 한 기록이 없으면 할 일에서도 뺍니다
      out.push({ id: t.id, text: t.text, color: t.color, state: t.state });
      continue;
    }
    let n = t;
    if (!mine) {
      changed = true;
      const did = t.state === 1 || (t.state === 0 && o.busy(t.id)); // 그날 한 기록이 남아 있는지 (시간을 적었으면 한 것으로 봅니다)
      n = { id: t.id, text: t.text, color: k.color, state: o.done.has(k.id) || did ? 1 : t.state, ref: k.id }; // 새로 이은 일은 그 영역의 색으로
      if (did && !o.done.has(k.id)) restore.push(k.id);
    } else n = synced(t, o.done);
    const name = k.text.trim();
    if ((o.align || (o.add && !n.own)) && n.color !== k.color) { n = { ...n, color: k.color }; changed = true; } // 색은 영역의 색을 따라갑니다
    if (o.align && n.own) { n = { id: n.id, text: n.text, color: n.color, state: n.state, ref: n.ref }; changed = true; } // 직접 고른 색이라는 표시를 지웁니다
    if (o.align && name && n.text !== name) { n = { ...n, text: name }; changed = true; }
    out.push(n);
  }
  if (o.add) for (const k of habits) {
    const name = k.text.trim();
    if (!name || taken.has(k.id)) continue;
    out.push({ id: Math.random().toString(36).slice(2, 10), text: name, color: k.color, state: o.done.has(k.id) ? 1 : 0, ref: k.id });
  }
  return { tasks: out, restore, changed };
}
