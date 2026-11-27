import { NextResponse } from "next/server";
import { query } from "@/lib/db/database";
import { currentAccount } from "@/lib/auth/session";
import { failure } from "@/lib/server/http";
export async function GET(request: Request) {
  try {
    const page = Math.max(
      0,
      Math.min(
        10000,
        Number(new URL(request.url).searchParams.get("page")) || 0,
      ),
    );
    const profile = await currentAccount();
    const entries = await query("select * from get_leaderboard($1,20)", [
      page * 20,
    ]);
    const mine = profile
      ? (await query("select * from my_rank($1)", [profile.id])).rows[0]
      : null;
    return NextResponse.json(
      { entries: entries.rows, mine: mine || null },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}
