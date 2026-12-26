/**
 * Trang `/tai-chinh` ghép quyền → tab → props đúng chỗ. Loader từng tab đã có test riêng (cổng quyền nằm TRONG
 * loader); ở đây chỉ soi phần trang tự quyết: tab nào mở (kể cả link cũ), tab xin rõ mà thiếu quyền thì chặn,
 * chỉ loader của tab đang mở được gọi, và các cờ quyền truyền xuống khối ghi (Sổ chi phí, Tiền & quỹ).
 * Không render — duyệt cây phần tử React mà trang + nội dung tab trả về.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { nguoiDungGia } from "../../helpers/nguoi-dung-gia";
import type { NguoiDung } from "@/lib/quyen/nguoi-dung-phien";
import type { Quyen } from "@/lib/quyen/danh-muc-quyen";

let nguoiHienTai: NguoiDung | null = null;

vi.mock("@/lib/quyen/nguoi-dung-phien", async (goc) => ({
  ...(await goc<typeof import("@/lib/quyen/nguoi-dung-phien")>()),
  docNguoiDungPhien: async () => nguoiHienTai,
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
  useRouter: () => ({ replace: () => {}, push: () => {}, refresh: () => {} }),
  usePathname: () => "/tai-chinh",
  useSearchParams: () => new URLSearchParams(),
}));

const m = vi.hoisted(() => ({
  docDuLieuGhiNhanh: vi.fn(),
  docViecCanLamAnToan: vi.fn(),
  docDuLieuTongQuan: vi.fn(),
  docDuLieuLaiLo: vi.fn(),
  docTinDungTiktokTrongKhoang: vi.fn(),
  docDuLieuTienQuy: vi.fn(),
  docDuLieuVayNo: vi.fn(),
  docMocM: vi.fn(),
  demGanTiktok: vi.fn(),
  ngayMoSo: vi.fn(),
}));

vi.mock("@/lib/date-range-cookie-server", () => ({ docLuaChonDaLuu: async () => null }));
vi.mock("@/lib/tai-chinh/doc-du-lieu-ghi-nhanh", () => ({ docDuLieuGhiNhanh: m.docDuLieuGhiNhanh }));
vi.mock("@/lib/tai-chinh/doc-du-lieu-tong-quan", () => ({
  docViecCanLamAnToan: m.docViecCanLamAnToan,
  docDuLieuTongQuan: m.docDuLieuTongQuan,
}));
vi.mock("@/lib/tai-chinh/doc-du-lieu-lai-lo", () => ({
  docDuLieuLaiLo: m.docDuLieuLaiLo,
  docTinDungTiktokTrongKhoang: m.docTinDungTiktokTrongKhoang,
}));
vi.mock("@/lib/tai-chinh/doc-du-lieu-tien-quy", () => ({ docDuLieuTienQuy: m.docDuLieuTienQuy }));
vi.mock("@/lib/tai-chinh/doc-du-lieu-vay-no", () => ({ docDuLieuVayNo: m.docDuLieuVayNo }));
vi.mock("@/lib/no-phai-tra/cong-bat-no-phai-tra", () => ({ docMocM: m.docMocM }));
vi.mock("@/lib/so-quy/so-quy-queries", () => ({ ngayMoSo: m.ngayMoSo }));
vi.mock("@/lib/prisma", () => ({ prisma: { ganNenTangThe: { count: m.demGanTiktok } } }));

import TaiChinhPage from "@/app/(app)/tai-chinh/page";
import { NoiDungTabTaiChinh, type NoiDungTabTaiChinhProps } from "@/components/tai-chinh/noi-dung-tab-tai-chinh";

type Node = { type: unknown; props: Record<string, unknown> };

/** Tìm phần tử theo tên hàm component trong cây phần tử React (không render). */
function tim(node: unknown, ten: string): Node | null {
  if (!node || typeof node !== "object") return null;
  const n = node as Node;
  if (typeof n.type === "function" && (n.type as { name: string }).name === ten) return n;
  const con = (n.props as { children?: unknown } | undefined)?.children;
  for (const c of Array.isArray(con) ? con : [con]) {
    const r = tim(c, ten);
    if (r) return r;
  }
  return null;
}

