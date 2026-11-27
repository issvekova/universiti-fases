import "server-only";
import { randomBytes, createHash } from "node:crypto";
import { cookies } from "next/headers";
import { query } from "@/lib/db/database";
import type { Profile } from "@/types";
export const sessionCookie = "faces_session";
const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
export async function currentAccount() {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const { rows } = await query<Profile & { login: string; admin: boolean }>(
    `select p.*,a.login,exists(select 1 from admin_members m where m.user_id=p.id) admin from auth_sessions s join accounts a on a.id=s.user_id join profiles p on p.id=a.id where s.token_hash=$1 and s.expires_at>now() and not p.blocked`,
    [digest(token)],
  );
  return rows[0] || null;
}
export async function createSession(userId: string) {
  const token = randomBytes(32).toString("hex");
  await query("delete from auth_sessions where expires_at<now()");
  await query(
    "insert into auth_sessions(token_hash,user_id,expires_at) values($1,$2,now()+interval '30 days')",
    [digest(token), userId],
  );
  (await cookies()).set(sessionCookie, token, {
    httpOnly: true,
    sameSite: "lax",
    secure:
      (process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL)?.startsWith(
        "https://",
      ) || false,
    path: "/",
    maxAge: 30 * 24 * 3600,
  });
}
export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(sessionCookie)?.value;
  if (token)
    await query("delete from auth_sessions where token_hash=$1", [
      digest(token),
    ]);
  jar.delete(sessionCookie);
}
export async function authLimit(key: string, max: number, seconds: number) {
  const { rows } = await query<{ attempts: number }>(
    `insert into auth_limits(key) values($1) on conflict(key) do update set attempts=case when auth_limits.window_start < now()-make_interval(secs=>$2) then 1 else auth_limits.attempts+1 end,window_start=case when auth_limits.window_start < now()-make_interval(secs=>$2) then now() else auth_limits.window_start end returning attempts`,
    [key, seconds],
  );
  return rows[0].attempts <= max;
}
