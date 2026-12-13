import "server-only";
import { query } from "./database";
import type {
  Person,
  Section,
  Lesson,
  Profile,
  Question,
  Settings,
  GameResult,
  AnswerResult,
} from "@/types";
type SessionRow = {
  id: string;
  user_id: string;
  mode: string;
  lesson_id: string | null;
  settings: Settings & { lesson_scope?: string; question_version?: string };
  questions: Question[];
  public_questions: unknown[];
  index: number;
  answers: Record<string, unknown>;
  complete: boolean;
  result: GameResult;
  expires_at: string;
};
type Tables = {
  people: Person;
  sections: Section;
  lessons: Lesson;
  profiles: Profile & { created_at: string };
  admin_members: { user_id: string };
  game_sessions: SessionRow;
  app_settings: { id: number; value: Settings };
  xp_ledger: {
    id: number;
    user_id: string;
    event_key: string;
    amount: number;
    created_at: string;
  };
  audit_log: {
    id: number;
    actor: string;
    action: string;
    entity: string;
    payload: unknown;
    created_at: string;
  };
};
type Result<T> = { data: T; error: Error | null; count?: number };
const identifier = (name: string) => {
  if (!/^[a-z_]+$/.test(name)) throw new Error("Invalid SQL identifier");
  return `"${name}"`;
};
const jsonColumns = new Set([
  "questions",
  "public_questions",
  "settings",
  "answers",
  "progress",
  "value",
  "payload",
  "result",
]);
class TableQuery<T extends object> implements PromiseLike<Result<T[]>> {
  private filters: { name: string; value: unknown; in: boolean }[] = [];
  private sort?: { name: string; asc: boolean };
  private take?: number;
  private op = "select";
  private values: object[] = [];
  private changes: object = {};
  private head = false;
  constructor(private table: string) {}
  select(_columns = "*", options?: { count?: string; head?: boolean }) {
    void _columns;
    this.head = Boolean(options?.head);
    return this;
  }
  eq(name: string, value: unknown) {
    this.filters.push({ name, value, in: false });
    return this;
  }
  in(name: string, value: unknown[]) {
    this.filters.push({ name, value, in: true });
    return this;
  }
  order(name: string, options?: { ascending: boolean }) {
    this.sort = { name, asc: options?.ascending !== false };
    return this;
  }
  limit(value: number) {
    this.take = Math.max(0, Math.min(10000, value));
    return this;
  }
  insert(values: object | object[]) {
    this.op = "insert";
    this.values = Array.isArray(values) ? values : [values];
    return this;
  }
  upsert(value: object) {
    this.op = "upsert";
    this.values = [value];
    return this;
  }
  update(value: object) {
    this.op = "update";
    this.changes = value;
    return this;
  }
  private async run(): Promise<Result<T[]>> {
    try {
      const args: unknown[] = [];
      const arg = (value: unknown, name = "") => {
        args.push(jsonColumns.has(name) ? JSON.stringify(value) : value);
        return `$${args.length}`;
      };
      let sql = "";
      if (this.op === "insert" || this.op === "upsert") {
        if (!this.values.length) return { data: [], error: null };
        const columns = Object.keys(this.values[0]);
        const groups = this.values
          .map(
            (row) =>
              `(${columns.map((c) => arg((row as Record<string, unknown>)[c], c)).join(",")})`,
          )
          .join(",");
        sql = `insert into ${identifier(this.table)}(${columns.map(identifier).join(",")}) values ${groups}`;
        if (this.op === "upsert" && columns.includes("id"))
          sql += ` on conflict(id) do update set ${columns
            .filter((c) => c !== "id")
            .map((c) => `${identifier(c)}=excluded.${identifier(c)}`)
            .join(",")}`;
        sql += " returning *";
      } else {
        sql =
          this.op === "update"
            ? `update ${identifier(this.table)} set ${Object.entries(
                this.changes,
              )
                .map(([k, v]) => `${identifier(k)}=${arg(v, k)}`)
                .join(",")}`
            : `select ${this.head ? "count(*)::integer as count" : "*"} from ${identifier(this.table)}`;
        if (this.filters.length)
          sql +=
            " where " +
            this.filters
              .map((f) =>
                f.in
                  ? `${identifier(f.name)}=any(${arg(f.value)})`
                  : `${identifier(f.name)}=${arg(f.value)}`,
              )
              .join(" and ");
        if (this.op === "update") {
          if (!this.filters.length) throw new Error("Unfiltered update denied");
          sql += " returning *";
        } else {
          if (this.sort && !this.head)
            sql += ` order by ${identifier(this.sort.name)} ${this.sort.asc ? "asc" : "desc"}`;
          if (this.take !== undefined) sql += ` limit ${this.take}`;
        }
      }
      const { rows } = await query<T>(sql, args.length ? args : undefined);
      return {
        data: rows,
        error: null,
        ...(this.head
          ? { count: Number((rows[0] as { count?: number })?.count || 0) }
          : {}),
      };
    } catch (error) {
      return { data: [], error: error as Error };
    }
  }
  async single(): Promise<Result<T>> {
    const result = await this.run();
    return {
      data: result.data[0],
      error:
        result.error ||
        (result.data.length !== 1 ? new Error("Expected one row") : null),
    };
  }
  async maybeSingle(): Promise<Result<T | null>> {
    const result = await this.run();
    return { data: result.data[0] || null, error: result.error };
  }
  then<TResult1 = Result<T[]>, TResult2 = never>(
    onfulfilled?:
      ((value: Result<T[]>) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ) {
    return this.run().then(onfulfilled, onrejected);
  }
}
type RpcResult = {
  consume_rate_limit: boolean;
  submit_game_answer: AnswerResult;
};
export function databaseClient() {
  return {
    from: <K extends keyof Tables>(table: K) =>
      new TableQuery<Tables[K]>(table),
    rpc: async <K extends keyof RpcResult>(
      name: K,
      args: Record<string, unknown>,
    ): Promise<Result<RpcResult[K]>> => {
      try {
        const entries = Object.entries(args);
        const sql = `select ${identifier(name)}(${entries.map(([key], i) => `${identifier(key)}=>$${i + 1}`).join(",")}) result`;
        const { rows } = await query<{ result: RpcResult[K] }>(
          sql,
          entries.map(([, v]) => v),
        );
        return { data: rows[0].result, error: null };
      } catch (error) {
        return {
          data: undefined as unknown as RpcResult[K],
          error: error as Error,
        };
      }
    },
  };
}
