/**
 * Bốn số tóm tắt đầu tab Vay & nợ + tiến độ kỳ vay. Hôm nay 15/12/2026; bộ số bản mẫu: VPBank 120tr (kỳ 9 chờ
 * duyệt 1.084.932 + 5.000.000), BIDV 80tr (kỳ tới 05/01/2027 = 650.000 lãi cố định + 1.000.000 tiền gửi).
 */
import { describe, expect, it } from "vitest";

import { tienDoKyVay, tomTatVayNo } from "@/lib/tai-chinh/tom-tat-vay-no";

import { HOM_NAY, bidv, duLieuVayNo, khoanVay, thauChi, vn, vpbank } from "./mau-vay-no";

const tomTat = (over: Parameters<typeof duLieuVayNo>[0] = {}) => tomTatVayNo(duLieuVayNo(over), HOM_NAY);

describe("tomTatVayNo — khoản tới hạn gần nhất", () => {
  it("kỳ chờ duyệt sớm nhất = tiền thật phải chuyển; có tên, ngân hàng, cờ quá hạn/hôm nay", () => {
    expect(tomTat().toiHanGanNhat).toEqual({
      ngay: vn("2026-12-15"),
      ten: "Vay VPBank mở rộng kho",
      nganHang: "VPBank",
      soTien: 6_084_932,
      quaHanHoacHomNay: true,
    });
  });

  it("kỳ chờ có tiền gửi bắt buộc ⇒ cộng cả tiền gửi", () => {
    const co = tomTat({ loans: [vpbank({ kyCho: { ...vpbank().kyCho!, tienGui: 2_000_000 } }), bidv(), thauChi()] });
    expect(co.toiHanGanNhat?.soTien).toBe(8_084_932);
  });

  it("kỳ chờ là kỳ CUỐI của khoản có tiền gửi ⇒ trừ phần ngân hàng cấn (cùng 'Tiền thật chuyển' của thẻ duyệt kỳ)", () => {
    // Kỳ 32/32, ngân hàng đang giữ 30tr + kỳ này gửi 2tr ⇒ cấn 32tr.
    const cuoi = vpbank({ kyCho: { ...vpbank().kyCho!, ky: 32, tienGui: 2_000_000 }, tienGuiDangGiu: 30_000_000 });
    expect(tomTat({ loans: [cuoi] }).toiHanGanNhat?.soTien).toBe(1_084_932 + 5_000_000 + 2_000_000 - 32_000_000);
  });

  it("gốc của kỳ chờ kẹp về dư nợ thật (cùng số ô nhập của thẻ duyệt kỳ)", () => {
    const kep = tomTat({ loans: [vpbank({ duNo: 3_000_000 })] });
    expect(kep.toiHanGanNhat?.soTien).toBe(1_084_932 + 3_000_000);
  });

  it("không có kỳ chờ ⇒ kỳ dự kiến kế tiếp sớm nhất: BIDV 05/01 1.650.000, chưa quá hạn", () => {
    const t = tomTat({ loans: [khoanVay({ lastDueHandled: vn("2026-12-15") }), bidv(), thauChi()] });
    expect(t.toiHanGanNhat).toEqual({
      ngay: vn("2027-01-05"),
      ten: "Vay BIDV trả gốc cuối kỳ",
      nganHang: "BIDV",
      soTien: 1_650_000,
      quaHanHoacHomNay: false,
    });
  });

  it("thấu chi và khoản đã tất toán bị bỏ; không còn khoản nào ⇒ null; lender rỗng ⇒ nganHang null", () => {
    const thauChiCoKy = thauChi({
      duNo: 50_000_000,
      firstDueDate: vn("2026-12-01"),
      kyCho: { ...vpbank().kyCho!, denNgay: vn("2026-12-01") },
    });
    expect(tomTat({ loans: [thauChiCoKy] }).toiHanGanNhat).toBeNull();
    expect(tomTat({ loans: [vpbank({ closedAt: vn("2026-12-10") })] }).toiHanGanNhat).toBeNull();
    expect(tomTat({ loans: [] }).toiHanGanNhat).toBeNull();
    expect(tomTat({ loans: [vpbank({ lender: "  " })] }).toiHanGanNhat?.nganHang).toBeNull();
  });
});

