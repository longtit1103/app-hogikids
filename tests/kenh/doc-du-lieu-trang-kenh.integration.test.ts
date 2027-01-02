/**
 * Hai loader trang Kênh trên DB test (gọi thẳng, không qua page): số khớp `calcPnl`, kỳ so sánh, kỳ 1 ngày (biểu
 * đồ 7 ngày), redirect kênh lạ / trang vượt, và BẢN CHE cho 3 vai — payload (đã chờ mọi khối stream) của vai
 * thiếu `gia-von-loi-nhuan:xem` không có khoá nhạy cảm và không chứa SỐ giá vốn/lợi nhuận/chi phí khác nào của seed.
 */
import { endOfDay, startOfDay } from "date-fns";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { docDuLieuMotKenh } from "@/lib/kenh/doc-du-lieu-mot-kenh";
import { docDuLieuSoKenh } from "@/lib/kenh/doc-du-lieu-so-kenh";
import type { DuLieuMotKenhTheoQuyen, DuLieuSoKenhTheoQuyen, ThamSoMotKenh, ThamSoSoKenh } from "@/lib/kenh/kieu-du-lieu-kenh";
import { prisma } from "@/lib/prisma";
import { KEY_NO_PHAI_TRA_TU_NGAY } from "@/lib/no-phai-tra/cong-bat-no-phai-tra";
import { quyenGiaVonCua } from "@/lib/queries/che-gia-von-types";
import { coQuyen, type NguoiDung } from "@/lib/quyen/nguoi-dung-phien";
import { calcPnl } from "@/lib/reports/pnl";
import { computeVoucherBreakdown } from "@/lib/reports/voucher-breakdown";

import { nguoiDungGia } from "../helpers/nguoi-dung-gia";
import { seedReference, truncateBusinessTables } from "../helpers/test-db";
import { donSoLieuKenh, KY_TRUOC, NOW, RANGE, seedSoLieuKenh } from "./seed-so-lieu-kenh";

const RANGE_GOC = { from: startOfDay(RANGE.from), to: endOfDay(RANGE.to) };
const KY = { tu: "2026-06-01", den: "2026-06-30" };
const THAM_SO_A: ThamSoSoKenh = { xep: "loi-nhuan", ky: KY };
const thamSoB = (p: Partial<ThamSoMotKenh> = {}): ThamSoMotKenh => ({ tab: "don-hang", q: "", trang: 1, trangThai: [], ky: KY, ...p });

const VAI: Record<string, NguoiDung> = {
  "chủ shop": nguoiDungGia({ role: "OWNER" }),
  "nhân viên thiếu giá vốn": nguoiDungGia({ role: "STAFF", quyen: new Set(["kenh:xem"]) }),
  "nhân viên đủ quyền": nguoiDungGia({ role: "STAFF", quyen: new Set(["kenh:xem", "gia-von-loi-nhuan:xem"]) }),
};
const dauVao = (nd: NguoiDung) => ({
  rangeGoc: RANGE_GOC,
  now: NOW,
  quyen: quyenGiaVonCua(nd),
  quyenThaoTac: { suaChiPhi: coQuyen(nd, "chi-phi:sua"), xemCaiDat: coQuyen(nd, "cai-dat:xem"), xemSanPham: coQuyen(nd, "san-pham:xem") },
});

/** Chờ mọi Promise lồng (khối stream) — đúng thứ sẽ được tuần tự hoá xuống client. */
async function choHet(x: unknown): Promise<unknown> {
  const v = await x;
  if (Array.isArray(v)) return Promise.all(v.map(choHet));
  if (v instanceof Date) return v.toISOString();
  if (v && typeof v === "object") {
    const ra: Record<string, unknown> = {};
    for (const [k, con] of Object.entries(v)) ra[k] = await choHet(con);
    return ra;
  }
  return v;
}

const KHOA_CAM = /giavon|loinhuan|lai|cogs|netprofit|grossprofit|chiphikhac|phidonhoan|moi100|tongchiphi|caunoi|costprice/i;
const KHOA_CO_QUYEN = "coQuyenGiaVon";

