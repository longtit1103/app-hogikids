/**
 * Trang `/marketing` ở tầng page: tab nào chỉ đọc dữ liệu của tab đó, khối stream không kéo nhau, quyền giá vốn đi xuống tận bộ đọc, link cũ mở
 * đúng chỗ, và người thiếu quyền không nhận một con số lãi hay phí nào trong HTML lẫn dữ liệu gửi xuống ngăn chi tiết.
 *
 * Mock ở ranh giới bộ đọc rồi gọi chính Server Component; HTML lấy từ `prerender` nên gồm cả khối stream.
 */
import { renderToReadableStream } from "react-dom/server";
import { prerender } from "react-dom/static";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { formatVnd } from "@/lib/format";
import { chiTietKocMau, duLieuTabKocMau } from "@/lib/marketing/koc/du-lieu-mau-koc";
import type { Quyen } from "@/lib/quyen/danh-muc-quyen";
import type { NguoiDung } from "@/lib/quyen/nguoi-dung-phien";
import { nguoiDungGia } from "../../../helpers/nguoi-dung-gia";

let nguoiHienTai: NguoiDung | null = null;

const m = vi.hoisted(() => ({
  yeuCauQuyenTrang: vi.fn(),
  docDuLieuTabKoc: vi.fn(),
  docChiTietKoc: vi.fn(),
  docDonKoc: vi.fn(),
  ensure: vi.fn(),
  calcPnl: vi.fn(),
  quangCaoTheoChienDich: vi.fn(),
  gmvMaxTheoSanPham: vi.fn(),
  videoTiktok: vi.fn(),
  liveTiktok: vi.fn(),
  sanPhamNguonTiktok: vi.fn(),
  pheuTiktok: vi.fn(),
  khachTheoKy: vi.fn(),
  computeChannelDailyOrderCount: vi.fn(),
  docNguonDonTiktok: vi.fn(),
  dungTabNguonShop: vi.fn(),
}));

vi.mock("@/lib/quyen/nguoi-dung-phien", async (goc) => ({
  ...(await goc<typeof import("@/lib/quyen/nguoi-dung-phien")>()),
  docNguoiDungPhien: async () => nguoiHienTai,
}));
vi.mock("@/lib/quyen/cong-trang", async (goc) => {
  const that = await goc<typeof import("@/lib/quyen/cong-trang")>();
  m.yeuCauQuyenTrang.mockImplementation(that.yeuCauQuyenTrang);
  return { ...that, yeuCauQuyenTrang: m.yeuCauQuyenTrang };
});
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
  useRouter: () => ({ refresh: () => {}, replace: () => {}, push: () => {} }),
  usePathname: () => "/marketing",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/date-range-cookie-server", () => ({ docLuaChonDaLuu: async () => null }));
vi.mock("@/lib/reports/marketing/koc/doc-du-lieu-tab-koc", () => ({ docDuLieuTabKoc: m.docDuLieuTabKoc }));
vi.mock("@/lib/reports/marketing/koc/doc-chi-tiet-koc", () => ({ docChiTietKoc: m.docChiTietKoc }));
vi.mock("@/lib/reports/marketing/koc/doc-don-koc", () => ({ docDonKoc: m.docDonKoc }));
vi.mock("@/lib/reports/marketing/koc/khoang-phu-koc", async (goc) => ({
  ...(await goc<typeof import("@/lib/reports/marketing/koc/khoang-phu-koc")>()),
  docKhoangPhuKoc: async () => ({ tu: "2026-04-01", den: "2026-12-23", dongBoLuc: null, dongBoHong: false }),
}));
vi.mock("@/lib/expenses/ensure-recurring-expenses", async (goc) => ({
  ...(await goc<typeof import("@/lib/expenses/ensure-recurring-expenses")>()),
  ensureRecurringExpensesForMonths: m.ensure,
}));
vi.mock("@/lib/reports/pnl", async (goc) => ({ ...(await goc<typeof import("@/lib/reports/pnl")>()), calcPnl: m.calcPnl }));
vi.mock("@/lib/reports/marketing/quang-cao-chien-dich", () => ({ quangCaoTheoChienDich: m.quangCaoTheoChienDich }));
vi.mock("@/lib/reports/marketing/gmv-max-theo-san-pham", () => ({ gmvMaxTheoSanPham: m.gmvMaxTheoSanPham }));
vi.mock("@/lib/reports/marketing/video-tiktok", () => ({ videoTiktok: m.videoTiktok }));
vi.mock("@/lib/reports/marketing/live-tiktok", () => ({ liveTiktok: m.liveTiktok }));
vi.mock("@/lib/reports/marketing/san-pham-nguon-tiktok", () => ({ sanPhamNguonTiktok: m.sanPhamNguonTiktok }));
vi.mock("@/lib/reports/marketing/pheu-tiktok", () => ({ pheuTiktok: m.pheuTiktok }));
vi.mock("@/lib/reports/marketing/khach-tiktok", () => ({ khachTheoKy: m.khachTheoKy }));
vi.mock("@/lib/reports/daily-series", () => ({ computeChannelDailyOrderCount: m.computeChannelDailyOrderCount }));
vi.mock("@/lib/reports/marketing/suc-khoe-dong-bo-analytics", () => ({
  lanChayOkGanNhatAnalyticsTheoStream: async () => ({
    "tiktok/analytics_shop": null,
    "tiktok/analytics_products": null,
    "tiktok/analytics_videos": null,
    "tiktok/analytics_lives": null,
  }),
}));
vi.mock("@/lib/reports/marketing/nguon-don/doc-nguon-don", () => ({ docNguonDonTiktok: m.docNguonDonTiktok }));
// Ba tab của shop có test riêng; ở đây chỉ cần biết trang chuyển đúng tab và tham số.
vi.mock("@/app/(app)/marketing/dung-tab-nguon-shop", () => ({ dungTabNguonShop: m.dungTabNguonShop }));
// Ngăn thật mở bằng portal nên không có trong HTML server; ở đây in ra đúng thứ được gửi xuống trình duyệt.
vi.mock("@/components/marketing/koc/ngan-chi-tiet-koc", () => ({
  NganChiTietKoc: (p: object) => <pre data-ngan>{JSON.stringify(p)}</pre>,
}));

