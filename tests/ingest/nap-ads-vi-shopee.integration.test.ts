import * as XLSX from "xlsx";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/quyen/nguoi-dung-phien", async (goc) => {
  const { nguoiDungGia } = await import("../helpers/nguoi-dung-gia");
  return {
    ...(await goc<typeof import("@/lib/quyen/nguoi-dung-phien")>()),
    docNguoiDungPhien: vi.fn(async () => nguoiDungGia()),
  };
});

import { demAdsMoCoi } from "@/lib/actions/data-admin";
import { importShopeeWallet, previewShopeeWalletImport } from "@/lib/actions/shopee-wallet-import";
import { khoiPhucBanGhi } from "@/lib/actions/thung-rac";
import { xoaViAds } from "@/lib/actions/vi-ads";
import { landRaw } from "@/lib/bronze/land-raw";
import { transformFromRaw } from "@/lib/bronze/transform-from-raw";
import { KEY_NO_PHAI_TRA_TU_NGAY } from "@/lib/no-phai-tra/cong-bat-no-phai-tra";
import { kiemDieuKienBat } from "@/lib/no-phai-tra/dieu-kien-bat-no-phai-tra";
import { docGiaoDichThe } from "@/lib/no-phai-tra/du-no-the";
import { soDuViAds } from "@/lib/no-phai-tra/so-du-vi-ads";
import { prisma } from "@/lib/prisma";
import { computeCashFlow } from "@/lib/reports/cash-flow";
import { quangCaoTheoChienDich } from "@/lib/reports/marketing/quang-cao-chien-dich";
import { calcPnl } from "@/lib/reports/pnl";
import { docSoQuyDongChay } from "@/lib/so-quy/dong-chay-so-quy-queries";
import { tinhSoQuyThang } from "@/lib/so-quy/so-quy-queries";

import { SHOP_SHOPEE } from "../helpers/shop-ids-fixture";
import { seedReference, truncateBusinessTables } from "../helpers/test-db";

/**
 * Nạp quảng cáo Shopee trừ từ ví bán hàng, đi trọn đường nhập file trên DB test. Ba điều tiền bạc phải đúng cùng lúc:
 * chi phí vào Lãi/Lỗ đủ từng đồng đúng kênh Shopee, quỹ không đổi một đồng (tiền đó chưa bao giờ vào quỹ), nhập lại
 * file bao nhiêu lần cũng ra cùng số và tự bù phần thiếu. Dòng ví tự chế, không lấy từ file thật.
 */

const HEADER = ["Ngày", "Loại giao dịch", "Chi tiết", "Mã đơn hàng", "Dòng tiền", "Số tiền", "Trạng thái", "Số dư Ví sau giao dịch"];
const vn = (ngay: string, gio = "00:00:00") => new Date(`${ngay}T${gio}+07:00`);
const T12 = { from: vn("2026-12-01"), to: vn("2026-12-31") };

type Dong = { luc: string; loai: "THU" | "RUT" | "NAP_CU" | "NAP_MOI"; tien: number; chiTiet?: string };
/** 3 lần nạp: 460.000 + 330.000 (15/12) + 550.000 lúc 23:30 ngày 20/12 = 1.340.000. Rút 2.000.000. */
const FILE_CHUAN: Dong[] = [
  { luc: "2026-12-10 08:00:00", loai: "THU", tien: 5_000_000 },
  { luc: "2026-12-15 07:15:20", loai: "NAP_CU", tien: -460_000 },
  { luc: "2026-12-15 14:22:10", loai: "NAP_MOI", tien: -330_000 },
  { luc: "2026-12-20 23:30:00", loai: "NAP_MOI", tien: -550_000 },
  { luc: "2026-12-26 16:40:05", loai: "RUT", tien: -2_000_000 },
];
const NHAN: Record<Dong["loai"], [string, string]> = {
  THU: ["Doanh Thu Đơn Hàng", "Đơn tự chế"],
  RUT: ["Rút Tiền", "Rút Tiền"],
  NAP_CU: ["Cấn trừ Số dư TK Shopee", "Nạp tiền quảng cáo Shopee/Xu của Shop"],
  NAP_MOI: ["Cấn trừ Số dư TK Shopee", "Thanh toán bằng Số dư TK Shopee Seller Value-added Services "],
};

