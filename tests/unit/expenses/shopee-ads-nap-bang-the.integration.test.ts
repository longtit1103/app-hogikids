import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Nạp Shopee Ads BẰNG THẺ — ghi tay qua form chi phí, đi trọn server action trên DB thật. M = 01/11/2026, hôm nay ghim
 * 26/11/2026. Tiền chỉ được rời quỹ MỘT lần, lúc trả thẻ; lúc nạp chỉ có Lãi/Lỗ và nợ thẻ đổi. Meta/TikTok vẫn đi theo
 * nền tảng gắn thẻ nên không nhận thẻ ghi tay.
 */
vi.mock("@/lib/quyen/nguoi-dung-phien", async (goc) => ({
  ...(await goc<typeof import("@/lib/quyen/nguoi-dung-phien")>()),
  docNguoiDungPhien: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import type { Prisma } from "@/generated/prisma/client";
import { createCashMovement } from "@/lib/actions/cash-movements";
import { createExpense, deleteExpense, updateExpense } from "@/lib/actions/expenses";
import { ganNenTang } from "@/lib/actions/the-tin-dung";
import { khoiPhucBanGhi } from "@/lib/actions/thung-rac";
import { taoViAds, xoaViAds } from "@/lib/actions/vi-ads";
import { KEY_NO_PHAI_TRA_TU_NGAY } from "@/lib/no-phai-tra/cong-bat-no-phai-tra";
import { docDuNoCacThe } from "@/lib/no-phai-tra/du-no-the";
import { khoaDuongNapTheShopeeAds, LOI_DA_CO_HO_SO_VI_SHOPEE_ADS } from "@/lib/no-phai-tra/shopee-ads-mot-duong-nap-the";
import { soDuViAds } from "@/lib/no-phai-tra/so-du-vi-ads";
import { prisma } from "@/lib/prisma";
import { docNguoiDungPhien } from "@/lib/quyen/nguoi-dung-phien";
import { calcPnl } from "@/lib/reports/pnl";
import { tinhSoQuyThang } from "@/lib/so-quy/so-quy-queries";

import { nguoiDungGia } from "../../helpers/nguoi-dung-gia";
import { seedReference, truncateBusinessTables } from "../../helpers/test-db";

const vn = (ngay: string, gio = "00:00:00") => new Date(`${ngay}T${gio}+07:00`);
const T11 = { from: vn("2026-11-01"), to: vn("2026-11-30") };
const OK = { ok: true, data: undefined };
let the = "";

const napThe = (p: Record<string, unknown> = {}) => ({
  date: vn("2026-11-20"),
  categoryId: "ads",
  adsSource: "SHOPEE_ADS",
  channelId: "shopee",
  amount: 540_000,
  description: "Nạp Shopee Ads",
  cardId: the,
  ...p,
});

/** Ba con số của một khoản nạp: quảng cáo Shopee trong Lãi/Lỗ, quỹ cuối tháng, dư nợ thẻ. */
async function ba() {
  const [pnl, quy, no] = await Promise.all([calcPnl(T11), tinhSoQuyThang(T11), docDuNoCacThe(vn("2026-11-26"))]);
  return { laiRong: pnl.netProfit, adsShopee: pnl.adsBySource.SHOPEE_ADS ?? 0, quy: quy.cuoiKy, noThe: no.find((n) => n.cardId === the)?.duNo };
}
const dongDuy = () => prisma.expense.findFirstOrThrow();

beforeAll(async () => {
  await seedReference();
}, 60_000);

beforeEach(async () => {
  await truncateBusinessTables();
  await prisma.banGhiDaXoa.deleteMany();
  await prisma.setting.deleteMany({ where: { key: KEY_NO_PHAI_TRA_TU_NGAY } });
  await prisma.setting.create({ data: { key: KEY_NO_PHAI_TRA_TU_NGAY, value: "2026-11-01" } });
  await prisma.cashMovement.create({
    data: { date: vn("2026-10-01"), kind: "CAPITAL_IN", amount: 10_000_000, description: "Mở sổ" },
  });
  the = (await prisma.theTinDung.create({ data: { ten: "Thẻ A", ngayChotSaoKe: 25, ngayHanTra: 10 } })).id;
  await prisma.kySaoKeThe.create({ data: { cardId: the, ngayChot: vn("2026-10-31"), soDu: 0, laNeoMoSo: true } });
  vi.mocked(docNguoiDungPhien).mockResolvedValue(nguoiDungGia());
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(vn("2026-11-26", "10:00:00"));
});
afterEach(() => {
  vi.useRealTimers();
});
afterAll(async () => {
  await truncateBusinessTables();
  await prisma.banGhiDaXoa.deleteMany();
  await prisma.setting.deleteMany({ where: { key: KEY_NO_PHAI_TRA_TU_NGAY } });
  await prisma.$disconnect();
});

describe("nạp Shopee Ads bằng thẻ", () => {
  it("nạp ⇒ Lãi/Lỗ −540.000, quỹ không đổi, nợ thẻ +540.000; trả thẻ ⇒ quỹ −540.000 đúng một lần, nợ về 0", async () => {
    expect(await ba()).toEqual({ laiRong: 0, adsShopee: 0, quy: 10_000_000, noThe: 0 });

    expect(await createExpense(napThe())).toEqual(OK);
    expect(await dongDuy()).toMatchObject({ cardId: the, source: "MANUAL", adsSource: "SHOPEE_ADS" });
    expect(await ba()).toEqual({ laiRong: -540_000, adsShopee: 540_000, quy: 10_000_000, noThe: 540_000 });

    const tra = await createCashMovement({ date: vn("2026-11-25"), kind: "CARD_PAY", amount: 540_000, description: "Trả thẻ", cardId: the });
    expect(tra.ok, JSON.stringify(tra)).toBe(true);
    expect(await ba()).toEqual({ laiRong: -540_000, adsShopee: 540_000, quy: 9_460_000, noThe: 0 });
  });

  it("sửa bỏ thẻ ⇒ trừ quỹ, hết nợ thẻ; gắn lại thẻ ⇒ ngược lại; Lãi/Lỗ không đổi", async () => {
    await createExpense(napThe());
    const { id } = await dongDuy();
    expect(await updateExpense(id, napThe({ cardId: null }))).toEqual(OK);
    expect(await ba()).toEqual({ laiRong: -540_000, adsShopee: 540_000, quy: 9_460_000, noThe: 0 });
    expect(await updateExpense(id, napThe())).toEqual(OK);
    expect(await ba()).toEqual({ laiRong: -540_000, adsShopee: 540_000, quy: 10_000_000, noThe: 540_000 });
  });

  it.each(["META", "TIKTOK_ADS"])("đổi nguồn sang %s mà còn thẻ ⇒ từ chối (gửi thẻ lẫn không gửi ô thẻ); gỡ thẻ thì được", async (adsSource) => {
    await createExpense(napThe());
    const { id } = await dongDuy();
    expect(await updateExpense(id, napThe({ adsSource }))).toMatchObject({ ok: false, field: "cardId" });
    expect(await updateExpense(id, napThe({ adsSource, cardId: undefined }))).toMatchObject({ ok: false, field: "cardId" });
    expect(await dongDuy()).toMatchObject({ adsSource: "SHOPEE_ADS", cardId: the });
    expect(await updateExpense(id, napThe({ adsSource, cardId: null }))).toEqual(OK);
  });

  it("quảng cáo thiếu nguồn / sửa bỏ nguồn mà có thẻ ⇒ từ chối", async () => {
    expect(await createExpense(napThe({ adsSource: undefined }))).toMatchObject({ ok: false });
    await createExpense(napThe());
    expect(await updateExpense((await dongDuy()).id, napThe({ adsSource: undefined }))).toMatchObject({ ok: false });
    expect(await dongDuy()).toMatchObject({ adsSource: "SHOPEE_ADS", cardId: the });
  });

  it("form cũ không gửi ô thẻ ⇒ GIỮ thẻ của dòng Shopee Ads", async () => {
    await createExpense(napThe());
    expect(await updateExpense((await dongDuy()).id, napThe({ amount: 600_000, cardId: undefined }))).toEqual(OK);
    expect(await dongDuy()).toMatchObject({ amount: 600_000, cardId: the });
  });

  it("các cổng thẻ vẫn đứng: trước M, thẻ đóng, ngày chưa sau neo, lặp tháng, thiếu quyền Sổ quỹ", async () => {
    expect(await createExpense(napThe({ date: vn("2026-10-31") }))).toMatchObject({ ok: false, field: "date" });
    expect(await createExpense(napThe({ recurringMonthly: true }))).toMatchObject({ ok: false });
    await prisma.kySaoKeThe.updateMany({ where: { cardId: the }, data: { ngayChot: vn("2026-11-20") } });
    expect(await createExpense(napThe())).toMatchObject({ ok: false });
    await prisma.kySaoKeThe.updateMany({ where: { cardId: the }, data: { ngayChot: vn("2026-10-31") } });
    await prisma.theTinDung.update({ where: { id: the }, data: { closedAt: vn("2026-11-21") } });
    expect(await createExpense(napThe())).toMatchObject({ ok: false, code: "THE_DA_DONG" });
    await prisma.theTinDung.update({ where: { id: the }, data: { closedAt: null } });
    vi.mocked(docNguoiDungPhien).mockResolvedValue(nguoiDungGia({ role: "STAFF", quyen: new Set(["chi-phi:xem", "chi-phi:sua"]) } as never));
    expect(await createExpense(napThe())).toMatchObject({ ok: false, code: "KHONG_CO_QUYEN" });
    expect(await prisma.expense.count()).toBe(0);
  });

  it("dòng máy ghi từ ví Shopee không bao giờ nhận thẻ: form từ chối, DB từ chối", async () => {
    const { id } = await prisma.expense.create({
      data: {
        date: vn("2026-11-20"), categoryId: "ads", adsSource: "SHOPEE_ADS", channelId: "shopee", amount: 540_000,
        description: "ví", source: "ADS_API", refId: "SHOPEE_VI:tu-che",
      },
    });
    expect(await updateExpense(id, napThe())).toMatchObject({ ok: false, code: "ADS_API_LOCKED" });
    await expect(prisma.expense.update({ where: { id }, data: { cardId: the } })).rejects.toThrow(/Expense_card_chi_manual/);
  });

  it("xoá rồi khôi phục từ thùng rác ⇒ nợ thẻ về 0 rồi trở lại đúng số, quỹ không đổi", async () => {
    await createExpense(napThe());
    expect((await deleteExpense((await dongDuy()).id, "only")).ok).toBe(true);
    expect(await ba()).toEqual({ laiRong: 0, adsShopee: 0, quy: 10_000_000, noThe: 0 });
    const rac = await prisma.banGhiDaXoa.findFirstOrThrow({ where: { bang: "Expense" } });
    expect((await khoiPhucBanGhi(rac.id)).ok).toBe(true);
    expect(await dongDuy()).toMatchObject({ cardId: the });
    expect(await ba()).toEqual({ laiRong: -540_000, adsShopee: 540_000, quy: 10_000_000, noThe: 540_000 });
  });

  it("nền tảng SHOPEE_ADS vẫn KHÔNG gắn được vào thẻ", async () => {
    expect((await ganNenTang({ cardId: the, nenTang: "SHOPEE_ADS", tuNgay: vn("2026-11-10") })).ok).toBe(false);
    expect(await prisma.ganNenTangThe.count()).toBe(0);
  });
});

/**
 * Có hồ sơ ví thì nạp bằng thẻ đi `ADS_TOPUP` (cộng nợ thẻ). Ghi thêm khoản chi kèm thẻ cho cùng lần nạp là nợ thẻ cộng hai
 * lần mà không số nào báo ⇒ hai đường phải loại trừ nhau ở cả hai chiều, kể cả khi bấm cùng lúc.
 */
describe("hồ sơ ví ads trả trước và khoản chi kèm thẻ loại trừ nhau", () => {
  const TU_CHOI = { ok: false, field: "cardId", code: "DA_CO_HO_SO_VI_ADS", error: LOI_DA_CO_HO_SO_VI_SHOPEE_ADS };
  const coVi = (neo = "2026-10-31") =>
    prisma.viAdsTraTruoc.create({ data: { nenTang: "SHOPEE_ADS", soDuNeo: 0, ngayNeo: vn(neo) } });
  const dungVi = () => taoViAds({ nenTang: "SHOPEE_ADS", nguonNap: "CARD" }); // neo = hôm qua 25/11

  it("có hồ sơ ví: tạo kèm thẻ, gắn thẻ vào khoản không thẻ, đổi khoản khác đang có thẻ thành Shopee Ads ⇒ đều từ chối", async () => {
    await coVi();
    expect(await createExpense(napThe())).toEqual(TU_CHOI);
    expect(await createExpense(napThe({ cardId: null }))).toEqual(OK);
    const khongThe = await dongDuy();
    expect(await updateExpense(khongThe.id, napThe())).toEqual(TU_CHOI);

    expect(await createExpense(napThe({ categoryId: "other", adsSource: undefined, description: "Phí thẻ" }))).toEqual(OK);
    const phiThe = await prisma.expense.findFirstOrThrow({ where: { categoryId: "other" } });
    expect(await updateExpense(phiThe.id, napThe())).toEqual(TU_CHOI);
    expect(await updateExpense(phiThe.id, napThe({ cardId: undefined }))).toEqual(TU_CHOI);
    expect((await ba()).noThe).toBe(540_000); // chỉ khoản phí thẻ
  });

  it("nạp đúng đường (ADS_TOPUP bằng thẻ) + khoản chi không thẻ ⇒ nợ thẻ +540.000 một lần, ví về 0, quỹ không đổi", async () => {
    const vi = await coVi();
    const nap = await createCashMovement({
      date: vn("2026-11-20"), kind: "ADS_TOPUP", amount: 540_000, description: "Nạp", cardId: the, viAdsId: vi.id,
    });
    expect(nap.ok, JSON.stringify(nap)).toBe(true);
    expect(await createExpense(napThe({ cardId: null }))).toEqual(OK);
    expect(await ba()).toEqual({ laiRong: -540_000, adsShopee: 540_000, quy: 10_000_000, noThe: 540_000 });
    expect(await soDuViAds("SHOPEE_ADS", vn("2026-11-26"))).toBe(0);
  });

  it("khoản có thẻ từ trước khi có hồ sơ ví: sửa số tiền/mô tả, đổi thẻ, bỏ thẻ được; dời ngày qua khỏi neo thì không", async () => {
    await createExpense(napThe());
    const { id } = await dongDuy();
    expect((await dungVi()).ok).toBe(true); // 20/11 ≤ neo 25/11 ⇒ dựng được
    expect(await updateExpense(id, napThe({ amount: 600_000, description: "Sửa" }))).toEqual(OK);
    expect(await updateExpense(id, napThe({ amount: 600_000, date: vn("2026-11-26") }))).toEqual(TU_CHOI);
    expect((await ba()).noThe).toBe(600_000);
    expect(await updateExpense(id, napThe({ amount: 600_000, cardId: null }))).toEqual(OK);
    expect(await updateExpense(id, napThe({ amount: 600_000 }))).toEqual(TU_CHOI); // đã bỏ thì không gắn lại
  });

  it("chiều ngược: đang có khoản chi kèm thẻ sau ngày neo ⇒ không dựng được hồ sơ ví, câu lỗi nêu số khoản + ngày", async () => {
    await createExpense(napThe({ date: vn("2026-11-26") }));
    const r = await dungVi();
    expect(r).toMatchObject({ ok: false, code: "CO_CHI_ADS_TRU_THE", field: "nenTang" });
    expect(r.ok === false && r.error).toContain("1 khoản chi Shopee Ads trừ vào thẻ từ 26/11/2026");
    expect(await updateExpense((await dongDuy()).id, napThe({ date: vn("2026-11-26"), cardId: null }))).toEqual(OK);
    // Không còn vướng thẻ ⇒ dựng được (khoản không thẻ sau neo theo luật sẵn có của hồ sơ ví).
    expect((await dungVi()).ok).toBe(true);
  });

  it("thùng rác: khoản chi kèm thẻ không khôi phục được khi đã có hồ sơ ví; hồ sơ ví không khôi phục được khi có khoản chi kèm thẻ", async () => {
    await createExpense(napThe());
    await deleteExpense((await dongDuy()).id, "only");
    const racChi = await prisma.banGhiDaXoa.findFirstOrThrow({ where: { bang: "Expense" } });
    const vi = await coVi("2026-11-05"); // neo ≥ M: ví không thuộc bước bật nên xoá được
    expect(await khoiPhucBanGhi(racChi.id)).toMatchObject({ ok: false, error: LOI_DA_CO_HO_SO_VI_SHOPEE_ADS });

    expect((await xoaViAds(vi.id)).ok).toBe(true);
    expect((await khoiPhucBanGhi(racChi.id)).ok).toBe(true);
    const racVi = await prisma.banGhiDaXoa.findFirstOrThrow({ where: { bang: "ViAdsTraTruoc" } });
    const r = await khoiPhucBanGhi(racVi.id);
    expect(r.ok === false && r.error).toContain("khoản chi Shopee Ads trừ vào thẻ");
    expect(await prisma.viAdsTraTruoc.count()).toBe(0);
  });

  it("bấm cùng lúc: dựng hồ sơ ví và ghi khoản chi kèm thẻ hôm nay ⇒ đúng MỘT bên thành công", async () => {
    for (let lan = 0; lan < 5; lan++) {
      await prisma.expense.deleteMany();
      await prisma.viAdsTraTruoc.deleteMany();
      const [vi, chi] = await Promise.all([dungVi(), createExpense(napThe({ date: vn("2026-11-26") }))]);
      expect([vi.ok, chi.ok].filter(Boolean), `lần ${lan}`).toHaveLength(1);
    }
  });

  /** Bên kia giữ khoá loại trừ + câu ghi CHƯA commit; `chay` phải chờ nó rồi mới quyết. */
  async function chayKhiBenKiaChuaCommit<T>(ghiBenKia: (tx: Prisma.TransactionClient) => Promise<unknown>, chay: () => Promise<T>) {
    let tha = () => {};
    const choTha = new Promise<void>((r) => (tha = r));
    let daGiu = () => {};
    const choGiu = new Promise<void>((r) => (daGiu = r));
    const giu = prisma.$transaction(
      async (tx) => {
        await khoaDuongNapTheShopeeAds(tx);
        await ghiBenKia(tx);
        daGiu();
        await choTha;
      },
      { timeout: 10_000 },
    );
    await choGiu;
    const kq = chay();
    const xongSom = await Promise.race([kq.then(() => true), new Promise<false>((r) => setTimeout(() => r(false), 300))]);
    tha();
    await giu;
    return { xongSom, kq: await kq };
  }

  it("ghi khoản chi kèm thẻ chờ lượt dựng hồ sơ ví chưa commit, rồi bị từ chối", async () => {
    const r = await chayKhiBenKiaChuaCommit(
      (tx) => tx.viAdsTraTruoc.create({ data: { nenTang: "SHOPEE_ADS", soDuNeo: 0, ngayNeo: vn("2026-11-25") } }),
      () => createExpense(napThe({ date: vn("2026-11-26") })),
    );
    expect(r).toEqual({ xongSom: false, kq: TU_CHOI });
  });

  it("dựng hồ sơ ví chờ lượt ghi khoản chi kèm thẻ chưa commit, rồi bị từ chối", async () => {
    const r = await chayKhiBenKiaChuaCommit(
      (tx) => tx.expense.create({ data: { ...napThe({ date: vn("2026-11-26") }), source: "MANUAL" } as Prisma.ExpenseUncheckedCreateInput }),
      dungVi,
    );
    expect(r).toMatchObject({ xongSom: false, kq: { ok: false, code: "CO_CHI_ADS_TRU_THE" } });
  });
});
