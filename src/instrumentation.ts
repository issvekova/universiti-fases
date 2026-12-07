export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.ADMIN_PASSWORD_FILE) {
    const { database } = await import("@/lib/db/database");
    await database();
  }
}
