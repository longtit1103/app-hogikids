// @vitest-environment jsdom
/**
 * Ba tab nguồn của shop: bốn số so kỳ trước, danh sách riêng, bảng sản phẩm đúng khối.
 * Luật: chưa có số thì "—" (không phải 0, không "giảm 100%"); có doanh số live mà không nhận ra phiên thì không được nói
 * "chưa live"; đọc hỏng kỳ trước chỉ mất huy hiệu; mỗi khối hỏng riêng.
 */
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  docNguonDonTiktok: vi.fn(),
  videoTiktok: vi.fn(),
  liveTiktok: vi.fn(),
  sanPhamNguonTiktok: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
vi.mock("@/lib/reports/marketing/nguon-don/doc-nguon-don", () => ({ docNguonDonTiktok: m.docNguonDonTiktok }));
vi.mock("@/lib/reports/marketing/video-tiktok", () => ({ videoTiktok: m.videoTiktok }));
vi.mock("@/lib/reports/marketing/live-tiktok", () => ({ liveTiktok: m.liveTiktok }));
vi.mock("@/lib/reports/marketing/san-pham-nguon-tiktok", () => ({ sanPhamNguonTiktok: m.sanPhamNguonTiktok }));
vi.mock("@/lib/reports/marketing/suc-khoe-dong-bo-analytics", () => ({
  lanChayOkGanNhatAnalyticsTheoStream: async () => ({
    "tiktok/analytics_shop": null,
    "tiktok/analytics_products": null,
    "tiktok/analytics_videos": null,
    "tiktok/analytics_lives": null,
  }),
}));

import { bangLiveCua } from "@/app/(app)/marketing/dung-bang-noi-dung";
import { dungTabNguonShop } from "@/app/(app)/marketing/dung-tab-nguon-shop";

const NOW = new Date("2026-12-24T10:00:00+07:00");
const ngay = (d: string, cuoi = false) => new Date(`${d}T${cuoi ? "23:59:59.999" : "00:00:00"}+07:00`);
const KY = { from: ngay("2026-12-01"), to: ngay("2026-12-10", true) };
const HOM_NAY = { from: ngay("2026-12-24"), to: ngay("2026-12-24", true) };
const KY_TRUOC = { from: ngay("2026-11-21"), to: ngay("2026-11-30", true) };
const HOM_QUA = { from: ngay("2026-12-23"), to: ngay("2026-12-23", true) };
type Ky = { from: Date; to: Date };
const trung = (a: Ky, b: Ky) => a.from.getTime() === b.from.getTime() && a.to.getTime() === b.to.getTime();
function laKyDangXem(r: Ky): boolean {
  if (trung(r, KY) || trung(r, HOM_NAY)) return true;
  if (trung(r, KY_TRUOC) || trung(r, HOM_QUA)) return false;
  throw new Error(`Đọc nhầm kỳ ${r.from.toISOString()} – ${r.to.toISOString()}`);
}