/** Số dưới khoá nhạy cảm (`cam`) và số dưới khoá được phép (`duoc`) của một payload. */
function phanLoaiSo(x: unknown, ra = { cam: new Set<number>(), duoc: new Set<number>() }, duoiCam = false) {
  if (typeof x === "number") (duoiCam ? ra.cam : ra.duoc).add(x);
  else if (Array.isArray(x)) x.forEach((c) => phanLoaiSo(c, ra, duoiCam));
  else if (x && typeof x === "object")
    for (const [k, v] of Object.entries(x)) phanLoaiSo(v, ra, duoiCam || (k !== KHOA_CO_QUYEN && KHOA_CAM.test(k)));
  return ra;
}

function moiKhoa(x: unknown, ra = new Set<string>()): Set<string> {
  if (Array.isArray(x)) x.forEach((c) => moiKhoa(c, ra));
  else if (x && typeof x === "object")
    for (const [k, v] of Object.entries(x)) {
      ra.add(k);
      moiKhoa(v, ra);
    }
  return ra;
}

/** Lỗi điều khiển `redirect()` của Next mang đích trong `digest`. */
async function dichRedirect(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    const digest = (e as { digest?: string }).digest ?? "";
    if (digest.startsWith("NEXT_REDIRECT")) return digest.split(";")[2];
    throw e;
  }
  throw new Error("không redirect");
}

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

describe("docDuLieuSoKenh — chủ shop", () => {
  it("dòng kênh kỳ tính + kỳ so sánh khớp calcPnl; cầu nối phần dư 0; chuỗi ngày Σ = kỳ", async () => {
    const du = await docDuLieuSoKenh({ ...dauVao(VAI["chủ shop"]), thamSo: THAM_SO_A });
    if (!du.coQuyenGiaVon) throw new Error("mong bản chủ shop");
    expect(du.ky.kySoSanh).toEqual({ tu: "2026-05-01", den: "2026-05-31" });
    expect(du.ky.motNgay).toBe(false);
    expect(du.ky.khoangServer).toBe("2026-06-01..2026-06-30");
    expect(du.coKenhDangBat).toBe(true);
    expect(du.kenhChuaPhatSinh).toEqual([]);

    for (const [ds, range] of [[du.kenhNay, RANGE], [du.kenhTruoc, KY_TRUOC]] as const) {
      for (const d of ds) {
        const b = await calcPnl(range, { channelId: d.id });
        expect(d, d.id).toMatchObject({
          doanhThu: b.revenue - b.voucher, voucher: b.voucher, phiSan: b.platformFee, quangCao: b.ads,
          quangCaoSanBao: b.ads + b.adsTinDungTang, tinDungTang: b.adsTinDungTang, soDon: b.orderCount,
          soDonHoanHuy: b.returnBomOrderCount, giaVon: b.cogs, chiPhiKhac: b.shipping + b.packaging + b.returnBom + b.other,
          phiDonHoan: b.returnedOrderFee, loiNhuan: b.netProfit,
          voucherSan: (await computeVoucherBreakdown(range, { channelId: d.id })).marketplaceFunded,
        });
      }
    }
    expect(du.kenhNay.find((d) => d.id === "website")?.daTat).toBe(true);
    expect(du.kenhNay.some((d) => d.voucherSan > 0)).toBe(true);
    expect(du.kenhTruoc.map((d) => d.id)).toEqual(["shopee", "tiktok"]);

    const cn = await du.cauNoi;
    if (!cn.ok) throw new Error(cn.loi);
    expect(cn.duLieu.chenhLechChuaGiaiThich).toBe(0);
    expect(cn.duLieu.loiNhuanRong).toBe((await calcPnl(RANGE)).netProfit);
    expect(cn.duLieu.loiNhuanRongTruoc).toBe((await calcPnl(KY_TRUOC)).netProfit);

    const chuoi = await du.chuoiNgay;
    if (!chuoi.ok) throw new Error(chuoi.loi);
    expect(chuoi.duLieu.map((c) => c.kenhId)).toEqual(du.kenhNay.map((d) => d.id));
    for (const c of chuoi.duLieu) {
      const d = du.kenhNay.find((x) => x.id === c.kenhId)!;
      expect(c.diem.reduce((s, p) => s + p.loiNhuan, 0), c.kenhId).toBe(d.loiNhuan);
      expect(c.diem.reduce((s, p) => s + p.doanhThu, 0), c.kenhId).toBe(d.doanhThu);
    }
  });

  it("kỳ gốc 1 ngày: thẻ theo ngày đó, chuỗi ngày 7 ngày kết thúc ở ngày đó; kênh bật không phát sinh ⇒ dòng mờ", async () => {
    const ngay = { from: startOfDay(new Date(2026, 5, 12)), to: endOfDay(new Date(2026, 5, 12)) };
    const du = await docDuLieuSoKenh({ ...dauVao(VAI["chủ shop"]), rangeGoc: ngay, thamSo: { xep: "doanh-thu", ky: { tu: "2026-06-12", den: "2026-06-12" } } });
    expect(du.ky.motNgay).toBe(true);
    expect(du.ky.kySoSanh).toEqual({ tu: "2026-06-11", den: "2026-06-11" });
    expect(du.kenhNay.map((d) => d.id)).toEqual(["shopee", "tiktok"]);
    expect(du.kenhChuaPhatSinh.map((k) => k.id)).toEqual(["facebook", "direct"]);
    const chuoi = await du.chuoiNgay;
    if (!chuoi.ok) throw new Error(chuoi.loi);
    const tiktok = chuoi.duLieu.find((c) => c.kenhId === "tiktok")!;
    expect(tiktok.diem.map((p) => p.ngay)).toEqual(["2026-06-06", "2026-06-07", "2026-06-08", "2026-06-09", "2026-06-10", "2026-06-11", "2026-06-12"]);
    const bay = await calcPnl({ from: new Date(2026, 5, 6), to: new Date(2026, 5, 12) }, { channelId: "tiktok" });
    expect(tiktok.diem.reduce((s, p) => s + p.doanhThu, 0)).toBe(bay.revenue - bay.voucher);
  });
});

