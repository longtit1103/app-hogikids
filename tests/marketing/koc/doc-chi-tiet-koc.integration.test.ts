/** Ngăn chi tiết một KOC: số của KOC, sản phẩm, đơn, và số TikTok quyết toán (chỉ để xem, không vào lãi). */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { docChiTietKoc } from "@/lib/reports/marketing/koc/doc-chi-tiet-koc";
import { docDuLieuTabKoc } from "@/lib/reports/marketing/koc/doc-du-lieu-tab-koc";
import { layQuyetToanDon } from "@/lib/reports/tiktok-quyet-toan-don";

import { seedReference } from "../../helpers/test-db";
import { ghiSql } from "./ghi-sql";
import { donSachKoc, luc, NOW, seedBoChung, taoDongKoc, taoDonKoc, taoGiaoDich, taoLuotDongBo, TEN_KHACH } from "./seed-koc";

const CO_QUYEN = { coQuyenGiaVon: true };
const KHONG_QUYEN = { coQuyenGiaVon: false };
const KY = { from: luc("2026-12-01T00:00:00"), to: luc("2026-12-31T23:59:59.999") };
const doc = (koc: string, quyen = CO_QUYEN) => docChiTietKoc(koc, KY, NOW, quyen);

beforeAll(seedReference, 60_000);
beforeEach(donSachKoc);
afterAll(async () => {
  await donSachKoc();
  await prisma.$disconnect();
});

/** Đơn hoàn hết: bản cũ + bản mới của một giao dịch, một lần điều chỉnh thiếu `type`, một dòng quảng cáo phải bỏ. */
async function seedQuyetToan(): Promise<void> {
  const chinh = (phi: string, st: string) => ({
    order_id: "HOAN-CO-PHI", type: "ORDER", revenue_amount: "0", fee_tax_amount: phi, shipping_cost_amount: "-300",
    adjustment_amount: "0", settlement_amount: st,
    fee_tax_breakdown: { affiliate_commission_amount: "-12000", affiliate_commission_amount_before_pit: "-13000" },
  });
  await taoGiaoDich({ id: "T1", fetchedAt: "2026-12-20T02:00:00", payload: chinh("-21500", "-21800") });
  await taoGiaoDich({ id: "T1", fetchedAt: "2026-12-19T02:00:00", payload: chinh("-99999", "-100299") });
  await taoGiaoDich({
    id: "T2",
    payload: { order_id: "HOAN-CO-PHI", adjustment_amount: "-1000", settlement_amount: "-1000", fee_tax_breakdown: { fee: { affiliate_ads_commission_amount: "-500" } } },
  });
  await taoGiaoDich({ id: "T3", payload: { order_id: "HOAN-CO-PHI", type: "GMV_PAYMENT_FOR_TIKTOK_ADS", settlement_amount: "-777", fee_tax_amount: "-777" } });
  await taoGiaoDich({
    id: "T4",
    payload: { order_id: "HL-VIDEO", type: "ORDER", revenue_amount: "285000", fee_tax_amount: "-40000", shipping_cost_amount: "-2000", settlement_amount: "243000" },
  });
  await taoGiaoDich({
    id: "T5",
    payload: {
      order_id: "HAI-KOC", type: "ORDER", revenue_amount: "abc", fee_tax_amount: null, shipping_cost_amount: "", adjustment_amount: "1e5",
      settlement_amount: { la: 1 }, fee_tax_breakdown: { affiliate_commission_amount: "NaN" },
    },
  });
}