type So = { doanhSo: number | null; don: number | null; hienThi: number | null; click: number | null };
const so = (doanhSo: number | null, don: number | null = 0, hienThi = 0, click = 0): So => ({ doanhSo, don, hienThi, click });
function nguonDon(ghi: { video?: So; live?: So; the?: So; kocLive?: So; thieu?: number; chua?: number } = {}) {
  return {
    nguon: {
      "shop-video": ghi.video ?? so(18_400_000, 79),
      "shop-live": ghi.live ?? so(5_300_000, 21),
      "shop-the": ghi.the ?? so(43_600_000, 186, 612_400, 21_300),
      "koc-video": so(0, null),
      "koc-live": ghi.kocLive ?? so(7_100_000, null),
      "koc-khac": so(0, null),
    },
    soNgayThieu: ghi.thieu ?? 0,
    soNgayChuaSanSang: ghi.chua ?? 0,
    mocSanSang: "2026-12-23",
  };
}
const video = (id: string, luotXem: number) => ({
  id, tieuDe: `Video ${id}`, taiKhoan: "shop_vn", loaiTaiKhoan: "OFFICIAL_ACCOUNTS", dangLuc: "2026-12-02 09:00:00",
  luotXem, ctr: null, donSku: 3, gmvSan: 900_000, gpmSan: null,
});
const boVideo = (ds: ReturnType<typeof video>[], them: object = {}) => ({ video: ds, mocSanSang: "2026-12-23", soNgayThieu: 0, soNgayChuaSanSang: 0, ...them });
const phien = (id: string, khach: number) => ({
  id, tieuDe: `Live ${id}`, taiKhoan: "shop_vn", batDau: "2026-12-05T20:00:00+07:00", thoiLuongGiay: 7_800,
  donSku: 9, gmvSan: 2_300_000, khach, clickSangDon: null, spThemVaoLive: null, coTuongTac: true, cua: "shop",
});
const boLive = (ds: ReturnType<typeof phien>[]) => ({ phien: ds, coCotTuongTac: ds.length > 0, soPhienKhongRoNgay: 0, mocSanSang: "2026-12-23" });
const boSanPham = (them: object = {}) => ({
  dong: [{ id: "p1", ten: "Váy thử", hienThi: 500, click: 60, ctr: 0.12, tiLeThemGio: null, tiLeClickRaDon: null, donSan: 4, gmvSan: 950_000 }],
  mocSanSang: "2026-12-23", soNgayThieu: 0, soNgayChuaSanSang: 0, ...them,
});

beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset();
  m.docNguonDonTiktok.mockImplementation(async (r) => (laKyDangXem(r) ? nguonDon() : nguonDon({ video: so(9_200_000, 50), live: so(4_000_000, 20) })));
  m.videoTiktok.mockImplementation(async (r) => boVideo(laKyDangXem(r) ? [video("a", 41_700), video("b", 300)] : [video("a", 21_000)]));
  m.liveTiktok.mockImplementation(async (r) => boLive(laKyDangXem(r) ? [phien("1", 8), phien("2", 11)] : [phien("0", 16)]));
  m.sanPhamNguonTiktok.mockResolvedValue(boSanPham());
});
afterEach(cleanup);

async function ve(nguon: "video-shop" | "live-shop" | "the-san-pham", range = KY, sp: Record<string, string> = { tab: nguon }) {
  return render(<>{await dungTabNguonShop({ nguon, sp, rangeGoc: range, range, now: NOW })}</>).container;
}
const o = (c: HTMLElement, khoa: string) => c.querySelector(`[data-chi-so="${khoa}"]`)!;
const oSo = (c: HTMLElement, khoa: string) => o(c, khoa).querySelector("[data-so]")!.textContent;
const huyHieu = (c: HTMLElement, khoa: string) => o(c, khoa).querySelector("[data-tone]")?.textContent ?? null;
const khoaThe = (c: HTMLElement) => [...c.querySelectorAll("[data-chi-so]")].map((e) => e.getAttribute("data-chi-so"));
const tieuDe = (c: HTMLElement) => [...c.querySelectorAll("h2")].map((e) => e.textContent);