import MarketingPage from "@/app/(app)/marketing/page";

const NOW = new Date("2026-12-24T10:00:00+07:00");
/** "Tháng này" chưa kẹp: hai bộ đọc KOC cần kỳ gốc để biết đang so tháng này với tháng trước. */
const KY_GOC = { from: new Date("2026-12-01T00:00:00+07:00"), to: new Date("2026-12-31T23:59:59.999+07:00") };
const KY_KEP = { from: KY_GOC.from, to: new Date("2026-12-24T23:59:59.999+07:00") };
const KY_TRUOC = { from: new Date("2026-11-01T00:00:00+07:00"), to: new Date("2026-11-24T23:59:59.999+07:00") };
const CO_QUYEN = { coQuyenGiaVon: true };
const KHONG_QUYEN = { coQuyenGiaVon: false };

const BO_DOC = [
  "docDuLieuTabKoc",
  "docChiTietKoc",
  "ensure",
  "calcPnl",
  "quangCaoTheoChienDich",
  "gmvMaxTheoSanPham",
  "videoTiktok",
  "liveTiktok",
  "sanPhamNguonTiktok",
  "pheuTiktok",
  "khachTheoKy",
  "computeChannelDailyOrderCount",
  "docNguonDonTiktok",
  "dungTabNguonShop",
] as const;
const daGoi = () => BO_DOC.filter((k) => m[k].mock.calls.length > 0);

const dangNhap = (role: "OWNER" | "STAFF", quyen: Quyen[] = []) => {
  nguoiHienTai = nguoiDungGia({ role, quyen: new Set(quyen) });
};

