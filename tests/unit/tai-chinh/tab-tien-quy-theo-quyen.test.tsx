// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/components/finance/shopee-import-button", () => ({
  ShopeeImportButton: () => <button type="button">Import file ví Shopee</button>,
}));
vi.mock("@/components/finance/o-vi-tiktok-con-lai", () => ({ OViTiktokConLai: () => null }));
vi.mock("@/components/finance/doi-soat-section", () => ({
  DoiSoatSection: ({ tenKenh }: { tenKenh: string }) => <div data-testid={`doi-soat-${tenKenh}`} />,
}));
// Khối nặng đã có test riêng; ở đây chỉ kiểm tab GHÉP đúng khối theo quyền và truyền đúng tham số.
vi.mock("@/components/tai-chinh/tien-quy/khoi-quy", () => ({
  KhoiQuy: (p: { laThangHienTai: boolean; tienGuiBatBuoc: number | null; viTiktok: unknown; adsTiktokQuaThe: boolean }) => (
    <div
      data-testid="khoi-quy"
      data-hien-tai={String(p.laThangHienTai)}
      data-tien-gui={String(p.tienGuiBatBuoc)}
      data-vi={String(p.viTiktok !== null)}
      data-ads-qua-the={String(p.adsTiktokQuaThe)}
    />
  ),
}));
vi.mock("@/components/tai-chinh/tien-quy/so-quy-gop", () => ({
  SoQuyGop: (p: { dong: unknown[] | null; thongBao: string | null; kyXuat: string | null }) => (
    <div data-testid="so-quy-gop" data-co-so-du={String(p.dong !== null)} data-ky-xuat={String(p.kyXuat)}>
      {p.thongBao}
    </div>
  ),
}));
vi.mock("@/components/tai-chinh/tien-quy/khoi-lich-tien-cho", () => ({
  KhoiLichTienCho: () => <div data-testid="lich-tien" />,
  KhungChoLichTien: () => <div data-testid="lich-tien-khung-cho" />,
}));

import { TabTienQuy } from "@/components/tai-chinh/tien-quy/tab-tien-quy";
import type { CashFlow } from "@/lib/reports/cash-flow";
import type { DuLieuTienQuy } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";
import type { QuyenTaiChinh } from "@/lib/tai-chinh/quyen-tai-chinh";

afterEach(cleanup);

const HOM_NAY = new Date("2026-12-15T09:00:00+07:00");

const QUYEN_DU: QuyenTaiChinh = {
  xemLaiLo: true,
  xemGiaVon: true,
  xemDongTien: true,
  suaDongTien: true,
  xemSoQuy: true,
  suaSoQuy: true,
  xemChiPhi: true,
  suaChiPhi: true,
  suaCaiDat: true,
  xuatDuLieu: true,
  laChuShop: true,
};

const FLOW: CashFlow = {
  expectedIn: 80_000_000,
  pendingIn: 0,
  pendingCount: 0,
  cashOut: 30_000_000,
  otherIn: 0,
  otherOut: 0,
  otherByKind: [],
  thuNhapTaiChinh: 0,
  napAdsTuViShopee: 0,
  balance: 50_000_000,
  outBreakdown: [],
  actualIn: {
    tiktok: { net: 10_000_000, adsDeducted: 1_000_000, bankPaid: 9_000_000 } as NonNullable<CashFlow["actualIn"]["tiktok"]>,
    shopee: null,
  },
};

const QUY = {
  soQuy: { canhBao: { shopeeViToiNgay: null } },
  so: {
    trangThai: "CO_SO",
    d0: new Date("2026-01-01T00:00:00+07:00"),
    tu: new Date("2026-12-01T00:00:00+07:00"),
    den: new Date("2026-12-31T00:00:00+07:00"),
    dauKy: 1,
    cuoiKy: 1,
    tongThu: 0,
    tongChi: 0,
    dong: [],
    lechDoiChieu: null,
  },
  soKhoanVayCoKyCho: 0,
  tongDangGui: { tong: 30_000_000 },
  duNoThauChi: 0,
  lich: Promise.resolve({ trangThai: "CHUA_MO_SO" as const }),
} as unknown as NonNullable<DuLieuTienQuy["quy"]>; // chỉ các trường tab ghép đọc

function du(over: Partial<DuLieuTienQuy> = {}): DuLieuTienQuy {
  return {
    laThangHienTai: true,
    quy: QUY,
    ghiTay: [],
    chot: null,
    dongTien: { cashFlow: FLOW, coNhapHang: true, tiktok: null, shopee: null, viTiktok: null } as unknown as DuLieuTienQuy["dongTien"],
    quyen: QUYEN_DU,
    ...over,
  };
}

function muc(): string[] {
  return within(screen.getByRole("navigation", { name: "Mục trong tab" }))
    .getAllByRole("link")
    .map((a) => a.textContent ?? "");
}

