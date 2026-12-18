// @vitest-environment jsdom
/**
 * Khuôn dòng phụ của thẻ sản phẩm (dưới 1024px) và việc từ 1024px giữ y như bảng cũ:
 * lớp Tailwind là hợp đồng bố cục (không đo được pixel trong jsdom), nên khoá thẳng trên DOM thật của danh sách.
 */
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TrangDanhSachSanPham } from "@/components/san-pham/danh-sach/trang-danh-sach-san-pham";

import { duLieuTrangSanPhamMau } from "../../fixtures/san-pham/du-lieu-trang-san-pham-mau";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }) }));

afterEach(cleanup);

async function dung() {
  window.history.replaceState(null, "", "/san-pham?tu=2026-12-01&den=2026-12-18");
  let r!: ReturnType<typeof render>;
  await act(async () => {
    r = render(<TrangDanhSachSanPham duLieu={duLieuTrangSanPhamMau().dayDu} />);
  });
  return r.container;
}
const lop = (e: Element | null | undefined) => (e?.getAttribute("class") ?? "").split(/\s+/);

describe("khuôn dòng phụ của thẻ sản phẩm", () => {
  it("Đã bán: flex-col dưới 1024px (% ở dòng riêng), từ 1024px flex-row căn phải như bảng cũ", async () => {
    const c = await dung();
    const bao = c.querySelector('[data-sp] [data-o="da-ban"] > div');
    expect(lop(bao)).toEqual(expect.arrayContaining(["flex", "flex-col", "items-start", "lg:flex-row", "lg:justify-end"]));
  });

  it("Doanh thu: cùng khuôn flex-col dưới 1024px, dòng phụ là con trực tiếp (contents); từ 1024px về khối", async () => {
    const c = await dung();
    const bao = c.querySelector('[data-sp] [data-o="doanh-thu"] > div');
    expect(lop(bao)).toEqual(expect.arrayContaining(["flex", "flex-col", "items-start", "gap-y-0.5", "lg:block"]));
    const boc = bao?.querySelector(":scope > div");
    expect(lop(boc)).toEqual(expect.arrayContaining(["contents", "lg:block"]));
    expect(boc?.querySelector("[data-tone]")).not.toBeNull();
  });

  it("dòng tổng: ô giữ chỗ 'Còn bán được' chỉ hiện từ 1024px", async () => {
    const c = await dung();
    expect(lop(c.querySelector('[data-tong] [data-o="con"]'))).toEqual(expect.arrayContaining(["hidden", "lg:block"]));
  });
});