function dat(role: "OWNER" | "STAFF", ...q: Quyen[]) {
  nguoiHienTai = nguoiDungGia({ role, quyen: new Set(q) });
}

/** Gọi trang, rồi gọi luôn nội dung tab (server component async) để lấy cây của tab đang mở. */
async function dungTrang(sp: Record<string, string> = {}) {
  const trang = (await TaiChinhPage({ searchParams: Promise.resolve(sp) })) as Node;
  const noiDung = tim(trang, "NoiDungTabTaiChinh");
  expect(noiDung, "trang phải dựng nội dung tab").not.toBeNull();
  const props = noiDung!.props as unknown as NoiDungTabTaiChinhProps;
  const cayTab = (await NoiDungTabTaiChinh(props)) as Node;
  const khung = tim(trang, "KhungTrangTaiChinh")!;
  const tabs = (khung.props.tabs as { tab: string }[]).map((t) => t.tab);
  return { trang, props, cayTab, tabs };
}

const GHI_RONG = { muc: [], categories: null, channels: null, theTruThe: null, loans: null, soTietKiem: null, d0: null, noPhaiTra: null };

beforeEach(() => {
  vi.clearAllMocks();
  m.docDuLieuGhiNhanh.mockResolvedValue(GHI_RONG);
  m.docViecCanLamAnToan.mockReturnValue(Promise.resolve([]));
  m.docDuLieuTongQuan.mockResolvedValue({});
  m.docDuLieuLaiLo.mockResolvedValue({});
  m.docTinDungTiktokTrongKhoang.mockResolvedValue(321_000);
  m.docDuLieuTienQuy.mockResolvedValue({ quy: null });
  m.docDuLieuVayNo.mockResolvedValue({ khoi: { mocM: null } });
  m.docMocM.mockResolvedValue(new Date("2026-11-01T00:00:00+07:00"));
  m.demGanTiktok.mockResolvedValue(1);
  m.ngayMoSo.mockResolvedValue(null);
});

