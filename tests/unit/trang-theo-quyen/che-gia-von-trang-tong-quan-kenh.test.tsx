import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Quyen } from "@/lib/quyen/danh-muc-quyen";
import type { NguoiDung } from "@/lib/quyen/nguoi-dung-phien";
import type { ChannelPnl, PnlBreakdown } from "@/lib/reports/pnl";
import type { ProductReportRow } from "@/lib/reports/product-report";
import { nguoiDungGia } from "../../helpers/nguoi-dung-gia";
import { choChuaSoCanh, khoaTrongCay } from "./quet-cay-phan-tu";

/**
 * Che giá vốn ở TẦNG PAGE (`/`, `/kenh`, `/kenh/[id]`): nguồn số (`calcPnl`, `computeChannelPnl`,
 * `computeDailySeries`; trang Kênh: một lần đọc `docSoLieuKenh`, lãi sản phẩm, lãi từng đơn) được mock trả số CANH
 * ở giá vốn/lợi nhuận — rồi gọi chính Server Component của trang và quét TOÀN BỘ props của cây trả về, KỂ CẢ giá trị
 * các khối stream (Promise trong props được chờ rồi quét tiếp — đó cũng là thứ được tuần tự hoá xuống client).
 *
 * Người thiếu `gia-von-loi-nhuan:xem` ⇒ không một số canh nào có mặt (không trong payload client,
 * không trong HTML server). Chủ shop ⇒ có (chứng minh phép quét nhìn thấy chúng, không xanh giả).
 * Test helper (`pnlTheoQuyen`…) riêng lẻ KHÔNG đủ: bỏ quên một lời gọi che ở page thì helper vẫn xanh.
 */

let nguoiHienTai: NguoiDung | null = null;

