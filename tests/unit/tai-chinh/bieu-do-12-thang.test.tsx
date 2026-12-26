// @vitest-environment jsdom
/** Biểu đồ 12 tháng: nút ẩn có nhãn từng tháng, chọn kỳ qua bộ chọn kỳ chung, tooltip + nhãn trục. */
import { endOfMonth, startOfMonth } from "date-fns";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const kyChung = vi.hoisted(() => ({ selectPreset: vi.fn(), applyCustomRange: vi.fn() }));
vi.mock("@/components/shell/date-range-provider", () => ({
  useDateRange: () => ({ ...kyChung, preset: "this_month", range: { from: new Date(), to: new Date() } }),
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(""),
  usePathname: () => "/tai-chinh",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
}));
// jsdom không đo được kích thước ⇒ ResponsiveContainer mặc định vẽ 0×0: cho khung một cỡ cố định để cột/trục dựng thật.
vi.mock("recharts", async (importOriginal) => {
  const goc = await importOriginal<typeof import("recharts")>();
  const React = await import("react");
  return {
    ...goc,
    ResponsiveContainer: ({ children }: { children: React.ReactElement<{ width?: number; height?: number }> }) => (
      <div style={{ width: 640, height: 240 }}>{React.cloneElement(children, { width: 640, height: 240 })}</div>
    ),
  };
});

import { BieuDo12Thang, nhanThang, nhanTooltip, nhanTrucThang } from "@/components/tai-chinh/lai-lo/bieu-do-12-thang";
import { chuoi12Mau, HOM_NAY } from "./du-lieu-mau-lai-lo";

beforeEach(() => {
  kyChung.selectPreset.mockClear();
  kyChung.applyCustomRange.mockClear();
});
afterEach(() => cleanup());

