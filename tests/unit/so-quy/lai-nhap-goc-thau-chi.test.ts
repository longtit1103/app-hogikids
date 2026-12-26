import { describe, expect, it } from "vitest";

import { deXuatTatToan } from "@/lib/so-quy/lai-thau-chi";
import {
  deXuatKy,
  duKienNKy,
  duNoTai,
  kyChoDuyet,
  laiTheoNgay,
  laLaiNhapGoc,
  type KhoanVayLich,
} from "@/lib/so-quy/lich-tra-no";
import { tongChuyenNganHang } from "@/lib/so-quy/tien-ky-tra-no";

/**
 * Thấu chi "lãi nhập gốc" — phần THUẦN (không DB): ngân hàng CỘNG lãi kỳ vào dư nợ thay vì trừ tài khoản,
 * lãi các kỳ sau tính trên dư nợ đã cộng (lãi kép, theo ngày trên dư nợ từng đoạn).
 *
 * Khoản mẫu: rút 100.000.000 ngày 10/09/2026, 11,8%/năm (1180 bp), thu lãi mùng 1 hàng tháng. Mọi con số
 * là LITERAL tính tay theo `Σ(dư nợ × ngày) × bp / 3.650.000`, làm tròn nửa lên MỘT lần:
 *  - kỳ 01/10: 100.000.000 × 21 ngày × 1180 / 3.650.000 = 678.904,11 ⇒ 678.904
 *  - dư nợ sau kỳ 01/10 (nhập gốc) = 100.678.904
 *  - kỳ 01/11: 100.678.904 × 31 × 1180 / 3.650.000 = 1.008.995,70 ⇒ 1.008.996
 *    (KHÔNG nhập gốc: 100.000.000 × 31 × 1180 / 3.650.000 = 1.002.191,78 ⇒ 1.002.192)
 *  - dư nợ sau kỳ 01/11 = 101.687.900; tất toán 15/11: 101.687.900 × 14 × 1180 / 3.650.000 = 460.242,22 ⇒ 460.242
 */

const vn = (ngay: string) => new Date(`${ngay}T00:00:00+07:00`);

const THAU_CHI: KhoanVayLich = {
  kind: "OVERDRAFT",
  startDate: vn("2026-09-10"),
  firstDueDate: vn("2026-10-01"),
  termMonths: null,
  annualRateBp: 1180,
  duNoMoSo: 0,
  giaiNgan: 100_000_000,
  giaiNganNgay: vn("2026-09-10"),
  laiCoDinhMoiKy: null,
  tienGuiBatBuocMoiKy: 0,
  laiNhapGoc: true,
  nhapGoc: [],
};

/** Đã duyệt kỳ 01/10 theo kiểu nhập gốc: dòng `LAI_NHAP_GOC` 678.904 đề 01/10. */
const SAU_KY_1: KhoanVayLich = { ...THAU_CHI, nhapGoc: [{ ngay: vn("2026-10-01"), soTien: 678_904 }] };

describe("laLaiNhapGoc", () => {
  it("chỉ thấu chi bật cờ — cờ trên loại khác bị bỏ qua", () => {
    expect(laLaiNhapGoc(THAU_CHI)).toBe(true);
    expect(laLaiNhapGoc({ ...THAU_CHI, laiNhapGoc: false })).toBe(false);
    expect(laLaiNhapGoc({ kind: "TERM", laiNhapGoc: true })).toBe(false);
  });
});