describe("tab Video shop", () => {
  it("bốn số so kỳ trước, rồi video của shop, rồi sản phẩm của đúng khối", async () => {
    const c = await ve("video-shop");
    expect(khoaThe(c)).toEqual(["doanh-so", "don", "luot-xem", "so-video"]);
    expect([oSo(c, "doanh-so"), oSo(c, "don"), oSo(c, "luot-xem"), oSo(c, "so-video")]).toEqual(["18.400.000 ₫", "79", "42.000", "2"]);
    expect([huyHieu(c, "doanh-so"), huyHieu(c, "don"), huyHieu(c, "luot-xem"), huyHieu(c, "so-video")]).toEqual(["▲ 100%", "▲ 58%", "▲ 100%", "▲ 100%"]);
    expect(c.querySelectorAll('[data-chi-so] button[aria-label^="Giải thích"]')).toHaveLength(4);
    expect(c.textContent).toContain("Số do TikTok báo. So với");
    expect(tieuDe(c)).toEqual(["Video của shop", "Sản phẩm bán qua video của shop"]);
    expect(c.textContent).toContain("Cộng danh sách này có thể không khớp doanh số ở trên, vì TikTok tính hai số theo hai cách.");
    expect(m.videoTiktok.mock.calls).toEqual([[KY, { cua: "shop" }], [KY_TRUOC, { cua: "shop" }]]);
    expect(m.docNguonDonTiktok.mock.calls).toEqual([[KY], [KY_TRUOC]]);
    expect(m.sanPhamNguonTiktok).toHaveBeenCalledWith(KY, "seller_video");
  });

  it("đọc hỏng kỳ trước: số kỳ này còn nguyên, chỉ mất huy hiệu", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    m.docNguonDonTiktok.mockImplementation(async (r) => {
      if (!laKyDangXem(r)) throw new Error("hỏng");
      return nguonDon();
    });
    m.videoTiktok.mockImplementation(async (r) => {
      if (!laKyDangXem(r)) throw new Error("hỏng");
      return boVideo([video("a", 41_700)]);
    });
    const c = await ve("video-shop");
    expect(oSo(c, "doanh-so")).toBe("18.400.000 ₫");
    expect(c.querySelector("[data-tone]")).toBeNull();
    expect(c.textContent).toContain("Chưa đủ số kỳ trước để so.");
    log.mockRestore();
  });

  it("kỳ trước hụt ngày thì không so", async () => {
    m.docNguonDonTiktok.mockImplementation(async (r) => (laKyDangXem(r) ? nguonDon() : nguonDon({ video: so(1), thieu: 2 })));
    m.videoTiktok.mockImplementation(async (r) => boVideo([video("a", 10)], laKyDangXem(r) ? {} : { soNgayThieu: 2 }));
    const c = await ve("video-shop");
    expect(c.querySelector("[data-tone]")).toBeNull();
  });

  it("số null hiện —, không hiện 0 ₫, không huy hiệu", async () => {
    m.docNguonDonTiktok.mockImplementation(async (r) => (laKyDangXem(r) ? nguonDon({ video: so(null, null), thieu: 1 }) : nguonDon()));
    m.videoTiktok.mockImplementation(async (r) => boVideo([video("a", 10)], laKyDangXem(r) ? { soNgayThieu: 1 } : {}));
    const c = await ve("video-shop");
    for (const k of ["doanh-so", "don", "luot-xem", "so-video"]) {
      expect(oSo(c, k)).toBe("—");
      expect(huyHieu(c, k)).toBeNull();
    }
    expect(c.textContent).not.toMatch(/(^|[^\d.])0 ₫/);
  });
});

describe.each(["video-shop", "live-shop", "the-san-pham"] as const)("kỳ chỉ có hôm nay, TikTok chưa có số — %s", (nguon) => {
  beforeEach(() => {
    const khong = so(0, 0);
    m.docNguonDonTiktok.mockImplementation(async (r) => (laKyDangXem(r) ? nguonDon({ video: khong, live: khong, the: khong, kocLive: khong, chua: 1 }) : nguonDon()));
    m.videoTiktok.mockResolvedValue(boVideo([], { soNgayChuaSanSang: 1 }));
    m.liveTiktok.mockResolvedValue(boLive([]));
    m.sanPhamNguonTiktok.mockResolvedValue(boSanPham({ dong: [], soNgayChuaSanSang: 1 }));
  });

  it("bốn ô là —, có câu nói chưa có số, không giảm 100%, không nói chưa live hay không có gì", async () => {
    const c = await ve(nguon, HOM_NAY);
    expect([...c.querySelectorAll("[data-so]")].map((e) => e.textContent)).toEqual(["—", "—", "—", "—"]);
    expect(c.querySelector("[data-tone]")).toBeNull();
    expect(c.textContent).toContain("TikTok chưa có số của kỳ này.");
    expect(c.textContent).not.toMatch(/100%|chưa live|Không có (video|phiên live|sản phẩm)|Chưa nhận ra/i);
  });
});