function form(ds: Dong[]): FormData {
  let soDu = 0;
  const dong = ds.map((d) => {
    soDu += d.tien;
    return [d.luc, NHAN[d.loai][0], d.chiTiet ?? NHAN[d.loai][1], "-", d.tien > 0 ? "Tiền vào" : "Tiền ra", String(d.tien), "Giao dịch thành công", String(soDu)];
  });
  const vao = ds.filter((d) => d.tien > 0);
  const ra = ds.filter((d) => d.tien < 0);
  const tong = (x: Dong[]) => x.reduce((s, d) => s + d.tien, 0);
  const ws = XLSX.utils.aoa_to_sheet([
    ["Tóm tắt", "", "", "", "$", "Đơn vị", "Số giao dịch"],
    ["Tổng tiền vào", "", "", "", tong(vao), "VND", vao.length],
    ["Tổng tiền ra", "", "", "", tong(ra), "VND", ra.length],
    [],
    HEADER,
    ...dong,
  ]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Transaction Report");
  const fd = new FormData();
  fd.set("file", new File([XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer], "vi.xlsx"));
  return fd;
}

async function nhap(ds: Dong[] = FILE_CHUAN) {
  const r = await importShopeeWallet(form(ds));
  if (!r.ok) throw new Error(`nhập file phải thành công: ${r.error}`);
  return r.data;
}
const dongNap = () =>
  prisma.expense.findMany({
    where: { refId: { startsWith: "SHOPEE_VI:" } },
    orderBy: [{ date: "asc" }, { refId: "asc" }],
  });
const batNo = (m: string) => prisma.setting.create({ data: { key: KEY_NO_PHAI_TRA_TU_NGAY, value: m } });
const moSo = () =>
  prisma.cashMovement.create({
    data: { date: vn("2026-11-01", "09:00:00"), kind: "CAPITAL_IN", amount: 50_000_000, description: "Mở sổ" },
  });
const quyCuoiT12 = async () => (await tinhSoQuyThang(T12)).cuoiKy;
const taoThe = async () => (await prisma.theTinDung.create({ data: { ten: "Thẻ X", ngayChotSaoKe: 25, ngayHanTra: 10 } })).id;
async function noThe(cardId: string): Promise<number> {
  const gd = await docGiaoDichThe(cardId, vn("2026-12-31"));
  return gd.reduce((s, g) => s + (g.loai === "CHI" ? g.soTien : -g.soTien), 0);
}

async function don(): Promise<void> {
  await truncateBusinessTables();
  await prisma.shopeeSettlement.deleteMany();
  await prisma.rawShopeeWalletTxn.deleteMany();
  await prisma.setting.deleteMany({ where: { key: KEY_NO_PHAI_TRA_TU_NGAY } });
}

beforeAll(async () => {
  await seedReference();
}, 60_000);
beforeEach(don);
afterEach(() => {
  vi.restoreAllMocks();
});
afterAll(async () => {
  await don();
  await prisma.$disconnect();
});

describe("nhập file ví ⇒ chi phí quảng cáo Shopee", () => {
  it("mỗi lần nạp một dòng Expense: đủ cột, ngày VN, không nhân VAT", async () => {
    const kq = await nhap();
    expect(kq.recovered).toBe(0);
    const ds = await dongNap();
    expect(ds.map((d) => [d.refId, d.amount, d.date.toISOString()])).toEqual([
      ["SHOPEE_VI:2026-12-15T07:15:20+07:00|OTHER|-|-460000", 460_000, vn("2026-12-15").toISOString()],
      ["SHOPEE_VI:2026-12-15T14:22:10+07:00|OTHER|-|-330000", 330_000, vn("2026-12-15").toISOString()],
      // 23:30 giờ VN vẫn là ngày 20, không trượt sang 21 hay lùi về UTC.
      ["SHOPEE_VI:2026-12-20T23:30:00+07:00|OTHER|-|-550000", 550_000, vn("2026-12-20").toISOString()],
    ]);
    for (const d of ds) {
      expect(d).toMatchObject({ categoryId: "ads", adsSource: "SHOPEE_ADS", channelId: "shopee", source: "ADS_API", cardId: null });
    }
  });

  it("Lãi/Lỗ tăng đúng 1.340.000, đúng kênh Shopee, không lọt sang TikTok", async () => {
    const truoc = await calcPnl(T12);
    await nhap();
    const sau = await calcPnl(T12);
    expect(sau.netProfit - truoc.netProfit).toBe(-1_340_000);
    expect(sau.adsBySource.SHOPEE_ADS).toBe(1_340_000);
    expect((await calcPnl(T12, { channelId: "shopee" })).ads).toBe(1_340_000);
    expect((await calcPnl(T12, { channelId: "tiktok" })).ads).toBe(0);
  });

  it.each([["chưa bật nợ phải trả", null], ["đã bật", "2026-12-01"]])(
    "quỹ %s: có Expense nạp ads hay không, từng đồng như nhau; dòng chạy không có dòng này",
    async (_ten, m) => {
      await moSo();
      if (m !== null) await batNo(m);
      await nhap();
      const coChiPhi = await quyCuoiT12();
      // 50tr mở sổ + 2tr rút ví. Nạp ads 1.340.000 đã bị trừ ở ví trước khi rút.
      expect(coChiPhi).toBe(52_000_000);
      const so = await docSoQuyDongChay(T12);
      if (so.trangThai !== "CO_SO") throw new Error("phải có sổ");
      expect(so.lechDoiChieu).toBeNull();
      expect(so.dong.map((d) => d.nguon)).toEqual(["SHOPEE_RUT_VI"]);
      const cf = await computeCashFlow(T12);
      expect(cf.cashOut).toBe(0);
      await prisma.expense.deleteMany({ where: { refId: { startsWith: "SHOPEE_VI:" } } });
      expect(await quyCuoiT12()).toBe(coChiPhi);
    },
  );

  it("chi phí nhập tay (refId rỗng) vẫn trừ quỹ như cũ, bật lẫn tắt — vế refId null không bị loại oan", async () => {
    await moSo();
    await prisma.expense.create({
      data: { date: vn("2026-12-05"), categoryId: "other", amount: 700_000, description: "Chi tay", source: "MANUAL" },
    });
    await nhap();
    expect(await quyCuoiT12()).toBe(51_300_000);
    await batNo("2026-12-01");
    expect(await quyCuoiT12()).toBe(51_300_000);
  });

  it("'Tiền đã về' không đổi; không còn bị đếm là giao dịch chưa phân loại, dòng lạ thật vẫn bị đếm", async () => {
    await nhap();
    await landRaw(
      "shopee/wallet",
      SHOP_SHOPEE,
      JSON.stringify({ data: [{ txnTime: "2026-12-22T10:00:00+07:00", type: "OTHER", orderCode: null, amount: -9_000, status: "ok", runningBalance: 0 }] }),
    );
    await transformFromRaw("shopee/wallet", []);
    // Dòng OTHER có `raw` NULL (ghi từ đời cũ) cũng phải bị đếm.
    await prisma.shopeeSettlement.create({
      data: { externalId: "raw-null", shopId: SHOP_SHOPEE, txnTime: vn("2026-12-23"), type: "OTHER", amount: -1_000, status: "ok", runningBalance: 0 },
    });
    expect((await computeCashFlow(T12)).actualIn.shopee).toEqual({
      net: 5_000_000,
      withdrawn: 2_000_000,
      unclassifiedCount: 2,
      unclassifiedAmount: -10_000,
      channel: "shopee",
    });
    expect((await tinhSoQuyThang(T12)).canhBao.shopeeChuaPhanLoai).toBe(2);
  });

  it("bảng chiến dịch gộp thành một dòng không rõ chiến dịch, không bịa mã; không bị kể là ads mồ côi", async () => {
    await nhap();
    const ds = (await quangCaoTheoChienDich(T12)).chienDich;
    expect(ds).toHaveLength(1);
    expect(ds[0]).toMatchObject({ nguon: "SHOPEE_ADS", campaignId: "", khongRoChienDich: true, chiTieu: 1_340_000, soDongGop: 3 });
    expect(await demAdsMoCoi()).toEqual({ soDong: 0, tongTien: 0 });
    await prisma.rawShopeeWalletTxn.deleteMany();
    expect(await demAdsMoCoi()).toEqual({ soDong: 3, tongTien: 1_340_000 });
  });
});

describe("nhập lại / dựng lại — không nhân đôi, tự bù phần thiếu", () => {
  it("nhập lại đúng file, nhập chồng file dài hơn, dựng lại toàn bảng ⇒ không thêm dòng trùng", async () => {
    await nhap();
    const lan1 = await dongNap();
    const lai = await nhap();
    expect(lai).toMatchObject({ landed: 0, recovered: 0 });
    expect(await dongNap()).toEqual(lan1);

    const st = await transformFromRaw("shopee/wallet", []);
    expect(st).toMatchObject({ adsExpensesUpserted: 3, skipped: 0 });
    expect(await dongNap()).toEqual(lan1);

    await nhap([...FILE_CHUAN, { luc: "2026-12-27 10:00:00", loai: "NAP_MOI", tien: -110_000 }]);
    expect((await dongNap()).map((d) => d.amount)).toEqual([460_000, 330_000, 550_000, 110_000]);
  });

  it("dòng OTHER đã nhập từ trước khi có nhận diện (payload không có phanLoai) ⇒ nhập lại file là có chi phí", async () => {
    const cu = FILE_CHUAN.map((d, i) => ({
      txnTime: `${d.luc.replace(" ", "T")}+07:00`,
      type: d.loai === "THU" ? "REVENUE" : d.loai === "RUT" ? "WITHDRAWAL" : "OTHER",
      orderCode: null,
      amount: d.tien,
      status: "Giao dịch thành công",
      runningBalance: FILE_CHUAN.slice(0, i + 1).reduce((s, x) => s + x.tien, 0),
    }));
    await landRaw("shopee/wallet", SHOP_SHOPEE, JSON.stringify({ data: cu }));
    await transformFromRaw("shopee/wallet", []);
    expect(await dongNap()).toEqual([]);
    expect(await prisma.shopeeSettlement.count()).toBe(5);

    const kq = await nhap();
    expect(kq.landed).toBe(3); // chỉ 3 dòng nạp đổi payload; dòng thường y hash cũ
    expect((await dongNap()).reduce((s, d) => s + d.amount, 0)).toBe(1_340_000);
    expect(await prisma.shopeeSettlement.count()).toBe(5); // khoá không đổi ⇒ không đếm hai lần
  });

  it("Silver đủ mà chi phí thiếu ⇒ nhập lại tự bù và nói thật số dòng bù", async () => {
    await nhap();
    await prisma.expense.deleteMany({ where: { refId: "SHOPEE_VI:2026-12-15T07:15:20+07:00|OTHER|-|-460000" } });
    expect((await nhap()).recovered).toBe(1);
    expect((await dongNap()).reduce((s, d) => s + d.amount, 0)).toBe(1_340_000);
  });

  it("ghi chi phí lỗi ⇒ báo ĐỎ, không toast xanh; hết lỗi nhập lại là đủ", async () => {
    // Mất danh mục ads ⇒ khoá ngoại chặn câu ghi: lỗi DB thật, không giả lập.
    await prisma.expenseCategory.delete({ where: { id: "ads" } });
    try {
      const r = await importShopeeWallet(form(FILE_CHUAN));
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.code).toBe("PARTIAL_PERSIST");
        expect(r.error).toContain("3 dòng");
      }
      expect(await dongNap()).toEqual([]);
      expect(await prisma.shopeeSettlement.count()).toBe(5);
    } finally {
      await seedReference();
    }
    expect((await nhap()).recovered).toBe(3);
    expect(await dongNap()).toHaveLength(3);
  });

  it("dòng máy bị lệch (ngày/kênh/tiền sai) ⇒ đưa về đúng bản gốc; khoản nhập tay chiếm khoá thì giữ nguyên", async () => {
    await nhap();
    const [a, b] = await dongNap();
    await prisma.expense.update({ where: { id: a.id }, data: { amount: 1, channelId: "tiktok", date: vn("2026-12-01") } });
    await prisma.expense.update({ where: { id: b.id }, data: { amount: 7, source: "MANUAL" } });
    const w: string[] = [];
    const st = await transformFromRaw("shopee/wallet", w);
    expect(st).toMatchObject({ skipped: 0, boQuaCoChuDich: 1 });
    expect(w.join()).toContain("trùng khoá");
    const sau = new Map((await dongNap()).map((d) => [d.id, d]));
    expect(sau.get(a.id)).toMatchObject({ amount: 460_000, channelId: "shopee", date: vn("2026-12-15") });
    expect(sau.get(b.id)).toMatchObject({ amount: 7, source: "MANUAL" });
  });
});

