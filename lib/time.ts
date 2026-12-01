// 시간 화면과 메인이 같이 쓰는 것들: 하루를 칸으로 나누는 방법, 영역의 색, 하루치 기록을 묶는 계산
import type { TimeTask } from "./data";
import { p2, type Area } from "./util";

export const START = 4; // 하루가 시작하는 시각 (새벽 4시부터 다음 날 새벽 3시까지)
export const PER = 12; // 한 시간을 5분씩 열두 칸으로
export const MIN = 60 / PER; // 한 칸의 길이 (분)
export const ALL = 24 * PER; // 하루의 칸 수
export const NEXT = (24 - START) * PER; // 이 칸부터는 다음 날 새벽입니다
export const GREEN = "#5FCB8E", YELLOW = "#FFC533", BLUE = "#8FB8F0", RED = "#FF8F8F", GRAY = "#B9C0C8";
export const COLORS = [GREEN, YELLOW, BLUE, RED, GRAY];
// 계획 탭의 영역 이름마다 정해 둔 색. 영역 이름을 바꾸면 여기도 같이 바꿔 주세요.
export const AREA_COLORS: Record<string, string> = {
  "건강관리": GREEN,
  "꾸준한성장": YELLOW,
  "경제적성장": BLUE,
  "자기계발": RED,
};
export const areaColor = (name: string) => AREA_COLORS[name.replace(/\s/g, "")] ?? GRAY;
// 색의 이름은 그 색을 쓰는 영역의 이름입니다. 회색과 주인 없는 색은 기타
export const colorName = (color: string, areas: Area[]) => (color === GRAY ? "기타"
  : areas.find((a) => areaColor(a.name) === color)?.name || Object.keys(AREA_COLORS).find((k) => AREA_COLORS[k] === color) || "기타");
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
export const MOVE_AREA = "건강관리", MOVE = areaColor(MOVE_AREA);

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