describe("docDuLieuMotKenh — chủ shop", () => {
  it("số kênh, phí sàn từng khoản, chuỗi ngày, sản phẩm, đơn + lãi đơn, chi phí quảng cáo", async () => {
    const du = await docDuLieuMotKenh({ ...dauVao(VAI["chủ shop"]), kenhId: "tiktok", thamSo: thamSoB() });
    if (!du.coQuyenGiaVon) throw new Error("mong bản chủ shop");
    const b = await calcPnl(RANGE, { channelId: "tiktok" });
    const b0 = await calcPnl(KY_TRUOC, { channelId: "tiktok" });
    expect(du.nay.loiNhuan).toBe(b.netProfit);
    expect(du.truoc.loiNhuan).toBe(b0.netProfit);
    expect(du.kenh).toMatchObject({ id: "tiktok", phiUocTinhPct: null });
    expect(du.hoanHuy.hoan.soDon + du.hoanHuy.huy.soDon + du.hoanHuy.khongRo.soDon).toBe(b.returnBomOrderCount);

    const phi = await du.phiSanTungKhoan;
    if (!phi.ok) throw new Error(phi.loi);
    expect(phi.duLieu.reduce((s, d) => s + d.nay, 0)).toBe(b.platformFee);
    expect(phi.duLieu.reduce((s, d) => s + d.truoc, 0)).toBe(b0.platformFee);

    const chuoi = await du.chuoiNgay;
    if (!chuoi.ok) throw new Error(chuoi.loi);
    expect(chuoi.duLieu).toHaveLength(30);
    expect(chuoi.duLieu.reduce((s, p) => s + p.quangCao + p.tinDungTang, 0)).toBe(du.nay.quangCaoSanBao);

    const sp = await du.sanPham;
    if (!sp.ok) throw new Error(sp.loi);
    expect(sp.duLieu.dong.reduce((s, d) => s + d.lai, 0)).toBe(b.revenue - b.voucher - b.platformFee - b.cogs);
    expect(sp.duLieu.kenhKhac.map((k) => k.id)).toEqual(["shopee", "facebook", "direct"]);
    const quan = sp.duLieu.dong.find((d) => d.ten === "Quần short")!;
    expect(quan.oKenhKhac.find((c) => c.kenhId === "shopee")?.soLuong).toBe(5);
    expect(quan.oKenhKhac.find((c) => c.kenhId === "facebook")).toEqual({ kenhId: "facebook", soLuong: 0, tiLeLai: null });
    expect(sp.duLieu.hrefXemTatCa).toBe("/san-pham?kenh=tiktok&tu=2026-06-01&den=2026-06-30");

    expect(du.donHang.tong).toBe(5);
    expect(du.donHang.demTrangThai.tatCa).toBe(5);
    expect(du.donHang.dong.reduce((s, d) => s + d.laiTruocQuangCao, 0)).toBe(b.grossProfit - b.returnedOrderFee);
    expect(du.donHang.dong.every((d) => d.customerName === null)).toBe(true);
    expect(du.chiPhiQuangCao.dong.map((d) => d.amount).sort()).toEqual([200_000, 50_000].sort());
    expect(du.boChuyenKenh.map((k) => k.id)).toEqual(["shopee", "tiktok", "facebook", "direct"]);
  });

  it("mốc khoá Nhập hàng cho form chi phí quảng cáo: chỉ khi đã bật theo dõi nợ và người xem sửa được chi phí", async () => {
    const moc = async (nd: NguoiDung) =>
      (await docDuLieuMotKenh({ ...dauVao(nd), kenhId: "tiktok", thamSo: thamSoB() })).chiPhiQuangCao.mocKhoaSo;
    const suaChiPhi = nguoiDungGia({ role: "STAFF", quyen: new Set(["kenh:xem", "chi-phi:xem", "chi-phi:sua"]) });
    expect(await moc(VAI["chủ shop"])).toBeNull();
    await prisma.setting.create({ data: { key: KEY_NO_PHAI_TRA_TU_NGAY, value: "2026-06-10" } });
    try {
      expect(await moc(VAI["chủ shop"])).toBe("2026-06-10");
      expect(await moc(suaChiPhi), "bản che vẫn có mốc").toBe("2026-06-10");
      expect(await moc(VAI["nhân viên đủ quyền"]), "không sửa được chi phí thì không đọc mốc").toBeNull();
    } finally {
      await prisma.setting.delete({ where: { key: KEY_NO_PHAI_TRA_TU_NGAY } });
    }
  });

  it("cờ hồ sơ Ví Shopee Ads đi cùng mốc: có hồ sơ + đã bật + sửa được chi phí, kể cả bản che", async () => {
    const co = async (nd: NguoiDung) =>
      (await docDuLieuMotKenh({ ...dauVao(nd), kenhId: "shopee", thamSo: thamSoB() })).chiPhiQuangCao.coHoSoViShopeeAds;
    const suaChiPhi = nguoiDungGia({ role: "STAFF", quyen: new Set(["kenh:xem", "chi-phi:xem", "chi-phi:sua"]) });
    await prisma.viAdsTraTruoc.create({
      data: { nenTang: "SHOPEE_ADS", soDuNeo: 0, ngayNeo: new Date("2026-06-10T00:00:00+07:00") },
    });
    try {
      expect(await co(VAI["chủ shop"]), "chưa bật").toBe(false);
      await prisma.setting.create({ data: { key: KEY_NO_PHAI_TRA_TU_NGAY, value: "2026-06-10" } });
      expect(await co(VAI["chủ shop"])).toBe(true);
      expect(await co(suaChiPhi)).toBe(true);
      expect(await co(VAI["nhân viên đủ quyền"])).toBe(false);
    } finally {
      await prisma.setting.deleteMany({ where: { key: KEY_NO_PHAI_TRA_TU_NGAY } });
      await prisma.viAdsTraTruoc.deleteMany();
    }
  });

  it("người không vào được trang Sản phẩm ⇒ không có link sang đó; vào được ⇒ có, kể cả bản che", async () => {
    const href = async (nd: NguoiDung) => {
      const sp = await (await docDuLieuMotKenh({ ...dauVao(nd), kenhId: "tiktok", thamSo: thamSoB() })).sanPham;
      if (!sp.ok) throw new Error(sp.loi);
      return sp.duLieu.hrefXemTatCa;
    };
    expect(await href(VAI["nhân viên thiếu giá vốn"])).toBeNull();
    expect(await href(VAI["nhân viên đủ quyền"])).toBeNull();
    const xemSanPham = nguoiDungGia({ role: "STAFF", quyen: new Set(["kenh:xem", "san-pham:xem"]) });
    expect(await href(xemSanPham)).toBe("/san-pham?kenh=tiktok&tu=2026-06-01&den=2026-06-30");
  });

  it("kênh đã tắt: có trong bộ chuyển kênh; kênh ước phí % có dòng phí ước tính", async () => {
    const du = await docDuLieuMotKenh({ ...dauVao(VAI["chủ shop"]), kenhId: "website", thamSo: thamSoB() });
    expect(du.kenh.dangBat).toBe(false);
    expect(du.boChuyenKenh.map((k) => k.id)).toEqual(["shopee", "tiktok", "facebook", "website", "direct"]);
    const phi = await du.phiSanTungKhoan;
    expect(phi).toEqual({ ok: true, duLieu: [expect.objectContaining({ khoa: "uoc-tinh-theo-kenh", nay: 4_000 })] });
  });

  it("kênh lạ ⇒ redirect /kenh?loi=khong_tim_thay; trang vượt ⇒ về trang cuối, giữ bộ lọc", async () => {
    expect(await dichRedirect(docDuLieuMotKenh({ ...dauVao(VAI["chủ shop"]), kenhId: "khong-co", thamSo: thamSoB() }))).toBe(
      "/kenh?loi=khong_tim_thay"
    );
    const dich = await dichRedirect(
      docDuLieuMotKenh({ ...dauVao(VAI["chủ shop"]), kenhId: "tiktok", thamSo: thamSoB({ trang: 5, q: "KT", trangThai: ["RETURNED", "CANCELLED"] }) })
    );
    expect(dich).toBe("/kenh/tiktok?q=KT&trang_thai=hoan_hang%2Chuy_bom&tu=2026-06-01&den=2026-06-30");
  });
});