type Sp = Record<string, string | string[] | undefined>;
async function mo(sp: Sp = {}): Promise<string> {
  const cay = await MarketingPage({ searchParams: Promise.resolve(sp as Record<string, string>) });
  // Không tách khối lớn ra cuối luồng: thứ tự chữ trong HTML phải là thứ tự trên trang.
  const { prelude } = await prerender(cay, { progressiveChunkSize: Number.MAX_SAFE_INTEGER });
  return new Response(prelude).text();
}
/** Chữ người dùng đọc: bỏ thẻ và chú thích React chèn giữa các đoạn chữ. */
const chu = (html: string) => html.replace(/<!--.*?-->/g, "").replace(/<[^>]+>/g, " ").replaceAll("&amp;", "&").replace(/\s+/g, " ");
const propsNgan = (html: string) => {
  const tho = /<pre data-ngan="true">(.*?)<\/pre>/.exec(html)?.[1];
  return tho === undefined ? null : JSON.parse(tho.replaceAll("&quot;", '"').replaceAll("&#x27;", "'").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&"));
};

/** Câu chân trang cố định của nguồn Pancake có nhắc TÊN mục Lãi/Lỗ và mục Kênh; không phải số, cũng không phải link. */
const boChanNguon = (s: string) => s.replace("cùng nguồn với Lãi/Lỗ và mục Kênh.", "");

/** Chữ trong một thẻ số của tab Quảng cáo. */
const theQuangCao = (html: string, khoa: string) => chu(`<div data-chi-so="${html.split(`data-chi-so="${khoa}"`)[1]?.split("data-chi-so=")[0] ?? ""}`);

const chienDich = (ten: string, chi: number) => ({
  campaignId: ten, ten, nguon: "TIKTOK_ADS", chiTieu: chi, hienThi: null, click: null, ctr: null, cpm: null, cpc: null,
  donSan: 10, cpo: chi / 10, gmvSan: chi * 5, roiSan: 5, chiGmvMax: chi, khongRoChienDich: false, soDongGop: 1,
});

const soNguon = (doanhSo: number, don: number | null = null) => ({ doanhSo, don, hienThi: 0, click: 0 });
const nguonDon = () => ({
  nguon: {
    "shop-video": soNguon(1_000_000, 4), "shop-live": soNguon(2_000_000, 8), "shop-the": soNguon(3_000_000, 12),
    "koc-video": soNguon(2_500_000), "koc-live": soNguon(1_000_000), "koc-khac": soNguon(500_000),
  },
  koc: soNguon(4_000_000, 16), tong: soNguon(10_000_000, 40), chuaRo: 0, chongNhau: false, tabCuaHang: 700_000,
  soNgayThieu: 0, soNgayChuaSanSang: 0, mocSanSang: "2026-12-24",
});

const PHEU_DU = {
  luotTruyCap: 100, luotXemTrang: 200, tiLeChuyenDoi: 0.02, donSan: 2, gmvSan: null,
  gmvTheoNguon: { live: null, video: null, productCard: null }, doanhSoSan: null, soNgayCoDoanhSo: 0,
  tiTrongGmvMax: null, chuoiNgay: [], soNgayThieu: 0, soNgayChuaSanSang: 0, mocSanSang: "2026-12-23",
};

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  for (const f of Object.values(m)) f.mockClear();
  dangNhap("OWNER");
  m.docDuLieuTabKoc.mockImplementation(async (_r, _n, q) => duLieuTabKocMau(q.coQuyenGiaVon));
  m.docChiTietKoc.mockImplementation(async (_k, _r, _n, q) => chiTietKocMau(q.coQuyenGiaVon));
  m.docDonKoc.mockResolvedValue([]);
  m.ensure.mockResolvedValue(undefined);
  m.calcPnl.mockResolvedValue({ ads: 1_234_000 });
  m.quangCaoTheoChienDich.mockImplementation(async (r) => {
    const chi = r.from.getTime() === KY_TRUOC.from.getTime() ? 1_000_000 : 2_000_000;
    return { chienDich: [chienDich("CD", chi)], tongChiTieu: chi, nguonThieuChiSo: [] };
  });
  m.gmvMaxTheoSanPham.mockResolvedValue({});
  m.videoTiktok.mockResolvedValue({ video: [], mocSanSang: "2026-12-23", soNgayThieu: 0, soNgayChuaSanSang: 0 });
  m.liveTiktok.mockResolvedValue({ phien: [], coCotTuongTac: false, soPhienKhongRoNgay: 0, mocSanSang: "2026-12-23" });
  m.sanPhamNguonTiktok.mockResolvedValue({ dong: [], mocSanSang: "2026-12-23", soNgayThieu: 0, soNgayChuaSanSang: 0 });
  m.pheuTiktok.mockResolvedValue({
    luotTruyCap: 100, luotXemTrang: 200, tiLeChuyenDoi: 0.02, donSan: 2, gmvSan: null,
    gmvTheoNguon: { live: null, video: null, productCard: null }, doanhSoSan: null, soNgayCoDoanhSo: 0,
    tiTrongGmvMax: null, chuoiNgay: [], soNgayThieu: 0, soNgayChuaSanSang: 0, mocSanSang: "2026-12-23",
  });
  m.khachTheoKy.mockResolvedValue({
    khachTrongKy: 1, khachMoiTrongKy: 1, khachQuayLaiTrongKy: 0, donHopLeTrongKy: 1, donThieuKhoaKhach: 0,
    khachCoSoLieuLifetime: 0, khachLifetimeQuayLai: 0,
  });
  m.computeChannelDailyOrderCount.mockResolvedValue([{ date: "2026-12-01", orderCount: 3 }]);
  m.docNguonDonTiktok.mockResolvedValue(nguonDon());
  m.dungTabNguonShop.mockResolvedValue(null);
});
afterEach(() => vi.useRealTimers());

const TONG_QUAN = ["docDuLieuTabKoc", "pheuTiktok", "khachTheoKy", "computeChannelDailyOrderCount", "docNguonDonTiktok"];

