import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { KEY_NO_PHAI_TRA_TU_NGAY } from "@/lib/no-phai-tra/cong-bat-no-phai-tra";
import { docLuaChonDongTienNo } from "@/lib/no-phai-tra/lua-chon-dong-tien-no";
import { prisma } from "@/lib/prisma";
import type { Quyen } from "@/lib/quyen/danh-muc-quyen";
import { listKhoanVay } from "@/lib/so-quy/khoan-vay-queries";
import { docDuLieuGhiNhanh } from "@/lib/tai-chinh/doc-du-lieu-ghi-nhanh";
import { quyenTaiChinh } from "@/lib/tai-chinh/quyen-tai-chinh";

import { nguoiDungGia } from "../helpers/nguoi-dung-gia";
import { seedReference, truncateBusinessTables } from "../helpers/test-db";

// Bọc hàm THẬT để đếm lượt gọi: thiếu quyền ghi ⇒ trường `null` VÀ không truy vấn (không lộ qua props client).
vi.mock("@/lib/so-quy/khoan-vay-queries", async (goc) => {
  const m = await goc<typeof import("@/lib/so-quy/khoan-vay-queries")>();
  return { ...m, listKhoanVay: vi.fn(m.listKhoanVay) };
});
vi.mock("@/lib/no-phai-tra/lua-chon-dong-tien-no", async (goc) => {
  const m = await goc<typeof import("@/lib/no-phai-tra/lua-chon-dong-tien-no")>();
  return { ...m, docLuaChonDongTienNo: vi.fn(m.docLuaChonDongTienNo) };
});

const vn = (iso: string) => new Date(`${iso}+07:00`);
const NOW = vn("2026-12-15T09:00:00");
const vai = (...quyen: Quyen[]) => quyenTaiChinh(nguoiDungGia({ role: "STAFF", quyen: new Set<Quyen>(quyen) }));

beforeAll(async () => {
  await seedReference();
}, 60_000);

beforeEach(async () => {
  await truncateBusinessTables();
  await prisma.setting.deleteMany({ where: { key: KEY_NO_PHAI_TRA_TU_NGAY } });
  vi.mocked(listKhoanVay).mockClear();
  vi.mocked(docLuaChonDongTienNo).mockClear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  await prisma.cashMovement.create({
    data: { date: vn("2026-11-01T08:00:00"), kind: "CAPITAL_IN", amount: 30_000_000, description: "Mở sổ" },
  });
  await prisma.theTinDung.create({ data: { ten: "Thẻ 4826", ngayChotSaoKe: 20, ngayHanTra: 5 } });
  await prisma.setting.create({ data: { key: KEY_NO_PHAI_TRA_TU_NGAY, value: "2026-12-01" } });
});

afterEach(() => {
  vi.useRealTimers();
});

afterAll(async () => {
  await prisma.setting.deleteMany({ where: { key: KEY_NO_PHAI_TRA_TU_NGAY } });
  await prisma.$disconnect();
});

describe("Dữ liệu nút + Ghi theo quyền", () => {
  it("chỉ chi-phi:sua ⇒ mục Chi phí; chỉ nạp danh mục + kênh, không đụng vay / nợ phải trả", async () => {
    const d = await docDuLieuGhiNhanh(vai("chi-phi:xem", "chi-phi:sua"), NOW);
    expect(d.muc).toEqual(["chi-phi"]);
    expect(d.categories?.length).toBeGreaterThan(0);
    expect(d.channels?.length).toBeGreaterThan(0);
    expect(d).toMatchObject({
      theTruThe: null,
      loans: null,
      soTietKiem: null,
      d0: null,
      noPhaiTra: null,
      phieu: null,
      vanTay: null,
      mocM: null,
      // Quyền chi phí vẫn nhận mốc khoá: form không được mời chọn Nhập hàng đã khoá.
      mocKhoaSoChiPhi: "2026-12-01",
      chotThangTruoc: null,
    });
    expect(listKhoanVay).not.toHaveBeenCalled();
    expect(docLuaChonDongTienNo).not.toHaveBeenCalled();
  });

  it("dong-tien:sua thiếu Sổ quỹ ⇒ Tiền vào/ra; không trả thẻ, không danh sách vay/thẻ/phiếu", async () => {
    const d = await docDuLieuGhiNhanh(vai("tai-chinh-dong-tien:xem", "tai-chinh-dong-tien:sua"), NOW);
    expect(d.muc).toEqual(["tien-vao", "tien-ra"]);
    expect(d).toMatchObject({ categories: null, loans: null, noPhaiTra: null, d0: null, mocKhoaSoChiPhi: null, chotThangTruoc: null });
    expect(listKhoanVay).not.toHaveBeenCalled();
    expect(docLuaChonDongTienNo).not.toHaveBeenCalled();
  });

  it("cờ hồ sơ Ví Shopee Ads: chỉ true khi có hồ sơ + đã bật theo dõi nợ + ghi được chi phí", async () => {
    const chiPhi = vai("chi-phi:xem", "chi-phi:sua");
    const co = async (q = chiPhi) => (await docDuLieuGhiNhanh(q, NOW)).coHoSoViShopeeAds;
    expect(await co()).toBe(false);
    await prisma.viAdsTraTruoc.create({ data: { nenTang: "SHOPEE_ADS", soDuNeo: 0, ngayNeo: vn("2026-12-01T00:00:00") } });
    try {
      expect(await co()).toBe(true);
      expect(await co(vai("tai-chinh-dong-tien:xem", "tai-chinh-dong-tien:sua"))).toBe(false);
      await prisma.setting.deleteMany({ where: { key: KEY_NO_PHAI_TRA_TU_NGAY } });
      expect(await co(), "chưa bật thì Nạp ví quảng cáo chưa dùng được, khoản chi vẫn trừ quỹ").toBe(false);
    } finally {
      await prisma.viAdsTraTruoc.deleteMany();
    }
  });

  it("đủ quyền ghi tiền + Sổ quỹ, đã bật nợ phải trả, có thẻ mở ⇒ có Trả thẻ + Chốt số dư và nạp đủ trường", async () => {
    const d = await docDuLieuGhiNhanh(
      vai(
        "chi-phi:xem",
        "chi-phi:sua",
        "tai-chinh-dong-tien:xem",
        "tai-chinh-dong-tien:sua",
        "tai-chinh-so-quy:xem",
        "tai-chinh-so-quy:sua",
      ),
      NOW,
    );
    expect(d.muc).toEqual(["chi-phi", "tien-vao", "tien-ra", "tra-the", "chot-so-du"]);
    expect(d.theTruThe?.map((t) => t.ten)).toEqual(["Thẻ 4826"]);
    expect(d.loans).toEqual([]);
    expect(d.noPhaiTra?.the.map((t) => t.ten)).toEqual(["Thẻ 4826"]);
    expect(d.mocM).toBe("2026-12-01");
    expect(d.d0).not.toBeNull();
    expect(listKhoanVay).toHaveBeenCalled();
    expect(docLuaChonDongTienNo).toHaveBeenCalled();
  });
});
