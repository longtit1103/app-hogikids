/**
 * "Lãi kỳ này sẽ đổi từ A thành B" của thanh chưa lưu: kiểm SỐ TUYỆT ĐỐI của cả A lẫn B (không chỉ hiệu A−B) bằng đầu vào
 * dựng tay, kết quả tính tay trong chú thích. Doanh thu mỗi mã được dựng lại từ `lai + đãBán × giáVốn`; bỏ phần
 * `đãBán × giáVốn` thì hiệu A−B vẫn đúng nhưng cả A lẫn B đều sai — vì vậy phải khoá chính hai con số.
 */
import { describe, expect, it } from "vitest";

import { layLaiDoiTuChiTiet } from "@/components/san-pham/ngan-keo/lai-doi-tu-chi-tiet";
import type { ChiTietSanPham, MaChiTiet } from "@/lib/san-pham/kieu-du-lieu-san-pham";

const maChung = { giaBan: 100_000, ton: 10, nguong: null, nguongHieuLuc: 5, duoiNguong: false, tocDo: 0, conBanDuoc: null, khongBan: null, canThem: 0 } as const;

/** A: vốn 50.000, bán 10 cái, doanh thu 1.000.000 ⇒ lãi 500.000. B: chưa có vốn, bán 5 cái, doanh thu 400.000 ⇒ lãi 400.000. */
function chiTiet(a: Partial<MaChiTiet> = {}, b: Partial<MaChiTiet> = {}): ChiTietSanPham {
  return {
    coQuyenGiaVon: true,
    id: "sp",
    ten: "Sản phẩm thử",
    danhMuc: "Khác",
    chuoiNgay: [],
    theoKenh: {},
    tongCanThem: 0,
    ma: [
      { ...maChung, variantId: "A", sku: "A", nhan: "A", giaVon: 50_000, daBan: 10, lai: 500_000, ...a },
      { ...maChung, variantId: "B", sku: "B", nhan: "B", giaVon: 0, daBan: 5, lai: 400_000, ...b },
    ],
  };
}

describe("layLaiDoiTuChiTiet — số tuyệt đối", () => {
  it("đổi giá vốn A 50.000 → 60.000: lãi 900.000 → 800.000 (mã B chưa có vốn nên vẫn 'chưa đủ')", () => {
    const r = layLaiDoiTuChiTiet(chiTiet(), { A: 60_000 });
    expect(r.laiHienHanh).toBe(900_000);
    expect(r.laiSauKhiLuu).toBe(800_000);
    expect(r.chenh).toBe(-100_000);
    expect(r.chuaDuHienHanh).toBe(true);
    expect(r.chuaDuSauKhiLuu).toBe(true);
  });

  it("điền vốn cho B 0 → 30.000: lãi 900.000 → 750.000 và hết 'chưa đủ giá vốn'", () => {
    const r = layLaiDoiTuChiTiet(chiTiet(), { B: 30_000 });
    expect(r.laiHienHanh).toBe(900_000);
    expect(r.laiSauKhiLuu).toBe(750_000);
    expect(r.chuaDuHienHanh).toBe(true);
    expect(r.chuaDuSauKhiLuu).toBe(false);
  });

  it("đổi cả hai: 900.000 → 650.000", () => {
    const r = layLaiDoiTuChiTiet(chiTiet(), { A: 60_000, B: 30_000 });
    expect([r.laiHienHanh, r.laiSauKhiLuu]).toEqual([900_000, 650_000]);
  });

  it("gỡ giá vốn A về 0: lãi tăng 900.000 → 1.400.000 (doanh thu A vẫn 1.000.000 nên lãi A = 1.000.000)", () => {
    const r = layLaiDoiTuChiTiet(chiTiet(), { A: 0 });
    expect([r.laiHienHanh, r.laiSauKhiLuu]).toEqual([900_000, 1_400_000]);
    expect(r.chuaDuSauKhiLuu).toBe(true);
  });

  it("ghiDe rỗng ⇒ A = B = 900.000, không đổi", () => {
    const r = layLaiDoiTuChiTiet(chiTiet(), {});
    expect([r.laiHienHanh, r.laiSauKhiLuu, r.chenh]).toEqual([900_000, 900_000, 0]);
  });

  it("mã chưa bán cái nào không đổi lãi dù có điền giá vốn (không ra 'đổi từ 0 ₫ thành 0 ₫' sai số)", () => {
    const ct = chiTiet({ daBan: 0, lai: 0, giaVon: 0 }, { daBan: 0, lai: 0 });
    const r = layLaiDoiTuChiTiet(ct, { A: 70_000, B: 20_000 });
    expect([r.laiHienHanh, r.laiSauKhiLuu, r.chenh]).toEqual([0, 0, 0]);
  });
});
