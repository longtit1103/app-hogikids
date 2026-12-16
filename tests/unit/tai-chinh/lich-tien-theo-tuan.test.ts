import { describe, expect, it } from "vitest";

import { lichTienTheoTuan } from "@/lib/tai-chinh/lich-tien-theo-tuan";
import type { KhoanDuKien } from "@/lib/so-quy/du-bao-quy-types";

const K = (ngay: string, soTien: number, moTa: string, loai: KhoanDuKien["loai"]): KhoanDuKien => ({ ngay, soTien, moTa, loai });

const KHOAN: KhoanDuKien[] = [
  K("2026-12-15", -6_084_932, "Kỳ trả nợ VPBank", "KY_TRA_NO"),
  K("2026-12-20", -24_000_000, "Trả thẻ MB", "TRA_THE"),
  K("2026-12-25", -12_000_000, "Mặt bằng", "DINH_KY"),
  K("2027-01-05", -1_650_000, "Kỳ vay BIDV", "KY_TRA_NO"),
  K("2027-01-10", -1_200_000, "Internet", "DINH_KY"),
  K("2027-01-15", -6_074_384, "Kỳ trả nợ VPBank", "KY_TRA_NO"),
  K("2027-01-25", -12_000_000, "Mặt bằng", "DINH_KY"),
  K("2027-02-05", -1_650_000, "Kỳ vay BIDV", "KY_TRA_NO"),
  K("2027-02-10", -1_200_000, "Internet", "DINH_KY"),
];
const TIET_KIEM = [{ ngay: "2026-12-28", soTien: 50_773_000, moTa: "Sổ ACB đáo hạn", savingsId: "s1" }];

describe("lichTienTheoTuan", () => {
  const nhom = lichTienTheoTuan(KHOAN, TIET_KIEM, 185_600_000, "2026-12-15");
  const dong = nhom.flatMap((n) => n.dong);

  it("quỹ sau luỹ kế đúng thứ tự dự báo, tiết kiệm không cộng", () => {
    expect(dong.map((d) => d.quySau)).toEqual([
      179_515_068, 155_515_068, 143_515_068, null, 141_865_068, 140_665_068, 134_590_684, 122_590_684, 120_940_684,
      119_740_684,
    ]);
    expect(dong.find((d) => d.loai === "TIET_KIEM")?.soTien).toBe(50_773_000);
  });

  it("chia khối 7 ngày từ hôm nay, nhãn đúng khi vắt tháng", () => {
    expect(nhom[0].nhan).toBe("Tuần 15–21/12");
    expect(nhom[0].dong).toHaveLength(2);
    expect(nhom[1].nhan).toBe("Tuần 22–28/12");
    expect(nhom[1].dong.map((d) => d.ngay)).toEqual(["2026-12-25", "2026-12-28"]);
    // Tuần không có khoản nào (29/12–04/01) không hiện nhóm rỗng.
    expect(nhom[2].nhan).toBe("Tuần 05–11/01");
    expect(nhom[2].dong.map((d) => d.ngay)).toEqual(["2027-01-05", "2027-01-10"]);
    const vatThang = lichTienTheoTuan([K("2026-12-30", -1, "x", "DINH_KY")], [], 10, "2026-12-15");
    expect(vatThang[0].nhan).toBe("Tuần 29/12–04/01");
  });

  it("không có khoản nào ⇒ rỗng", () => {
    expect(lichTienTheoTuan([], [], 1, "2026-12-15")).toEqual([]);
  });

  it("tiết kiệm cùng ngày đứng sau khoản quỹ, không đổi quỹ sau của khoản quỹ", () => {
    const kq = lichTienTheoTuan([K("2026-12-16", -1_000, "A", "DINH_KY")], [{ ngay: "2026-12-16", soTien: 5, moTa: "TK", savingsId: "x" }], 10_000, "2026-12-15");
    expect(kq[0].dong.map((d) => [d.loai, d.quySau])).toEqual([["DINH_KY", 9_000], ["TIET_KIEM", null]]);
  });
});
