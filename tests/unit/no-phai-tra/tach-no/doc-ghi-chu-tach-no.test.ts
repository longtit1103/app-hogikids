import { describe, expect, it } from "vitest";

import { docGhiChuTachNo } from "@/lib/no-phai-tra/tach-no/doc-ghi-chu-tach-no";
import { chuanHoaTen } from "@/lib/no-phai-tra/tach-no/ten-nha-cung-cap";

const NOI = [
  { id: "ml", ten: "An Bình", moTa: "Vải" },
  { id: "lb", ten: "Sáu Cò", moTa: "Vải" },
  { id: "ha", ten: "Thảo", moTa: "Gia công" },
  { id: "pl", ten: "Phụ liệu", moTa: "" },
];
const gon = (s: string | null, noi = NOI) => docGhiChuTachNo(s, noi).map((d) => [d.nhaCungCapId ?? `+${d.ten}`, d.soTien]);

describe("đọc ghi chú phiếu thành gợi ý nợ ai", () => {
  it("mẫu có dấu |", () => {
    expect(gon("Vải An Bình 14.000.000 | Phụ liệu 2.000.000 | May Thảo 12.000.000")).toEqual([
      ["ml", 14_000_000],
      ["pl", 2_000_000],
      ["ha", 12_000_000],
    ]);
  });

  it("ghi chú viết liền không dấu | vẫn đọc được, nơi lạ thành nơi mới kèm loại hàng", () => {
    const kq = docGhiChuTachNo("Vải Mai Vy : 3.500.000 Vải Quần Sáu cò : 1.200.000 Thảo : 3.100.000", NOI);
    expect(kq).toEqual([
      { nhaCungCapId: null, ten: "Mai Vy", moTa: "Vải", soTien: 3_500_000 },
      { nhaCungCapId: "lb", ten: "Sáu Cò", moTa: "Vải", soTien: 1_200_000 },
      { nhaCungCapId: "ha", ten: "Thảo", moTa: "Gia công", soTien: 3_100_000 },
    ]);
  });

  it("đơn vị viết tắt: k, tr, 1,5tr", () => {
    expect(gon("Vải An Bình : 11.000k Thảo 1,5tr | Phụ liệu 2 triệu")).toEqual([["ml", 11_000_000], ["ha", 1_500_000], ["pl", 2_000_000]]);
  });

  it("số mơ hồ ⇒ giữ tên, để 0 cho người điền", () => {
    expect(gon("vải An Bình : 30100 vải sau co 15.200 cúc : 2500 gia công 25100.000").map((d) => d[1])).toEqual([0, 0, 0, 0]);
    expect(gon("Thảo : 10.200.00")).toEqual([["ha", 0]]);
    expect(gon("Thảo 9999999999")).toEqual([["ha", 0]]);
  });

  it("một nơi hai khoản ⇒ gộp; một khoản mơ hồ thì cả dòng để 0", () => {
    expect(gon("Vải An Bình 5.000.000 | Khuy An Bình 1.000.000")).toEqual([["ml", 6_000_000]]);
    expect(gon("Vải An Bình 5.000.000 | Khuy An Bình 1000")).toEqual([["ml", 0]]);
  });

  it("khớp tên theo cả chữ: 'Bình' không ăn 'An Bình', hai nơi cùng khớp thì không chọn hộ", () => {
    const noi = [...NOI, { id: "l", ten: "Bình", moTa: "" }];
    expect(gon("Vải An Bình 5.000.000", noi)).toEqual([["ml", 5_000_000]]);
    expect(gon("An Bình và Thảo 5.000.000")[0][0]).toBe("+An Bình và Thảo");
    expect(gon("Thảoo 5.000.000")[0][0]).toBe("+Thảoo");
  });

  it("ghi chú không có khoản nào ⇒ rỗng", () => {
    for (const s of [null, "", "đã SX", "Phiếu tạm", "| |"]) expect(gon(s)).toEqual([]);
  });

  it("chuẩn hoá tên bỏ dấu, gọn khoảng trắng", () => {
    expect(chuanHoaTen("  Đỗ   HƯƠNG Lan ")).toBe("do huong lan");
  });
});