vi.mock("@/lib/quyen/nguoi-dung-phien", async (goc) => ({
  ...(await goc<typeof import("@/lib/quyen/nguoi-dung-phien")>()),
  docNguoiDungPhien: async () => nguoiHienTai,
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
  useRouter: () => ({ refresh: () => {}, replace: () => {}, push: () => {} }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

const CANH = {
  cogs: 9_131_717,
  gross: 8_272_721,
  net: 6_363_631,
  netKenh: 5_454_541,
  margin: 47.123,
  ngay: 4_545_451,
  lai: 3_939_393,
  // Trang chủ mới: chi phí ngày, lãi + giá vốn theo sản phẩm (đều thuộc quyền giá vốn).
  ngayChiPhi: 3_737_373,
  spLai: 2_828_281,
  spCogs: 1_919_191,
  // Trang Kênh: chi phí khác gắn kênh (theo danh mục), lãi trước quảng cáo của từng đơn.
  chiPhiKhac: 1_616_161,
  laiDon: 2_727_271,
};

const m = vi.hoisted(() => ({
  calcPnl: vi.fn(),
  computeChannelPnl: vi.fn(),
  computeDailySeries: vi.fn(),
  sumThuNhapTaiChinh: vi.fn(),
  docSoLieuKenh: vi.fn(),
  laiSanPhamTheoKenh: vi.fn(),
  laiTruocQuangCaoDon: vi.fn(),
  computeProductReport: vi.fn(),
  demTrangThaiDon: vi.fn(),
  docSanPhamCoBienTheTonThap: vi.fn(),
  getLowStockPreview: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    syncLog: { count: async () => 1 },
    order: { count: async () => 1 },
    channel: {
      findMany: async () => [
        { id: "shopee", name: "Shopee", color: "#f60", isActive: true, platformFeePct: 0, paymentFeePct: 0, sortOrder: 1 },
      ],
      findUnique: async () => ({ id: "shopee", name: "Shopee", color: "#f60", isActive: true, platformFeePct: 0, paymentFeePct: 0 }),
    },
    expense: { findMany: async () => [] },
    expenseCategory: { findMany: async () => [] },
    setting: { findUnique: async () => null },
  },
}));
vi.mock("@/lib/reports/pnl", async (goc) => ({
  ...(await goc<typeof import("@/lib/reports/pnl")>()),
  calcPnl: m.calcPnl,
  computeChannelPnl: m.computeChannelPnl,
  sumThuNhapTaiChinh: m.sumThuNhapTaiChinh,
}));
vi.mock("@/lib/reports/daily-series", () => ({
  computeDailySeries: m.computeDailySeries,
}));
// Trang Kênh: mock ở ranh giới đọc DB — phần dựng dòng kênh, cầu nối, bản che, bảng sản phẩm chạy THẬT.
vi.mock("@/lib/kenh/doc-so-lieu-kenh", async (goc) => ({
  ...(await goc<typeof import("@/lib/kenh/doc-so-lieu-kenh")>()),
  docSoLieuKenh: m.docSoLieuKenh,
}));
vi.mock("@/lib/reports/lai-san-pham-theo-kenh", async (goc) => ({
  ...(await goc<typeof import("@/lib/reports/lai-san-pham-theo-kenh")>()),
  laiSanPhamTheoKenh: m.laiSanPhamTheoKenh,
}));
vi.mock("@/lib/kenh/lai-truoc-quang-cao-don", () => ({ laiTruocQuangCaoDon: m.laiTruocQuangCaoDon }));
vi.mock("@/lib/reports/voucher-breakdown", () => ({
  computeVoucherBreakdown: async () => ({ shopLineLevel: 0, marketplaceFunded: 0 }),
}));
vi.mock("@/lib/reports/hoan-huy-tach", () => ({
  hoanHuyTach: async () => ({ hoan: { soDon: 1, tien: 100_000 }, huy: { soDon: 1, tien: 50_000 }, khongRoMa: { soDon: 0, tien: 0 } }),
}));
vi.mock("@/lib/kenh/phi-san-tung-khoan-kenh", () => ({ docPhiSanTungKhoan: async () => [] }));
vi.mock("@/lib/kenh/dem-trang-thai-don", () => ({
  demTrangThaiDon: async () => ({ tatCa: 1, theoTrangThai: { PENDING: 0, SHIPPING: 0, COMPLETED: 1, RETURNED: 0, CANCELLED: 0 } }),
}));
vi.mock("@/lib/reports/product-report", async (goc) => ({
  ...(await goc<typeof import("@/lib/reports/product-report")>()),
  computeProductReport: m.computeProductReport,
}));
// Loader trang chủ mới: đếm trạng thái đơn + tồn thấp là truy vấn Prisma riêng — mock ở ranh giới hàm.
vi.mock("@/lib/trang-chu/dem-trang-thai-don", () => ({ demTrangThaiDon: m.demTrangThaiDon }));
vi.mock("@/lib/queries/variants", async (goc) => ({
  ...(await goc<typeof import("@/lib/queries/variants")>()),
  docSanPhamCoBienTheTonThap: m.docSanPhamCoBienTheTonThap,
  getLowStockPreview: m.getLowStockPreview,
}));
vi.mock("@/lib/queries/orders", async (goc) => ({
  ...(await goc<typeof import("@/lib/queries/orders")>()),
  getOrderListPage: async () => ({ rows: [donMau()], total: 1 }),
  ORDER_PAGE_SIZE: 20,
}));
vi.mock("@/lib/expenses/ensure-recurring-expenses", () => ({
  ensureRecurringExpensesForMonths: async () => undefined,
  monthStartsInRange: () => [],
}));
vi.mock("@/lib/date-range-cookie-server", () => ({ docLuaChonDaLuu: async () => null }));
vi.mock("@/components/shell/page-title", () => ({ PageTitle: () => null }));

import { isValidElement } from "react";

import DashboardPage from "@/app/(app)/page";
import KenhChiTietPage from "@/app/(app)/kenh/[id]/page";
import KenhPage from "@/app/(app)/kenh/page";

/** P&L đầy đủ mang số canh ở mọi trường nhạy cảm. */
function pnlCanh(): PnlBreakdown {
  return {
    revenue: 100_000_000,
    voucher: 1_000_000,
    platformFee: 5_000_000,
    netRevenue: 94_000_000,
    cogs: CANH.cogs,
    grossProfit: CANH.gross,
    ads: 2_000_000,
    netProfit: CANH.net,
    orderCount: 40,
    returnBomOrderCount: 2,
    returnedOrderFee: 0,
    adsBySource: {},
    adsTinDungTang: 0,
    shipping: 0,
    packaging: 0,
    returnBom: 0,
    fixed: 0,
    financialIncome: 0,
    interest: 0,
    other: 0,
    otherCategoryIds: [],
    skuMissingCount: 0,
    skuUnknownLineCount: 0,
  } as unknown as PnlBreakdown;
}

function kenhCanh(): ChannelPnl {
  return {
    channelId: "shopee",
    name: "Shopee",
    color: "#f60",
    isActive: true,
    revenue: 100_000_000,
    orderCount: 40,
    aov: 2_500_000,
    ads: 2_000_000,
    platformFee: 5_000_000,
    returnBomOrderCount: 2,
    returnBomRatePct: 4.7,
    netProfit: CANH.netKenh,
    roas: 50,
    marginPct: CANH.margin,
  };
}

/** Một sản phẩm đã bán, đủ giá vốn: lãi + COGS là số canh (chỉ nhánh có quyền giá vốn được mang xuống). */
function spCanh(): ProductReportRow {
  return {
    productId: "sp-1",
    name: "Áo",
    imageUrl: null,
    soldQty: 3,
    revenue: 6_000_000,
    cogs: CANH.spCogs,
    grossProfit: CANH.spLai,
    marginPct: CANH.margin,
    currentStock: 4,
    orderCount: 3,
    skus: [
      { variantId: "v1", sku: "A", label: "M", soldQty: 3, revenue: 6_000_000, cogs: CANH.spCogs, grossProfit: CANH.spLai, currentStock: 4 },
    ],
  };
}

/** Một kênh Shopee trong Cài đặt (dạng `ThongTinKenh` của trang Kênh). */
const KENH_SHOPEE = { id: "shopee", ten: "Shopee", mau: "#f60", dangBat: true, thuTu: 1, phiUocTinhPct: null };

/**
 * Một lần đọc của trang Kênh mang số canh: giá vốn/lợi nhuận kênh, lợi nhuận ròng shop, chi phí khác theo danh mục,
 * lợi nhuận ngày, thu nhập tài chính (= dòng "Thu nhập tài chính" của cầu nối — thành phần lợi nhuận ròng).
 */
function soLieuCanh() {
  return {
    t: { ...pnlCanh(), financialIncome: CANH.lai },
    kenhPhatSinh: [KENH_SHOPEE],
    theoKenh: new Map([["shopee", { ...pnlCanh(), packaging: CANH.chiPhiKhac, netProfit: CANH.netKenh }]]),
    chiPhiKhacTheoKenh: new Map([["shopee", [{ nhan: "Đóng gói", soTien: CANH.chiPhiKhac }]]]),
    chiPhiKhongGanKenh: [],
    chuoiNgay: {
      ngay: ["2026-10-01"],
      theoKenh: new Map([
        ["shopee", [{ ngay: "2026-10-01", doanhThu: 1_000_000, quangCao: 0, tinDungTang: 0, soDon: 2, loiNhuan: CANH.ngay }]],
      ]),
    },
    moiKenh: [KENH_SHOPEE],
  };
}

/** Một đơn tab Đơn hàng của trang một kênh (không mang số canh — lãi đơn do `laiTruocQuangCaoDon` gắn thêm). */
function donMau() {
  return {
    id: "don-1",
    code: "D1",
    maSan: null,
    orderedAt: new Date(2026, 9, 1),
    statusChangedAt: null,
    channelId: "shopee",
    channelName: "Shopee",
    channelColor: "#f60",
    customerName: null,
    itemCount: 1,
    itemsTotal: 300_000,
    platformFeeEst: 30_000,
    returnedFee: 0,
    discount: 0,
    status: "COMPLETED" as const,
  };
}

/** Mọi Promise nằm trong cây (props phần tử, mảng, object, Map) — chưa chờ. */
function timPromise(nut: unknown, daThay: WeakSet<object>, ra: Promise<unknown>[] = []): Promise<unknown>[] {
  if (nut === null || typeof nut !== "object") return ra;
  if (nut instanceof Promise) {
    ra.push(nut);
    return ra;
  }
  if (daThay.has(nut)) return ra;
  daThay.add(nut);
  if (isValidElement(nut)) return timPromise(nut.props, daThay, ra);
  const con = nut instanceof Map ? [...nut.values()] : Array.isArray(nut) ? nut : Object.values(nut);
  for (const c of con) timPromise(c, daThay, ra);
  return ra;
}

/**
 * Cây trang + giá trị của MỌI khối stream (Promise trong props, kể cả lồng trong giá trị khối khác) — đúng tập sẽ
 * được tuần tự hoá xuống client. Quét mảng này thay cho riêng cây là không bỏ sót khối nào đang chờ.
 */
async function moKhoiStream(goc: unknown): Promise<unknown[]> {
  const ra: unknown[] = [goc];
  const daThay = new WeakSet<object>();
  for (let i = 0; i < ra.length; i++) for (const p of timPromise(ra[i], daThay)) ra.push(await p);
  return ra;
}

/** Mọi chỗ trong cây mang một số canh nào đó. */
function choLo(el: unknown): string[] {
  return [
    CANH.cogs,
    CANH.gross,
    CANH.net,
    CANH.netKenh,
    CANH.margin,
    CANH.ngay,
    CANH.lai,
    CANH.ngayChiPhi,
    CANH.spLai,
    CANH.spCogs,
    CANH.chiPhiKhac,
    CANH.laiDon,
  ].flatMap((so) =>
    choChuaSoCanh(el, so).map((d) => `${so} @ ${d}`),
  );
}

const KHOA_CAM = [
  "cogs",
  "grossProfit",
  "netProfit",
  "marginPct",
  "chiPhi",
  "loiNhuan",
  // Trang Kênh: giá vốn, chi phí khác (tổng + chi tiết), phí đơn hoàn, cầu nối, lãi sản phẩm / lãi đơn.
  "giaVon",
  "chiPhiKhac",
  "chiPhiKhacChiTiet",
  "phiDonHoan",
  "cauNoi",
  "lai",
  "laiTruocQuangCao",
];

function dat(role: "OWNER" | "STAFF", ...q: Quyen[]) {
  nguoiHienTai = nguoiDungGia({ role, quyen: new Set(q) });
}

beforeEach(() => {
  vi.clearAllMocks();
  m.calcPnl.mockImplementation(async () => pnlCanh());
  m.computeChannelPnl.mockImplementation(async () => [kenhCanh()]);
  m.computeDailySeries.mockResolvedValue([
    { date: "2026-10-01", revenue: 1_000_000, netProfit: CANH.ngay, chiPhi: CANH.ngayChiPhi, orderCount: 2 },
  ]);
  m.sumThuNhapTaiChinh.mockResolvedValue(CANH.lai);
  m.docSoLieuKenh.mockImplementation(async () => soLieuCanh());
  m.laiSanPhamTheoKenh.mockImplementation(async (_r: unknown, _k: unknown, q: { coQuyenGiaVon: boolean }) => {
    const dong = { productId: "sp-1", ten: "Áo", sku: "A", soLuong: 3, doanhThu: 6_000_000 };
    // Nhánh che: đúng hình dạng hàm thật trả (không phí sàn/giá vốn/lãi).
    return q.coQuyenGiaVon
      ? {
          coQuyenGiaVon: true,
          theoKenh: new Map([["shopee", [{ ...dong, phiSan: 0, giaVon: CANH.spCogs, lai: CANH.spLai, chuaCoGiaVon: false }]]]),
        }
      : { coQuyenGiaVon: false, theoKenh: new Map([["shopee", [dong]]]) };
  });
  m.laiTruocQuangCaoDon.mockImplementation(async (ids: string[]) => new Map(ids.map((id) => [id, CANH.laiDon])));
  m.computeProductReport.mockImplementation(async (_r: unknown, _o: unknown, q: { coQuyenGiaVon: boolean }) => ({
    coQuyenGiaVon: q.coQuyenGiaVon,
    // Nhánh che: đúng hình dạng hàm thật trả (không cogs/grossProfit/marginPct) — vẫn có dòng để phép quét có gì mà soi.
    rows: q.coQuyenGiaVon
      ? [spCanh()]
      : [{ productId: "sp-1", name: "Áo", imageUrl: null, soldQty: 3, revenue: 6_000_000, currentStock: 4, orderCount: 3, skus: [] }],
  }));
  m.demTrangThaiDon.mockResolvedValue({ PENDING: 1, SHIPPING: 2, COMPLETED: 30, RETURNED: 2, CANCELLED: 1 });
  m.docSanPhamCoBienTheTonThap.mockResolvedValue(new Set<string>());
  m.getLowStockPreview.mockResolvedValue({ rows: [], total: 0 });
});

const dungDashboard = () => DashboardPage({ searchParams: Promise.resolve({}) });
const dungKenh = () => KenhPage({ searchParams: Promise.resolve({}) });
const dungKenhChiTiet = () =>
  KenhChiTietPage({ params: Promise.resolve({ id: "shopee" }), searchParams: Promise.resolve({}) });

describe.each([
  // Dashboard: thêm san-pham để các khối sản phẩm / tồn thấp cũng nằm trong cây bị quét.
  { ten: "Dashboard /", quyen: ["tong-quan:xem", "san-pham:xem"] as Quyen[], dung: dungDashboard },
  { ten: "/kenh", quyen: ["kenh:xem"] as Quyen[], dung: dungKenh },
  { ten: "/kenh/[id]", quyen: ["kenh:xem"] as Quyen[], dung: dungKenhChiTiet },
])("$ten — che giá vốn ở tầng page", ({ quyen, dung }) => {
  it("thiếu giá vốn ⇒ KHÔNG số canh nào, không khoá nhạy cảm nào trong props cây trang (kể cả khối stream)", async () => {
    dat("STAFF", ...quyen);
    const el = await moKhoiStream(await dung());
    expect(choLo(el)).toEqual([]);
    const khoa = khoaTrongCay(el);
    for (const k of KHOA_CAM) expect(khoa.has(k), `khoá ${k}`).toBe(false);
  });

  it("chủ shop ⇒ có số canh (phép quét nhìn thấy chúng thật)", async () => {
    dat("OWNER");
    const el = await moKhoiStream(await dung());
    expect(choLo(el).length).toBeGreaterThan(0);
  });
});

describe.each([
  { ten: "/kenh", dung: dungKenh, can: [CANH.cogs, CANH.netKenh, CANH.net, CANH.chiPhiKhac, CANH.ngay] },
  { ten: "/kenh/[id]", dung: dungKenhChiTiet, can: [CANH.cogs, CANH.netKenh, CANH.chiPhiKhac, CANH.ngay, CANH.spLai, CANH.laiDon] },
])("$ten — phép quét thấy TỪNG loại số giá vốn khi có quyền (không xanh giả)", ({ dung, can }) => {
  it("chủ shop ⇒ thấy giá vốn, lợi nhuận kênh/ròng/ngày, chi phí khác, lãi sản phẩm/đơn", async () => {
    dat("OWNER");
    const el = await moKhoiStream(await dung());
    for (const so of can) expect(choChuaSoCanh(el, so).length, `số ${so}`).toBeGreaterThan(0);
  });
});

describe("Dashboard / — phép quét thấy số giá vốn trang chủ mới khi có quyền (không xanh giả)", () => {
  it("chủ shop ⇒ thấy chi phí ngày, lãi sản phẩm, giá vốn khối tiền đi đâu", async () => {
    dat("OWNER");
    const el = await dungDashboard();
    for (const so of [CANH.ngayChiPhi, CANH.spLai, CANH.cogs, CANH.net]) {
      expect(choChuaSoCanh(el, so).length, `số ${so}`).toBeGreaterThan(0);
    }
  });
});

describe("/kenh — thu nhập tài chính (thành phần lợi nhuận ròng) chỉ ở cầu nối, chỉ khi có giá vốn", () => {
  it("thiếu giá vốn ⇒ không có cầu nối, số thu nhập tài chính không xuống client", async () => {
    dat("STAFF", "kenh:xem");
    const el = await moKhoiStream(await dungKenh());
    expect(choChuaSoCanh(el, CANH.lai)).toEqual([]);
    expect(khoaTrongCay(el).has("thuNhapTaiChinh")).toBe(false);
  });

  it("có giá vốn ⇒ cầu nối nêu đúng số thu nhập tài chính", async () => {
    dat("STAFF", "kenh:xem", "gia-von-loi-nhuan:xem");
    const el = await moKhoiStream(await dungKenh());
    expect(choChuaSoCanh(el, CANH.lai).some((d) => d.endsWith(".thuNhapTaiChinh"))).toBe(true);
  });
});
