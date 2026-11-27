import { query } from "@/lib/db/database";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!/^[a-f0-9-]{36}$/.test(id)) return new Response(null, { status: 404 });
  const { rows } = await query<{ content: Uint8Array; content_type: string }>(
    "select content,content_type from uploads where id=$1",
    [id],
  );
  if (!rows[0]) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(rows[0].content), {
    headers: {
      "Content-Type": rows[0].content_type,
      "Cache-Control": "public,max-age=31536000,immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