describe("BieuDo12Thang", () => {
  it("chuỗi rỗng (loader đọc lỗi) ⇒ nói không đọc được, không biến mất lặng lẽ", () => {
    render(<BieuDo12Thang chuoi={[]} thangChon={new Date(2026, 11, 1)} />);
    expect(screen.getByTestId("bieu-do-12-thang-loi").textContent).toContain("Không đọc được số 12 tháng");
  });

  it("12 nút ẩn có nhãn từng tháng; tháng đang chọn có aria-current; tháng hiện tại ghi tạm tính", () => {
    render(<BieuDo12Thang chuoi={chuoi12Mau()} thangChon={new Date(2026, 10, 1)} />);
    const nut = screen.getAllByRole("button", { name: /^Tháng \d+\/2026/ });
    expect(nut).toHaveLength(12);
    expect(screen.getByRole("button", { name: "Tháng 11/2026" }).getAttribute("aria-current")).toBe("true");
    expect(screen.getByRole("button", { name: "Tháng 10/2026" }).getAttribute("aria-current")).toBeNull();
    expect(screen.getByRole("button", { name: "Tháng 12/2026 (tạm tính)" })).toBeTruthy();
  });

  it("tháng đang xem nằm ngoài 12 tháng ⇒ không cột nào đậm", () => {
    render(<BieuDo12Thang chuoi={chuoi12Mau()} thangChon={new Date(2025, 5, 1)} />);
    expect(document.querySelector("[aria-current]")).toBeNull();
  });

  it("bấm 'Tháng 10/2026' ⇒ applyCustomRange trọn tháng 10", () => {
    render(<BieuDo12Thang chuoi={chuoi12Mau()} thangChon={new Date(2026, 11, 1)} />);
    fireEvent.click(screen.getByRole("button", { name: "Tháng 10/2026" }));
    expect(kyChung.applyCustomRange).toHaveBeenCalledTimes(1);
    const khoang = kyChung.applyCustomRange.mock.calls[0][0] as { from: Date; to: Date };
    const dau = startOfMonth(new Date(2026, 9, 1));
    expect(khoang.from.getTime()).toBe(dau.getTime());
    expect(khoang.to.getTime()).toBe(endOfMonth(dau).getTime());
    expect(kyChung.selectPreset).not.toHaveBeenCalled();
  });

  it("bấm tháng hiện tại ⇒ selectPreset('this_month')", () => {
    render(<BieuDo12Thang chuoi={chuoi12Mau()} thangChon={new Date(2026, 10, 1)} />);
    fireEvent.click(screen.getByRole("button", { name: "Tháng 12/2026 (tạm tính)" }));
    expect(kyChung.selectPreset).toHaveBeenCalledWith("this_month");
    expect(kyChung.applyCustomRange).not.toHaveBeenCalled();
  });

  it("chip đổi chỉ số: mặc định Lợi nhuận ròng, bấm Doanh thu ⇒ aria-pressed đổi theo", () => {
    render(<BieuDo12Thang chuoi={chuoi12Mau()} thangChon={new Date(2026, 11, 1)} />);
    expect(screen.getByRole("button", { name: "Lợi nhuận ròng" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Doanh thu" }));
    expect(screen.getByRole("button", { name: "Doanh thu" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Lợi nhuận ròng" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("có chú thích dưới biểu đồ, link 'Xem theo kênh' tới /kenh và nhãn Mới theo ngày", () => {
    render(<BieuDo12Thang chuoi={chuoi12Mau()} thangChon={new Date(2026, 11, 1)} homNay={HOM_NAY} />);
    expect(screen.getByText("Cột đậm = tháng đang chọn · cột sọc = T12 tạm tính")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Xem theo kênh" }).getAttribute("href")).toBe("/kenh");
    expect(screen.getByText("Mới")).toBeTruthy();
  });

  it("vẽ cột thật: trục có nhãn T1…T12 và 'tạm tính' dưới cột cuối", () => {
    render(<BieuDo12Thang chuoi={chuoi12Mau()} thangChon={new Date(2026, 11, 1)} />);
    const trucNhan = Array.from(document.querySelectorAll("svg text")).map((t) => t.textContent);
    expect(trucNhan).toContain("T1");
    expect(trucNhan).toContain("T12");
    expect(trucNhan).toContain("tạm tính");
  });

  it("không hiện chữ cấm LN/COGS/GMV/biên", () => {
    const { container } = render(<BieuDo12Thang chuoi={chuoi12Mau()} thangChon={new Date(2026, 11, 1)} />);
    expect(container.textContent).not.toMatch(/\bLN\b|COGS|GMV|biên/);
  });
});

describe("nhanTooltip / nhanTrucThang", () => {
  const t10 = chuoi12Mau()[9];

  it("lợi nhuận ròng: 'Tháng 10/2026 · Lợi nhuận ròng 41.300.000 ₫ · bằng 13,9% doanh thu'", () => {
    expect(nhanTooltip(t10, "ln", false)).toBe("Tháng 10/2026 · Lợi nhuận ròng 41.300.000 ₫ · bằng 13,9% doanh thu");
  });

  it("doanh thu không kèm tỉ lệ; chi phí kèm tỉ lệ trên doanh thu; tháng hiện tại ghi tạm tính", () => {
    expect(nhanTooltip(t10, "dt", false)).toBe("Tháng 10/2026 · Doanh thu 296.800.000 ₫");
    expect(nhanTooltip(t10, "cp", false)).toBe("Tháng 10/2026 · Chi phí vận hành 78.900.000 ₫ · bằng 26,6% doanh thu");
    expect(nhanTooltip(chuoi12Mau()[11], "ln", true)).toContain("Tháng 12/2026 (tạm tính)");
  });

  it("doanh thu 0 ⇒ bỏ phần tỉ lệ, không chia cho 0", () => {
    expect(nhanTooltip({ ...t10, doanhThu: 0 }, "ln", false)).toBe("Tháng 10/2026 · Lợi nhuận ròng 41.300.000 ₫");
  });

  it("trục vắt năm: tháng 1/2027 giữa chuỗi ⇒ T1/27; tháng 1 đứng đầu chuỗi vẫn T1", () => {
    expect(nhanTrucThang("2027-01", 7)).toBe("T1/27");
    expect(nhanTrucThang("2026-12", 6)).toBe("T12");
    expect(nhanTrucThang("2026-01", 0)).toBe("T1");
    expect(nhanThang("2027-01", false)).toBe("Tháng 1/2027");
  });
});
