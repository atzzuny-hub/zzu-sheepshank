// 고친 것을 잠깐 모았다가 한 번에 저장합니다 (글자를 칠 때마다 보내지 않게). 화면을 옮겨도 타이머는 살아 있습니다.
// 보내지 못한 것은 버리지 않고 조금 뒤에(또는 연결이 돌아오면) 다시 보냅니다. 그 사이에 같은 것을 또 고치면 새 것이 앞의 것을 대신합니다.
// jobs 에는 아직 저장되지 않은 것만 남습니다. timer 는 보낼 때를 기다리는 중이라는 뜻이고, tries 는 실패한 횟수입니다
type Job = { fn: () => Promise<unknown>; timer: ReturnType<typeof setTimeout> | null; tries: number; sending: boolean };
const jobs = new Map<string, Job>();
const flying = new Set<Promise<void>>(); // 지금 보내는 중인 것들
const WAIT = 600; // 마지막으로 고친 뒤 이만큼 기다렸다가 보냅니다 (ms)
const MAX_TRIES = 30; // 이만큼 다시 보내도 안 되면 그만둡니다 (15분쯤)

// 서버가 받지 않겠다고 답한 저장(없는 것을 가리키거나, 꼴이 맞지 않거나, 권한이 없을 때)은 다시 보내도 같은 답이 옵니다.
// 데이터베이스의 오류 번호가 22(값이 틀림), 23(약속을 어김), 42(권한·이름)로 시작하면 그런 것입니다
const refused = (e: unknown) => /^(22|23|42)/.test(String((e as { code?: unknown } | null)?.code ?? ""));
let stuck = ""; // 거절당해서 그만둔 저장이 있을 때의 알림. 다음에 무언가를 고칠 때까지 남겨 둡니다

let say: (s: string) => void = () => {};
// 저장 상태("저장 중…", "저장됨", 실패)를 화면에 알릴 함수를 정합니다. Shell 이 넣어 줍니다
export const onStatus = (fn: ((s: string) => void) | null) => { say = fn ?? (() => {}); };

function report() {
  if (stuck) say(stuck);
  else if (!jobs.size) say("저장됨");
  else if ([...jobs.values()].some((j) => j.tries > 0)) say("저장하지 못했어요. 연결되면 다시 보낼게요.");
  else say("저장 중…");
}
// 하나를 보냅니다. 실패해도 던지지 않고, 다시 보낼 때를 잡아 둡니다
async function send(key: string, job: Job) {
  if (jobs.get(key) !== job || job.sending) return; // 그 사이에 같은 것을 또 고쳤으면 새 것이 보냅니다
  if (job.timer) { clearTimeout(job.timer); job.timer = null; }
  job.sending = true;
  try {
    await job.fn();
    if (jobs.get(key) === job) jobs.delete(key);
  } catch (e) {
    job.sending = false;
    if (jobs.get(key) !== job) return;
    console.warn("[저장 실패]", key, e); // 무엇이 왜 저장되지 않았는지 개발자 도구에서 볼 수 있게 남깁니다
    // 거절당한 것은 다시 보내지 않습니다. 연결이 끊겼을 때처럼 답을 받지 못한 것만 다시 보냅니다
    if (refused(e)) { jobs.delete(key); stuck = "저장하지 못했어요. 새로고침한 뒤 다시 해 보세요."; report(); return; }
    if (++job.tries >= MAX_TRIES) { jobs.delete(key); say("저장하지 못했어요. 잠시 뒤 다시 고쳐 보세요."); return; }
    job.timer = setTimeout(() => start(key, job), Math.min(30_000, 1000 * 2 ** job.tries)); // 2초, 4초, 8초, 16초, 그 뒤로는 30초마다
  }
  report();
}
function start(key: string, job: Job) {
  const p = send(key, job);
  flying.add(p);
  p.then(() => flying.delete(p));
}

// key 가 같은 저장은 마지막 것만 보냅니다 (예: 같은 날의 한 줄을 여러 번 고치면 마지막 글만)
export function queue(key: string, fn: () => Promise<unknown>) {
  const old = jobs.get(key);
  if (old?.timer) clearTimeout(old.timer);
  const job: Job = { fn, timer: null, tries: 0, sending: false };
  job.timer = setTimeout(() => start(key, job), WAIT);
  jobs.set(key, job);
  stuck = "";
  say("저장 중…");
}
// 기다리는 것을 지금 바로 보냅니다. failedOnly 면 한 번 실패해서 다시 보낼 때를 기다리는 것만
export const sendNow = (failedOnly = false) =>
  [...jobs].forEach(([key, job]) => { if (job.timer && (!failedOnly || job.tries > 0)) start(key, job); });
// 아직 저장되지 않은 것이 있는지
export const unsaved = () => jobs.size > 0;
// 기다리던 저장을 지금 보내고, 보내는 중인 것이 끝나기를 기다립니다 (길어도 3초).
// 기록을 불러오기 전에 부릅니다. 방금 고친 것이 아직 가는 중인데 옛 기록을 불러와 화면을 덮어쓰는 일이 없게 합니다
export async function settle() {
  sendNow();
  if (flying.size) await Promise.race([Promise.all([...flying]), new Promise((r) => setTimeout(r, 3000))]);
}
