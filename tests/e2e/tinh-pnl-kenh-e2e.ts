/**
 * Tính `calcPnl` cho spec e2e trang Kênh — chạy bằng `tsx` trong TIẾN TRÌNH CON (`tinhPnlCacKenh` bên dưới), vì
 * runner Playwright chỉ giải bí danh `@/` cho tệp trong thư mục test, không cho các `import "@/…"` lồng trong `src/`.
 *
 * Dòng lệnh: `tsx tests/e2e/tinh-pnl-kenh-e2e.ts <tu> <den> [kênh…]` ⇒ in JSON `{ "": PnlBreakdown, <kênh>: … }`.
 * Từ chối chạy nếu `DATABASE_URL` không phải DB e2e (chỉ đọc, nhưng vẫn không đụng DB khác).
 */
import { execFileSync } from "node:child_process";
import path from "node:path";

import type { PnlBreakdown } from "../../src/lib/reports/pnl";
import { e2eDatabaseUrlFromEnv } from "./test-database-url";

export type PnlTheoKenh = Record<string, PnlBreakdown>;

/** Gọi từ spec: tiến trình con thừa kế `DATABASE_URL` runner đã ép sang DB e2e. */
export function tinhPnlCacKenh(tu: string, den: string, kenh: readonly string[]): PnlTheoKenh {
  const url = process.env.DATABASE_URL;
  if (!url || url !== e2eDatabaseUrlFromEnv()) throw new Error("DATABASE_URL không trỏ DB e2e — từ chối đọc.");
  const ra = execFileSync("npx", ["tsx", path.join(__dirname, "tinh-pnl-kenh-e2e.ts"), tu, den, ...kenh], {
    env: { ...process.env, DATABASE_URL: url },
    encoding: "utf8",
  });
  return JSON.parse(ra.trim().split("\n").at(-1) ?? "{}") as PnlTheoKenh;
}

async function main(): Promise<void> {
  const [tu, den, ...kenh] = process.argv.slice(2);
  const url = process.env.DATABASE_URL;
  if (!url || url !== e2eDatabaseUrlFromEnv() || !new URL(url).pathname.endsWith("_test")) {
    throw new Error("DATABASE_URL không trỏ DB e2e — từ chối đọc.");
  }
  const { calcPnl } = await import("../../src/lib/reports/pnl");
  const { parseDateRange } = await import("../../src/lib/date-range");
  const { prisma } = await import("../../src/lib/prisma");
  const range = parseDateRange({ tu, den });
  if (!range) throw new Error(`kỳ hỏng: ${tu}..${den}`);
  const kq: PnlTheoKenh = { "": await calcPnl(range) };
  for (const k of kenh) kq[k] = await calcPnl(range, { channelId: k });
  await prisma.$disconnect();
  console.log(JSON.stringify(kq));
}

// Chỉ chạy khi được gọi trực tiếp (spec chỉ import `tinhPnlCacKenh`). Không dùng `import.meta` — runner nạp tệp dạng CJS.
if (process.argv[1]?.endsWith("tinh-pnl-kenh-e2e.ts")) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