describe("bản che theo vai", () => {
  it.each(Object.keys(VAI))("%s", async (ten) => {
    const nd = VAI[ten];
    const coGiaVon = quyenGiaVonCua(nd).coQuyenGiaVon;
    const [a, b]: [DuLieuSoKenhTheoQuyen, DuLieuMotKenhTheoQuyen] = await Promise.all([
      docDuLieuSoKenh({ ...dauVao(nd), thamSo: THAM_SO_A }),
      docDuLieuMotKenh({ ...dauVao(nd), kenhId: "shopee", thamSo: thamSoB() }),
    ]);
    expect(a.coQuyenGiaVon).toBe(coGiaVon);
    expect(b.coQuyenGiaVon).toBe(coGiaVon);
    if (coGiaVon) return;

    // Số nhạy cảm của seed = số dưới khoá cấm trong payload CHỦ SHOP (cùng kỳ) mà không trùng số được phép nào, cộng giá vốn biến thể.
    const [chuA, chuB] = await Promise.all([
      docDuLieuSoKenh({ ...dauVao(VAI["chủ shop"]), thamSo: THAM_SO_A }).then(choHet),
      docDuLieuMotKenh({ ...dauVao(VAI["chủ shop"]), kenhId: "shopee", thamSo: thamSoB() }).then(choHet),
    ]);
    const soChu = phanLoaiSo([chuA, chuB]);
    const nhayCam = new Set([...soChu.cam, 30_017, 12_349, 8_123].filter((s) => s !== 0 && !soChu.duoc.has(s)));
    expect(nhayCam.size).toBeGreaterThan(20);

    for (const du of [a, b]) {
      const payload = await choHet(du);
      expect([...moiKhoa(payload)].filter((k) => k !== KHOA_CO_QUYEN && KHOA_CAM.test(k))).toEqual([]);
      const json = JSON.stringify(payload);
      expect(json).not.toMatch(/costPrice|cauNoi|laiTruocQuangCao/);
      const so = phanLoaiSo(payload);
      expect([...so.duoc, ...so.cam].filter((s) => nhayCam.has(s))).toEqual([]);
    }
    expect("cauNoi" in a).toBe(false);
  });
});
