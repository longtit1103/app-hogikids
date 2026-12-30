// @vitest-environment jsdom
/**
 * `/kenh/:id`: đã bật theo dõi nợ thì form chi phí quảng cáo (sửa dòng, ghi mới) không mời chọn "Nhập hàng" — server
 * chắc chắn từ chối danh mục đó.
 */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
}));

import { TabKenh } from "@/components/kenh/mot-kenh/tab-kenh";
import type { DuLieuMotKenhTheoQuyen } from "@/lib/kenh/kieu-du-lieu-kenh";
import { duLieuMotKenhCheMau, duLieuMotKenhMau } from "../../../fixtures/kenh/du-lieu-trang-kenh-mau";

afterEach(cleanup);

const DANH_MUC = [
  { id: "ads", name: "Quảng cáo" },
  { id: "purchase", name: "Nhập hàng" },
];

function ve(mocKhoaSo: string | null, taoDu: (kenhId: "shopee") => DuLieuMotKenhTheoQuyen = duLieuMotKenhMau) {
  const du = taoDu("shopee");
  return render(
    <TabKenh
      du={{ ...du, thamSo: { ...du.thamSo, tab: "quang-cao" }, chiPhiQuangCao: { ...du.chiPhiQuangCao, danhMuc: DANH_MUC, mocKhoaSo } }}
    />,
  );
}

const chip = () => within(screen.getByRole("dialog")).queryByText("Nhập hàng");

describe("sửa dòng quảng cáo ở trang một kênh", () => {
  it("chưa bật theo dõi nợ: còn chip Nhập hàng", () => {
    ve(null);
    fireEvent.click(screen.getAllByRole("button", { name: "Sửa" })[0]);
    expect(chip()).not.toBeNull();
  });

  it.each([
    ["chủ shop", duLieuMotKenhMau],
    ["bản che", duLieuMotKenhCheMau],
  ])("đã bật, dòng từ ngày bật trở đi (%s): không còn chip Nhập hàng", (_ten, taoDu) => {
    ve("2026-01-01", taoDu);
    fireEvent.click(screen.getAllByRole("button", { name: "Sửa" })[0]);
    expect(within(screen.getByRole("dialog")).getByText("Quảng cáo", { selector: "button, button *" })).toBeTruthy();
    expect(chip()).toBeNull();
  });

  it("đã bật: form ghi mới cũng không có chip Nhập hàng", () => {
    // Nút ghi mới chỉ hiện trong tab khi chưa có dòng nào.
    const du = duLieuMotKenhMau("shopee");
    render(
      <TabKenh
        du={{ ...du, thamSo: { ...du.thamSo, tab: "quang-cao" }, chiPhiQuangCao: { ...du.chiPhiQuangCao, dong: [], danhMuc: DANH_MUC, mocKhoaSo: "2026-01-01" } }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Ghi chi phí quảng cáo" }));
    expect(chip()).toBeNull();
  });
});