describe("TabTienQuy theo quyền", () => {
  it("đủ quyền, tháng hiện tại: đủ năm mục và thanh mục con", () => {
    render(<TabTienQuy du={du()} homNay={HOM_NAY} formSua={null} adsTiktokQuaThe={false} />);
    expect(muc()).toEqual(["Quỹ", "Lịch tiền", "Sổ quỹ", "Dự kiến tháng", "Tiền sàn"]);
    expect(screen.getByTestId("lich-tien")).toBeTruthy();
    expect(screen.getByTestId("khoi-quy").getAttribute("data-tien-gui")).toBe("null");
  });

  it("tháng cũ: Lịch tiền VẪN hiện (nói về hôm nay trở đi), Quỹ chuyển sang cuối tháng", () => {
    render(<TabTienQuy du={du({ laThangHienTai: false })} homNay={HOM_NAY} formSua={null} adsTiktokQuaThe={false} />);
    expect(muc()).toContain("Lịch tiền");
    expect(screen.getByTestId("lich-tien")).toBeTruthy();
    expect(screen.getByTestId("khoi-quy").getAttribute("data-hien-tai")).toBe("false");
  });

  it("chỉ có quyền Dòng tiền: không Quỹ/Lịch, Sổ quỹ chỉ còn danh sách ghi tay, không nút Excel", () => {
    render(
      <TabTienQuy
        du={du({ quy: null, ghiTay: [], quyen: { ...QUYEN_DU, xemSoQuy: false, suaSoQuy: false } })}
        homNay={HOM_NAY}
        formSua={null} adsTiktokQuaThe={false}
      />,
    );
    expect(muc()).toEqual(["Sổ quỹ", "Dự kiến tháng", "Tiền sàn"]);
    const gop = screen.getByTestId("so-quy-gop");
    expect(gop.getAttribute("data-co-so-du")).toBe("false");
    expect(gop.getAttribute("data-ky-xuat")).toBe("null");
  });

  it("chỉ có quyền Sổ quỹ: không Dự kiến, không Tiền sàn, không chip ví TikTok", () => {
    render(<TabTienQuy du={du({ dongTien: null, quyen: { ...QUYEN_DU, xemDongTien: false } })} homNay={HOM_NAY} formSua={null} adsTiktokQuaThe={false} />);
    expect(muc()).toEqual(["Quỹ", "Lịch tiền", "Sổ quỹ"]);
    expect(screen.getByTestId("khoi-quy").getAttribute("data-vi")).toBe("false");
    expect(screen.getByTestId("so-quy-gop").getAttribute("data-ky-xuat")).toBe("2026-12");
  });

  it("cờ 'ads TikTok trả qua thẻ' trang tính đi thẳng tới khối Quỹ (không tự mặc định)", () => {
    for (const co of [false, true]) {
      render(<TabTienQuy du={du()} homNay={HOM_NAY} formSua={null} adsTiktokQuaThe={co} />);
      expect(screen.getByTestId("khoi-quy").getAttribute("data-ads-qua-the")).toBe(String(co));
      cleanup();
    }
  });

  it("sổ chưa mở: bảng nhận thông báo thay cho dòng", () => {
    render(
      <TabTienQuy
        du={du({ quy: { ...QUY, so: { trangThai: "CHUA_MO_SO" } } })}
        homNay={HOM_NAY}
        formSua={null} adsTiktokQuaThe={false}
      />,
    );
    expect(screen.getByTestId("so-quy-gop").textContent).toContain("Chưa mở sổ quỹ");
  });

  it("tiền gửi bắt buộc = tổng đang gửi trong đối chiếu trừ phần sổ tiết kiệm", () => {
    const chot = { doiChieu: { cauTruc: { duNoThauChi: 0, tienDangGui: 50_000_000 } }, nguCanhChot: {} } as unknown as DuLieuTienQuy["chot"];
    render(<TabTienQuy du={du({ chot })} homNay={HOM_NAY} formSua={null} adsTiktokQuaThe={false} />);
    expect(screen.getByTestId("khoi-quy").getAttribute("data-tien-gui")).toBe("20000000");
  });

  it("có dong-tien:sua thì Tiền sàn có nút import ví Shopee; không có thì không", () => {
    render(<TabTienQuy du={du()} homNay={HOM_NAY} formSua={null} adsTiktokQuaThe={false} />);
    expect(screen.getByRole("button", { name: "Import file ví Shopee" })).toBeTruthy();
    cleanup();
    render(<TabTienQuy du={du({ quyen: { ...QUYEN_DU, suaDongTien: false } })} homNay={HOM_NAY} formSua={null} adsTiktokQuaThe={false} />);
    expect(screen.queryByRole("button", { name: "Import file ví Shopee" })).toBeNull();
  });

  it("khối Shopee: nạp quảng cáo từ ví thành dòng riêng, net về ví giữ nguyên; không nạp thì không có dòng", () => {
    const voi = (napAdsTuViShopee: number) =>
      du({
        dongTien: {
          cashFlow: {
            ...FLOW,
            napAdsTuViShopee,
            actualIn: {
              tiktok: null,
              shopee: { net: 7_000_000, withdrawn: 4_000_000, unclassifiedCount: 0, unclassifiedAmount: 0, channel: "shopee" },
            },
          },
          coNhapHang: true,
          tiktok: null,
          shopee: null,
          viTiktok: null,
        } as unknown as DuLieuTienQuy["dongTien"],
      });
    render(<TabTienQuy du={voi(1_234_000)} homNay={HOM_NAY} formSua={null} adsTiktokQuaThe={false} />);
    expect(screen.getByTestId("shopee-nap-quang-cao-tu-vi").textContent).toContain("−1.234.000 ₫");
    expect(screen.getByText("7.000.000 ₫")).toBeTruthy();
    cleanup();
    render(<TabTienQuy du={voi(0)} homNay={HOM_NAY} formSua={null} adsTiktokQuaThe={false} />);
    expect(screen.queryByTestId("shopee-nap-quang-cao-tu-vi")).toBeNull();
  });

  it("không chữ cấm trên các khối tab tự vẽ", () => {
    const { container } = render(<TabTienQuy du={du()} homNay={HOM_NAY} formSua={null} adsTiktokQuaThe={false} />);
    expect(container.textContent).not.toMatch(/\b(LN|COGS|GMV)\b|biên/);
  });
});
