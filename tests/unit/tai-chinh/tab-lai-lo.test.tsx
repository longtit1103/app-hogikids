// @vitest-environment jsdom
/** Tab Lãi/Lỗ ráp đủ: bốn thẻ đúng số bản mẫu, nhãn kỳ ghi đúng khoảng, không chữ cấm, giữ lời nhắc cũ. */
import { act, cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/components/shell/date-range-provider", () => ({
  useDateRange: () => ({ selectPreset: vi.fn(), applyCustomRange: vi.fn(), preset: "this_month", range: { from: new Date(), to: new Date() } }),
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(""),
  usePathname: () => "/tai-chinh",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
}));
vi.mock("@/components/shell/sync-now-button", () => ({
  SyncNowButton: ({ choPhepDongBo }: { choPhepDongBo?: boolean }) => (
    <button type="button" data-testid="dong-bo-ngay" data-cho-phep={String(choPhepDongBo)}>
      Đồng bộ ngay
    </button>
  ),
}));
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

import { TabLaiLo } from "@/components/tai-chinh/lai-lo/tab-lai-lo";
import { B_T12, duLieuLaiLoMau, HOM_NAY, KY_T11 } from "./du-lieu-mau-lai-lo";
import { kyLaiLo } from "@/lib/tai-chinh/tham-so-tai-chinh";

beforeEach(() => {
  window.matchMedia = undefined as unknown as typeof window.matchMedia;
});
afterEach(() => cleanup());

/** Dựng rồi chờ các `<Suspense>` đọc Promise (React cần một lượt act bất đồng bộ để nối lại phần stream). */
async function dungCho(el: React.ReactElement) {
  let kq!: ReturnType<typeof render>;
  await act(async () => {
    kq = render(el);
  });
  return kq;
}

const theSo = () => within(screen.getByRole("region", { name: "Bốn số chính của kỳ" }));

