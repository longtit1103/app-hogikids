/**
 * Diễn giải số kênh xuống từng phần — mọi Σ khớp `calcPnl(range, { channelId })` TỪNG ĐỒNG:
 *  - lãi sản phẩm (phân bổ doanh thu + phí sàn về dòng, phần dư lớn nhất, đơn hoàn/huỷ bị loại, đơn không dòng
 *    hàng, trọng số 0, giá vốn null/0); bản che không đọc giá vốn;
 *  - phí sàn từng khoản (đơn bù, đơn trống chi tiết, kênh ước phí %);
 *  - lãi trước quảng cáo từng đơn; đếm trạng thái đơn; tách hoàn/huỷ.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { demTrangThaiDon } from "@/lib/kenh/dem-trang-thai-don";
import { laiTruocQuangCaoDon } from "@/lib/kenh/lai-truoc-quang-cao-don";
import { docPhiSanTungKhoan } from "@/lib/kenh/phi-san-tung-khoan-kenh";
import { docSoLieuKenh } from "@/lib/kenh/doc-so-lieu-kenh";
import { prisma } from "@/lib/prisma";
import { getOrderListPage } from "@/lib/queries/orders";
import { hoanHuyTach } from "@/lib/reports/hoan-huy-tach";
import { DON_KHONG_DONG_HANG_ID, laiSanPhamTheoKenh } from "@/lib/reports/lai-san-pham-theo-kenh";
import { calcPnl } from "@/lib/reports/pnl";
import { UNMATCHED_PRODUCT_ID } from "@/lib/reports/product-report";

import { seedReference, truncateBusinessTables } from "../helpers/test-db";
import { CHE, DAY, nhanhChe, nhanhDay } from "../helpers/nhanh-quyen-gia-von";
import { donSoLieuKenh, KY_TRUOC, RANGE, seedSoLieuKenh } from "./seed-so-lieu-kenh";

const KENH = ["shopee", "tiktok", "facebook", "website", "direct"] as const;

beforeAll(async () => {
  await seedReference();
  await truncateBusinessTables();
  await seedSoLieuKenh();
}, 60_000);

afterAll(async () => {
  await truncateBusinessTables();
  await donSoLieuKenh();
  await prisma.$disconnect();
});

describe("laiSanPhamTheoKenh", () => {
  it("mỗi kênh: Σ doanh thu = revenue − voucher, Σ phí sàn, Σ giá vốn, Σ lãi = revenue − voucher − platformFee − cogs", async () => {
    const kq = nhanhDay(await laiSanPhamTheoKenh(RANGE, [...KENH], DAY));
    for (const k of KENH) {
      const b = await calcPnl(RANGE, { channelId: k });
      const ds = kq.theoKenh.get(k) ?? [];
      const tong = (f: (d: (typeof ds)[number]) => number) => ds.reduce((s, d) => s + f(d), 0);
      expect(tong((d) => d.doanhThu), k).toBe(b.revenue - b.voucher);
      expect(tong((d) => d.phiSan), k).toBe(b.platformFee);
      expect(tong((d) => d.giaVon), k).toBe(b.cogs);
      expect(tong((d) => d.lai), k).toBe(b.revenue - b.voucher - b.platformFee - b.cogs);
    }
  });

  it("đơn 3 dòng số lẻ (itemsTotal ≠ Σ dòng): phần dư lớn nhất, đúng từng đồng", async () => {
    const shopee = nhanhDay(await laiSanPhamTheoKenh(RANGE, ["shopee"], DAY)).theoKenh.get("shopee")!;
    // Đơn S1: doanh thu 101.107 − 3.333 = 97.774; phí 12.347; trọng số 33.333 / 44.443 / 23.329 (Σ 101.105).
    // Dòng QS-1 của S1 cộng chung với đơn S3 (60.000 doanh thu, 7.000 phí) — tách bằng hiệu.
    const ao = shopee.find((d) => d.ten === "Áo thun bé")!;
    const quan = shopee.find((d) => d.ten === "Quần short")!;
    expect(ao.doanhThu + (quan.doanhThu - 60_000)).toBe(97_774);
    expect(ao.phiSan + (quan.phiSan - 7_000)).toBe(12_347);
    // Phần nguyên 32.234 / 42.978 / 22.560 (Σ 97.772), phần lẻ ,81 / ,78 / ,40 ⇒ dư 2 về dòng 1 và 2
    // ⇒ Áo = 32.235 + 42.979, Quần (dòng 3) giữ 22.560.
    expect(ao.doanhThu).toBe(32_235 + 42_979);
    expect(quan.doanhThu).toBe(22_560 + 60_000);
    expect(ao.soLuong).toBe(3);
    expect(ao.sku).toBe("AO-2"); // SKU bán nhiều nhất
    // AO-2 giá vốn 0 ⇒ lãi sản phẩm không tin được; giá vốn chỉ phần AO-1.
    expect(ao.chuaCoGiaVon).toBe(true);
    expect(ao.giaVon).toBe(30_017);
    expect(quan.chuaCoGiaVon).toBe(false);
    expect(quan.giaVon).toBe(5 * 12_349);
    // Đơn hoàn S2 (Áo, 50.000) bị loại.
    expect(shopee.some((d) => d.doanhThu === 50_000)).toBe(false);
  });

  it("dòng không khớp biến thể, đơn không dòng hàng, trọng số 0 ⇒ theo số lượng", async () => {
    const kq = nhanhDay(await laiSanPhamTheoKenh(RANGE, ["tiktok", "direct"], DAY));
    const la = kq.theoKenh.get("tiktok")!.find((d) => d.productId === UNMATCHED_PRODUCT_ID)!;
    expect(la.chuaCoGiaVon).toBe(true);
    expect(la.giaVon).toBe(0);
    expect(la.sku).toBeNull();
    const direct = kq.theoKenh.get("direct")!;
    const khongDong = direct.find((d) => d.productId === DON_KHONG_DONG_HANG_ID)!;
    expect(khongDong.doanhThu).toBe(25_000);
    expect(khongDong.chuaCoGiaVon).toBe(true);
    // Đơn D2 9.999, trọng số giá trị = 0 ⇒ theo số lượng 1 : 2 ⇒ 3.333 / 6.666.
    expect(direct.find((d) => d.ten === "Quần short")?.doanhThu).toBe(3_333);
    expect(direct.find((d) => d.ten === "Mũ vải")?.doanhThu).toBe(6_666);
    // Đơn huỷ T3 (Mũ, 20.000) bị loại khỏi TikTok.
    const mu = kq.theoKenh.get("tiktok")!.find((d) => d.ten === "Mũ vải")!;
    expect(mu.soLuong).toBe(3); // T1 ×2 + T2 ×1
  });

  it("bản che: không trường phí/giá vốn/lãi; doanh thu + số lượng giữ nguyên", async () => {
    const day = nhanhDay(await laiSanPhamTheoKenh(RANGE, ["shopee"], DAY)).theoKenh.get("shopee")!;
    const che = nhanhChe(await laiSanPhamTheoKenh(RANGE, ["shopee"], CHE)).theoKenh.get("shopee")!;
    for (const d of che) expect(Object.keys(d).sort()).toEqual(["doanhThu", "productId", "sku", "soLuong", "ten"]);
    expect(che.map((d) => [d.productId, d.doanhThu, d.soLuong])).toEqual(day.map((d) => [d.productId, d.doanhThu, d.soLuong]));
  });
});

describe("phí sàn từng khoản", () => {
  it("Σ dòng = phí sàn kênh TỪNG ĐỒNG cả hai kỳ (đơn bù, đơn trống chi tiết, kênh ước phí %)", async () => {
    const [nay, truoc] = await Promise.all([docSoLieuKenh(RANGE), docSoLieuKenh(KY_TRUOC)]);
    for (const k of nay.kenhPhatSinh) {
      const bNay = await calcPnl(RANGE, { channelId: k.id });
      const bTruoc = await calcPnl(KY_TRUOC, { channelId: k.id });
      const ds = await docPhiSanTungKhoan(k, { range: RANGE, platformFee: bNay.platformFee }, { range: KY_TRUOC, platformFee: bTruoc.platformFee });
      expect(ds.reduce((s, d) => s + d.nay, 0), k.id).toBe(bNay.platformFee);
      expect(ds.reduce((s, d) => s + d.truoc, 0), k.id).toBe(bTruoc.platformFee);
      if (bNay.platformFee === 0 && bTruoc.platformFee === 0) expect(ds, k.id).toEqual([]);
    }
    expect(truoc.theoKenh.size).toBeGreaterThan(0);
    const tiktok = nay.moiKenh.find((k) => k.id === "tiktok")!;
    const bT = await calcPnl(RANGE, { channelId: "tiktok" });
    const dsT = await docPhiSanTungKhoan(tiktok, { range: RANGE, platformFee: bT.platformFee }, { range: KY_TRUOC, platformFee: 0 });
    expect(dsT.find((d) => d.khoa === "don-bu")?.nay).toBe(2_500);
    // T1 thiếu 1.100 so tổng + T4 trống chi tiết 4.400.
    expect(dsT.find((d) => d.khoa === "chua-co-chi-tiet")?.nay).toBe(1_100 + 4_400);
    const web = nay.moiKenh.find((k) => k.id === "website")!;
    const dsW = await docPhiSanTungKhoan(web, { range: RANGE, platformFee: 4_000 }, { range: KY_TRUOC, platformFee: 0 });
    expect(dsW).toEqual([expect.objectContaining({ khoa: "uoc-tinh-theo-kenh", nay: 4_000, truoc: 0 })]);
  });
});

describe("đơn hàng của kênh", () => {
  it("lãi trước quảng cáo: đơn hợp lệ = doanh thu − phí − giá vốn; đơn hoàn = −returnedFee; Σ = grossProfit − returnedOrderFee", async () => {
    for (const k of KENH) {
      const b = await calcPnl(RANGE, { channelId: k });
      const trang = await getOrderListPage({ channels: [k], from: RANGE.from, to: new Date(2026, 5, 30, 23, 59, 59, 999), page: 1 });
      expect(trang.total).toBeLessThanOrEqual(20);
      const lai = await laiTruocQuangCaoDon(trang.rows.map((r) => r.id), DAY);
      expect(lai.size).toBe(trang.rows.length);
      expect([...lai.values()].reduce((s, x) => s + x, 0), k).toBe(b.grossProfit - b.returnedOrderFee);
    }
    const don = await prisma.order.findMany({ where: { pancakeId: { in: ["KT-S2", "KT-T4"] } }, select: { id: true, pancakeId: true } });
    const lai = await laiTruocQuangCaoDon(don.map((d) => d.id), DAY);
    const id = (p: string) => don.find((d) => d.pancakeId === p)!.id;
    expect(lai.get(id("KT-S2"))).toBe(-8_011);
    expect(lai.get(id("KT-T4"))).toBe(44_000 - 4_400 - 12_349);
  });

  it("đếm trạng thái: cùng bộ lọc getOrderListPage (kỳ + kênh + q), Σ = tổng, mọi trạng thái có khoá", async () => {
    const to = new Date(2026, 5, 30, 23, 59, 59, 999);
    for (const q of ["", "KT-T"]) {
      const dem = await demTrangThaiDon({ kenhId: "tiktok", from: RANGE.from, to, q });
      const trang = await getOrderListPage({ channels: ["tiktok"], from: RANGE.from, to, page: 1, q });
      expect(dem.tatCa).toBe(trang.total);
      for (const s of ["PENDING", "SHIPPING", "COMPLETED", "RETURNED", "CANCELLED"] as const) {
        const theo = await getOrderListPage({ channels: ["tiktok"], from: RANGE.from, to, page: 1, q, statuses: [s] });
        expect(dem.theoTrangThai[s], s).toBe(theo.total);
      }
    }
    const khong = await demTrangThaiDon({ kenhId: "tiktok", from: RANGE.from, to, q: "khong-co-ma-nay" });
    expect(khong.tatCa).toBe(0);
  });

  it("tách hoàn/huỷ: Σ ba nhóm = returnBomOrderCount", async () => {
    for (const k of KENH) {
      const b = await calcPnl(RANGE, { channelId: k });
      const h = await hoanHuyTach(RANGE, { channelId: k });
      expect(h.hoan.soDon + h.huy.soDon + h.khongRoMa.soDon, k).toBe(b.returnBomOrderCount);
    }
    const s = await hoanHuyTach(RANGE, { channelId: "shopee" });
    expect(s.hoan.soDon).toBe(1);
    const t = await hoanHuyTach(RANGE, { channelId: "tiktok" });
    expect(t.khongRoMa.soDon).toBe(1);
  });
});
