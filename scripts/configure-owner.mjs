import { randomBytes, scrypt } from "node:crypto";
import { readFileSync, writeFileSync, existsSync, renameSync, unlinkSync, statSync, chownSync } from "node:fs";
process.stdout.write("Owner password (hidden), then Enter: ");
if (process.stdin.isTTY) process.stdin.setRawMode(true);
process.stdin.setEncoding("utf8");
process.stdin.resume();
let input = "";
process.stdin.on("data", (chunk) => {
  const text = chunk.toString();
  if (text.includes("\u0003")) process.exit(1);
  for (const char of text) {
    if (char === "\b" || char === "\u007f") input = [...input].slice(0, -1).join("");
    else input += char;
    if (char === "\r" || char === "\n") break;
  }
  if (!/[\r\n]/.test(input)) return;
  process.stdin.pause();
  if (process.stdin.isTTY) process.stdin.setRawMode(false);
  const password = input.split(/[\r\n]/)[0];
  if (password.length < 8 || password.length > 128) {
    process.stderr.write("\nPassword must have 8–128 characters.\n");
    process.exit(1);
  }
  const salt = randomBytes(16).toString("hex");
  scrypt(
    password,
    salt,
    32,
    { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 },
    (error, key) => {
      if (error) throw error;
      const hash = `scrypt:${salt}:${key.toString("hex")}`;
      const file = process.argv[2] || process.env.ADMIN_PASSWORD_FILE || ".env.local";
      let env = existsSync(file) ? readFileSync(file, "utf8") : "";
      env = env.replace(/^ADMIN_PASSWORD_HASH=.*\r?\n?/m, "");
      env += `\nADMIN_PASSWORD_HASH=${hash}\n`;
      if (file === ".env.local" && !env.includes("NEXT_PUBLIC_SITE_URL="))
        env += "NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3000\n";
      const temp = `${file}.${randomBytes(8).toString("hex")}.tmp`;
      try {
        writeFileSync(temp, env, { mode: 0o600, flag: "wx" });
        if (existsSync(file) && process.platform !== "win32" && process.getuid?.() === 0) {
          const { uid, gid } = statSync(file);
          chownSync(temp, uid, gid);
        }
        renameSync(temp, file);
      } finally {
        if (existsSync(temp)) unlinkSync(temp);
      }
      process.stdout.write(
        `\nOwner hash saved to ${file}. Password was not saved.\n`,
      );
      process.exit(0);
    },
  );
});