describe("mỗi tab chỉ đọc dữ liệu của tab đó", () => {
  it.each<[string, Sp, string[]]>([
    ["mặc định = Tổng quan", {}, TONG_QUAN],
    ["tab=tong-quan", { tab: "tong-quan" }, TONG_QUAN],
    ["link cũ xem=luot-xem ⇒ Tổng quan", { tab: "noi-dung", xem: "luot-xem" }, TONG_QUAN],
    ["KOC", { tab: "koc" }, ["docDuLieuTabKoc"]],
    ["link cũ tab=creator ⇒ KOC", { tab: "creator" }, ["docDuLieuTabKoc"]],
    ["creator không kèm tab ⇒ KOC, mở ngăn", { creator: "koc_minhhoa_02" }, ["docDuLieuTabKoc", "docChiTietKoc"]],
    ["creator ở tab khác ⇒ vẫn là KOC", { tab: "quang-cao", creator: "a" }, ["docDuLieuTabKoc", "docChiTietKoc"]],
    ["Video của KOC", { tab: "koc", xem: "video" }, ["videoTiktok"]],
    ["link cũ tab=noi-dung", { tab: "noi-dung" }, ["videoTiktok"]],
    // Luồng live không có dòng theo ngày: kỳ đã có số hay chưa phải hỏi luồng sản phẩm.
    ["Live của KOC", { tab: "koc", xem: "live" }, ["liveTiktok", "docNguonDonTiktok"]],
    ["link cũ xem=live", { tab: "noi-dung", xem: "live" }, ["liveTiktok", "docNguonDonTiktok"]],
    ["Video shop", { tab: "video-shop" }, ["dungTabNguonShop"]],
    ["link cũ tab=san-pham ⇒ Thẻ sản phẩm", { tab: "san-pham", nguon: "seller_live" }, ["dungTabNguonShop"]],
    ["Quảng cáo", { tab: "quang-cao" }, ["quangCaoTheoChienDich", "gmvMaxTheoSanPham", "pheuTiktok"]],
  ])("%s", async (_ten, sp, mongDoi) => {
    await mo(sp);
    expect(daGoi().sort()).toEqual(BO_DOC.filter((k) => k !== "ensure" && k !== "calcPnl" && mongDoi.includes(k)).sort());
  });

  it("video và live của tab KOC chỉ lấy phần của KOC", async () => {
    await mo({ tab: "koc", xem: "video" });
    expect(m.videoTiktok).toHaveBeenCalledWith(KY_KEP, { cua: "koc" });
    await mo({ tab: "koc", xem: "live" });
    expect(m.liveTiktok).toHaveBeenCalledWith(KY_KEP, { cua: "koc" });
  });

  it.each<[Sp, string]>([
    [{ tab: "video-shop" }, "video-shop"],
    [{ tab: "live-shop" }, "live-shop"],
    [{ tab: "noi-dung", xem: "san-pham", trang: "2" }, "the-san-pham"],
  ])("tab của shop nhận đúng nguồn, kỳ gốc, kỳ đã kẹp và tham số đã đổi sang dạng mới: %j", async (sp, nguon) => {
    await mo(sp);
    expect(m.dungTabNguonShop).toHaveBeenCalledWith({
      nguon,
      sp: sp.trang ? { tab: nguon, trang: "2" } : { tab: nguon },
      rangeGoc: KY_GOC,
      range: KY_KEP,
      now: NOW,
    });
  });

  it("nút Từng KOC · Video · Live chỉ có ở tab KOC", async () => {
    expect(chu(await mo({ tab: "koc", xem: "live" }))).toContain("Từng KOC");
    expect(chu(await mo())).not.toContain("Từng KOC");
    expect(chu(await mo({ tab: "video-shop" }))).not.toContain("Từng KOC");
  });

  it("một lượt xem chỉ đọc dữ liệu KOC một lần", async () => {
    await mo();
    expect(m.docDuLieuTabKoc).toHaveBeenCalledTimes(1);
    await mo({ tab: "koc" });
    expect(m.docDuLieuTabKoc).toHaveBeenCalledTimes(2);
  });

  it("Lượt xem → đơn chỉ đếm khách và đơn của kênh TikTok", async () => {
    await mo();
    expect(m.khachTheoKy).toHaveBeenCalledWith(KY_KEP, { channelId: "tiktok" });
    expect(m.computeChannelDailyOrderCount).toHaveBeenCalledWith(KY_KEP, "tiktok");
  });

  const theoKy = (nay: object, truoc: object) =>
    m.pheuTiktok.mockImplementation(async (r) => (r.from.getTime() === KY_TRUOC.from.getTime() ? truoc : nay));

  it("Lượt xem → đơn so với đúng số ngày đã có số của kỳ trước", async () => {
    theoKy({ ...PHEU_DU, luotTruyCap: 120, soNgayChuaSanSang: 1 }, PHEU_DU);
    const html = chu(await mo());
    // Kỳ này 01–24/12 mới có số 23 ngày ⇒ kỳ trước là 01–23/11, không phải 01–24/11.
    expect(m.pheuTiktok).toHaveBeenCalledWith({ from: KY_TRUOC.from, to: new Date("2026-11-23T23:59:59.999+07:00") });
    expect(html).toContain("▲ 20%");
    expect(html).toContain("So với 23 ngày đầu của kỳ trước");
  });

  it("kỳ trước thiếu ngày thì không so", async () => {
    theoKy({ ...PHEU_DU, luotTruyCap: 120 }, { ...PHEU_DU, soNgayThieu: 3 });
    const html = chu(await mo());
    expect(html).toContain("Chưa đủ số kỳ trước để so.");
    expect(html).not.toContain("▲ 20%");
  });
});

