/**
 * MỘT LẦN ĐỌC của trang Kênh (`docSoLieuKenh`) ra ĐÚNG số Lãi/Lỗ nguồn chuẩn — so với chính `calcPnl` (không gõ tay
 * số mong đợi): cả shop, từng kênh (mọi trường), Σ chuỗi ngày = cả kỳ, chi phí khác theo danh mục, và cầu nối lợi
 * nhuận ròng khớp từng đồng (phần dư 0) trên bộ dữ liệu đủ ca biên (`seed-so-lieu-kenh.ts`).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { cauNoiLoiNhuanRong } from "@/lib/kenh/cau-noi-loi-nhuan-rong";
import { docSoLieuKenh, type SoLieuKenh } from "@/lib/kenh/doc-so-lieu-kenh";
import { prisma } from "@/lib/prisma";
import { calcPnl, computeChannelPnl, type PnlBreakdown } from "@/lib/reports/pnl";

import { seedReference, truncateBusinessTables } from "../helpers/test-db";
import { donSoLieuKenh, RANGE, seedSoLieuKenh } from "./seed-so-lieu-kenh";

let so: SoLieuKenh;
let t: PnlBreakdown;

beforeAll(async () => {
  await seedReference();
  await truncateBusinessTables();
  await seedSoLieuKenh();
  [so, t] = await Promise.all([docSoLieuKenh(RANGE), calcPnl(RANGE)]);
}, 60_000);

afterAll(async () => {
  await truncateBusinessTables();
  await donSoLieuKenh();
  await prisma.$disconnect();
});

describe("docSoLieuKenh — số khớp calcPnl", () => {
  it("bộ dữ liệu thật sự chạm mọi ca biên (không xanh suông)", () => {
    expect(t.adsTinDungTang).toBeGreaterThan(0);
    expect(t.financialIncome).toBeGreaterThan(0);
    expect(t.interest).toBeGreaterThan(0);
    expect(t.fixed).toBeGreaterThan(0);
    expect(t.returnedOrderFee).toBeGreaterThan(0);
    expect(t.other).toBeGreaterThan(0);
    expect(t.skuMissingCount + t.skuUnknownLineCount).toBeGreaterThan(0);
  });

  it("t = calcPnl(range) mọi trường", () => {
    expect(so.t).toEqual(t);
  });

  it("kênh có phát sinh = luật computeChannelPnl (kể cả kênh đã tắt, kênh chỉ có chi phí), theo sortOrder", async () => {
    const cu = await computeChannelPnl(RANGE);
    expect(so.kenhPhatSinh.map((k) => k.id)).toEqual(cu.map((c) => c.channelId));
    expect(so.kenhPhatSinh.map((k) => k.id)).toEqual(["shopee", "tiktok", "facebook", "website", "direct"]);
    expect(so.kenhPhatSinh.find((k) => k.id === "website")?.dangBat).toBe(false);
    expect(so.moiKenh.map((k) => k.id)).toEqual(["shopee", "tiktok", "facebook", "website", "direct"]);
  });

  it("mỗi kênh = calcPnl(range, { channelId }) mọi trường", async () => {
    for (const k of so.kenhPhatSinh) {
      expect(so.theoKenh.get(k.id), k.id).toEqual(await calcPnl(RANGE, { channelId: k.id }));
    }
  });

  it("Σ chuỗi ngày mỗi kênh = cả kỳ (doanh thu, lợi nhuận, quảng cáo, tín dụng, số đơn) — kể cả ngày tín dụng không có chi tiêu", () => {
    expect(so.chuoiNgay.ngay).toHaveLength(30);
    expect(so.chuoiNgay.ngay[0]).toBe("2026-06-01");
    expect(so.chuoiNgay.ngay[29]).toBe("2026-06-30");
    for (const k of so.kenhPhatSinh) {
      const b = so.theoKenh.get(k.id)!;
      const diem = so.chuoiNgay.theoKenh.get(k.id)!;
      expect(diem.map((d) => d.ngay)).toEqual(so.chuoiNgay.ngay);
      const tong = (f: (d: (typeof diem)[number]) => number) => diem.reduce((s, d) => s + f(d), 0);
      expect(tong((d) => d.doanhThu), k.id).toBe(b.revenue - b.voucher);
      expect(tong((d) => d.loiNhuan), k.id).toBe(b.netProfit);
      expect(tong((d) => d.quangCao), k.id).toBe(b.ads);
      expect(tong((d) => d.tinDungTang), k.id).toBe(b.adsTinDungTang);
      expect(tong((d) => d.soDon), k.id).toBe(b.orderCount);
    }
    const tiktok = so.chuoiNgay.theoKenh.get("tiktok")!;
    // 12/6 có tín dụng 40.000 nhưng không có chi tiêu TikTok ⇒ trừ 0 (không dời sang ngày khác).
    expect(tiktok.find((d) => d.ngay === "2026-06-12")?.tinDungTang).toBe(0);
    expect(tiktok.find((d) => d.ngay === "2026-06-10")?.tinDungTang).toBe(200_000);
    // Đơn 23:30 ngày 20/6 giờ VN nằm đúng ngày 20.
    expect(so.chuoiNgay.theoKenh.get("shopee")!.find((d) => d.ngay === "2026-06-20")?.soDon).toBe(1);
  });

  it("chi phí khác theo danh mục: Σ = shipping + packaging + returnBom + other của kênh; không ads/cố định/lãi vay/nhập hàng", () => {
    for (const k of so.kenhPhatSinh) {
      const b = so.theoKenh.get(k.id)!;
      const ds = so.chiPhiKhacTheoKenh.get(k.id) ?? [];
      expect(ds.reduce((s, d) => s + d.soTien, 0), k.id).toBe(b.shipping + b.packaging + b.returnBom + b.other);
      for (const ten of ["Quảng cáo", "Mặt bằng-cố định", "Lãi vay", "Nhập hàng"]) expect(ds.map((d) => d.nhan)).not.toContain(ten);
    }
    expect(so.chiPhiKhacTheoKenh.get("shopee")?.map((d) => d.nhan).sort()).toEqual(
      ["Đóng gói", "Khác", "Quà tặng khách (test kênh)"].sort()
    );
  });
});

describe("cầu nối lợi nhuận ròng trên cùng lần đọc", () => {
  it("phần dư = 0; lợi nhuận ròng = calcPnl(range).netProfit; dòng con đúng nguồn", () => {
    const cn = cauNoiLoiNhuanRong({
      t: so.t,
      loiNhuanRongTruoc: 0,
      kenh: so.kenhPhatSinh.map((k) => ({ thongTin: k, b: so.theoKenh.get(k.id)! })),
      chiPhiKhongGanKenh: so.chiPhiKhongGanKenh,
    });
    expect(cn.chenhLechChuaGiaiThich).toBe(0);
    expect(cn.loiNhuanRong).toBe(t.netProfit);
    expect(cn.thuNhapTaiChinh).toBe(t.financialIncome);
    expect(cn.tongLoiNhuanCacKenh - cn.chiPhiChung + cn.thuNhapTaiChinh).toBe(t.netProfit);
    expect(cn.kenh.map((k) => k.id)).toEqual(["shopee", "tiktok", "facebook", "website", "direct"]);
    expect(cn.kenh.find((k) => k.id === "website")?.daTat).toBe(true);

    const dong = new Map(cn.dongChiPhiChung.map((d) => [d.khoa, d]));
    expect(dong.get("co-dinh")?.soTien).toBe(t.fixed);
    expect(dong.get("lai-vay")?.soTien).toBe(t.interest);
    // Không gắn kênh: ads META + ads TikTok không gắn kênh + Khác — KHÔNG nhập hàng / cố định / lãi vay.
    expect(dong.get("khong-gan-kenh")?.con.map((c) => c.nhan).sort()).toEqual(["Khác", "Quảng cáo"].sort());
    const tinDungKenh = so.kenhPhatSinh.reduce((s, k) => s + so.theoKenh.get(k.id)!.adsTinDungTang, 0);
    expect(dong.get("dieu-chinh-tin-dung")?.soTien).toBe(tinDungKenh - t.adsTinDungTang);
    expect(dong.get("dieu-chinh-tin-dung")?.soTien).not.toBe(0);
  });
});
