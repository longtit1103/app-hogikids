/**
 * Đọc đơn TikTok kèm nhãn KOC. Lời khai chính: Σ mọi đơn ở đây = Lãi/Lỗ kênh TikTok, TỪNG ĐỒNG — lệch là trang Marketing
 * và mục Kênh nói hai số lãi cho cùng một kỳ.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { DonNguon } from "@/lib/marketing/koc/kieu-du-lieu-koc";
import { tongHopKoc } from "@/lib/marketing/koc/tong-hop-koc";
import { prisma } from "@/lib/prisma";
import { hoanHuyTach } from "@/lib/reports/hoan-huy-tach";
import { docDonKoc } from "@/lib/reports/marketing/koc/doc-don-koc";
import { docKhoangPhuKoc } from "@/lib/reports/marketing/koc/khoang-phu-koc";
import { calcPnl } from "@/lib/reports/pnl";

import { seedReference } from "../../helpers/test-db";
import { ghiSql } from "./ghi-sql";
import { donSachKoc, NOW, RANGE, seedBoChung, taoDongKoc, taoDonKoc, TEN_KHACH } from "./seed-koc";

const CO_QUYEN = { coQuyenGiaVon: true };
const KHONG_QUYEN = { coQuyenGiaVon: false };
const doc = async (quyen = CO_QUYEN, range = RANGE) => docDonKoc(range, quyen, await docKhoangPhuKoc(NOW));
const theoMa = (ds: DonNguon[]) => Object.fromEntries(ds.map((d) => [d.maDon, d]));

beforeAll(seedReference, 60_000);
beforeEach(donSachKoc);
afterAll(async () => {
  await donSachKoc();
  await prisma.$disconnect();
});

describe("docDonKoc trên bộ chung", () => {
  beforeEach(async () => {
    await seedBoChung();
  });

  it("tổng mọi đơn = Lãi/Lỗ kênh TikTok, từng đồng", async () => {
    const { tong, nhom } = tongHopKoc(await doc());
    const pnl = await calcPnl(RANGE, { channelId: "tiktok" });
    expect(tong.donHopLe).toBe(pnl.orderCount);
    expect(tong.don).toBe(pnl.orderCount + pnl.returnBomOrderCount);
    expect(tong.doanhThu).toBe(pnl.revenue - pnl.voucher);
    expect(tong.tien!.phiSan).toBe(pnl.platformFee);
    expect(tong.tien!.giaVon).toBe(pnl.cogs);
    expect(tong.tien!.matViHoan).toBe(pnl.returnedOrderFee);
    expect(tong.tien!.lai).toBe(pnl.grossProfit - pnl.returnedOrderFee);
    // Số tính tay, để hai vế cùng sai như nhau cũng lộ.
    expect(tong).toMatchObject({ don: 10, donHopLe: 6, doanhThu: 995_000, hoaHong: 12_000, hoan: 2, huy: 2, khongRo: 1 });
    expect(tong.tien).toEqual({ lai: 688_500, phiSan: 112_000, giaVon: 170_000, matViHoan: 24_500, donChuaChotPhi: 1, donThieuGiaVon: 2 });
    expect(nhom.reduce((s, n) => s + n.tien!.lai, 0)).toBe(688_500);
  });

  it("hoàn / hủy cùng luật phân loại với mục Kênh", async () => {
    const { tong } = tongHopKoc(await doc());
    const kenh = await hoanHuyTach(RANGE, { channelId: "tiktok" });
    expect(tong.hoan).toBe(kenh.hoan.soDon);
    expect(tong.huy).toBe(kenh.huy.soDon + kenh.khongRoMa.soDon);
    expect(tong.khongRo).toBe(kenh.khongRoMa.soDon);
  });

  it("mỗi đơn vào đúng nhóm, đúng KOC, đúng kết cục", async () => {
    const d = theoMa(await doc());
    expect(Object.fromEntries(Object.values(d).map((x) => [x.maDon, [x.nhom, x.koc, x.ketCuc]]))).toEqual({
      "HL-VIDEO": ["koc-video", "koc_a", "hop-le"],
      "HL-KHONG": ["khong-koc", null, "hop-le"],
      "HOAN-CO-PHI": ["koc-video", "koc_a", "hoan"],
      "HOAN-CHUA-CHOT": ["koc-live", "koc_a", "hoan"],
      HUY: ["khong-koc", null, "huy"],
      "HUY-LA": ["khong-koc", null, "khong-ro"],
      "THIEU-GIA-VON": ["koc-gian-hang", "koc_b", "hop-le"],
      "KHONG-BIEN-THE": ["koc-khac", "koc_b", "hop-le"],
      "HAI-KOC": ["koc-video", "koc_a", "hop-le"],
      "HOM-NAY": ["chua-ro", null, "hop-le"],
    });
    expect(Object.values(d).filter((x) => x.nhieuKoc).map((x) => x.maDon)).toEqual(["HAI-KOC"]);
    expect(d["HOM-NAY"].ngay).toBe("2026-12-24");
  });

  it("đơn hoàn/hủy: doanh thu 0 nhưng vẫn có giá trị đơn và hoa hồng Pancake ghi", async () => {
    const d = theoMa(await doc());
    expect(d["HOAN-CO-PHI"]).toMatchObject({ doanhThu: 0, giaTriDon: 190_000, hoaHong: 5_000 });
    expect(d["HOAN-CO-PHI"].tien).toEqual({ lai: -21_500, phiSan: 0, giaVon: 0, matViHoan: 21_500, chuaChotPhi: false, thieuGiaVon: false });
    expect(d.HUY).toMatchObject({ doanhThu: 0, giaTriDon: 70_000 });
    expect(d["HL-VIDEO"]).toMatchObject({ doanhThu: 285_000, giaTriDon: 285_000, hoaHong: 12_000 });
    expect(d["HL-VIDEO"].sanPham).toEqual(expect.arrayContaining([{ ten: "Váy hoa", soLuong: 2 }, { ten: "Áo nỉ", soLuong: 1 }]));
  });

  it("cờ thiếu giá vốn bật ở cả hai kiểu thiếu; chưa chốt phí chỉ ở đơn hoàn có phí 0", async () => {
    const ds = await doc();
    expect(ds.filter((x) => x.tien!.thieuGiaVon).map((x) => x.maDon).sort()).toEqual(["KHONG-BIEN-THE", "THIEU-GIA-VON"]);
    expect(ds.filter((x) => x.tien!.chuaChotPhi).map((x) => x.maDon)).toEqual(["HOAN-CHUA-CHOT"]);
  });

  it("không có quyền: tien null, mọi thứ khác y hệt, và không câu SQL nào đọc giá vốn hay phí", async () => {
    const ds = await doc();
    const { kq: che, sql } = await ghiSql(() => doc(KHONG_QUYEN));
    expect(che.every((d) => d.tien === null)).toBe(true);
    expect(che).toEqual(ds.map((d) => ({ ...d, tien: null })));
    expect(sql.length).toBeGreaterThan(0);
    expect(sql.filter((s) => /costPrice|returnedFee|platformFeeEst|"Variant"/.test(s))).toEqual([]);
  });

  it("không đọc tên khách, không kéo cả payload đơn về app", async () => {
    const { kq, sql } = await ghiSql(() => doc());
    expect(sql.some((s) => s.includes("costPrice"))).toBe(true); // bộ ghi SQL thật sự thấy câu đọc đơn
    expect(sql.filter((s) => /customerName|"raw"/.test(s))).toEqual([]);
    expect(JSON.stringify(kq)).not.toContain(TEN_KHACH);
  });
});

describe("dòng đơn KOC của TikTok", () => {
  it("hai bản của cùng một dòng ⇒ lấy bản mới, kể cả khi bản cũ có giá trị lớn hơn", async () => {
    await taoDonKoc({ ma: "D1", luc: "2026-12-10T09:00:00", tien: 100_000 });
    await taoDongKoc({ don: "D1", koc: "moi", loai: "LIVE", gia: "1", fetchedAt: "2026-12-12T02:30:00" });
    await taoDongKoc({ don: "D1", koc: "cu", loai: "VIDEO", gia: "900000", fetchedAt: "2026-12-11T02:30:00" });
    expect((await doc())[0]).toMatchObject({ koc: "moi", nhom: "koc-live", nhieuKoc: false });
  });

  it("dòng của shop khác bị bỏ", async () => {
    await taoDonKoc({ ma: "D1", luc: "2026-12-10T09:00:00", tien: 100_000 });
    await taoDongKoc({ don: "D1", koc: "shop_la", gia: "100000", shopId: "999" });
    expect(await doc()).toMatchObject([{ koc: null, nhieuKoc: false }]);
  });

  it("thiếu tên hoặc tên không phải chữ ⇒ nhóm không báo tên; thiếu giá ⇒ thua dòng có giá", async () => {
    await taoDonKoc({ ma: "D1", luc: "2026-12-10T09:00:00", tien: 100_000 });
    await taoDongKoc({ don: "D1", koc: 123 });
    await taoDonKoc({ ma: "D2", luc: "2026-12-11T09:00:00", tien: 100_000 });
    await taoDongKoc({ don: "D2", sku: "s1", koc: "a" });
    await taoDongKoc({ don: "D2", sku: "s2", koc: "b", gia: "1" });
    const d = theoMa(await doc());
    expect([d.D1.koc, d.D2.koc]).toEqual(["", "b"]);
  });
});

describe("hoa hồng Pancake ghi", () => {
  it("không phải số hoặc thiếu ⇒ 0, không ném; có hoa hồng mà thiếu dòng TikTok ⇒ vẫn là đơn qua KOC", async () => {
    const hh = (v: unknown) => ({ advanced_platform_fee: { affiliate_commission: v } });
    const ca: [string, Record<string, unknown>][] = [
      ["CHUOI", hh("5000")],
      ["CHU", hh("abc")],
      ["NULL", hh(null)],
      ["DOI-TUONG", hh({ amount: 1 })],
      ["QUA-LON", hh(1e300)],
      ["PHI-NULL", { advanced_platform_fee: null }],
      ["TRONG", {}],
      ["LE", hh(1999.6)],
    ];
    for (const [ma, raw] of ca) await taoDonKoc({ ma, luc: "2026-12-10T09:00:00", tien: 100_000, raw });
    const d = theoMa(await doc());
    for (const [ma] of ca.slice(0, -1)) expect([ma, d[ma].hoaHong]).toEqual([ma, 0]);
    expect(d.LE).toMatchObject({ hoaHong: 2_000, nhom: "koc-khac", koc: "" });
  });
});

describe("biên kỳ", () => {
  it("lấy trọn ngày cuối và ngày đầu theo giờ VN, cùng biên với Lãi/Lỗ", async () => {
    // Đơn hoàn có hoa hồng: nhóm hoàn và hoa hồng đọc bằng câu riêng, hụt biên ở câu đó thì đơn thành "không rõ", hoa hồng 0.
    const hoan = { tien: 1_000, status: "RETURNED" as const, raw: { status: 4, advanced_platform_fee: { affiliate_commission: 700 } } };
    await taoDonKoc({ ...hoan, ma: "TRUOC", luc: "2026-11-30T23:59:59.999", phiHoan: 8 });
    await taoDonKoc({ ...hoan, ma: "DAU", luc: "2026-12-01T00:00:00", phiHoan: 1 });
    await taoDonKoc({ ...hoan, ma: "CUOI", luc: "2026-12-24T23:59:59.999", phiHoan: 2 });
    await taoDonKoc({ ...hoan, ma: "SAU", luc: "2026-12-25T00:00:00", phiHoan: 4 });
    const ds = await doc();
    expect(ds.map((d) => [d.maDon, d.ngay, d.ketCuc, d.hoaHong])).toEqual([
      ["CUOI", "2026-12-24", "hoan", 700],
      ["DAU", "2026-12-01", "hoan", 700],
    ]);
    expect(tongHopKoc(ds).tong.tien!.matViHoan).toBe(3);
    expect((await calcPnl(RANGE, { channelId: "tiktok" })).returnedOrderFee).toBe(3);
  });

  it("kỳ không có đơn ⇒ danh sách rỗng", async () => {
    expect(await doc()).toEqual([]);
  });
});
