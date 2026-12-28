import { describe, expect, it } from "vitest";

import { NHOM_GHEP_DON_CU } from "@/lib/ingest/ghep-variant-don-tao-truoc-lien-ket-ma";
import { GHEP_DON_CU, GHEP_VARIANT_THU_CONG } from "@/lib/ingest/ghep-variant-thu-cong";

/** Hình dạng của BẢNG THẬT. Bản public mang danh sách rỗng: các vòng lặp chạy 0 lần, ca đếm tự bỏ qua. */
describe("bảng ghép tay đơn tạo trước khi liên kết mã", () => {
  it("mỗi khoá (đơn, tên hàng, phân loại) chỉ khai một lần, tính cả bảng lẻ", () => {
    const khoa = [...GHEP_VARIANT_THU_CONG, ...GHEP_DON_CU].map((g) => `${g.pancakeId}|${g.productName}|${g.variantDetail}`);
    expect(new Set(khoa).size).toBe(khoa.length);
  });

  it("mỗi nhóm có đơn và trỏ vào một biến thể khai đủ", () => {
    for (const nhom of NHOM_GHEP_DON_CU) {
      expect(nhom.don.length).toBeGreaterThan(0);
      expect(nhom.productName).not.toBe("");
      expect(nhom.bienThe.variantPancakeId).toMatch(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
      expect(nhom.bienThe.sanPhamPancakeId).toMatch(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
    }
  });

  it("mỗi UUID biến thể đi với đúng một nhãn, một sku, một sản phẩm; phân loại đơn khớp nhãn kho", () => {
    const bienThe = [...new Set(NHOM_GHEP_DON_CU.map((n) => n.bienThe))];
    for (const truong of ["variantPancakeId", "nhanBienThe", "skuKho", "variantDetail"] as const) {
      expect(new Set(bienThe.map((b) => b[truong])).size).toBe(bienThe.length);
    }
    for (const b of bienThe) {
      expect(b.variantDetail.split(", ")).toEqual(b.nhanBienThe.split(" / "));
      // Cỡ ở cuối sku phải là cỡ của nhãn: bắt ca chép lệch một dòng giữa hai cỡ.
      expect(b.skuKho.endsWith(b.nhanBienThe.split(" / ")[1])).toBe(true);
    }
  });

  it.runIf(NHOM_GHEP_DON_CU.length > 0)("đúng 85 dòng của 79 đơn, 18 biến thể", () => {
    expect(GHEP_DON_CU).toHaveLength(85);
    expect(new Set(GHEP_DON_CU.map((g) => g.pancakeId)).size).toBe(79);
    expect(new Set(GHEP_DON_CU.map((g) => g.variantPancakeId)).size).toBe(18);
  });
});