describe("tab Live shop", () => {
  it("bốn số, các buổi live của shop, sản phẩm khối live", async () => {
    const c = await ve("live-shop");
    expect(khoaThe(c)).toEqual(["doanh-so", "don", "so-buoi", "khach-mua"]);
    expect([oSo(c, "so-buoi"), oSo(c, "khach-mua")]).toEqual(["2", "19"]);
    expect([huyHieu(c, "so-buoi"), huyHieu(c, "khach-mua")]).toEqual(["▲ 100%", "▲ 19%"]);
    expect(tieuDe(c)).toEqual(["Các buổi live của shop", "Sản phẩm bán qua live của shop"]);
    expect(c.textContent).toContain("2 giờ 10 phút");
    expect(c.textContent).toContain("Cộng danh sách này có thể không khớp");
    expect(m.liveTiktok.mock.calls).toEqual([[KY, { cua: "shop" }], [KY_TRUOC, { cua: "shop" }]]);
    expect(m.sanPhamNguonTiktok).toHaveBeenCalledWith(KY, "seller_live");
  });

  it("không phiên và khối live bằng 0: màn trống, có doanh số live của KOC và lối sang", async () => {
    m.docNguonDonTiktok.mockResolvedValue(nguonDon({ live: so(0, 0) }));
    m.liveTiktok.mockResolvedValue(boLive([]));
    const c = await ve("live-shop", KY, { tab: "live-shop", range: "7d", tranglive: "2" });
    expect(c.textContent).toContain("Shop chưa live buổi nào trong kỳ này");
    expect(c.textContent).toContain("Live của KOC mang về 7.100.000 ₫");
    expect(c.querySelector("a")!.getAttribute("href")).toBe("/marketing?range=7d&tab=koc&xem=live");
    expect(c.querySelector("[data-chi-so]")).toBeNull();
    expect(c.querySelector("table")).toBeNull();
  });

  it("không phiên nào nhưng có phiên không rõ ngày: không nói chưa live, báo số phiên bị bỏ", async () => {
    m.docNguonDonTiktok.mockResolvedValue(nguonDon({ live: so(0, 0) }));
    m.liveTiktok.mockResolvedValue({ ...boLive([]), soPhienKhongRoNgay: 2 });
    const c = await ve("live-shop");
    expect(c.textContent).not.toContain("chưa live");
    expect(c.textContent).toContain("Có 2 phiên live TikTok gửi thiếu hoặc sai giờ bắt đầu");
  });

  it("có doanh số mà không nhận ra phiên: vẫn hiện số, không nói chưa live", async () => {
    m.liveTiktok.mockResolvedValue(boLive([]));
    const c = await ve("live-shop");
    expect(oSo(c, "doanh-so")).toBe("5.300.000 ₫");
    expect([oSo(c, "so-buoi"), oSo(c, "khach-mua")]).toEqual(["—", "—"]);
    expect(c.textContent).toContain("Chưa nhận ra buổi live nào của shop trong danh sách TikTok gửi về");
    expect(c.textContent).not.toMatch(/chưa live|Không có phiên live/i);
  });

  it("khối live không đọc được (hụt ngày) thì không kết luận chưa live", async () => {
    m.docNguonDonTiktok.mockResolvedValue(nguonDon({ live: so(null, null), thieu: 1 }));
    m.liveTiktok.mockResolvedValue(boLive([]));
    const c = await ve("live-shop");
    expect(c.textContent).not.toMatch(/chưa live|Chưa nhận ra/i);
  });
});

describe("tab Thẻ sản phẩm", () => {
  it("doanh số, đơn, lượt hiện, lượt bấm, một câu giải thích và sản phẩm khối thẻ", async () => {
    const c = await ve("the-san-pham");
    expect(khoaThe(c)).toEqual(["doanh-so", "don", "luot-hien", "luot-bam"]);
    expect([oSo(c, "doanh-so"), oSo(c, "don"), oSo(c, "luot-hien"), oSo(c, "luot-bam")]).toEqual(["43.600.000 ₫", "186", "612.400", "21.300"]);
    expect(c.textContent).toContain("Khách tự vào trang sản phẩm, không qua video hay live.");
    expect(tieuDe(c)).toEqual(["Sản phẩm bán qua thẻ sản phẩm"]);
    expect(m.sanPhamNguonTiktok).toHaveBeenCalledWith(KY, "seller_product_card");
  });
});

