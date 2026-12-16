import { describe, expect, it } from "vitest";

import { ghepDuBao } from "@/lib/so-quy/du-bao-quy";
import type { KhoanDuKien } from "@/lib/so-quy/du-bao-quy-types";

/**
 * Cửa sổ dự báo theo tham số `soNgay`: mặc định 30 ngày (banner + tab Sổ quỹ y cũ), 60 ngày cho Lịch tiền. Số
 * tính tay từ bộ số bản mẫu (quỹ hôm nay 185.600.000, các khoản chi đã biết của 60 ngày tới).
 */
const HOM_NAY = "2026-12-15";
const k = (ngay: string, soTien: number, moTa: string): KhoanDuKien => ({ ngay, soTien, moTa, loai: "KY_TRA_NO" });

const KHOAN_60: KhoanDuKien[] = [
  k("2026-12-15", -6_084_932, "Kỳ VPBank tới hạn hôm nay"),
  k("2026-12-20", -24_000_000, "Thẻ MB"),
  k("2026-12-25", -12_000_000, "Mặt bằng"),
  k("2027-01-05", -1_650_000, "Kỳ BIDV"),
  k("2027-01-10", -1_200_000, "Internet"),
  k("2027-01-15", -6_074_384, "Kỳ VPBank"),
  k("2027-01-25", -12_000_000, "Mặt bằng"),
  k("2027-02-05", -1_650_000, "Kỳ BIDV"),
  k("2027-02-10", -1_200_000, "Internet"),
];

describe("ghepDuBao — số ngày cửa sổ", () => {
  it("soNgay 60: đủ 60 điểm tới 13/02, thấp nhất 10/02 = 119.740.684, không chạm ngưỡng 50tr", () => {
    const kq = ghepDuBao({ homNay: HOM_NAY, quyHomNay: 185_600_000, nguong: 50_000_000, khoan: KHOAN_60, soNgay: 60 });
    expect(kq.duBao).toHaveLength(60);
    expect(kq.duBao[0].ngay).toBe("2026-12-16");
    expect(kq.duBao[59].ngay).toBe("2027-02-13");
    expect(kq.thapNhat).toEqual({ ngay: "2027-02-10", soDu: 119_740_684 });
    expect(kq.cham).toBeNull();
    expect(kq.khoanDuKien).toHaveLength(9);
  });

  it("không truyền soNgay: 30 điểm tới 14/01 y cũ", () => {
    const trong30 = KHOAN_60.filter((x) => x.ngay <= "2027-01-14");
    const kq = ghepDuBao({ homNay: HOM_NAY, quyHomNay: 185_600_000, nguong: 50_000_000, khoan: trong30 });
    expect(kq.duBao).toHaveLength(30);
    expect(kq.duBao[29].ngay).toBe("2027-01-14");
    // 185.600.000 − 6.084.932 − 24.000.000 − 12.000.000 − 1.650.000 − 1.200.000
    expect(kq.thapNhat).toEqual({ ngay: "2027-01-10", soDu: 140_665_068 });
  });

  it("không truyền soNgay: khoản ngày 15/01 nằm ngoài cửa sổ 30 ngày ⇒ ném như cũ", () => {
    expect(() =>
      ghepDuBao({
        homNay: HOM_NAY,
        quyHomNay: 185_600_000,
        nguong: 50_000_000,
        khoan: [k("2027-01-15", -6_074_384, "Kỳ VPBank")],
      }),
    ).toThrow(/nằm ngoài/);
  });

  it("soNgay không hợp lệ (0, âm, lẻ) ⇒ ném, không lặng lẽ dựng cửa sổ rỗng", () => {
    for (const soNgay of [0, -1, 1.5]) {
      expect(() => ghepDuBao({ homNay: HOM_NAY, quyHomNay: 1, nguong: 0, khoan: [], soNgay })).toThrow(/số ngày/i);
    }
  });
});
