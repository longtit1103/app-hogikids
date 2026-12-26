// @vitest-environment jsdom
/**
 * Trang một kênh (B1–B7) dựng từ dữ liệu mẫu: hộp số, thác, phí sàn, hoàn/huỷ, sản phẩm, chip trạng thái đơn,
 * vai che không lộ giá vốn/lợi nhuận, ca biên kênh không doanh thu, đúng 3 nhãn "Mới".
 */
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams("range=this_month&q=ao&trang=3"),
  usePathname: () => "/kenh/shopee",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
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

import { TrangMotKenh } from "@/components/kenh/mot-kenh/trang-mot-kenh";
import type { DuLieuMotKenhTheoQuyen } from "@/lib/kenh/kieu-du-lieu-kenh";
import {
  CA_BIEN_MOT_KENH,
  duLieuMotKenhCheMau,
  duLieuMotKenhMau,
} from "../../../fixtures/kenh/du-lieu-trang-kenh-mau";

const HOM_NAY = new Date(2026, 11, 16);

async function veTrang(du: DuLieuMotKenhTheoQuyen) {
  let kq!: ReturnType<typeof render>;
  await act(async () => {
    kq = render(<TrangMotKenh du={du} homNay={HOM_NAY} />);
  });
  // Các khối stream (phí sàn từng khoản, sản phẩm, biểu đồ ngày) mở qua use(): React giữ khung chờ tối thiểu ~300ms
  // trước khi lộ nội dung ⇒ chờ dài hơn mặc định.
  await screen.findByText(/Sản phẩm trên kênh này/, {}, { timeout: 4000 });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 50));
  });
  return kq;
}

const demNhanMoi = (c: HTMLElement) =>
  [...c.querySelectorAll("span")].filter((e) => e.textContent?.trim() === "Mới" && e.children.length === 0).length;

afterEach(() => cleanup());

describe("TrangMotKenh - chủ shop", () => {
  it("Shopee: có thác, phí sàn từng khoản cộng lại đúng tổng, hoàn/huỷ, đúng 3 nhãn Mới", async () => {
    const du = duLieuMotKenhMau("shopee");
    const { container } = await veTrang(du);
    expect(container.querySelector("[data-khoang-server]")?.getAttribute("data-khoang-server")).toBe("2026-12-01..2026-12-16");
    const thac = document.getElementById("thac-loi-nhuan") as HTMLElement;
    expect(thac).not.toBeNull();
    expect(within(thac).getByText("Lợi nhuận kênh")).toBeTruthy();
    const khoan = await du.phiSanTungKhoan;
    expect(khoan.ok && khoan.duLieu.reduce((s, k) => s + k.nay, 0)).toBe(du.nay.phiSan);
    expect(document.getElementById("phi-san-tung-khoan")).not.toBeNull();
    expect(screen.getByText(/Hoàn và huỷ/)).toBeTruthy();
    expect(demNhanMoi(container)).toBe(3);
  });

  it("dòng kỳ máy tính mở đầu bằng tên kỳ đang chọn", async () => {
    const du = duLieuMotKenhMau("shopee");
    const { container } = await veTrang({ ...du, ky: { ...du.ky, nhanKy: "7 ngày" } });
    expect(container.querySelector("p span.md\\:inline")?.textContent).toMatch(/^7 ngày · 01\/12 – 16\/12\/2026 · so /);
  });

  it("Bán trực tiếp: không mất phí sàn ⇒ khối phí sàn nói rõ, không bảng", async () => {
    await veTrang(duLieuMotKenhMau("direct"));
    expect(screen.getByText("Kênh này không mất phí sàn.")).toBeTruthy();
  });

  it("chip trạng thái đơn là link thật giữ kỳ, bấm chip gài đúng slug", async () => {
    await veTrang(duLieuMotKenhMau("shopee"));
    const chipHoan = screen.getByRole("link", { name: /Hoàn hàng/ });
    expect(chipHoan.getAttribute("href")).toContain("trang_thai=hoan_hang");
    expect(chipHoan.getAttribute("href")).toContain("range=this_month");
    expect(chipHoan.getAttribute("href")).toContain("q=ao");
    expect(chipHoan.getAttribute("href")).not.toContain("trang=3");
    expect(screen.getByRole("link", { name: /Tất cả/ }).getAttribute("aria-current")).toBeTruthy();
  });

  it("tab Đơn hàng | Chi phí quảng cáo là link `?tab=` neo #don-hang", async () => {
    await veTrang(duLieuMotKenhMau("tiktok"));
    const tab = screen.getByRole("link", { name: "Chi phí quảng cáo" });
    expect(tab.getAttribute("href")).toMatch(/tab=quang-cao.*#don-hang$/);
  });

  it("chip lọc sản phẩm: Bán chạy đổi danh sách", async () => {
    await veTrang(duLieuMotKenhMau("shopee"));
    fireEvent.click(screen.getByRole("button", { name: /Bán chạy/ }));
    const dau = screen.getAllByRole("link").find((a) => a.getAttribute("href")?.includes("&sp="));
    expect(dau?.textContent).toBe("Áo thun in hình khủng long");
  });

  it("sản phẩm chưa có giá vốn: nhãn riêng", async () => {
    await veTrang(CA_BIEN_MOT_KENH.chuaCoGiaVon());
    fireEvent.click(screen.getByRole("button", { name: /Bán chạy/ }));
    expect(screen.getAllByText(/chưa có giá vốn/i).length).toBeGreaterThan(0);
  });

  it("có đơn hoàn/huỷ chưa rõ ⇒ ô thứ tư; kênh đã tắt ⇒ nhãn Đã tắt", async () => {
    await veTrang(CA_BIEN_MOT_KENH.coChuaRo());
    expect(screen.getByText("Chưa rõ hoàn hay huỷ")).toBeTruthy();
    cleanup();
    await veTrang(CA_BIEN_MOT_KENH.daTat());
    expect(screen.getAllByText("Đã tắt").length).toBeGreaterThan(0);
  });

  it("kênh không doanh thu (Website): thác trống, không NaN", async () => {
    const { container } = await veTrang(duLieuMotKenhMau("website"));
    expect(container.textContent).not.toMatch(/NaN|Infinity|undefined/);
    expect(container.querySelectorAll("[data-thanh]")).toHaveLength(0);
  });
});

describe("TrangMotKenh - vai không xem giá vốn", () => {
  it("không có thác, không chữ lợi nhuận/giá vốn/chi phí khác, không số của chúng trong HTML", async () => {
    const goc = duLieuMotKenhMau("shopee");
    const { container } = await veTrang(duLieuMotKenhCheMau("shopee"));
    expect(document.getElementById("thac-loi-nhuan")).toBeNull();
    const html = container.innerHTML;
    expect(html).not.toMatch(/Lợi nhuận|Giá vốn|Chi phí khác|Lãi trước quảng cáo|Lãi nhiều nhất/);
    // Chi phí khác (1.968.000) trùng ngẫu nhiên số "Phí dịch vụ" của phí sàn ở bản mẫu ⇒ chỉ soi lợi nhuận + giá vốn.
    for (const so of [goc.nay.loiNhuan, goc.nay.giaVon]) {
      expect(html).not.toContain(so.toLocaleString("vi-VN"));
    }
    expect(screen.queryByText(/Phí sàn vẫn giữ/)).toBeNull();
    expect(demNhanMoi(container)).toBe(3);
  });
});