describe("mốc M", () => {
  it("M = 20/12: bỏ hai lần nạp 15/12 (không tính là thiếu), ghi lần 20/12; nhập lại vẫn thành công", async () => {
    await batNo("2026-12-20");
    const kq = await nhap();
    expect(kq.warnings.join()).toContain("Bỏ qua 2 lần nạp");
    expect((await dongNap()).map((d) => d.amount)).toEqual([550_000]);
    expect((await nhap()).recovered).toBe(0);
    const st = await transformFromRaw("shopee/wallet", []);
    expect(st).toMatchObject({ skippedTruocM: 2, skipped: 0, adsExpensesUpserted: 1 });
  });

  it("bật sau khi đã nhập: dòng trước M giữ nguyên, không sửa không xoá", async () => {
    await nhap();
    await batNo("2026-12-20");
    await nhap();
    await transformFromRaw("shopee/wallet", []);
    expect((await dongNap()).map((d) => d.amount)).toEqual([460_000, 330_000, 550_000]);
  });
});

describe("hai đường nạp quảng cáo Shopee trong cùng một ngày", () => {
  const MOT_LAN_NAP = FILE_CHUAN.filter((d) => d.loai === "THU" || d.tien === -460_000);
  const napThe = (cardId: string | null) =>
    prisma.expense.create({
      data: {
        date: vn("2026-12-15"), categoryId: "ads", adsSource: "SHOPEE_ADS", channelId: "shopee", amount: 460_000,
        description: "Nạp Shopee Ads", source: "MANUAL", cardId,
      },
    });

  it.each([["SHOPEE_ADS chưa gắn thẻ", false], ["SHOPEE_ADS đang gắn vào chính thẻ đó", true]])(
    "%s: ví 460.000 + thẻ 460.000 ⇒ chi phí 920.000, quỹ không đổi, nợ thẻ +460.000; nhập lại không đổi số nào",
    async (_ten, gan) => {
      await moSo();
      await batNo("2026-12-01");
      const the = await taoThe();
      if (gan) await prisma.ganNenTangThe.create({ data: { cardId: the, nenTang: "SHOPEE_ADS", tuNgay: vn("2026-12-01") } });
      const quyTruoc = await quyCuoiT12();
      expect(await noThe(the)).toBe(0);
      await napThe(the);

      for (let lan = 1; lan <= 2; lan++) {
        const kq = await nhap(MOT_LAN_NAP);
        expect(kq.warnings, "nạp bằng thẻ là hợp lệ, không được nhắc").toEqual([]);
        expect((await calcPnl(T12)).adsBySource.SHOPEE_ADS, `lần ${lan}`).toBe(920_000);
        expect(await quyCuoiT12(), `lần ${lan}`).toBe(quyTruoc);
        expect(await noThe(the), `lần ${lan}`).toBe(460_000);
      }
    },
  );

  it("khoản ghi tay KHÔNG thẻ cùng ngày ⇒ VẪN ghi lần nạp từ ví, kèm cảnh báo nghi trùng (cả lúc xem trước)", async () => {
    await napThe(null);
    const xem = await previewShopeeWalletImport(form(FILE_CHUAN));
    if (!xem.ok) throw new Error(xem.error);
    expect(xem.data.warnings[0]).toContain("Nghi trùng ngày 15/12/2026");
    expect(await dongNap()).toEqual([]); // xem trước không ghi gì

    const kq = await nhap();
    expect(kq.warnings[0]).toContain("Nghi trùng ngày 15/12/2026");
    expect(kq.warnings).toHaveLength(1); // ngày 20/12 không có khoản tay ⇒ không nhắc
    expect((await calcPnl(T12)).adsBySource.SHOPEE_ADS).toBe(1_800_000);
  });
});