describe("chưa kết nối TikTok Shop Analytics", () => {
  it("nói chưa kết nối thay vì hiện số 0", async () => {
    m.docNguonDonTiktok.mockResolvedValue({ ...nguonDon(), mocSanSang: null });
    const c = await ve("live-shop");
    expect(c.textContent).toContain("Chưa kết nối TikTok Shop Analytics");
    expect(c.textContent).not.toMatch(/chưa live|0 ₫/);
  });
});

/** Kỳ mười ngày tính tới hôm nay (15–24/12) và các đoạn đầu của kỳ liền trước (05–14/12). */
const KY10 = { from: ngay("2026-12-15"), to: ngay("2026-12-24", true) };
const dauKyTruoc = (soNgay: number) => ({ from: ngay("2026-12-05"), to: ngay(`2026-12-${String(4 + soNgay).padStart(2, "0")}`, true) });

/** Ngày (giờ VN) trong kỳ, tính tới `moc`. */
function ngayCoSo(r: Ky, moc: string): string[] {
  const ra: string[] = [];
  for (let t = r.from.getTime(); t <= r.to.getTime(); t += 86_400_000) {
    const d = new Date(t + 7 * 3_600_000).toISOString().slice(0, 10);
    if (d <= moc) ra.push(d);
  }
  return ra;
}
const soNgayKy = (r: Ky) => ngayCoSo(r, "9999").length;

/** Hai luồng bán đều mỗi ngày, mỗi luồng có số tới mốc của nó. */
function banDeu({ sanPham, live, doanhSo = 5_300_000, coPhien = true }: { sanPham: string; live: string; doanhSo?: number; coPhien?: boolean }) {
  m.docNguonDonTiktok.mockImplementation(async (r: Ky) => {
    const chua = soNgayKy(r) - ngayCoSo(r, sanPham).length;
    return nguonDon({ live: so(doanhSo, doanhSo > 0 ? 21 : 0), chua });
  });
  m.liveTiktok.mockImplementation(async (r: Ky) => ({
    phien: coPhien ? ngayCoSo(r, live).map((d) => ({ ...phien(d, 2), batDau: `${d}T20:00:00+07:00` })) : [],
    coCotTuongTac: false, soPhienKhongRoNgay: 0,
    mocSanSang: live,
  }));
}

describe("Live shop: số buổi và khách mua chỉ so trong số ngày cả hai luồng đã có", () => {
  it.each<[string, string, string, number, number]>([
    ["sản phẩm tới D-2, live tới D-1", "2026-12-22", "2026-12-23", 9, 8],
    ["luồng sản phẩm đứt bốn ngày", "2026-12-20", "2026-12-23", 9, 6],
    ["live về trễ hai ngày", "2026-12-23", "2026-12-21", 7, 7],
    ["live đứt từ giữa kỳ", "2026-12-23", "2026-12-19", 5, 5],
  ])("bán đều, %s ⇒ không đổi", async (_ten, sanPham, live, hien, chung) => {
    banDeu({ sanPham, live });
    const c = await ve("live-shop", KY10);
    expect([oSo(c, "so-buoi"), oSo(c, "khach-mua")]).toEqual([String(hien), String(hien * 2)]);
    expect([huyHieu(c, "so-buoi"), huyHieu(c, "khach-mua")]).toEqual(["—", "—"]);
    expect(m.liveTiktok.mock.calls).toEqual([[KY10, { cua: "shop" }], [dauKyTruoc(chung), { cua: "shop" }]]);
  });

  it("số ngày so khác hai ô đầu: ghi chú nói đúng cho cả hai", async () => {
    banDeu({ sanPham: "2026-12-23", live: "2026-12-21" });
    const c = await ve("live-shop", KY10);
    expect(c.textContent).toContain("Doanh số, Đơn: so với 9 ngày đầu của kỳ trước");
    expect(c.textContent).toContain("Số buổi live, Khách mua: so 7 ngày đầu của kỳ này với 7 ngày đầu của kỳ trước");
  });

  it("phiên nằm sau số ngày so: ghi chú nói cả kỳ này cũng chỉ lấy ngần ấy ngày", async () => {
    banDeu({ sanPham: "2026-12-22", live: "2026-12-23" });
    const c = await ve("live-shop", KY10);
    expect(c.textContent).toContain("so 8 ngày đầu của kỳ này với 8 ngày đầu của kỳ trước");
  });

  it("không có ngày chung: số vẫn hiện, không huy hiệu, không đọc kỳ trước", async () => {
    banDeu({ sanPham: "2026-12-14", live: "2026-12-23" });
    const c = await ve("live-shop", KY10);
    expect(oSo(c, "so-buoi")).toBe("9");
    expect([huyHieu(c, "so-buoi"), huyHieu(c, "khach-mua")]).toEqual([null, null]);
    expect(m.liveTiktok).toHaveBeenCalledTimes(1);
  });
});

