import "server-only";
import { randomBytes, createHash } from "node:crypto";
import { cookies } from "next/headers";
import { database, query } from "@/lib/db/database";
import { readOwnerHash } from "@/lib/auth/owner";
import type { Profile } from "@/types";
export const sessionCookie = "faces_session";
const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
export async function currentAccount() {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const { rows } = await query<Profile & { login: string; admin: boolean; password_hash: string }>(
    `select p.*,a.login,a.password_hash,exists(select 1 from admin_members m where m.user_id=p.id) admin from auth_sessions s join accounts a on a.id=s.user_id join profiles p on p.id=a.id where s.token_hash=$1 and s.expires_at>now() and not p.blocked`,
    [digest(token)],
  );
  const account = rows[0];
  if (!account) return null;
  const { password_hash, ...profile } = account;
  if (profile.login === "admin" && process.env.ADMIN_PASSWORD_FILE && password_hash !== await readOwnerHash())
    return null;
  return profile;
}
export async function createSession(userId: string, expectedHash?: string) {
  const token = randomBytes(32).toString("hex");
  const created = await (await database()).transaction(async (tx) => {
    const { rows } = await tx.query<{ password_hash: string; login: string }>(
      "select password_hash,login from accounts where id=$1 for update", [userId],
    );
    const account = rows[0];
    if (!account || (expectedHash && account.password_hash !== expectedHash)) return false;
    if (account.login === "admin" && process.env.ADMIN_PASSWORD_FILE && account.password_hash !== await readOwnerHash()) return false;
    const { rows: profiles } = await tx.query<{ blocked: boolean }>(
      "select blocked from profiles where id=$1", [userId],
    );
    if (!profiles[0] || profiles[0].blocked) return false;
    await tx.query("delete from auth_sessions where expires_at<now()");
    await tx.query("insert into auth_sessions(token_hash,user_id,expires_at) values($1,$2,now()+interval '30 days')", [digest(token), userId]);
    return true;
  });
  if (!created) return false;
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
  return true;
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