describe("ví ads trả trước và bước bật không nhìn thấy dòng nạp từ ví bán hàng", () => {
  const taoVi = () => prisma.viAdsTraTruoc.create({ data: { nenTang: "SHOPEE_ADS", soDuNeo: 0, ngayNeo: vn("2026-12-01") } });

  it("số dư ví không bị trừ; hồ sơ ví xoá và khôi phục được", async () => {
    await batNo("2026-12-01");
    const vi = await taoVi();
    await nhap();
    expect(await soDuViAds("SHOPEE_ADS", vn("2026-12-31"))).toBe(0);
    expect(await xoaViAds(vi.id)).toEqual({ ok: true, data: undefined });
    const rac = await prisma.banGhiDaXoa.findFirstOrThrow({ where: { bang: "ViAdsTraTruoc" }, orderBy: { xoaLuc: "desc" } });
    expect((await khoiPhucBanGhi(rac.id)).ok).toBe(true);
    await prisma.banGhiDaXoa.deleteMany({ where: { bang: "ViAdsTraTruoc" } });
  });

  it("chi ghi tay không thẻ vẫn trừ ví như cũ", async () => {
    await batNo("2026-12-01");
    await taoVi();
    await nhap();
    await prisma.expense.create({
      data: { date: vn("2026-12-21"), categoryId: "ads", adsSource: "SHOPEE_ADS", amount: 100_000, description: "tay", source: "MANUAL" },
    });
    expect(await soDuViAds("SHOPEE_ADS", vn("2026-12-31"))).toBe(-100_000);
  });

  it("bước bật không đòi hồ sơ ví vì dòng nạp từ ví bán hàng; có khoản ghi tay thì vẫn đòi", async () => {
    const homNay = vn("2026-12-31");
    const ma = async () => (await kiemDieuKienBat({ mocM: vn("2026-12-28"), homNay })).map((l) => l.code);
    await nhap();
    expect(await ma()).not.toContain("THIEU_HO_SO_VI");
    await prisma.expense.create({
      data: { date: vn("2026-12-21"), categoryId: "ads", adsSource: "SHOPEE_ADS", amount: 100_000, description: "tay", source: "MANUAL" },
    });
    expect(await ma()).toContain("THIEU_HO_SO_VI");
  });
});