describe("shop chưa live: chỉ khẳng định trên những ngày đã có số", () => {
  it("mọi ngày đã có số", async () => {
    m.docNguonDonTiktok.mockResolvedValue(nguonDon({ live: so(0, 0) }));
    m.liveTiktok.mockResolvedValue(boLive([]));
    const c = await ve("live-shop");
    expect(c.textContent).toContain("Shop chưa live buổi nào trong kỳ này");
    expect(c.textContent).not.toContain("Tới hết ngày");
  });

  it.each<[string, string, string]>([
    ["2026-12-23", "2026-12-23", "23/12"],
    ["2026-12-23", "2026-12-20", "20/12"],
    ["2026-12-19", "2026-12-23", "19/12"],
  ])("sản phẩm tới %s, live tới %s ⇒ tới hết ngày %s", async (sanPham, live, toi) => {
    banDeu({ sanPham, live, doanhSo: 0, coPhien: false });
    const c = await ve("live-shop", KY10);
    expect(c.textContent).toContain(`Tới hết ngày ${toi}, shop chưa live buổi nào trong kỳ này.`);
  });
});

const THANG_BA = { from: ngay("2026-03-01"), to: ngay("2026-03-31", true) };
const KHONG_DUOC_KHANG_DINH = /Không có (video|phiên live|sản phẩm)|Chưa nhận ra|chưa live|Chưa đủ số kỳ trước/i;

describe("kỳ quá khứ TikTok chưa có số", () => {
  beforeEach(() => {
    const khong = so(null, null);
    m.docNguonDonTiktok.mockResolvedValue({ ...nguonDon({ video: khong, live: khong, the: khong, kocLive: khong, thieu: 31 }) });
    m.videoTiktok.mockResolvedValue(boVideo([], { soNgayThieu: 31 }));
    m.liveTiktok.mockResolvedValue(boLive([]));
    m.sanPhamNguonTiktok.mockResolvedValue(boSanPham({ dong: [], soNgayThieu: 31 }));
  });

  it.each(["video-shop", "live-shop", "the-san-pham"] as const)("%s nói chưa có số, không nói là không có gì", async (nguon) => {
    const c = await ve(nguon, THANG_BA);
    expect(c.textContent).toContain("TikTok chưa có số của kỳ này.");
    expect(c.textContent).not.toMatch(KHONG_DUOC_KHANG_DINH);
    expect(c.querySelector("[data-tone]")).toBeNull();
  });

  it("live của KOC cũng vậy", async () => {
    const c = render(<>{await bangLiveCua({ cua: "koc", sp: {}, range: THANG_BA, now: NOW })}</>).container;
    expect(c.textContent).toContain("TikTok chưa có số của kỳ này.");
    expect(c.textContent).not.toMatch(KHONG_DUOC_KHANG_DINH);
  });
});