describe("tab Tổng quan", () => {
  it("đúng thứ tự: số tổng, nguồn của shop, KOC bán giúp, quảng cáo, KOC so với không KOC, lượt xem tới đơn", async () => {
    const html = chu(await mo());
    const viTri = ["Đơn TikTok", "Shop tự bán", "KOC bán giúp", "Quảng cáo góp sức bao nhiêu", "KOC so với đơn không qua KOC", "Từ lượt xem tới đơn"].map((x) =>
      html.indexOf(x),
    );
    expect(viTri.every((v) => v >= 0)).toBe(true);
    expect([...viTri].sort((a, b) => a - b)).toEqual(viTri);
  });

  it("câu tỷ trọng GMV Max chỉ hiện khi có số", async () => {
    m.pheuTiktok.mockResolvedValue({ ...PHEU_DU, tiTrongGmvMax: 0.791 });
    expect(chu(await mo())).toContain("79,1% doanh thu TikTok có quảng cáo GMV Max");
    m.pheuTiktok.mockResolvedValue(PHEU_DU);
    expect(chu(await mo())).not.toContain("có quảng cáo GMV Max");
  });

  it("số theo nguồn đang tải không giữ chân số tổng và bảng KOC, chỗ của nó có khung chờ", async () => {
    m.docNguonDonTiktok.mockReturnValue(new Promise(() => {}));
    const cay = await MarketingPage({ searchParams: Promise.resolve({}) });
    const huy = new AbortController();
    const luong = await renderToReadableStream(cay, { signal: huy.signal, onError: () => {}, progressiveChunkSize: Number.MAX_SAFE_INTEGER });
    const doc = luong.getReader();
    const giai = new TextDecoder();
    let tho = "";
    // Đọc tới khi luồng đứng lại chờ khối chưa xong.
    for (;;) {
      const phan = await Promise.race([doc.read(), new Promise<null>((xong) => setTimeout(() => xong(null), 100))]);
      if (phan === null || phan.done) break;
      tho += giai.decode(phan.value, { stream: true });
    }
    huy.abort();
    expect(chu(tho)).toContain("Đơn TikTok");
    expect(chu(tho)).toContain("KOC so với đơn không qua KOC");
    expect(chu(tho)).not.toContain("Shop tự bán");
    expect(tho).toContain("data-khung-cho");
  });

  it("đọc số theo nguồn hỏng: chỉ khối đó báo lỗi", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    m.docNguonDonTiktok.mockRejectedValue(new Error("hỏng"));
    const html = chu(await mo());
    expect(html).toContain("Chưa tải được doanh số theo nguồn");
    expect(html).toContain("Đơn TikTok");
    expect(html).toContain("KOC so với đơn không qua KOC");
    log.mockRestore();
  });

  it("đọc hỏng kỳ trước của số theo nguồn: số vẫn hiện, không huy hiệu", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    m.docNguonDonTiktok.mockImplementation(async (r) => {
      if (r.from.getTime() === KY_TRUOC.from.getTime()) throw new Error("hỏng");
      return nguonDon();
    });
    const html = await mo();
    expect(chu(html)).toContain("Video của shop");
    const o = /data-nguon="shop-video"[^]*?<\/a>/.exec(html)![0];
    expect(o).not.toContain("data-tone");
    log.mockRestore();
  });

  it("kỳ chỉ có hôm nay, TikTok chưa có số: —, nói rõ, không báo giảm và không đọc kỳ trước", async () => {
    const trong = () => ({ doanhSo: 0, don: 0, hienThi: 0, click: 0 });
    const d = nguonDon();
    for (const k of Object.keys(d.nguon) as (keyof typeof d.nguon)[]) d.nguon[k] = trong();
    m.docNguonDonTiktok.mockResolvedValue({ ...d, koc: trong(), tong: trong(), tabCuaHang: 0, soNgayChuaSanSang: 1, mocSanSang: "2026-12-23" });
    const html = await mo({ range: "today" });
    const o = /data-nguon="shop-video"[^]*?<\/a>/.exec(html)![0];
    expect(chu(o)).toContain("—");
    expect(o).not.toContain("data-tone");
    expect(chu(o)).not.toContain("0 ₫");
    expect(chu(html)).toContain("TikTok chưa có số cho kỳ này");
    expect(m.docNguonDonTiktok).toHaveBeenCalledTimes(1);
  });
});