describe("/tai-chinh — tab mở theo quyền + link cũ", () => {
  it("chủ shop không ?tab ⇒ Tổng quan, thanh tab đủ 5; chỉ loader Tổng quan được gọi", async () => {
    dat("OWNER");
    const { props, tabs } = await dungTrang();
    expect(props.tab).toBe("tong-quan");
    expect(tabs).toEqual(["tong-quan", "loi-lo", "tien", "vay-no", "chi-phi"]);
    expect(m.docDuLieuTongQuan).toHaveBeenCalledTimes(1);
    // Việc cần làm đọc MỘT lần mỗi lượt, dùng chung cho huy hiệu thanh tab và tab Tổng quan.
    expect(m.docViecCanLamAnToan).toHaveBeenCalledTimes(1);
    expect(m.docDuLieuTongQuan.mock.calls[0][4]).toBe(props.viec);
    for (const f of [m.docDuLieuLaiLo, m.docDuLieuTienQuy, m.docDuLieuVayNo, m.docTinDungTiktokTrongKhoang]) {
      expect(f).not.toHaveBeenCalled();
    }
  });

  it("link cũ ?tab=so-chi-phi&danh_muc=ads ⇒ tab Sổ chi phí, giữ bộ lọc", async () => {
    dat("OWNER");
    const { props, cayTab } = await dungTrang({ tab: "so-chi-phi", danh_muc: "ads" });
    expect(props.tab).toBe("chi-phi");
    expect(props.sp.danh_muc).toBe("ads");
    expect(tim(cayTab, "ExpenseLedgerTab")?.props.sp).toMatchObject({ danh_muc: "ads" });
  });

  it("link cũ ?tab=dong-tien&tu=…&den=… ⇒ tab Tiền & quỹ đúng tháng 11", async () => {
    dat("OWNER");
    const { props } = await dungTrang({ tab: "dong-tien", tu: "2026-11-01", den: "2026-11-30" });
    expect(props.tab).toBe("tien");
    expect(props.range.from.getTime()).toBe(new Date("2026-11-01T00:00:00+07:00").getTime());
    expect(m.docDuLieuTienQuy).toHaveBeenCalledTimes(1);
    expect(m.docDuLieuTongQuan).not.toHaveBeenCalled();
  });

  it("link cũ ?tab=so-quy ⇒ tab Tiền & quỹ, neo khối Sổ quỹ", async () => {
    dat("OWNER");
    const { trang, props } = await dungTrang({ tab: "so-quy" });
    expect(props.tab).toBe("tien");
    expect(tim(trang, "ChuyenNeoCu")?.props.neoMacDinh).toBe("so-quy");
  });

  it("chỉ chi-phi:xem ⇒ chỉ tab Sổ chi phí, không đọc Việc cần làm", async () => {
    dat("STAFF", "chi-phi:xem");
    const { props, tabs } = await dungTrang();
    expect(tabs).toEqual(["chi-phi"]);
    expect(props.tab).toBe("chi-phi");
    expect(props.viec).toBeNull();
    expect(m.docViecCanLamAnToan).not.toHaveBeenCalled();
  });

  it("?tab=loi-lo khi chỉ có dòng tiền ⇒ /khong-co-quyen, không rơi về tab mặc định, không loader nào chạy", async () => {
    dat("STAFF", "tai-chinh-dong-tien:xem");
    await expect(dungTrang({ tab: "loi-lo" })).rejects.toThrow(
      `REDIRECT:/khong-co-quyen?tu=${encodeURIComponent("/tai-chinh?tab=loi-lo")}`,
    );
    for (const f of [m.docDuLieuLaiLo, m.docDuLieuTienQuy, m.docDuLieuGhiNhanh, m.docViecCanLamAnToan]) {
      expect(f).not.toHaveBeenCalled();
    }
  });

  it("không quyền tài chính nào ⇒ /khong-co-quyen từ cổng trang", async () => {
    dat("STAFF", "don-hang:xem");
    await expect(dungTrang()).rejects.toThrow(/REDIRECT:\/khong-co-quyen/);
  });

  it("chưa đăng nhập ⇒ /dang-nhap", async () => {
    nguoiHienTai = null;
    await expect(dungTrang()).rejects.toThrow(/REDIRECT:\/dang-nhap/);
  });
});