describe("chưa từng có luồng live", () => {
  beforeEach(() => m.liveTiktok.mockResolvedValue({ phien: [], coCotTuongTac: false, soPhienKhongRoNgay: 0, mocSanSang: null }));

  it("tab Live shop không kết luận chưa live, không hiện 0 buổi", async () => {
    m.docNguonDonTiktok.mockResolvedValue(nguonDon({ live: so(0, 0) }));
    const c = await ve("live-shop");
    expect(c.textContent).toContain("TikTok chưa có số của kỳ này.");
    expect([oSo(c, "so-buoi"), oSo(c, "khach-mua")]).toEqual(["—", "—"]);
    expect(c.textContent).not.toMatch(/Không có phiên live|Chưa nhận ra|chưa live/i);
  });

  it("live của KOC cũng không nói là không có phiên", async () => {
    const c = render(<>{await bangLiveCua({ cua: "koc", sp: {}, range: KY, now: NOW })}</>).container;
    expect(c.textContent).toContain("TikTok chưa có số của kỳ này.");
    expect(c.textContent).not.toContain("Không có phiên live");
  });

  it("chưa kết nối TikTok: live của KOC nói chưa kết nối", async () => {
    m.docNguonDonTiktok.mockResolvedValue({ ...nguonDon(), mocSanSang: null });
    const c = render(<>{await bangLiveCua({ cua: "koc", sp: {}, range: KY, now: NOW })}</>).container;
    expect(tieuDe(c)).toEqual(["Các buổi live của KOC"]);
    expect(c.textContent).toContain("Chưa kết nối TikTok Shop Analytics");
  });

  it("đã có số mà không ai live thì vẫn nói không có phiên", async () => {
    m.liveTiktok.mockResolvedValue(boLive([]));
    const c = render(<>{await bangLiveCua({ cua: "koc", sp: {}, range: KY, now: NOW })}</>).container;
    expect(c.textContent).toContain("Không có phiên live nào trong kỳ này.");
  });
});

describe("live của KOC", () => {
  const veKoc = async () => render(<>{await bangLiveCua({ cua: "koc", sp: { tab: "koc", xem: "live" }, range: KY, now: NOW })}</>).container;

  it("số theo nguồn đọc hỏng: danh sách vẫn hiện", async () => {
    m.docNguonDonTiktok.mockRejectedValue(new Error("hỏng"));
    expect((await veKoc()).textContent).toContain("2.300.000");
  });

  it("luồng live dừng từ trước kỳ: nói chưa có số, không nói không có phiên", async () => {
    m.liveTiktok.mockResolvedValue({ ...boLive([]), mocSanSang: "2026-11-20" });
    const c = await veKoc();
    expect(c.textContent).toContain("TikTok chưa có số của kỳ này.");
    expect(c.textContent).not.toMatch(/Không có (phiên|buổi) live/);
  });
});

describe("kỳ trước ngắn hơn đoạn đã có số", () => {
  it("tháng 3 so tháng 2: bán đều mỗi ngày một buổi thì không báo tăng", async () => {
    const thang3 = { from: ngay("2026-03-01"), to: ngay("2026-03-31", true) };
    const moiNgay = (thang: string, n: number) =>
      Array.from({ length: n }, (_, i) => ({ ...phien(`${thang}-${i}`, 1), batDau: `2026-${thang}-${String(i + 1).padStart(2, "0")}T20:00:00+07:00` }));
    m.docNguonDonTiktok.mockImplementation(async (r: Ky) => (trung(r, thang3) ? nguonDon({ chua: 2 }) : nguonDon()));
    m.liveTiktok.mockImplementation(async (r: Ky) =>
      trung(r, thang3) ? { ...boLive(moiNgay("03", 30)), mocSanSang: "2026-03-30" } : { ...boLive(moiNgay("02", 28)), mocSanSang: "2026-03-30" });
    const now = new Date("2026-03-31T10:00:00+07:00");
    const c = render(<>{await dungTabNguonShop({ nguon: "live-shop", sp: { tab: "live-shop" }, rangeGoc: thang3, range: thang3, now })}</>).container;
    expect(oSo(c, "so-buoi")).toBe("30");
    expect(huyHieu(c, "so-buoi")).not.toMatch(/▲|▼/);
    expect(c.textContent).toContain("so 28 ngày đầu của kỳ này với 28 ngày đầu của kỳ trước");
    expect(c.textContent).not.toContain("29 ngày đầu");
  });
});