describe("tab KOC", () => {
  it("hai bộ đọc nhận kỳ GỐC chưa kẹp và quyền giá vốn của người đang xem", async () => {
    await mo({ creator: "koc_minhhoa_02" });
    expect(m.docDuLieuTabKoc).toHaveBeenCalledWith(KY_GOC, NOW, CO_QUYEN);
    expect(m.docChiTietKoc).toHaveBeenCalledWith("koc_minhhoa_02", KY_GOC, NOW, CO_QUYEN);

    dangNhap("STAFF", ["marketing:xem"]);
    await mo({ creator: "koc_minhhoa_02" });
    expect(m.docDuLieuTabKoc).toHaveBeenLastCalledWith(KY_GOC, NOW, KHONG_QUYEN);
    expect(m.docChiTietKoc).toHaveBeenLastCalledWith("koc_minhhoa_02", KY_GOC, NOW, KHONG_QUYEN);
  });

  it("ngăn nhận mức hoàn chung của tab, khoảng ngày và quyền", async () => {
    const p = propsNgan(await mo({ creator: "koc_minhhoa_02" }));
    expect(p).toMatchObject({ nhanKy: "01/12 – 24/12/2026", coQuyenGiaVon: true, tiLeHoanChung: duLieuTabKocMau(true).tiLeHoanChung });
    expect(p.chiTiet.koc).toBe("koc_minhhoa_02");
  });

  it("creator rỗng (TikTok không báo tên) vẫn mở ngăn", async () => {
    await mo({ creator: "" });
    expect(m.docChiTietKoc).toHaveBeenCalledWith("", KY_GOC, NOW, CO_QUYEN);
  });

  it("KOC không có đơn trong kỳ: nói rõ, có lối bỏ, bảng vẫn hiện", async () => {
    m.docChiTietKoc.mockResolvedValue(null);
    const html = await mo({ creator: "koc_cu", range: "7d" });
    expect(propsNgan(html)).toBeNull();
    expect(chu(html)).toMatch(/koc_cu .*chưa có đơn nào trong kỳ này/);
    expect(html).toContain('href="/marketing?range=7d&amp;tab=koc"');
    expect(chu(html)).toContain("Tất cả KOC");
  });

  it("đọc chi tiết hỏng: chỉ báo ở chỗ ngăn, tab vẫn hiện", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    m.docChiTietKoc.mockRejectedValue(new Error("hỏng"));
    const html = await mo({ creator: "koc_cu" });
    expect(chu(html)).toMatch(/Chưa tải được chi tiết/);
    expect(chu(html)).not.toContain("chưa có đơn nào trong kỳ này");
    expect(chu(html)).toContain("Tất cả KOC");
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/^\[marketing\] ngăn chi tiết KOC/), expect.any(Error));
    log.mockRestore();
  });

  it("link trong tab KOC giữ tab=koc: mở ngăn, sang trang", async () => {
    const html = (await mo({ tab: "creator" })).replaceAll("&amp;", "&");
    expect(html).toContain('href="/marketing?tab=koc&creator=koc_minhhoa_01"');
  });

  it("vượt trang cuối tính theo số dòng SAU khi tìm", async () => {
    const du = duLieuTabKocMau(true);
    const mau = du.nay.koc[0];
    du.nay.koc = Array.from({ length: 45 }, (_, i) => ({ ...mau, koc: `${i < 25 ? "an" : "binh"}_${i}` }));
    m.docDuLieuTabKoc.mockResolvedValue(du);
    await expect(mo({ tab: "koc", trang: "9" })).rejects.toThrow("REDIRECT:/marketing?tab=koc&trang=3");
    await expect(mo({ tab: "koc", q: "an_", trang: "3" })).rejects.toThrow("REDIRECT:/marketing?tab=koc&q=an_&trang=2");
    await expect(mo({ tab: "koc", q: "an_", trang: "2" })).resolves.toContain('data-koc="an_9"');
  });

  it("sinh chi phí định kỳ của cả hai kỳ xong rồi mới đọc quảng cáo", async () => {
    const that = await vi.importActual<typeof import("@/lib/reports/marketing/koc/doc-du-lieu-tab-koc")>("@/lib/reports/marketing/koc/doc-du-lieu-tab-koc");
    m.docDuLieuTabKoc.mockImplementation(that.docDuLieuTabKoc);
    let xong = false;
    m.ensure.mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 5));
      xong = true;
    });
    m.calcPnl.mockImplementation(async () => {
      expect(xong).toBe(true);
      return { ads: 1_234_000 };
    });
    const html = await mo();
    expect(m.ensure).toHaveBeenCalledTimes(1);
    expect(m.ensure.mock.calls[0][0]).toEqual([KY_GOC.from, KY_TRUOC.from]);
    expect(m.calcPnl).toHaveBeenCalledWith(KY_KEP, { channelId: "tiktok" });
    expect(chu(html)).toContain(formatVnd(1_234_000).replace(/\s/g, " "));
  });
});