describe("tomTatVayNo — ba số còn lại", () => {
  it("vay theo lịch = Σ dư nợ khoản kỳ hạn/trả gốc cuối kỳ còn nợ (không thấu chi): 200.000.000, 2 khoản", () => {
    const t = tomTat();
    expect(t.vayTheoLich).toBe(200_000_000);
    expect(t.soKhoanVayTheoLich).toBe(2);
  });

  it("khoản đã tất toán hoặc dư nợ 0 không đếm", () => {
    const t = tomTat({ loans: [vpbank(), bidv({ closedAt: vn("2026-12-01") }), khoanVay({ id: "x", duNo: 0 })] });
    expect(t.vayTheoLich).toBe(120_000_000);
    expect(t.soKhoanVayTheoLich).toBe(1);
  });

  it("nợ cần trả = thẻ + phiếu + thấu chi của 'sau khi trả hết nợ'; chưa bật (sauTraNo null) ⇒ null", () => {
    expect(tomTat().noCanTra).toBe(71_795_000);
    expect(tomTat({ sauTraNo: null }).noCanTra).toBeNull();
    expect(tomTat({ sauTraNo: null }).vayTheoLich).toBe(200_000_000);
  });

  it("nợ cần trả không cộng vay theo lịch và có cộng thấu chi", () => {
    const s = { quyHomNay: 0, noThe: 1_000, noPhieu: 2_000, noThauChi: 4_000, vayKyHan: 999_000, conLai: 0 };
    expect(tomTat({ sauTraNo: s }).noCanTra).toBe(7_000);
  });

  it("tiết kiệm đang gửi lấy số từ dòng tiền (tongDangGui.tong)", () => {
    const tongDangGui = { tong: 80_000_000, soSoDangGui: 2, daoHanGanNhat: null, gocDaoHanGanNhat: 0, laiDaoHanGanNhat: 0 };
    expect(tomTat({ tongDangGui }).tietKiemDangGui).toBe(80_000_000);
  });
});

describe("tienDoKyVay", () => {
  const khoan = { kind: "TERM" as const, termMonths: 24, firstDueDate: vn("2026-01-15"), lastDueHandled: vn("2026-11-15") };

  it("đếm theo tháng gồm cả hai đầu: 15/01 → 15/11 = 11/24", () => {
    expect(tienDoKyVay(khoan)).toEqual({ daTra: 11, tong: 24 });
  });

  it("chưa duyệt kỳ nào ⇒ 0/tổng", () => {
    expect(tienDoKyVay({ ...khoan, lastDueHandled: null })).toEqual({ daTra: 0, tong: 24 });
  });

  it("con dấu lùi trước kỳ đầu ⇒ 0; vượt kỳ hạn ⇒ kẹp bằng tổng", () => {
    expect(tienDoKyVay({ ...khoan, lastDueHandled: vn("2025-12-15") })).toEqual({ daTra: 0, tong: 24 });
    expect(tienDoKyVay({ ...khoan, lastDueHandled: vn("2029-01-15") })).toEqual({ daTra: 24, tong: 24 });
  });

  it("trả gốc cuối kỳ cũng có tiến độ (BIDV 6/12); thấu chi và khoản không lịch ⇒ null", () => {
    expect(tienDoKyVay(bidv())).toEqual({ daTra: 6, tong: 12 });
    expect(tienDoKyVay({ ...khoan, kind: "OVERDRAFT" })).toBeNull();
    expect(tienDoKyVay({ ...khoan, termMonths: null })).toBeNull();
    expect(tienDoKyVay({ ...khoan, firstDueDate: null })).toBeNull();
  });

  it("neo theo giờ VN: kỳ đầu 01/02 00:30 VN không bị tính là tháng 01", () => {
    const sat = { ...khoan, firstDueDate: new Date("2026-02-01T00:30:00+07:00"), lastDueHandled: new Date("2026-03-01T00:30:00+07:00") };
    expect(tienDoKyVay(sat)).toEqual({ daTra: 2, tong: 24 });
  });
});
