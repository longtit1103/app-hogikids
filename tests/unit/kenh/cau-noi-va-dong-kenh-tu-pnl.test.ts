/**
 * Hàm thuần dữ liệu trang Kênh: ánh xạ `PnlBreakdown` ⇒ `DongKenh` (spec §3), cầu nối lợi nhuận ròng (phần dư ≠ 0 ⇒
 * vẫn trả + console.error, không giấu), phí sàn từng khoản (Σ = phí sàn kể cả khi bảng Lãi/Lỗ không bung chi tiết).
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { cauNoiLoiNhuanRong } from "@/lib/kenh/cau-noi-loi-nhuan-rong";
import { chiSoKenh } from "@/lib/kenh/chi-so-kenh";
import { dongKenhTuPnl } from "@/lib/kenh/dong-kenh-tu-pnl";
import type { ThongTinKenh } from "@/lib/kenh/kieu-du-lieu-kenh";
import { ghepPhiSanHaiKy, khoanPhiSanMotKy } from "@/lib/kenh/phi-san-tung-khoan-kenh";
import { calcPnlCore, type PnlBreakdown } from "@/lib/reports/pnl";

const KENH: ThongTinKenh = { id: "tiktok", ten: "TikTok Shop", mau: "#141413", dangBat: true, thuTu: 2, phiUocTinhPct: null };
const WEB: ThongTinKenh = { id: "website", ten: "Website", mau: "#e8a55a", dangBat: false, thuTu: 4, phiUocTinhPct: 3.5 };

function b(): PnlBreakdown {
  return calcPnlCore(
    [
      { status: "COMPLETED", channelId: "tiktok", itemsTotal: 100_000, discount: 120_000, platformFeeEst: 9_000, items: [{ sku: "A", quantity: 2, costPrice: 20_000 }] },
      { status: "RETURNED", channelId: "tiktok", itemsTotal: 50_000, discount: 0, platformFeeEst: 0, returnedFee: 3_000, items: [] },
    ],
    [
      { categoryId: "ads", adsSource: "TIKTOK_ADS", channelId: "tiktok", amount: 40_000, ngay: "2026-06-01" },
      { categoryId: "shipping", adsSource: null, channelId: "tiktok", amount: 5_000 },
      { categoryId: "other", adsSource: null, channelId: "tiktok", amount: 1_000 },
      { categoryId: "fixed", adsSource: null, channelId: "tiktok", amount: 999_999 },
    ],
    { channelId: "tiktok", tinDungTang: [{ channelId: "tiktok", amount: 15_000, ngay: "2026-06-01" }] }
  );
}

afterEach(() => vi.restoreAllMocks());

describe("dongKenhTuPnl", () => {
  it("đúng bảng spec §3; doanh thu KHÔNG kẹp khi voucher vượt; loiNhuan = thác trừ dần", () => {
    const p = b();
    const d = dongKenhTuPnl(p, KENH, { voucherSan: 7_000, chiPhiKhacChiTiet: [{ nhan: "Vận chuyển", soTien: 5_000 }, { nhan: "Khác", soTien: 1_000 }] });
    expect(d).toMatchObject({
      id: "tiktok", daTat: false, doanhThu: -20_000, voucher: 120_000, voucherSan: 7_000, phiSan: 9_000,
      quangCao: 25_000, quangCaoSanBao: 40_000, tinDungTang: 15_000, soDon: 1, soDonHoanHuy: 1,
      giaVon: 40_000, chiPhiKhac: 6_000, phiDonHoan: 3_000, loiNhuan: p.netProfit,
    });
    expect(d.doanhThu - d.phiSan - d.giaVon - d.quangCao - d.chiPhiKhac - d.phiDonHoan).toBe(d.loiNhuan);
    expect(chiSoKenh(d).moi100).toBeNull(); // doanh thu ≤ 0 ⇒ không chia
    expect(dongKenhTuPnl(p, WEB, { voucherSan: 0, chiPhiKhacChiTiet: [] }).daTat).toBe(true);
  });
});

describe("cauNoiLoiNhuanRong", () => {
  const t = (s: Partial<PnlBreakdown>): PnlBreakdown => ({ ...b(), ...s });

  it("khớp ⇒ phần dư 0, không log; dòng điều chỉnh tín dụng chỉ có khi ≠ 0", () => {
    const loi = vi.spyOn(console, "error").mockImplementation(() => {});
    const bk = t({ netProfit: 500, adsTinDungTang: 100 });
    const cn = cauNoiLoiNhuanRong({
      t: t({ netProfit: 500 + 50 - 300 - 20 - 30, financialIncome: 50, fixed: 300, interest: 20, adsTinDungTang: 100 }),
      loiNhuanRongTruoc: 7,
      kenh: [{ thongTin: KENH, b: bk }],
      chiPhiKhongGanKenh: [{ nhan: "Quảng cáo", soTien: 30 }],
    });
    expect(cn.chenhLechChuaGiaiThich).toBe(0);
    expect(cn.chiPhiChung).toBe(350);
    expect(cn.dongChiPhiChung.map((d) => d.khoa)).toEqual(["co-dinh", "lai-vay", "khong-gan-kenh"]);
    expect(cn.loiNhuanRongTruoc).toBe(7);
    expect(loi).not.toHaveBeenCalled();
  });

  it("phần dư ≠ 0 ⇒ trả đúng số dư (dòng đỏ) + console.error — không giấu", () => {
    const loi = vi.spyOn(console, "error").mockImplementation(() => {});
    const cn = cauNoiLoiNhuanRong({
      t: t({ netProfit: 100, financialIncome: 0, fixed: 0, interest: 0, adsTinDungTang: 0 }),
      loiNhuanRongTruoc: 0,
      kenh: [{ thongTin: KENH, b: t({ netProfit: 130, adsTinDungTang: 0 }) }],
      chiPhiKhongGanKenh: [],
    });
    expect(cn.chenhLechChuaGiaiThich).toBe(30);
    expect(loi).toHaveBeenCalledTimes(1);
  });

  it("tín dụng cả shop lớn hơn Σ kênh ⇒ dòng điều chỉnh âm, phần dư vẫn 0", () => {
    const cn = cauNoiLoiNhuanRong({
      t: t({ netProfit: 1_060, financialIncome: 0, fixed: 0, interest: 0, adsTinDungTang: 270 }),
      loiNhuanRongTruoc: 0,
      kenh: [{ thongTin: KENH, b: t({ netProfit: 1_000, adsTinDungTang: 210 }) }],
      chiPhiKhongGanKenh: [],
    });
    expect(cn.dongChiPhiChung.at(-1)).toMatchObject({ khoa: "dieu-chinh-tin-dung", soTien: -60 });
    expect(cn.chenhLechChuaGiaiThich).toBe(0);
  });
});

describe("phí sàn từng khoản (thuần)", () => {
  it("bảng Lãi/Lỗ không bung (không khoản, không đơn bù) ⇒ một dòng dư để Σ = phí sàn", () => {
    expect(khoanPhiSanMotKy(WEB, 4_000, [], 0)).toEqual([expect.objectContaining({ khoa: "uoc-tinh-theo-kenh", soTien: 4_000 })]);
    expect(khoanPhiSanMotKy(KENH, 4_400, [], 0)).toEqual([expect.objectContaining({ khoa: "chua-co-chi-tiet", soTien: 4_400, nhan: "Pancake chưa trả chi tiết" })]);
    expect(khoanPhiSanMotKy(KENH, 0, [], 0)).toEqual([]);
  });

  it("phần trăm phí ước tính in dấu phẩy kiểu Việt, không dấu chấm", () => {
    const kenhLe: ThongTinKenh = { ...WEB, phiUocTinhPct: 12.5 };
    const [dong] = khoanPhiSanMotKy(kenhLe, 4_000, [], 0);
    expect(dong.chuThich).toContain("ước 12,5% giá trị đơn");
    expect(dong.chuThich).not.toContain("12.5");
    expect(khoanPhiSanMotKy(WEB, 4_000, [], 0)[0].chuThich).toContain("ước 3,5% giá trị đơn");
  });

  it("có khoản + đơn bù ⇒ nhãn thật của bảng Lãi/Lỗ, Σ = phí sàn; ghép hai kỳ theo khoá", () => {
    const nay = khoanPhiSanMotKy(KENH, 16_000, [{ key: "platform_commission", label: "Hoa hồng nền tảng", amount: 8_000 }], 2_500);
    expect(nay.map((d) => d.khoa)).toEqual(["platform_commission", "don-bu", "chua-co-chi-tiet"]);
    expect(nay.reduce((s, d) => s + d.soTien, 0)).toBe(16_000);
    const truoc = khoanPhiSanMotKy(KENH, 3_000, [{ key: "tax", label: "Thuế sàn khấu trừ (VAT + TNCN)", amount: 3_000 }], 0);
    const ghep = ghepPhiSanHaiKy(nay, truoc);
    expect(ghep.map((d) => [d.khoa, d.nay, d.truoc])).toEqual([
      ["platform_commission", 8_000, 0],
      ["don-bu", 2_500, 0],
      ["chua-co-chi-tiet", 5_500, 0],
      ["tax", 0, 3_000],
    ]);
  });
});