describe("tab Quảng cáo", () => {
  it("hàng số tổng so kỳ này với kỳ trước, cùng luật kỳ với tab Tổng quan", async () => {
    const html = await mo({ tab: "quang-cao" });
    // Hôm nay chưa trọn ngày: kỳ trước bớt một ngày, và có thêm một lượt đọc kỳ này tới hôm qua để so cho cân.
    expect(m.quangCaoTheoChienDich.mock.calls.map((c) => c[0])).toEqual([
      KY_KEP,
      { from: KY_TRUOC.from, to: new Date("2026-11-23T23:59:59.999+07:00") },
      { from: KY_KEP.from, to: new Date("2026-12-23T23:59:59.999+07:00") },
    ]);
    expect(m.gmvMaxTheoSanPham).toHaveBeenCalledWith(KY_KEP, { CD: 2_000_000 });
    expect(chu(html)).toContain("So với 23 ngày đầu của kỳ trước, không tính hôm nay vì chưa trọn ngày.");
    const chi = theQuangCao(html, "chi");
    expect(chi).toContain(formatVnd(2_000_000).replace(/\s/g, " "));
    expect(chi).toContain("▲ 100%"); // 1 triệu ⇒ 2 triệu
    expect(chu(html)).toContain("Hiệu quả quảng cáo theo chiến dịch");
  });

  it("đọc hỏng RIÊNG kỳ so sánh: số kỳ này vẫn hiện, bỏ huy hiệu và nói vì sao", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const binhThuong = m.quangCaoTheoChienDich.getMockImplementation()!;
    m.quangCaoTheoChienDich.mockImplementation(async (r) => {
      if (r.from.getTime() === KY_TRUOC.from.getTime()) throw new Error("hỏng");
      return binhThuong(r);
    });
    const html = await mo({ tab: "quang-cao" });
    expect(theQuangCao(html, "chi")).toContain(formatVnd(2_000_000).replace(/\s/g, " "));
    expect(html).not.toContain("data-tone");
    expect(chu(html)).toContain("Chưa tải được số kỳ trước để so.");
    expect(chu(html)).not.toContain("So với cùng kỳ tháng trước");
    expect(chu(html)).toContain("Hiệu quả quảng cáo theo chiến dịch");
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/^\[marketing\]/), expect.any(Error));
    log.mockRestore();
  });

  it("đọc hỏng kỳ này thì không hiện số thiếu như thật", async () => {
    m.quangCaoTheoChienDich.mockRejectedValue(new Error("hỏng"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(mo({ tab: "quang-cao" })).rejects.toThrow("hỏng");
    log.mockRestore();
  });
});

describe("đầu trang và cổng quyền", () => {
  it("tiêu đề Marketing, dòng TikTok kèm kỳ, một khung kỳ duy nhất", async () => {
    const html = await mo({ tab: "quang-cao" });
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(chu(html)).toContain("TikTok · Tháng này · 01/12 – 24/12/2026");
    expect(html.match(/data-khoang-server=/g)).toHaveLength(1);
  });

  it("cổng là marketing:xem; thiếu quyền thì không bộ đọc nào chạy", async () => {
    await mo();
    expect(m.yeuCauQuyenTrang).toHaveBeenCalledWith("/marketing", "marketing:xem");
    for (const k of BO_DOC) m[k].mockClear();
    dangNhap("STAFF", ["don-hang:xem"]);
    await expect(mo()).rejects.toThrow(/REDIRECT/);
    expect(daGoi()).toEqual([]);
  });
});

