/** Dữ liệu cả tab KOC: kỳ tính, kỳ so sánh, quảng cáo, và bản che cho người không có quyền giá vốn. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { docDuLieuTabKoc } from "@/lib/reports/marketing/koc/doc-du-lieu-tab-koc";
import { calcPnl } from "@/lib/reports/pnl";

import { seedReference } from "../../helpers/test-db";
import { ghiSql } from "./ghi-sql";
import { donSachKoc, luc, NOW, RANGE, seedBoChung, taoDongKoc, taoDonKoc, taoGiaoDich, taoLuotDongBo } from "./seed-koc";

const CO_QUYEN = { coQuyenGiaVon: true };
const KHONG_QUYEN = { coQuyenGiaVon: false };
const THANG_NAY = { from: luc("2026-12-01T00:00:00"), to: luc("2026-12-31T23:59:59.999") };
const thang = (dau: string, cuoi: string) => ({ from: luc(`${dau}T00:00:00`), to: luc(`${cuoi}T23:59:59.999`) });

/** 20 đơn: một KOC 8 đơn hoàn 3 (đủ vào danh sách cần xem lại), 12 KOC mỗi người một đơn. */
async function seedCanXemLai(): Promise<void> {
  for (let i = 0; i < 20; i++) {
    const hoan = i < 3;
    const ma = `D${i}`;
    await taoDonKoc({ ma, luc: "2026-12-10T09:00:00", tien: 100_000, status: hoan ? "RETURNED" : "COMPLETED", phiHoan: hoan ? 10_000 : 0, raw: hoan ? { status: 4 } : {} });
    await taoDongKoc({ don: ma, koc: i < 8 ? "nhieu" : `le_${i}`, gia: "100000" });
  }
}

/** Một đơn có một KOC. `hoan` ⇒ đơn hoàn, sàn giữ `phi`; không thì đơn hợp lệ với phí sàn `phi`. */
async function donCua(koc: string, ma: string, o: { tien: number; phi: number; hoan?: boolean }): Promise<void> {
  const tt = o.hoan ? { status: "RETURNED" as const, phiHoan: o.phi, raw: { status: 4 } } : { phi: o.phi };
  await taoDonKoc({ ma, luc: "2026-12-10T09:00:00", tien: o.tien, ...tt });
  await taoDongKoc({ don: ma, koc, gia: String(o.tien) });
}

const quyetToan = (ma: string, doanhThu: number, phi: number, dieuChinh = 0) =>
  taoGiaoDich({ id: `G-${ma}`, payload: { order_id: ma, type: "ORDER", revenue_amount: String(doanhThu), fee_tax_amount: String(phi), adjustment_amount: String(dieuChinh) } });

/** "lo_van_tra": 6 đơn, 3 đơn hoàn mà TikTok vẫn trả 91.000 mỗi đơn, lãi −60.000. "lo_it_hoan": 5 đơn, lãi −10.000. */
async function seedKocLo(): Promise<void> {
  for (let i = 0; i < 3; i++) {
    await donCua("lo_van_tra", `VT-BAN${i}`, { tien: 100_000, phi: 20_000 });
    await quyetToan(`VT-BAN${i}`, 100_000, -20_000); // đơn hợp lệ được trả tiền là chuyện thường, không được đếm
    await donCua("lo_van_tra", `VT-HOAN${i}`, { tien: 100_000, phi: 100_000, hoan: true });
    await quyetToan(`VT-HOAN${i}`, 100_000, -9_000);
  }
  for (let i = 0; i < 5; i++) await donCua("lo_it_hoan", `LO${i}`, { tien: 10_000, phi: 12_000 });
}

beforeAll(seedReference, 60_000);
beforeEach(donSachKoc);
afterAll(async () => {
  await donSachKoc();
  await prisma.$disconnect();
});