describe("docChiTietKoc", () => {
  it("số của KOC trùng dòng trong bảng; sản phẩm đếm đúng cái bán được và đơn hoàn", async () => {
    await seedBoChung();
    const ct = (await doc("koc_a"))!;
    const tab = await docDuLieuTabKoc(KY, NOW, CO_QUYEN);
    expect(ct.nay).toEqual(tab.nay.koc.find((k) => k.koc === "koc_a"));
    expect(ct.nay).toMatchObject({ don: 4, donHopLe: 2, hoan: 2, kenhChinh: "koc-video" });
    expect(ct.don.map((d) => d.maDon)).toEqual(["HAI-KOC", "HOAN-CHUA-CHOT", "HOAN-CO-PHI", "HL-VIDEO"]);
    // Đơn hoàn có hai dòng "Váy hoa" chỉ là MỘT đơn hoàn.
    expect(ct.sanPham).toEqual([
      { ten: "Váy hoa", daBan: 3, biHoan: 1 },
      { ten: "Áo nỉ", daBan: 2, biHoan: 1 },
    ]);
    expect(JSON.stringify(ct)).not.toContain(TEN_KHACH);
  });

  it("quyết toán: bản mới nhất mỗi giao dịch, cộng mọi giao dịch của đơn, khớp ngăn chi tiết đơn hàng", async () => {
    await seedBoChung();
    await seedQuyetToan();
    const qt = Object.fromEntries((await doc("koc_a"))!.don.map((d) => [d.maDon, d.quyetToan]));
    expect(qt).toEqual({
      "HOAN-CO-PHI": { doanhThu: 0, phi: -21_500, hoaHong: -12_500, ship: -300, rong: -22_800 },
      "HL-VIDEO": { doanhThu: 285_000, phi: -40_000, hoaHong: 0, ship: -2_000, rong: 243_000 },
      "HAI-KOC": { doanhThu: 0, phi: 0, hoaHong: 0, ship: 0, rong: 0 },
      "HOAN-CHUA-CHOT": null,
    });
    for (const ma of ["HOAN-CO-PHI", "HL-VIDEO"]) {
      const don = (await layQuyetToanDon(ma))!;
      expect(qt[ma]).toMatchObject({ doanhThu: don.doanhThu, phi: don.phiVaThue, ship: don.shipNet, rong: don.settlement });
    }
    expect(await layQuyetToanDon("HOAN-CHUA-CHOT")).toBeNull();
  });

  it("hoa hồng quyết toán: khoá lặp ở nhiều tầng chỉ tính tầng nông nhất; chỉ có ở tầng sâu vẫn tính", async () => {
    const [CHUAN, ADS] = ["affiliate_commission_amount", "affiliate_ads_commission_amount"];
    const ca: [string, Record<string, unknown>, number][] = [
      ["HAI-TANG", { fee_tax_breakdown: { [CHUAN]: "-12000", fee: { [CHUAN]: "-12000" } } }, -12_000],
      ["SKU", { fee_tax_breakdown: { fee: { [CHUAN]: "-12000" } }, skus: [{ chi_tiet: { phi: { [CHUAN]: "-7000" } } }, { chi_tiet: { phi: { [CHUAN]: "-5000" } } }] }, -12_000],
      ["CHI-SAU", { a: { b: [{ c: { [CHUAN]: "-900" } }] } }, -900],
      ["MANG", { skus: [{ [CHUAN]: "-7000" }, { [CHUAN]: "-5000" }] }, -12_000],
      ["HAI-KHOA", { fee_tax_breakdown: { [CHUAN]: "-100", fee: { [CHUAN]: "-100", [ADS]: "-30" } } }, -130],
      ["DI", { fee_tax_breakdown: { [CHUAN]: "abc", [ADS]: null } }, 0],
      ["KIEU-SO", { fee_tax_breakdown: { [CHUAN]: -40 } }, -40],
    ];
    for (const [ma, payload] of ca) {
      await taoDonKoc({ ma, luc: "2026-12-10T09:00:00", tien: 100_000 });
      await taoDongKoc({ don: ma, koc: "k", gia: "1" });
      await taoGiaoDich({ id: `G-${ma}`, payload: { order_id: ma, type: "ORDER", ...payload } });
    }
    const { don } = (await doc("k"))!;
    expect(Object.fromEntries(don.map((d) => [d.maDon, d.quyetToan!.hoaHong]))).toEqual(Object.fromEntries(ca.map(([ma, , so]) => [ma, so])));
    expect(Object.keys(don[0].quyetToan!).sort()).toEqual(["doanhThu", "hoaHong", "phi", "rong", "ship"]);
  });

  it("quyết toán không làm đổi lãi", async () => {
    await seedBoChung();
    const truoc = (await doc("koc_a"))!.nay;
    await seedQuyetToan();
    expect((await doc("koc_a"))!.nay).toEqual(truoc);
  });

  it("không có quyền: quyết toán null và không đọc bảng quyết toán lẫn giá vốn", async () => {
    await seedBoChung();
    await seedQuyetToan();
    const { kq, sql } = await ghiSql(() => doc("koc_a", KHONG_QUYEN));
    expect(kq!.don.every((d) => d.quyetToan === null && d.tien === null)).toBe(true);
    expect([kq!.nay.tien, kq!.truoc!.tien]).toEqual([null, null]);
    expect(sql.filter((s) => /RawTiktokShopTransaction|costPrice|returnedFee/.test(s))).toEqual([]);
    expect((await ghiSql(() => doc("koc_a"))).sql.some((s) => s.includes("RawTiktokShopTransaction"))).toBe(true);
  });

  it("KOC chỉ có đơn ở kỳ trước ⇒ null", async () => {
    await taoDonKoc({ ma: "CU", luc: "2026-11-10T09:00:00", tien: 50_000 });
    await taoDongKoc({ don: "CU", koc: "koc_cu", gia: "50000" });
    expect(await doc("koc_cu")).toBeNull();
  });

  it("KOC không có đơn trong kỳ ⇒ null; nhóm không báo tên mở được bằng chuỗi rỗng", async () => {
    await seedBoChung();
    expect(await doc("khong_ai")).toBeNull();
    expect(await doc("")).toBeNull();
    await taoDonKoc({ ma: "VO-DANH", luc: "2026-12-10T09:00:00", tien: 100_000 });
    await taoDongKoc({ don: "VO-DANH", koc: "", gia: "1" });
    expect((await doc(""))!.don.map((d) => d.maDon)).toEqual(["VO-DANH"]);
  });

  it("kỳ trước: có đơn ⇒ số thật; không có đơn ⇒ số 0; không so được vì trước 01/04/2026 ⇒ null", async () => {
    await seedBoChung();
    expect((await doc("koc_a"))!.truoc).toMatchObject({ don: 0, tien: { lai: 0 } });
    await taoDonKoc({ ma: "TRUOC", luc: "2026-11-10T09:00:00", tien: 50_000, phi: 5_000 });
    await taoDongKoc({ don: "TRUOC", koc: "koc_a", gia: "50000" });
    expect((await doc("koc_a"))!.truoc).toMatchObject({ don: 1, doanhThu: 50_000, tien: { lai: 45_000 } });
    await taoDonKoc({ ma: "THANG4", luc: "2026-04-10T09:00:00", tien: 50_000 });
    await taoDongKoc({ don: "THANG4", koc: "koc_a", gia: "50000" });
    const thang4 = { from: luc("2026-04-01T00:00:00"), to: luc("2026-04-30T23:59:59.999") };
    expect((await docChiTietKoc("koc_a", thang4, NOW, CO_QUYEN))!.truoc).toBeNull();
  });

  it("kỳ trước của ngăn lấy đúng từ ngày đầu tới hết số ngày đã có dữ liệu KOC, trùng bảng", async () => {
    await taoLuotDongBo("2026-12-24T02:30:00"); // phủ tới 23/12 ⇒ 23 ngày đầu của tháng 11
    await taoDonKoc({ ma: "NAY", luc: "2026-12-10T09:00:00", tien: 9_000 });
    await taoDongKoc({ don: "NAY", koc: "k", gia: "1" });
    const truoc: [string, string, number][] = [
      ["NGOAI-DAU", "2026-10-31T23:59:59.999", 1_000],
      ["NGAY-DAU", "2026-11-01T00:00:00", 20],
      ["NGAY-CUOI", "2026-11-23T23:59:59.999", 300],
      ["NGOAI-CUOI", "2026-11-24T00:00:00", 4_000],
    ];
    for (const [ma, luc, tien] of truoc) {
      await taoDonKoc({ ma, luc, tien });
      await taoDongKoc({ don: ma, koc: "k", gia: "1" });
    }
    const ct = (await doc("k"))!;
    expect(ct.truoc).toMatchObject({ don: 2, doanhThu: 320 });
    expect((await docDuLieuTabKoc(KY, NOW, CO_QUYEN)).truocCungSoNgay!.koc).toMatchObject([ct.truoc!]);
  });

  it("cả kỳ chưa có ngày nào phủ tới ⇒ ngăn không so kỳ trước", async () => {
    await taoLuotDongBo("2026-12-24T02:30:00");
    for (const n of ["2026-12-23", "2026-12-24"]) {
      await taoDonKoc({ ma: n, luc: `${n}T09:00:00`, tien: 1_000 });
      await taoDongKoc({ don: n, koc: "k", gia: "1" });
    }
    const homNay = { from: luc("2026-12-24T00:00:00"), to: luc("2026-12-24T23:59:59.999") };
    expect(await docChiTietKoc("k", homNay, NOW, CO_QUYEN)).toMatchObject({ nay: { don: 1 }, truoc: null });
  });

  it("số truy vấn không tăng theo số đơn", async () => {
    const them = async (tu: number, den: number) => {
      for (let i = tu; i < den; i++) {
        await taoDonKoc({ ma: `N${i}`, luc: "2026-12-10T09:00:00", tien: 100_000, hang: [{ variantId: null, sku: "x", ten: "x", soLuong: 1 }] });
        await taoDongKoc({ don: `N${i}`, koc: "k", gia: "1" });
        await taoGiaoDich({ id: `G${i}`, payload: { order_id: `N${i}`, type: "ORDER", revenue_amount: "1" } });
      }
    };
    await them(0, 1);
    await doc("k"); // làm ấm bộ nhớ đệm cấu hình shop để hai lượt đếm như nhau
    const mot = await ghiSql(() => doc("k"));
    await them(1, 12);
    const nhieu = await ghiSql(() => doc("k"));
    expect(mot.sql.length).toBeGreaterThan(0);
    expect([nhieu.kq!.don.length, nhieu.sql.length]).toEqual([12, mot.sql.length]);
  });
});