describe("TabLaiLo — dữ liệu bản mẫu", () => {
  it("bốn thẻ số đúng từng đồng + huy hiệu + dòng phụ", () => {
    render(<TabLaiLo du={duLieuLaiLoMau()} homNay={HOM_NAY} />);
    const the = theSo();
    for (const so of ["166.250.000 ₫", "73.920.000 ₫", "54.730.000 ₫", "19.190.000 ₫"]) expect(the.getByText(so)).toBeTruthy();
    expect(the.getByText("so 1–15/11")).toBeTruthy();
    expect(the.getByText("bằng 44,5% doanh thu")).toBeTruthy();
    expect(the.getByText("quảng cáo 18,9% doanh thu")).toBeTruthy();
    expect(the.getByText("bằng 11,5% doanh thu · tạm tính")).toBeTruthy();
    expect(the.getAllByText("▲ 4%").length).toBe(1);
    expect(the.getByText("▲ 6%")).toBeTruthy();
    expect(the.getByText("▲ 5%").getAttribute("data-tone")).toBe("xau"); // chi phí vận hành tăng ⇒ đỏ
    expect(the.getByText("▲ 9%").getAttribute("data-tone")).toBe("tot");
  });

  it("nhãn kỳ ghi đúng khoảng; nhãn cột so sánh dựng từ kỳ", () => {
    const { container } = render(<TabLaiLo du={duLieuLaiLoMau()} homNay={HOM_NAY} />);
    expect(container.textContent).toContain("gồm khoản đã ghi trước");
    expect(container.textContent).toContain("so cùng kỳ 1–15/11");
    expect(container.textContent).toContain("Cùng kỳ T11");
    expect(container.textContent).toContain("Doanh số đặt hàng 175.300.000 ₫");
  });

  it("tháng đã qua: 'so tháng 10', cột 'Tháng 10', không tạm tính", () => {
    const { container } = render(<TabLaiLo du={duLieuLaiLoMau({ ky: KY_T11 })} homNay={HOM_NAY} />);
    expect(theSo().getByText("so tháng 10")).toBeTruthy();
    expect(container.textContent).toContain("đủ tháng");
    expect(container.textContent).not.toContain("gồm khoản đã ghi trước");
    // Không nhãn "tạm tính" cạnh dòng lợi nhuận ròng, không "· tạm tính" ở thẻ.
    expect(screen.queryByRole("button", { name: "Giải thích: tạm tính" })).toBeNull();
    expect(theSo().getByText("bằng 11,5% doanh thu")).toBeTruthy();
  });

  it("toàn bộ chữ trên tab không có LN/COGS/GMV/biên", () => {
    const { container } = render(<TabLaiLo du={duLieuLaiLoMau()} homNay={HOM_NAY} />);
    expect(container.textContent).not.toMatch(/\bLN\b|COGS|GMV|biên/);
  });

  it("biểu đồ 12 tháng stream sau: nút ẩn từng tháng hiện khi chuỗi về", async () => {
    await dungCho(<TabLaiLo du={duLieuLaiLoMau()} homNay={HOM_NAY} />);
    expect(screen.getByRole("button", { name: "Tháng 10/2026" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Xem theo kênh" }).getAttribute("href")).toBe("/kenh");
    // tháng đang xem = 12/2026 ⇒ nút tháng đó là aria-current
    expect(screen.getByRole("button", { name: "Tháng 12/2026 (tạm tính)" }).getAttribute("aria-current")).toBe("true");
  });
});

describe("TabLaiLo — lời nhắc/cảnh báo giữ từ tab cũ", () => {
  it("canhBaoTinDung ⇒ data-testid pnl-canh-bao-tin-dung-tiktok với câu cảnh báo", () => {
    render(<TabLaiLo du={duLieuLaiLoMau({ canhBaoTinDung: { tuNgay: "2026-12-10" } })} homNay={HOM_NAY} />);
    expect(screen.getByTestId("pnl-canh-bao-tin-dung-tiktok").textContent).toContain("chưa về từ 10/12");
  });

  it("không canhBaoTinDung ⇒ không có dải cảnh báo", () => {
    render(<TabLaiLo du={duLieuLaiLoMau()} homNay={HOM_NAY} />);
    expect(screen.queryByTestId("pnl-canh-bao-tin-dung-tiktok")).toBeNull();
  });

  it("tháng rỗng + dongBo ⇒ nút Đồng bộ ngay, thẻ rỗng, không nút Xuất", () => {
    const rong = duLieuLaiLoMau({
      items: [],
      itemsSoSanh: [],
      b: { ...B_T12, orderCount: 0, returnBomOrderCount: 0, financialIncome: 0, ads: 0, adsTinDungTang: 0, shipping: 0, packaging: 0, returnBom: 0, fixed: 0, interest: 0, other: 0 },
      dongBo: true,
    });
    render(<TabLaiLo du={rong} homNay={HOM_NAY} />);
    expect(screen.getByTestId("dong-bo-ngay").getAttribute("data-cho-phep")).toBe("true");
    expect(screen.getByText("Chưa có dữ liệu tháng 12/2026")).toBeTruthy();
    expect(screen.queryByText(/Xuất/)).toBeNull();
    expect(screen.queryByRole("region", { name: "Bốn số chính của kỳ" })).toBeNull();
  });

  it("tháng rỗng mà không có quyền cài đặt ⇒ nút nhận choPhepDongBo=false (tự ẩn)", () => {
    render(<TabLaiLo du={duLieuLaiLoMau({ items: [], itemsSoSanh: [], dongBo: false })} homNay={HOM_NAY} />);
    expect(screen.getByTestId("dong-bo-ngay").getAttribute("data-cho-phep")).toBe("false");
  });

  it("hrefXuat = null ⇒ không nút Xuất Excel, vẫn có nút in/PDF", () => {
    render(<TabLaiLo du={duLieuLaiLoMau({ hrefXuat: null })} homNay={HOM_NAY} />);
    expect(screen.queryByText("Xuất Excel")).toBeNull();
    expect(screen.getByText("Xuất PDF")).toBeTruthy();
  });

  it("có hrefXuat ⇒ nút Xuất Excel là link tới route xuất cũ", () => {
    render(<TabLaiLo du={duLieuLaiLoMau()} homNay={HOM_NAY} />);
    const nut = screen.getByText("Xuất Excel").closest("a");
    expect(nut?.getAttribute("href")).toBe("/api/export/bao-cao?tab=pnl&ky=2026-12");
  });

  it("có đầu trang in (chỉ hiện khi in) ghi đúng tháng + khoảng so sánh", () => {
    const { container } = render(<TabLaiLo du={duLieuLaiLoMau()} homNay={HOM_NAY} />);
    const dau = container.querySelector(".print\\:block");
    expect(dau?.className).toContain("hidden");
    expect(dau?.textContent).toContain("HogiKids");
    expect(dau?.textContent).toContain("so cùng kỳ 1–15/11");
  });

  it("khối 'Cách đọc bảng' nằm cuối, gập sẵn", () => {
    const { container } = render(<TabLaiLo du={duLieuLaiLoMau()} homNay={HOM_NAY} />);
    const chiTiet = container.querySelector("details");
    expect(chiTiet?.hasAttribute("open")).toBe(false);
    expect(chiTiet?.textContent).toContain("Cách đọc bảng");
  });
});

describe("TabLaiLo — kỳ ngoài tháng hiện tại", () => {
  it("kyLaiLo của tháng tương lai không làm vỡ tab (nhãn 'chưa tới')", () => {
    const ky = kyLaiLo({ from: new Date(2027, 0, 1), to: new Date(2027, 0, 31, 23, 59, 59, 999) }, HOM_NAY);
    const { container } = render(<TabLaiLo du={duLieuLaiLoMau({ ky })} homNay={HOM_NAY} />);
    expect(container.textContent).toContain("chưa tới");
  });
});