describe("docDuLieuTabKoc", () => {
  it("kẹp kỳ tính về hôm nay, so cùng kỳ tháng trước, và gộp đủ các khối", async () => {
    await seedBoChung();
    await taoDonKoc({ ma: "TRUOC", luc: "2026-11-24T23:00:00", tien: 50_000, phi: 5_000 });
    await taoDongKoc({ don: "TRUOC", koc: "koc_a", gia: "50000" });
    await taoDonKoc({ ma: "TRUOC-NGOAI-KY", luc: "2026-11-25T00:00:00", tien: 60_000 });
    await taoDonKoc({ ma: "NGAY-MAI", luc: "2026-12-25T08:00:00", tien: 70_000 });
    const d = await docDuLieuTabKoc(THANG_NAY, NOW, CO_QUYEN);
    expect(d.nay.tong).toMatchObject({ don: 10, donHopLe: 6 });
    expect(d.nay.donNhieuKoc).toBe(1);
    expect(d.truoc.tong).toMatchObject({ don: 1, doanhThu: 50_000 });
    expect(d.truoc.koc.map((k) => k.koc)).toEqual(["koc_a"]);
    expect(d.nhanKySoSanh).toBe("cùng kỳ tháng trước");
    expect(d.soSanhNhomDuoc).toBe(true);
    expect(d.khoangPhu.den).toBe("2026-12-23");
    expect(d.tiLeHoanChung).toBe(0.2);
    expect(d.canXemLai).toEqual([]); // KOC nhiều đơn nhất mới có 4 đơn
    expect(d.phuThuoc).toBeNull();
  });

  it("KOC đủ đơn và hoàn nhiều vào danh sách cần xem lại, kỳ đủ đơn thì nhắc phụ thuộc", async () => {
    await seedCanXemLai();
    const d = await docDuLieuTabKoc(THANG_NAY, NOW, CO_QUYEN);
    expect(d.canXemLai.map((k) => [k.koc, k.lyDo, k.mucHoan])).toEqual([["nhieu", ["hoan-nhieu"], "cao"]]);
    expect(d.phuThuoc).toEqual({ koc: "nhieu", don: 8, tongDon: 20 });
  });

  it("KOC đang lỗ vào danh sách kể cả khi không hoàn nhiều, lỗ nặng nhất lên đầu", async () => {
    await seedKocLo();
    const d = await docDuLieuTabKoc(THANG_NAY, NOW, CO_QUYEN);
    expect(d.canXemLai.map((k) => [k.koc, k.lyDo, k.tien!.lai])).toEqual([
      ["lo_van_tra", ["lo", "hoan-nhieu"], -60_000],
      ["lo_it_hoan", ["lo"], -10_000],
    ]);
  });

  it("đơn hoàn mà TikTok vẫn trả tiền: nêu số đơn và số tiền, không đổi lãi", async () => {
    await seedKocLo();
    const d = await docDuLieuTabKoc(THANG_NAY, NOW, CO_QUYEN);
    expect(d.canXemLai.map((k) => [k.koc, k.tiktokVanTra])).toEqual([
      ["lo_van_tra", { don: 3, tien: 273_000 }],
      ["lo_it_hoan", null],
    ]);
    for (const k of d.canXemLai) expect(k.tien).toEqual(d.nay.koc.find((x) => x.koc === k.koc)!.tien);
  });

  it("chỉ đếm đơn hoàn có doanh thu quyết toán VÀ tiền ròng dương", async () => {
    const ca: [string, number, number, number][] = [["A", 100_000, -100_000, 0], ["B", 50_000, -60_000, 0], ["C", 0, -5_000, 30_000], ["D", 100_000, -99_999, 0]];
    for (const [ma, dt, phi, dc] of ca) {
      await donCua("k", ma, { tien: 100_000, phi: 1_000, hoan: true });
      await quyetToan(ma, dt, phi, dc);
    }
    await donCua("k", "CHUA-QUYET-TOAN", { tien: 100_000, phi: 0, hoan: true });
    await taoDonKoc({ ma: "HUY", luc: "2026-12-10T09:00:00", tien: 100_000, status: "CANCELLED", raw: { status: 6 } });
    await taoDongKoc({ don: "HUY", koc: "k", gia: "1" });
    await quyetToan("HUY", 100_000, -1);
    const d = await docDuLieuTabKoc(THANG_NAY, NOW, CO_QUYEN);
    expect(d.canXemLai.map((k) => [k.koc, k.tiktokVanTra])).toEqual([["k", { don: 1, tien: 1 }]]);
  });

  it("đọc quyết toán MỘT lần cho cả danh sách; thiếu quyền hoặc không ai cần xem ⇒ không đọc, không có số", async () => {
    const soLanDoc = (sql: string[]) => sql.filter((s) => s.includes("RawTiktokShopTransaction")).length;
    expect(soLanDoc((await ghiSql(() => docDuLieuTabKoc(THANG_NAY, NOW, CO_QUYEN))).sql)).toBe(0);
    await seedKocLo();
    await seedCanXemLai();
    const du = await ghiSql(() => docDuLieuTabKoc(THANG_NAY, NOW, CO_QUYEN));
    expect([du.kq.canXemLai.length, soLanDoc(du.sql)]).toEqual([3, 1]);
    const che = await ghiSql(() => docDuLieuTabKoc(THANG_NAY, NOW, KHONG_QUYEN));
    expect(soLanDoc(che.sql)).toBe(0);
    expect(che.kq.canXemLai.map((k) => [k.koc, k.tiktokVanTra])).toEqual([["lo_van_tra", null], ["nhieu", null]]);
  });

  it("nhắc phụ thuộc: mẫu số gồm cả đơn của KOC không báo tên, và không bao giờ nêu nhóm đó", async () => {
    for (let i = 0; i < 20; i++) await donCua(i < 6 ? "a" : "", `P${i}`, { tien: 100_000, phi: 0 });
    expect((await docDuLieuTabKoc(THANG_NAY, NOW, CO_QUYEN)).phuThuoc).toEqual({ koc: "a", don: 6, tongDon: 20 });
    await donCua("", "P20", { tien: 100_000, phi: 0 }); // 6/21 dưới 30%
    expect((await docDuLieuTabKoc(THANG_NAY, NOW, CO_QUYEN)).phuThuoc).toBeNull();
  });

  describe("so từng nhóm theo cùng số ngày đã có dữ liệu KOC", () => {
    /** Bán đều: mỗi ngày 2 đơn KOC và 1 đơn thường. Ngày sau `phuDen` chưa có dòng KOC nào, như TikTok chưa gửi. */
    async function banDeu(ngay: string[], phuDen: string): Promise<void> {
      for (const n of ngay) {
        for (const i of [1, 2, 3]) {
          await taoDonKoc({ ma: `${n}-${i}`, luc: `${n}T09:00:00`, tien: 100_000 });
          if (i < 3 && n <= phuDen) await taoDongKoc({ don: `${n}-${i}`, koc: "deu", gia: "1" });
        }
      }
    }
    const video = (th: { nhom: { nhom: string; don: number }[] }) => th.nhom.find((n) => n.nhom === "koc-video")!.don;
    const khoangNgay = (thangNam: string, tu: number, den: number) =>
      Array.from({ length: den - tu + 1 }, (_, i) => `${thangNam}-${String(tu + i).padStart(2, "0")}`);

    it("mùng 2, bán đều: nhóm và KOC so 1 ngày với 1 ngày; tổng vẫn so 2 ngày với 2 ngày", async () => {
      await banDeu(["2026-11-01", "2026-11-02", "2026-12-01", "2026-12-02"], "2026-12-01");
      await taoLuotDongBo("2026-12-02T02:30:00");
      const d = await docDuLieuTabKoc(THANG_NAY, luc("2026-12-02T10:00:00"), CO_QUYEN);
      expect([video(d.nay), video(d.truocCungSoNgay!), video(d.truoc)]).toEqual([2, 2, 4]);
      expect(d.truocCungSoNgay!.koc.map((k) => [k.koc, k.don])).toEqual([["deu", 2]]);
      expect(d.rutKySoSanh).toEqual({ soNgay: 1, thieuTu: "2026-12-02", thieuDen: "2026-12-02", chiHomNay: true });
      expect([d.nay.tong.don, d.truoc.tong.don]).toEqual([6, 6]);
    });

    it("đồng bộ trễ 5 ngày ở kỳ 7 ngày, bán đều: vẫn cùng số ngày", async () => {
      await banDeu(khoangNgay("2026-12", 11, 24), "2026-12-18");
      await taoLuotDongBo("2026-12-19T02:30:00");
      const d = await docDuLieuTabKoc(thang("2026-12-18", "2026-12-24"), NOW, CO_QUYEN);
      expect([video(d.nay), video(d.truocCungSoNgay!), video(d.truoc)]).toEqual([2, 2, 14]);
      expect(d.rutKySoSanh).toEqual({ soNgay: 1, thieuTu: "2026-12-19", thieuDen: "2026-12-24", chiHomNay: false });
    });

    it("cả kỳ đã phủ ⇒ y hệt kỳ trước đầy đủ", async () => {
      await banDeu(khoangNgay("2026-12", 11, 24), "2026-12-23");
      await taoLuotDongBo("2026-12-24T02:30:00");
      const d = await docDuLieuTabKoc(thang("2026-12-18", "2026-12-23"), NOW, CO_QUYEN);
      expect(video(d.truoc)).toBe(12);
      expect(d.truocCungSoNgay).toEqual(d.truoc);
      expect(d.rutKySoSanh).toBeNull();
    });

    it("chỉ hôm nay, có một đơn mang hoa hồng Pancake ⇒ không so nhóm nào, tổng vẫn so", async () => {
      await banDeu(["2026-12-23", "2026-12-24"], "2026-12-23");
      await taoDonKoc({ ma: "HOA-HONG", luc: "2026-12-24T08:00:00", tien: 90_000, raw: { advanced_platform_fee: { affiliate_commission: 5_000 } } });
      await taoLuotDongBo("2026-12-24T02:30:00");
      const d = await docDuLieuTabKoc(thang("2026-12-24", "2026-12-24"), NOW, CO_QUYEN);
      expect(d.nay.nhom.find((n) => n.nhom === "koc-khac")!.don).toBe(1);
      expect([d.truocCungSoNgay, d.rutKySoSanh, d.soSanhNhomDuoc, d.truoc.tong.don]).toEqual([null, null, true, 3]);
    });

    it("không có quyền: kỳ trước cùng số ngày cũng bị che, kể cả khi rỗng", async () => {
      await taoLuotDongBo("2026-12-24T02:30:00");
      const che = (await docDuLieuTabKoc(THANG_NAY, NOW, KHONG_QUYEN)).truocCungSoNgay!;
      expect([che.tong, ...che.nhom].every((x) => x.tien === null)).toBe(true);
    });
  });

  it("chi quảng cáo = số của mục Kênh, đã trừ tín dụng TikTok tặng", async () => {
    const ngay = luc("2026-12-10T00:00:00");
    await prisma.expense.create({ data: { date: ngay, categoryId: "ads", adsSource: "TIKTOK_ADS", channelId: "tiktok", amount: 100_000, description: "ads" } });
    await prisma.expense.create({ data: { date: ngay, categoryId: "ads", adsSource: "SHOPEE_ADS", channelId: "shopee", amount: 55_000, description: "ads" } });
    await prisma.tiktokAdsTinDung.create({ data: { advertiserId: "A", ngay, bcId: "B", grantExVat: 27_273, cashExVat: 0, amountExVat: 27_273, grantGomVat: 30_000 } });
    const d = await docDuLieuTabKoc(THANG_NAY, NOW, CO_QUYEN);
    expect(d.chiQuangCao).toBe(70_000);
    expect(d.tinDungTang).toBe(30_000);
    const pnl = await calcPnl(RANGE, { channelId: "tiktok" });
    expect([d.chiQuangCao, d.tinDungTang]).toEqual([pnl.ads, pnl.adsTinDungTang]);
    expect(await docDuLieuTabKoc(THANG_NAY, NOW, KHONG_QUYEN)).toMatchObject({ chiQuangCao: 70_000, tinDungTang: 30_000 });
  });

  it("sinh chi phí định kỳ của cả kỳ tính lẫn kỳ so sánh trước khi đọc quảng cáo", async () => {
    await prisma.recurringExpense.create({ data: { categoryId: "ads", amount: 40_000, dayOfMonth: 5, description: "thuê ngoài", channelId: "tiktok" } });
    try {
      const d = await docDuLieuTabKoc(thang("2026-11-01", "2026-11-30"), NOW, CO_QUYEN);
      expect(d.chiQuangCao).toBe(40_000);
      const dong = await prisma.expense.findMany({ select: { recurringMonth: true }, orderBy: { date: "asc" } });
      expect(dong).toHaveLength(2);
    } finally {
      await prisma.expense.deleteMany();
      await prisma.recurringExpense.deleteMany();
    }
  });

  it("kỳ so sánh chạm trước 01/04/2026 ⇒ không so từng nhóm; chạm đúng 01/04 thì được", async () => {
    const thang4 = await docDuLieuTabKoc(thang("2026-04-01", "2026-04-30"), NOW, CO_QUYEN);
    expect(thang4).toMatchObject({ soSanhNhomDuoc: false, truocCungSoNgay: null, nhanKySoSanh: "tháng trước đó" });
    expect((await docDuLieuTabKoc(thang("2026-05-01", "2026-05-31"), NOW, CO_QUYEN)).soSanhNhomDuoc).toBe(true);
  });

  it("kỳ rỗng: có quyền ⇒ số 0; không có quyền ⇒ tien null ở tổng và mọi nhóm của cả hai kỳ", async () => {
    const du = await docDuLieuTabKoc(THANG_NAY, NOW, CO_QUYEN);
    expect(du.tiLeHoanChung).toBeNull();
    expect([du.nay.tong.tien!.lai, du.truoc.tong.tien!.lai]).toEqual([0, 0]);
    const che = await docDuLieuTabKoc(THANG_NAY, NOW, KHONG_QUYEN);
    for (const th of [che.nay, che.truoc]) {
      expect(th.nhom.length).toBeGreaterThan(0);
      expect([th.tong, ...th.nhom].map((x) => x.tien)).toEqual([null, ...th.nhom.map(() => null)]);
    }
  });

  it("không có quyền: không còn khoá tiền lãi nào ở bất kỳ đâu trong kết quả", async () => {
    await seedBoChung();
    await seedCanXemLai();
    const du = await docDuLieuTabKoc(THANG_NAY, NOW, CO_QUYEN);
    const che = await docDuLieuTabKoc(THANG_NAY, NOW, KHONG_QUYEN);
    const khoaTien = /"(lai|phiSan|giaVon|matViHoan|donChuaChotPhi|donThieuGiaVon)":/;
    expect(JSON.stringify(du)).toMatch(khoaTien);
    expect(che.canXemLai.map((k) => k.koc)).toEqual(["nhieu"]); // danh sách này cũng mang số của KOC, phải được soi cùng
    expect(JSON.stringify(che)).not.toMatch(khoaTien);
    expect(che.nay.koc.map((k) => [k.koc, k.don, k.doanhThu])).toEqual(du.nay.koc.map((k) => [k.koc, k.don, k.doanhThu]));
  });
});
