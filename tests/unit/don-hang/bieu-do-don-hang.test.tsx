// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { BieuDoDonHang, OChiTietCot } from "@/components/don-hang/bieu-do-don-hang";
import type { BieuDoDonHang as DuBieuDo } from "@/lib/orders/cot-bieu-do-don-hang";

beforeAll(() => {
  // jsdom không có ResizeObserver; `ResponsiveContainer` của Recharts chỉ cần nó tồn tại.
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(cleanup);

const DU: DuBieuDo = {
  donVi: "ngay",
  cot: [
    { tu: "2026-12-01", den: "2026-12-01", hopLe: 200, hoan: 5, huy: 4 },
    { tu: "2026-12-02", den: "2026-12-02", hopLe: 89, hoan: 4, huy: 8 },
  ],
};

describe("BieuDoDonHang", () => {
  it("chú thích ba nhóm kèm số và %; bảng cho trình đọc màn hình đủ từng cột", () => {
    render(<BieuDoDonHang du={DU} />);
    expect(screen.getByRole("heading", { name: "Đơn theo ngày" }).className).toContain("font-sans");
    const chu = within(screen.getByTestId("chu-thich-bieu-do-don")).getAllByRole("listitem").map((x) => x.textContent);
    expect(chu).toEqual(["Hợp lệ 289 (93,2%)", "Hoàn 9 (2,9%)", "Hủy 12 (3,9%)"]);
    const hang = within(screen.getByRole("table")).getAllByRole("row").map((r) => [...r.children].map((o) => o.textContent));
    expect(hang).toEqual([
      ["Ngày", "Hợp lệ", "Hoàn", "Hủy", "Tổng"],
      ["01/12/2026", "200", "5", "4", "209"],
      ["02/12/2026", "89", "4", "8", "101"],
    ]);
  });

  it("nút chọn loại đơn đổi trạng thái bấm, chú thích giữ nguyên ba số", () => {
    render(<BieuDoDonHang du={DU} />);
    const nut = (ten: string) => screen.getByRole("button", { name: ten });
    expect(nut("Tất cả").getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(nut("Hoàn"));
    expect(nut("Hoàn").getAttribute("aria-pressed")).toBe("true");
    expect(nut("Tất cả").getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByTestId("chu-thich-bieu-do-don").textContent).toContain("Hợp lệ 289 (93,2%)");
  });

  it("tiêu đề đổi theo đơn vị gộp", () => {
    render(<BieuDoDonHang du={{ ...DU, donVi: "tuan" }} />);
    expect(screen.getByRole("heading", { name: "Đơn theo tuần" })).toBeTruthy();
    cleanup();
    render(<BieuDoDonHang du={{ ...DU, donVi: "thang" }} />);
    expect(screen.getByRole("heading", { name: "Đơn theo tháng" })).toBeTruthy();
  });

  it("không đơn nào ⇒ một dòng, không khung vẽ; đọc lỗi ⇒ nói ra, không im lặng", () => {
    render(<BieuDoDonHang du={{ donVi: "ngay", cot: [{ tu: "2026-12-01", den: "2026-12-01", hopLe: 0, hoan: 0, huy: 0 }] }} />);
    expect(screen.getByTestId("bieu-do-don-hang").textContent).toBe("Chưa có đơn nào trong kỳ này");
    expect(screen.queryByTestId("vung-ve-bieu-do-don")).toBeNull();
    cleanup();
    render(<BieuDoDonHang du={null} />);
    expect(screen.getByTestId("bieu-do-don-hang").textContent).toContain("Không đọc được biểu đồ đơn");
  });

  it("ô chi tiết: đủ ba số, % và tổng của cột; cột 0 đơn không chia 0", () => {
    render(<OChiTietCot active donVi="ngay" payload={[{ payload: DU.cot[1] }]} />);
    const chu = screen.getByTestId("o-chi-tiet-bieu-do-don").textContent;
    expect(chu).toBe("02/12/2026Hợp lệ89 (88,1%)Hoàn4 (4%)Hủy8 (7,9%)Tổng101 đơn");
    cleanup();
    render(<OChiTietCot active donVi="ngay" payload={[{ payload: { tu: "2026-12-03", den: "2026-12-03", hopLe: 0, hoan: 0, huy: 0 } }]} />);
    expect(screen.getByTestId("o-chi-tiet-bieu-do-don").textContent).toBe("03/12/2026Hợp lệ0Hoàn0Hủy0Tổng0 đơn");
  });
});
