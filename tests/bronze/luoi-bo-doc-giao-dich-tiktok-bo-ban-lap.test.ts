import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * LƯỚI: mọi nơi trong `src/` đọc thẳng kho thô giao dịch TikTok Shop phải đi qua luật bản lặp (`ban-lap-tiktok.ts`).
 * TikTok có lúc gửi lại sao kê cũ dưới mã mới ⇒ một bộ đọc quên luật này là cộng đôi tiền quyết toán theo đơn mà không
 * test nào đỏ.
 */
const GOC = resolve(fileURLToPath(import.meta.url), "../../..");
const DOC_KHO = /(?:FROM|JOIN)\s+(?:\w+\.)?"RawTiktokShopTransaction"|\brawTiktokShopTransaction\b/;
const DUNG_LUAT = /\b(?:giaoDichTiktokSql|maGiaoDichLapSql)\b/;

/** Tệp được miễn, kèm lý do. Thêm vào đây phải nói vì sao bản lặp vô hại ở đó. */
const MIEN: Record<string, string> = {
  "src/lib/bronze/transform-raw-helpers.ts": "chỉ lấy bản mới nhất; người gọi duy nhất `transformTiktokAdsTxns` tự bỏ bản lặp",
};

function lietKe(thuMuc: string): string[] {
  return readdirSync(thuMuc, { withFileTypes: true }).flatMap((m) => {
    if (m.name === "generated") return [];
    const duong = join(thuMuc, m.name);
    return m.isDirectory() ? lietKe(duong) : /\.tsx?$/.test(m.name) ? [duong] : [];
  });
}

const doc = lietKe(join(GOC, "src"))
  .map((f) => ({ tep: relative(GOC, f), nd: readFileSync(f, "utf8") }))
  .filter((f) => DOC_KHO.test(f.nd));

describe("bộ đọc kho thô giao dịch TikTok", () => {
  it("lưới còn nhìn thấy các bộ đọc đã biết", () => {
    expect(doc.map((f) => f.tep)).toContain("src/lib/reports/tiktok-quyet-toan-don.ts");
  });

  it("bộ đọc nào cũng bỏ bản lặp, hoặc nằm trong danh sách miễn", () => {
    expect(doc.filter((f) => !DUNG_LUAT.test(f.nd) && !(f.tep in MIEN)).map((f) => f.tep)).toEqual([]);
  });

  it("danh sách miễn không có mục thừa", () => {
    expect(Object.keys(MIEN).filter((t) => !doc.some((f) => f.tep === t))).toEqual([]);
  });
});