describe("previewShopeeWalletImport — tóm tắt cho giao diện", () => {
  async function xemTruoc(ds: Dong[]) {
    const r = await previewShopeeWalletImport(form(ds));
    if (!r.ok) throw new Error(r.error);
    expect(r.data.checksumOk).toBe(true);
    return r.data;
  }

  it("chưa nhập gì: napAds / rutVi là số dương, daCo 0; lệnh rút bị đảo làm giảm rutVi; không ghi gì", async () => {
    const d = await xemTruoc([...FILE_CHUAN, { luc: "2026-12-27 10:00:00", loai: "RUT", tien: 500_000 }]);
    expect(d.napAds).toEqual({ soDong: 3, tong: 1_340_000, daCo: 0 });
    expect(d.rutVi).toEqual({ soDong: 2, tong: 1_500_000, daCo: 0 });
    expect(await prisma.shopeeSettlement.count()).toBe(0);
    expect(await prisma.rawShopeeWalletTxn.count()).toBe(0);
    expect(await dongNap()).toEqual([]);
  });

  it("file không có lần nạp / rút nào ⇒ 0, không phải −0", async () => {
    const d = await xemTruoc([FILE_CHUAN[0]]);
    expect(d.napAds).toEqual({ soDong: 0, tong: 0, daCo: 0 });
    expect(Object.is(d.rutVi.tong, 0)).toBe(true);
  });

  const CO_2_LAN_RUT: Dong[] = [
    { luc: "2026-12-02 08:00:00", loai: "THU", tien: 9_000_000 },
    { luc: "2026-12-03 09:00:00", loai: "RUT", tien: -1_100_000 },
    { luc: "2026-12-04 09:00:00", loai: "NAP_MOI", tien: -210_000 },
    { luc: "2026-12-05 09:00:00", loai: "RUT", tien: -1_200_000 },
  ];
  const THEM_3_LAN_RUT: Dong[] = [
    { luc: "2026-12-06 09:00:00", loai: "RUT", tien: -700_000 },
    { luc: "2026-12-07 09:00:00", loai: "NAP_MOI", tien: -220_000 },
    { luc: "2026-12-08 09:00:00", loai: "RUT", tien: -800_000 },
    { luc: "2026-12-09 09:00:00", loai: "RUT", tien: -900_000 },
  ];

  it("đã nhập 2 lần rút, file chồng có 5 ⇒ báo 3 mới + 2 đã có, và quỹ tăng ĐÚNG số đã báo", async () => {
    await moSo();
    await nhap(CO_2_LAN_RUT);
    const quyTruoc = await quyCuoiT12();
    const chong = [...CO_2_LAN_RUT, ...THEM_3_LAN_RUT];

    const d = await xemTruoc(chong);
    expect(d.rutVi).toEqual({ soDong: 3, tong: 2_400_000, daCo: 2 });
    expect(d.napAds).toEqual({ soDong: 1, tong: 220_000, daCo: 1 });

    await nhap(chong);
    expect((await quyCuoiT12()) - quyTruoc).toBe(d.rutVi.tong);
    expect(await dongNap()).toHaveLength(2);

    const lai = await xemTruoc(chong);
    expect(lai.rutVi).toEqual({ soDong: 0, tong: 0, daCo: 5 });
    expect(lai.napAds).toEqual({ soDong: 0, tong: 0, daCo: 2 });
  });

  it("chỉ có dòng ĐẢO lệnh rút là mới ⇒ tong âm, quỹ giảm đúng số đó", async () => {
    await moSo();
    await nhap(CO_2_LAN_RUT);
    const quyTruoc = await quyCuoiT12();
    const coDao: Dong[] = [...CO_2_LAN_RUT, { luc: "2026-12-06 10:00:00", loai: "RUT", tien: 1_200_000 }];
    const d = await xemTruoc(coDao);
    expect(d.rutVi).toEqual({ soDong: 1, tong: -1_200_000, daCo: 2 });
    await nhap(coDao);
    expect((await quyCuoiT12()) - quyTruoc).toBe(-1_200_000);
  });

  it("hai lần rút TRÙNG khoá gốc (phân biệt bằng khoaPhu): khoá xem trước = khoá kho thô dựng", async () => {
    await moSo();
    const trung: Dong[] = [
      CO_2_LAN_RUT[0],
      { luc: "2026-12-03 09:00:00", loai: "RUT", tien: -1_100_000, chiTiet: "Rút Tiền về tài khoản A" },
      { luc: "2026-12-03 09:00:00", loai: "RUT", tien: -1_100_000, chiTiet: "Rút Tiền về tài khoản B" },
    ];
    const quyTruoc = await quyCuoiT12();
    const d = await xemTruoc(trung);
    expect(d.rutVi).toEqual({ soDong: 2, tong: 2_200_000, daCo: 0 });
    await nhap(trung);
    expect((await quyCuoiT12()) - quyTruoc).toBe(2_200_000);
    const khoa = (await prisma.shopeeSettlement.findMany({ where: { type: "WITHDRAWAL" } })).map((x) => x.externalId);
    expect(khoa.filter((k) => k.includes("|ct:")), "ca này phải thật sự có hậu tố khoaPhu").toHaveLength(1);
    expect((await xemTruoc(trung)).rutVi).toEqual({ soDong: 0, tong: 0, daCo: 2 });
  });

  it("dòng rút đã vào kho thô mà chưa vào Silver (lượt trước chết giữa chừng) ⇒ vẫn là MỚI, vì quỹ chưa cộng", async () => {
    await nhap(CO_2_LAN_RUT);
    await prisma.shopeeSettlement.deleteMany({ where: { amount: -1_200_000 } });
    expect((await xemTruoc(CO_2_LAN_RUT)).rutVi).toEqual({ soDong: 1, tong: 1_200_000, daCo: 1 });
  });

  it("lần nạp trước M: không hứa ghi, không nằm trong phần mới; đã có chi phí từ trước khi bật thì kể là đã có", async () => {
    await batNo("2026-12-20");
    const d = await xemTruoc(FILE_CHUAN);
    expect(d.napAds).toEqual({ soDong: 1, tong: 550_000, daCo: 0 });
    expect(d.warnings[0]).toContain("Bỏ qua 2 lần nạp");
    await nhap();
    expect(await dongNap()).toHaveLength(1); // đúng số đã hứa

    await don();
    await nhap();
    await batNo("2026-12-20");
    expect((await xemTruoc(FILE_CHUAN)).napAds).toEqual({ soDong: 0, tong: 0, daCo: 3 });
  });
});

