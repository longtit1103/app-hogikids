// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { KhoiDuKienThang } from "@/components/tai-chinh/tien-quy/khoi-du-kien-thang";
import type { CashFlow } from "@/lib/reports/cash-flow";

afterEach(cleanup);

function flow(over: Partial<CashFlow> = {}): CashFlow {
  return {
    expectedIn: 80_000_000,
    pendingIn: 12_000_000,
    pendingCount: 4,
    cashOut: 30_000_000,
    otherIn: 0,
    otherOut: 0,
    otherByKind: [],
    thuNhapTaiChinh: 0,
    balance: 50_000_000,
    outBreakdown: [{ categoryId: "purchase", name: "Nhập hàng", amount: 20_000_000 }] as CashFlow["outBreakdown"],
    actualIn: { tiktok: null, shopee: null },
    ...over,
  };
}

describe("KhoiDuKienThang", () => {
  it("nói thẳng đây là ước tính theo đơn, không phải tiền thật", () => {
    render(<KhoiDuKienThang flow={flow()} coNhapHang laThangHienTai={false} />);
    expect(screen.getByText("ƯỚC TÍNH THEO ĐƠN — không phải tiền thật")).toBeTruthy();
    expect(screen.getByText("Chênh lệch dự kiến")).toBeTruthy();
  });

  it("kỳ đang chạy còn đơn chưa giao thì nhắc xem Đang chờ", () => {
    render(<KhoiDuKienThang flow={flow()} coNhapHang laThangHienTai />);
    expect(screen.getByText(/còn 4 đơn chưa giao \(xem Đang chờ\)/)).toBeTruthy();
    expect(screen.getByText(/12\.000\.000 ₫ · 4 đơn — chưa tính vào số dư/)).toBeTruthy();
  });

  it("tháng đã qua thì không nhắc đơn chưa giao", () => {
    render(<KhoiDuKienThang flow={flow()} coNhapHang laThangHienTai={false} />);
    expect(screen.queryByText(/còn 4 đơn chưa giao/)).toBeNull();
  });

  it("kỳ có phát sinh mà chưa ghi Nhập hàng thì cảnh báo số dư lạc quan", () => {
    render(<KhoiDuKienThang flow={flow()} coNhapHang={false} laThangHienTai={false} />);
    expect(screen.getByTestId("du-kien-thieu-nhap-hang").textContent).toContain("đang lạc quan hơn thực tế");
  });

  it("kỳ trống hoàn toàn thì không cảnh báo thiếu Nhập hàng", () => {
    render(
      <KhoiDuKienThang
        flow={flow({ expectedIn: 0, cashOut: 0, balance: 0, outBreakdown: [], pendingCount: 0, pendingIn: 0 })}
        coNhapHang={false}
        laThangHienTai={false}
      />,
    );
    expect(screen.queryByTestId("du-kien-thieu-nhap-hang")).toBeNull();
  });

  it("phần vào/ra khác và lãi tiết kiệm được kể ra", () => {
    render(
      <KhoiDuKienThang
        flow={flow({ otherIn: 5_000_000, otherOut: 2_000_000, thuNhapTaiChinh: 1_000_000 })}
        coNhapHang
        laThangHienTai={false}
      />,
    );
    expect(screen.getByText(/vào khác \+5\.000\.000 ₫ · lãi tiết kiệm \+1\.000\.000 ₫ · ra khác −2\.000\.000 ₫/)).toBeTruthy();
  });

  it("tiền ra theo danh mục và chú thích Lãi/Lỗ không dùng từ viết tắt cấm", () => {
    const { container } = render(<KhoiDuKienThang flow={flow()} coNhapHang laThangHienTai={false} />);
    expect(screen.getByText("Tiền ra theo danh mục")).toBeTruthy();
    expect(container.textContent).not.toMatch(/\b(LN|COGS|GMV)\b|biên/);
  });
});
