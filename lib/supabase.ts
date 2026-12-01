import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

export const configured = url.startsWith("https://") && key.length > 10 && !url.includes("여기에");

let client: SupabaseClient | null = null;
/** 브라우저에서만 부릅니다 (effect 나 이벤트 핸들러 안에서). */
export function sb(): SupabaseClient {
  if (!client) client = createClient(url, key);
  return client;
}

/** Supabase 응답에서 오류가 있으면 던지고, 없으면 data 를 돌려줍니다. */
export async function ok<T>(p: PromiseLike<{ data: T; error: { message: string; code?: string } | null }>): Promise<T> {
  const { data, error } = await p;
  // code 는 데이터베이스가 붙인 오류 번호입니다 (예: 23503 = 가리키는 줄이 없음). 연결이 끊겨서 난 오류에는 없습니다
  if (error) throw Object.assign(new Error(error.message), { code: error.code ?? "" });
  return data;
}