describe("ghi chú khớp với các ô", () => {
  it("kỳ này thiếu vài ngày thì không đổ cho kỳ trước", async () => {
    m.docNguonDonTiktok.mockImplementation(async (r) => (laKyDangXem(r) ? nguonDon({ video: so(null, null), thieu: 2 }) : nguonDon()));
    m.videoTiktok.mockResolvedValue(boVideo([video("a", 10)], { soNgayThieu: 2 }));
    const c = await ve("video-shop");
    expect(c.textContent).toContain("Thiếu số của một số ngày trong kỳ này");
    expect(c.textContent).not.toContain("Chưa đủ số kỳ trước");
  });

  it("chỉ ô video so được: ghi chú gọi tên đúng ô đó", async () => {
    m.docNguonDonTiktok.mockImplementation(async (r) => (laKyDangXem(r) ? nguonDon() : nguonDon({ thieu: 2 })));
    const c = await ve("video-shop");
    expect([huyHieu(c, "doanh-so"), huyHieu(c, "luot-xem")]).toEqual([null, "▲ 100%"]);
    expect(c.textContent).toContain("Lượt xem video, Số video có số: so với");
    expect(c.textContent).not.toContain("Chưa đủ số kỳ trước");
  });
});

describe("một khối hỏng không kéo theo khối khác", () => {
  let log: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    log = vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => log.mockRestore());

  it("số theo nguồn hỏng: danh sách và sản phẩm vẫn hiện", async () => {
    m.docNguonDonTiktok.mockRejectedValue(new Error("hỏng"));
    for (const nguon of ["video-shop", "live-shop"] as const) {
      const c = await ve(nguon);
      expect(c.textContent).toContain("Chưa tải được số của nguồn này.");
      expect(c.querySelectorAll("table")).toHaveLength(2);
      cleanup();
    }
  });

  it("số theo nguồn hỏng và không có phiên: không đổ cho TikTok, không kết luận chưa live", async () => {
    m.docNguonDonTiktok.mockRejectedValue(new Error("hỏng"));
    m.liveTiktok.mockResolvedValue(boLive([]));
    const c = await ve("live-shop");
    expect(c.textContent).toContain("Chưa tải được doanh số nên chưa rõ shop có live trong kỳ này.");
    expect(c.textContent).not.toMatch(/TikTok chưa có|chưa live|Không có phiên live|Chưa nhận ra/i);
  });

  it.each<["video-shop" | "live-shop", "videoTiktok" | "liveTiktok", string]>([
    ["video-shop", "videoTiktok", "danh sách video"],
    ["live-shop", "liveTiktok", "danh sách buổi live"],
  ])("danh sách của %s hỏng: doanh số và sản phẩm vẫn hiện", async (nguon, boDoc, ten) => {
    m[boDoc].mockRejectedValue(new Error("hỏng"));
    const c = await ve(nguon);
    expect(c.textContent).toContain(`Chưa tải được ${ten}.`);
    expect(oSo(c, "doanh-so")).not.toBe("—");
    expect(c.textContent).toContain("Váy thử");
  });

  it.each(["video-shop", "live-shop", "the-san-pham"] as const)("bảng sản phẩm của %s hỏng: phần trên vẫn hiện", async (nguon) => {
    m.sanPhamNguonTiktok.mockRejectedValue(new Error("hỏng"));
    const c = await ve(nguon);
    expect(c.textContent).toContain("Chưa tải được bảng sản phẩm.");
    expect(oSo(c, "doanh-so")).not.toBe("—");
  });
});

describe("số trang vượt trang cuối vẫn được đưa về", () => {
  it.each<["video-shop" | "live-shop" | "the-san-pham", string]>([
    ["video-shop", "trangvideo"],
    ["video-shop", "trang"],
    ["live-shop", "tranglive"],
    ["live-shop", "trang"],
    ["the-san-pham", "trang"],
  ])("%s ?%s=9", async (nguon, thamSo) => {
    await expect(ve(nguon, KY, { tab: nguon, [thamSo]: "9" })).rejects.toThrow(`REDIRECT:/marketing?tab=${nguon}`);
  });
});