describe("/tai-chinh — cờ quyền xuống khối ghi", () => {
  it("Sổ chi phí: ô 'Trừ vào thẻ' theo so-quy:sua; số tín dụng TikTok CHỈ khi xem được Lãi/Lỗ", async () => {
    dat("STAFF", "chi-phi:xem", "chi-phi:sua", "tai-chinh-so-quy:xem");
    let tab = tim((await dungTrang({ tab: "chi-phi" })).cayTab, "ExpenseLedgerTab")!;
    expect(tab.props.choPhepSua).toBe(true);
    expect(tab.props.choPhepTruThe).toBe(false);
    expect(tab.props.tinDungTiktok).toBeNull();
    expect(m.docTinDungTiktokTrongKhoang).not.toHaveBeenCalled();

    dat("STAFF", "chi-phi:xem", "tai-chinh-so-quy:sua");
    tab = tim((await dungTrang({ tab: "chi-phi" })).cayTab, "ExpenseLedgerTab")!;
    expect(tab.props.choPhepSua).toBe(false);
    expect(tab.props.choPhepTruThe).toBe(true);

    dat("OWNER");
    tab = tim((await dungTrang({ tab: "chi-phi" })).cayTab, "ExpenseLedgerTab")!;
    expect(tab.props.tinDungTiktok).toBe(321_000);
    expect(tab.props.laChuShop).toBe(true);
  });

  it("Tiền & quỹ: thiếu dong-tien:sua ⇒ không modal sửa dòng ghi tay; thiếu so-quy:xem ⇒ không đọc gắn thẻ TikTok", async () => {
    dat("STAFF", "tai-chinh-dong-tien:xem");
    const tab = tim((await dungTrang({ tab: "tien" })).cayTab, "TabTienQuy")!;
    expect(tab.props.formSua).toBeNull();
    expect(tab.props.adsTiktokQuaThe).toBe(false);
    expect(m.demGanTiktok).not.toHaveBeenCalled();
  });

  it("Tiền & quỹ: chỉ dong-tien:sua (không so-quy:sua) ⇒ modal sửa có nhưng không khoản vay/sổ/nợ, d0 null — y bảng ghi tay cũ", async () => {
    dat("STAFF", "tai-chinh-dong-tien:xem", "tai-chinh-dong-tien:sua");
    const tab = tim((await dungTrang({ tab: "tien" })).cayTab, "TabTienQuy")!;
    expect(tab.props.formSua).toEqual({ loans: [], soTietKiem: [], d0: null, noPhaiTra: null });
  });

  it("Tiền & quỹ: dong-tien:sua ⇒ modal sửa lấy lựa chọn từ dữ liệu '+ Ghi' (đã cổng quyền từng trường)", async () => {
    const LUA_CHON_NO = { mocM: new Date("2026-11-01T00:00:00+07:00"), the: [], phieu: [], vi: [] };
    m.docDuLieuGhiNhanh.mockResolvedValue({ ...GHI_RONG, loans: [], soTietKiem: [], noPhaiTra: LUA_CHON_NO });
    dat("OWNER");
    const tab = tim((await dungTrang({ tab: "tien" })).cayTab, "TabTienQuy")!;
    expect(tab.props.formSua).toEqual({ loans: [], soTietKiem: [], d0: null, noPhaiTra: LUA_CHON_NO });
    expect(tab.props.adsTiktokQuaThe).toBe(true);
    expect(m.docDuLieuGhiNhanh).toHaveBeenCalledTimes(1);
  });

  it("Tiền & quỹ: đã bật nhưng chưa có mốc gắn TikTok Ads nào hiệu lực tới hôm nay ⇒ không câu 'ads TikTok qua thẻ'", async () => {
    m.demGanTiktok.mockResolvedValue(0);
    dat("OWNER");
    const { props, cayTab } = await dungTrang({ tab: "tien" });
    expect(tim(cayTab, "TabTienQuy")!.props.adsTiktokQuaThe).toBe(false);
    // Đếm trên MỌI thẻ (kể cả thẻ đã đóng), chỉ mốc gắn TikTok Ads có tuNgay ≤ hôm nay — y phép của thẻ Quỹ cũ.
    expect(m.demGanTiktok).toHaveBeenCalledWith({ where: { nenTang: "TIKTOK_ADS", tuNgay: { lte: props.now } } });
  });

  it("Tiền & quỹ: chưa bật nợ phải trả ⇒ không câu 'ads TikTok qua thẻ' dù có mốc gắn", async () => {
    m.docMocM.mockResolvedValue(null);
    dat("OWNER");
    const tab = tim((await dungTrang({ tab: "tien" })).cayTab, "TabTienQuy")!;
    expect(tab.props.adsTiktokQuaThe).toBe(false);
  });

  it("Vay & nợ: daBat theo mốc M của loader, d0 theo ngày mở sổ", async () => {
    const d0 = new Date("2026-01-01T00:00:00+07:00");
    m.ngayMoSo.mockResolvedValue(d0);
    m.docDuLieuVayNo.mockResolvedValue({ khoi: { mocM: new Date("2026-11-01T00:00:00+07:00") } });
    dat("OWNER");
    const tab = tim((await dungTrang({ tab: "vay-no" })).cayTab, "TabVayNo")!;
    expect(tab.props.daBat).toBe(true);
    expect(tab.props.d0).toBe(d0);
  });
});
