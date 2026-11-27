import { randomBytes, scrypt } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
process.stdout.write("Owner password (hidden), then Enter: ");
if (process.stdin.isTTY) process.stdin.setRawMode(true);
process.stdin.resume();
let input = "";
process.stdin.on("data", (chunk) => {
  const text = chunk.toString();
  if (text.includes("\u0003")) process.exit(1);
  input += text;
  if (!/[\r\n]/.test(input)) return;
  process.stdin.pause();
  const password = input.split(/[\r\n]/)[0];
  if (password.length < 6) {
    process.stderr.write("\nPassword must have at least 6 characters.\n");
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
      const file = ".env.local";
      let env = existsSync(file) ? readFileSync(file, "utf8") : "";
      env = env.replace(/^ADMIN_PASSWORD_HASH=.*\r?\n?/m, "");
      env += `\nADMIN_PASSWORD_HASH=${hash}\n`;
      if (!env.includes("NEXT_PUBLIC_SITE_URL="))
        env += "NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3000\n";
      writeFileSync(file, env);
      process.stdout.write(
        "\nOwner hash saved to .env.local. Password was not saved.\n",
      );
      process.exit(0);
    },
  );
});