describe("hai lượt nhập cùng một file chạy đồng thời", () => {
  it("không nhân đôi, không deadlock, cả hai báo xong; quỹ và Lãi/Lỗ đúng như nhập một lần", async () => {
    await moSo();
    for (let vong = 1; vong <= 5; vong++) {
      await prisma.expense.deleteMany();
      await prisma.shopeeSettlement.deleteMany();
      await prisma.rawShopeeWalletTxn.deleteMany();
      const kq = await Promise.all([importShopeeWallet(form(FILE_CHUAN)), importShopeeWallet(form(FILE_CHUAN))]);
      expect(kq.map((r) => (r.ok ? "ok" : r.error)), `vòng ${vong}`).toEqual(["ok", "ok"]);
      expect((await dongNap()).map((d) => d.amount), `vòng ${vong}`).toEqual([460_000, 330_000, 550_000]);
      expect(await prisma.shopeeSettlement.count()).toBe(5);
      expect(await quyCuoiT12()).toBe(52_000_000);
      expect((await calcPnl(T12)).adsBySource.SHOPEE_ADS).toBe(1_340_000);
    }
  }, 60_000);
});

describe("Chênh lệch dự kiến", () => {
  it("giảm đúng tổng nạp từ ví bằng khoản riêng; tiền chi thật, net ví và quỹ không đổi; kỳ khác không dính", async () => {
    await moSo();
    await prisma.expense.create({
      data: { date: vn("2026-12-05"), categoryId: "other", amount: 700_000, description: "Chi tay", source: "MANUAL" },
    });
    const truoc = await computeCashFlow(T12);
    expect(truoc.napAdsTuViShopee).toBe(0);
    await nhap();
    const sau = await computeCashFlow(T12);
    expect(sau.napAdsTuViShopee).toBe(1_340_000);
    expect(sau.balance - truoc.balance).toBe(-1_340_000);
    expect(sau.cashOut).toBe(700_000);
    expect(sau.outBreakdown.reduce((s, b) => s + b.amount, 0)).toBe(sau.cashOut);
    expect(sau.balance).toBe(
      sau.expectedIn + sau.otherIn + sau.thuNhapTaiChinh - sau.cashOut - sau.otherOut - sau.napAdsTuViShopee,
    );
    expect(sau.actualIn.shopee).toMatchObject({ net: 5_000_000, withdrawn: 2_000_000, unclassifiedCount: 0 });
    expect(await quyCuoiT12()).toBe(50_000_000 - 700_000 + 2_000_000);
    expect((await computeCashFlow({ from: vn("2026-11-01"), to: vn("2026-11-30") })).napAdsTuViShopee).toBe(0);
  });
});