describe("dư nợ + lãi theo ngày có dòng lãi nhập gốc", () => {
  it("kỳ 01/10 = 678.904 (21 ngày trên 100tr)", () => {
    expect(kyChoDuyet(THAU_CHI, [], null, vn("2026-10-05"))?.lai).toBe(678_904);
  });

  it("dư nợ TĂNG đúng số lãi từ CUỐI ngày kỳ: 30/09 = 100tr, 01/10 = 100.678.904", () => {
    expect(duNoTai(SAU_KY_1, [], vn("2026-09-30"))).toBe(100_000_000);
    expect(duNoTai(SAU_KY_1, [], vn("2026-10-01"))).toBe(100_678_904);
  });

  it("kỳ 01/11 tính lãi trên dư nợ ĐÃ cộng lãi: 1.008.996 (không nhập gốc: 1.002.192)", () => {
    expect(deXuatKy(SAU_KY_1, [], 2, vn("2026-10-01")).lai).toBe(1_008_996);
    expect(deXuatKy(SAU_KY_1, [], 2, vn("2026-10-01")).duNoDauKy).toBe(100_678_904);
    expect(deXuatKy({ ...THAU_CHI, laiNhapGoc: false }, [], 2, vn("2026-10-01")).lai).toBe(1_002_192);
  });

  it("dòng lãi nhập gốc GIỮA đoạn là mốc chia đoạn: [25/09, 05/10) = 6 ngày × 100tr + 4 ngày × 100.678.904", () => {
    // (600.000.000 + 402.715.616) × 1180 / 3.650.000 = 324.165,60 ⇒ 324.166
    expect(laiTheoNgay(SAU_KY_1, [], vn("2026-09-25"), vn("2026-10-05"))).toBe(324_166);
  });

  it("tất toán 15/11 sau hai kỳ nhập gốc: gốc = 101.687.900 (gồm lãi đã nhập), lãi đoạn cuối 460.242", () => {
    const sauKy2: KhoanVayLich = {
      ...SAU_KY_1,
      nhapGoc: [...SAU_KY_1.nhapGoc, { ngay: vn("2026-11-01"), soTien: 1_008_996 }],
    };
    const dx = deXuatTatToan(sauKy2, [], vn("2026-11-01"), vn("2026-11-15"));
    expect(dx.goc).toBe(101_687_900);
    expect(dx.soNgay).toBe(14);
    expect(dx.lai).toBe(460_242);
  });

  it("trả bớt gốc cũng trừ vào phần lãi đã nhập: trả 678.904 ngày 01/10 ⇒ dư nợ lại 100tr", () => {
    expect(duNoTai(SAU_KY_1, [{ ngay: vn("2026-10-01"), soTien: 678_904 }], vn("2026-10-02"))).toBe(100_000_000);
  });
});

describe("duKienNKy — bảng dự kiến của khoản nhập gốc", () => {
  const goi = (lich: KhoanVayLich) =>
    duKienNKy({
      lich,
      traGoc: [],
      lastDueHandled: null,
      homNay: vn("2026-09-15"),
      soKy: 3,
      duNoHienTai: 100_000_000,
      tienGuiDangGiu: 0,
      closedAt: null,
    });

  it("lãi cộng vào dư nợ (lãi kép), KHÔNG là tiền chuyển ngân hàng", () => {
    const ky = goi(THAU_CHI);
    expect(ky.map((k) => k.lai)).toEqual([678_904, 1_008_996, 986_233]);
    expect(ky.map((k) => k.laiVaoGoc)).toEqual([678_904, 1_008_996, 986_233]);
    expect(ky.map((k) => k.tongChuyen)).toEqual([0, 0, 0]);
    expect(ky.map((k) => k.duNoSauKy)).toEqual([100_678_904, 101_687_900, 102_674_133]);
  });

  it("khoản KHÔNG nhập gốc giữ y hành vi cũ: lãi trên 100tr, tiền chuyển = lãi, dư nợ đứng yên", () => {
    const ky = goi({ ...THAU_CHI, laiNhapGoc: false });
    expect(ky.map((k) => k.lai)).toEqual([678_904, 1_002_192, 969_863]);
    expect(ky.map((k) => k.laiVaoGoc)).toEqual([0, 0, 0]);
    expect(ky.map((k) => k.tongChuyen)).toEqual([678_904, 1_002_192, 969_863]);
    expect(ky.map((k) => k.duNoSauKy)).toEqual([100_000_000, 100_000_000, 100_000_000]);
  });

  it("KHÔNG đụng mảng `nhapGoc` của caller (bản sao)", () => {
    const lich: KhoanVayLich = { ...THAU_CHI, nhapGoc: [] };
    goi(lich);
    expect(lich.nhapGoc).toEqual([]);
  });
});

describe("tongChuyenNganHang", () => {
  it("lãi nhập gốc ⇒ lãi KHÔNG nằm trong tiền chuyển; gốc trả bớt vẫn tính", () => {
    expect(tongChuyenNganHang({ lai: 678_904, goc: 0, tienGui: 0, tienGuiSeNhanLai: 0, laiNhapGoc: true })).toBe(0);
    expect(
      tongChuyenNganHang({ lai: 678_904, goc: 10_000_000, tienGui: 0, tienGuiSeNhanLai: 0, laiNhapGoc: true })
    ).toBe(10_000_000);
    expect(tongChuyenNganHang({ lai: 678_904, goc: 0, tienGui: 0, tienGuiSeNhanLai: 0, laiNhapGoc: false })).toBe(
      678_904
    );
  });
});
