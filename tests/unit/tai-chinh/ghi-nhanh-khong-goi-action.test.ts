/**
 * "+ Ghi" chỉ dựng form ĐANG CÓ: không file nào trong `ghi-nhanh/` được import action (server) hay route của app —
 * mỗi form tự gọi action của nó nên mọi cổng server (sổ chi phí khoá, dòng tiền trước mốc, nợ phải trả chưa
 * bật, thẻ đóng, khoá ghi toàn cục) giữ nguyên, và không có đường ghi tiền mới.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const THU_MUC = join(process.cwd(), "src/components/tai-chinh/ghi-nhanh");
const FILE = readdirSync(THU_MUC).filter((f) => /\.(ts|tsx)$/.test(f));
const IMPORT_CAM = /actions\/|@\/app\/\(app\)\//;

/** Mọi đường dẫn module được import (kể cả import nhiều dòng, `import "x"` trần và `import("x")` động). */
function duongDanImport(nguon: string): string[] {
  const kq: string[] = [];
  for (const m of nguon.matchAll(/\bfrom\s+["']([^"']+)["']|\bimport\s+["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']\s*\)/g)) {
    kq.push(m[1] ?? m[2] ?? m[3]);
  }
  return kq;
}

describe("ghi-nhanh/* không gọi action", () => {
  it("thư mục có file (đối chứng)", () => {
    expect(FILE.length).toBeGreaterThanOrEqual(6);
  });

  it.each(FILE)("%s không import action hay route của app", (f) => {
    const duongDan = duongDanImport(readFileSync(join(THU_MUC, f), "utf8"));
    expect(duongDan.filter((d) => IMPORT_CAM.test(d))).toEqual([]);
  });

  it("bộ đọc import thấy được import nhiều dòng (đối chứng: provider kéo form đang có)", () => {
    const duongDan = duongDanImport(readFileSync(join(THU_MUC, "hien-form-ghi-nhanh.tsx"), "utf8"));
    expect(duongDan).toContain("@/components/expenses/expense-form-modal");
    expect(duongDan).toContain("@/components/tai-chinh/vay-no/nha-cung-cap/tra-tien-ncc-modal");
  });

  it("không file nào mở 'use server'", () => {
    for (const f of FILE) expect(readFileSync(join(THU_MUC, f), "utf8")).not.toMatch(/["']use server["']/);
  });
});
