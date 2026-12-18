/**
 * Lưới: lớp đọc của trang Sản phẩm (`src/lib/san-pham/doc/**`) chỉ ĐỌC. Không `.create(`/`.update(`/`.delete(`/
 * `.upsert(`/`$executeRaw`, không câu SQL ghi, không sinh chi phí định kỳ (đường ghi chỉ có ở action riêng).
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const THU_MUC = path.resolve(__dirname, "../../../src/lib/san-pham/doc");
const TEP_DOC = readdirSync(THU_MUC).filter((t) => /\.ts$/.test(t));

const CAM_GHI = [
  /\.create\(/,
  /\.createMany\(/,
  /\.update\(/,
  /\.updateMany\(/,
  /\.delete\(/,
  /\.deleteMany\(/,
  /\.upsert\(/,
  /\$executeRaw/,
  /\$transaction/,
  /ensureRecurringExpensesForMonths/,
  /sinhChiPhiDinhKyChoKy/,
  /\b(INSERT\s+INTO|UPDATE\s+"|DELETE\s+FROM|TRUNCATE|ALTER\s+TABLE|DROP\s+TABLE)\b/i,
];

describe("lớp đọc của trang Sản phẩm không ghi DB", () => {
  it("có tệp đọc để canh", () => {
    expect(TEP_DOC).toEqual(
      expect.arrayContaining(["doc-du-lieu-san-pham.ts", "doc-chi-tiet-san-pham.ts", "doc-lech-pancake-san-pham.ts", "doc-ma-da-ban-thieu-gia-von.ts", "sql-gop-ban-san-pham.ts"]),
    );
  });
  for (const tep of TEP_DOC) {
    it(`${tep} không chứa lệnh ghi`, () => {
      const noiDung = readFileSync(path.join(THU_MUC, tep), "utf8");
      expect(CAM_GHI.filter((re) => re.test(noiDung)).map(String)).toEqual([]);
    });
  }
});
