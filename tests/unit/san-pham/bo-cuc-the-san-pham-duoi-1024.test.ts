import { describe, expect, it } from "vitest";
import {
  O_BAN,
  O_CON,
  O_DOANH_THU,
  O_LAI,
  O_TEN,
  O_TON,
  KHUNG_DONG,
} from "@/components/san-pham/danh-sach/bo-cuc-bang-san-pham";

/** Vị trí ô ở dạng thẻ (dưới 1024px): lấy `col-[..]` và `row-[..]` không có tiền tố breakpoint. */
function viTriThe(lop: string) {
  const tu = lop.split(/\s+/);
  const lay = (tienTo: "col" | "row") => tu.find((t) => t.startsWith(`${tienTo}-[`)) ?? null;
  return { cot: lay("col"), hang: lay("row") };
}

describe("bố cục thẻ sản phẩm dưới 1024px", () => {
  it("hàng 1 tên · hàng 2 đã bán | doanh thu | tồn · hàng 3 còn bán được | lãi", () => {
    expect(viTriThe(O_TEN)).toEqual({ cot: "col-[1/-1]", hang: "row-[1]" });
    expect(viTriThe(O_BAN)).toEqual({ cot: "col-[1]", hang: "row-[2]" });
    expect(viTriThe(O_DOANH_THU)).toEqual({ cot: "col-[2]", hang: "row-[2]" });
    expect(viTriThe(O_TON)).toEqual({ cot: "col-[3]", hang: "row-[2]" });
    expect(viTriThe(O_CON)).toEqual({ cot: "col-[1]", hang: "row-[3]" });
    expect(viTriThe(O_LAI)).toEqual({ cot: "col-[2/-1]", hang: "row-[3]" });
  });

  it("từ 1024px mọi ô thẻ trả về tự xếp theo cột bảng (bảng không đổi)", () => {
    for (const lop of [O_TEN, O_BAN, O_DOANH_THU, O_TON, O_CON, O_LAI]) {
      const tu = lop.split(/\s+/);
      expect(tu).toContain("lg:col-auto");
      expect(tu).toContain("lg:row-auto");
    }
  });

  it("các ô căn trên dưới 1024px (nhãn cùng hàng thẳng nhau), từ 1024px căn giữa như bảng", () => {
    const tu = KHUNG_DONG.split(/\s+/);
    expect(tu).toContain("items-start");
    expect(tu).toContain("lg:items-center");
  });
});
