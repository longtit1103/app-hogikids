/**
 * Trang `/tai-chinh` ráp với loader THẬT trên DB test: phiên giả theo quyền → trang → nội dung tab đang mở. Soi điều
 * chỉ thấy được khi ráp đủ: người thiếu Lãi/Lỗ đi qua MỌI tab mình xem mà `calcPnl` không chạy lần nào (kể cả
 * Promise Việc cần làm / dữ liệu "+ Ghi" chạy nền), link cũ mở đúng tab + kỳ, và dự báo quỹ lỗi chỉ thành hộp lỗi
 * của khối Lịch tiền — trang vẫn trả bình thường.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { prisma } from "@/lib/prisma";
import type { NguoiDung } from "@/lib/quyen/nguoi-dung-phien";
import type { Quyen } from "@/lib/quyen/danh-muc-quyen";
import { calcPnl } from "@/lib/reports/pnl";
import { docDuBaoQuy } from "@/lib/so-quy/du-bao-quy-queries";

import { nguoiDungGia } from "../helpers/nguoi-dung-gia";
import { seedReference, truncateBusinessTables } from "../helpers/test-db";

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
vi.mock("@/lib/date-range-cookie-server", () => ({ docLuaChonDaLuu: async () => null }));
// Bọc hàm THẬT để đếm lượt / ép lỗi — mọi module import cùng đường dẫn nhận bản bọc.
vi.mock("@/lib/reports/pnl", async (goc) => {
  const m = await goc<typeof import("@/lib/reports/pnl")>();
  return { ...m, calcPnl: vi.fn(m.calcPnl) };
});
vi.mock("@/lib/so-quy/du-bao-quy-queries", async (goc) => {
  const m = await goc<typeof import("@/lib/so-quy/du-bao-quy-queries")>();
  return { ...m, docDuBaoQuy: vi.fn(m.docDuBaoQuy) };
});

import TaiChinhPage from "@/app/(app)/tai-chinh/page";
import { NoiDungTabTaiChinh, type NoiDungTabTaiChinhProps } from "@/components/tai-chinh/noi-dung-tab-tai-chinh";
import { KhoiLichTien } from "@/components/tai-chinh/tien-quy/khoi-lich-tien";
import type { DuLieuTienQuy, DuLieuTongQuan, LichTien60Ngay } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";

type Node = { type: unknown; props: Record<string, unknown> };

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

const vn = (iso: string) => new Date(`${iso}+07:00`);
const NOW = vn("2026-12-15T09:00:00");

const vai = (...quyen: Quyen[]) => {
  nguoiHienTai = nguoiDungGia({ role: "STAFF", quyen: new Set<Quyen>(quyen) });
};

/** Trang + nội dung tab; chờ luôn các Promise chạy nền để lượt gọi muộn cũng được đếm. */
async function dungTrang(sp: Record<string, string> = {}) {
  const trang = (await TaiChinhPage({ searchParams: Promise.resolve(sp) })) as Node;
  const props = tim(trang, "NoiDungTabTaiChinh")!.props as unknown as NoiDungTabTaiChinhProps;
  const cayTab = (await NoiDungTabTaiChinh(props)) as Node;
  await Promise.all([props.viec, props.duGhiNhanh]);
  const tabs = (tim(trang, "KhungTrangTaiChinh")!.props.tabs as { tab: string }[]).map((t) => t.tab);
  return { props, cayTab, tabs };
}

beforeAll(async () => {
  await seedReference();
}, 60_000);

beforeEach(async () => {
  await truncateBusinessTables();
  vi.mocked(calcPnl).mockClear();
  vi.mocked(docDuBaoQuy).mockClear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  await prisma.cashMovement.create({
    data: { date: vn("2026-11-01T08:00:00"), kind: "CAPITAL_IN", amount: 80_000_000, description: "Mở sổ" },
  });
});

afterEach(() => {
  vi.useRealTimers();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("/tai-chinh ráp với loader thật", () => {
  it("chỉ chi-phi:xem ⇒ chỉ tab Sổ chi phí; ?tab=loi-lo ⇒ /khong-co-quyen", async () => {
    vai("chi-phi:xem");
    const { tabs, props } = await dungTrang();
    expect(tabs).toEqual(["chi-phi"]);
    expect(props.tab).toBe("chi-phi");
    await expect(dungTrang({ tab: "loi-lo" })).rejects.toThrow(
      `REDIRECT:/khong-co-quyen?tu=${encodeURIComponent("/tai-chinh?tab=loi-lo")}`,
    );
    expect(calcPnl).not.toHaveBeenCalled();
  });

  it("link cũ ?tab=so-chi-phi&danh_muc=ads ⇒ Sổ chi phí lọc ads", async () => {
    vai("chi-phi:xem");
    const { props, cayTab } = await dungTrang({ tab: "so-chi-phi", danh_muc: "ads" });
    expect(props.tab).toBe("chi-phi");
    expect(tim(cayTab, "ExpenseLedgerTab")?.props.sp).toMatchObject({ danh_muc: "ads" });
  });

  it("link cũ ?tab=dong-tien&tu=2026-11-01&den=2026-11-30 ⇒ tab Tiền & quỹ tháng 11", async () => {
    vai("tai-chinh-dong-tien:xem", "tai-chinh-so-quy:xem");
    const { props, cayTab } = await dungTrang({ tab: "dong-tien", tu: "2026-11-01", den: "2026-11-30" });
    expect(props.tab).toBe("tien");
    const du = tim(cayTab, "TabTienQuy")!.props.du as DuLieuTienQuy;
    expect(du.laThangHienTai).toBe(false);
    expect(du.quy?.soQuy.dauKy).toBe(0);
  });

  it("thiếu Lãi/Lỗ ⇒ đi qua mọi tab được xem, calcPnl không chạy lần nào", async () => {
    vai("tai-chinh-dong-tien:xem", "tai-chinh-dong-tien:sua", "tai-chinh-so-quy:xem", "tai-chinh-so-quy:sua", "chi-phi:xem", "chi-phi:sua");
    const { tabs } = await dungTrang();
    expect(tabs).not.toContain("loi-lo");
    for (const tab of tabs) await dungTrang({ tab });
    expect(calcPnl).not.toHaveBeenCalled();
  });

  it("docDuBaoQuy ném ⇒ trang trả bình thường, khối Lịch tiền thành hộp lỗi so-quy-du-bao-loi", async () => {
    nguoiHienTai = nguoiDungGia({ role: "OWNER" });
    vi.mocked(docDuBaoQuy).mockRejectedValue(new Error("DB chập"));
    const loi = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const { cayTab } = await dungTrang({ tab: "tien" });
      const du = tim(cayTab, "TabTienQuy")!.props.du as DuLieuTienQuy;
      const lich = (await du.quy!.lich) as LichTien60Ngay;
      expect(lich.trangThai).toBe("LOI");
      const html = renderToStaticMarkup(createElement(KhoiLichTien, { lich, homNay: NOW, choPhepSuaNguong: true }));
      expect(html).toContain('data-testid="so-quy-du-bao-loi"');

      // Tab mặc định (Tổng quan) cũng không sập vì lỗi dự báo.
      const tq = await dungTrang();
      const duTq = tim(tq.cayTab, "TabTongQuan")!.props.du as DuLieuTongQuan;
      expect((await duTq.quy!.lich).trangThai).toBe("LOI");
      expect(docDuBaoQuy).toHaveBeenCalled();
    } finally {
      vi.mocked(docDuBaoQuy).mockReset();
      loi.mockRestore();
    }
  });
});