describe("link sang mục khác chỉ có khi người xem vào được mục đó", () => {
  const moKhiHong = async () => {
    const du = duLieuTabKocMau(true);
    du.khoangPhu.dongBoHong = true;
    m.docDuLieuTabKoc.mockResolvedValue(du);
    const html = await mo();
    // Chữ thì ai cũng thấy, chỉ link là theo quyền.
    expect(chu(html)).toContain(`Quảng cáo đã chi ${formatVnd(du.chiQuangCao)}`.replace(/\s/g, " "));
    expect(chu(html)).toContain("Kết nối & Đồng bộ");
    return { kenh: html.includes('href="/kenh/tiktok"'), caiDat: html.includes('href="/cai-dat"'), chu: chu(html) };
  };

  it("chủ shop có cả hai", async () => {
    expect(await moKhiHong()).toMatchObject({ kenh: true, caiDat: true });
  });

  it.each<[Quyen[], boolean, boolean]>([
    [["marketing:xem"], false, false],
    [["marketing:xem", "kenh:xem"], true, false],
    [["marketing:xem", "cai-dat:xem"], false, true],
  ])("nhân viên %j", async (quyen, kenh, caiDat) => {
    dangNhap("STAFF", quyen);
    const r = await moKhiHong();
    expect(r).toMatchObject({ kenh, caiDat });
    if (!kenh) expect(boChanNguon(r.chu)).not.toContain("mục Kênh");
  });

  it.each<[string, () => void, boolean]>([
    ["chủ shop", () => dangNhap("OWNER"), true],
    ["nhân viên có kenh:xem", () => dangNhap("STAFF", ["marketing:xem", "kenh:xem"]), true],
    ["nhân viên chỉ có marketing:xem", () => dangNhap("STAFF", ["marketing:xem"]), false],
  ])("chú thích ROAS ở tab Quảng cáo — %s", async (_ten, vao, coLink) => {
    vao();
    const html = await mo({ tab: "quang-cao" });
    expect(html.includes('href="/kenh"')).toBe(coLink);
    expect(chu(html)).toContain("nằm ở mục Kênh");
  });
});

describe("người thiếu quyền giá vốn", () => {
  /** Khoá mang tiền lãi, phí, quyết toán trong dữ liệu gửi xuống. Khoá có mặt mà giá trị `null` thì không lộ gì. */
  const KHOA_TIEN = /"(lai|phiSan|giaVon|matViHoan|rong)":-?\d/;
  const CHU_LAI = /[Ll]ãi|[Ll]ỗ|[Mm]ất vì hoàn|giá vốn/;

  it("không có số lãi, phí, quyết toán nào trong HTML lẫn dữ liệu của ngăn", async () => {
    const sp = { creator: "koc_minhhoa_02", xep: "lai" };
    const lai = formatVnd(duLieuTabKocMau(true).nay.tong.tien!.lai);
    const chuShop = await mo(sp);
    // Đối chứng: phép soi nhìn thấy số khi người xem được phép.
    expect(chuShop).toContain(lai);
    expect(chuShop.replaceAll("&quot;", '"')).toMatch(KHOA_TIEN);

    dangNhap("STAFF", ["marketing:xem"]);
    const che = await mo(sp);
    expect(che).not.toContain(lai);
    expect(che.replaceAll("&quot;", '"')).not.toMatch(KHOA_TIEN);
    expect(chu(che.replace(/<pre data-ngan[^]*?<\/pre>/, ""))).not.toMatch(CHU_LAI);
    expect(propsNgan(che)).toMatchObject({ coQuyenGiaVon: false });
    expect(chu(che)).toContain("Tất cả KOC");
  });

  it("Tổng quan không gửi chữ lãi hay số lãi nào", async () => {
    const mau = duLieuTabKocMau(true).nay;
    const soLai = [mau.tong.tien!.lai, mau.nhom.find((n) => n.nhom === "khong-koc")!.tien!.lai].map((x) => formatVnd(x));
    const chuShop = await mo();
    for (const so of [soLai[0], soLai[1]]) expect(chuShop).toContain(so);

    dangNhap("STAFF", ["marketing:xem"]);
    const che = await mo();
    for (const so of soLai) expect(che).not.toContain(so);
    // Chữ đọc được: chú thích rê chuột cố định của số "sàn báo" có nhắc từ "lãi" nhưng không mang số nào.
    expect(boChanNguon(chu(che))).not.toMatch(CHU_LAI);
    expect(chu(che)).toContain("KOC so với đơn không qua KOC");
    expect(chu(che)).toContain("Đơn TikTok");
  });
});
