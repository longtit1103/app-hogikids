// @vitest-environment jsdom
/** Thanh tab Tài chính: tab chọn có aria-current + tự cuộn vào tầm; mỗi tab ≥44px; href giữ kỳ, bỏ lọc Sổ chi phí. */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ThanhTabTaiChinh } from "@/components/tai-chinh/thanh-tab-tai-chinh";

const nav = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(nav.search),
  usePathname: () => "/tai-chinh",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
}));

const TABS = [
  { tab: "tong-quan", nhan: "Tổng quan" },
  { tab: "loi-lo", nhan: "Lãi/Lỗ" },
  { tab: "tien", nhan: "Tiền & quỹ" },
  { tab: "vay-no", nhan: "Vay & nợ" },
  { tab: "chi-phi", nhan: "Sổ chi phí" },
] as const;

const cuon = vi.fn();
beforeEach(() => {
  cuon.mockClear();
  Element.prototype.scrollIntoView = cuon;
});
afterEach(() => cleanup());

describe("ThanhTabTaiChinh", () => {
  it("tab chọn có aria-current và được cuộn vào tầm lúc mount", () => {
    nav.search = "tab=vay-no";
    render(<ThanhTabTaiChinh tab="vay-no" tabs={TABS} />);
    const chon = screen.getByRole("link", { name: "Vay & nợ" });
    expect(chon.getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Tổng quan" }).getAttribute("aria-current")).toBeNull();
    expect(cuon).toHaveBeenCalledTimes(1);
    expect(cuon.mock.contexts[0]).toBe(chon);
  });

  it("mỗi tab cao tối thiểu 44px (min-h-11)", () => {
    render(<ThanhTabTaiChinh tab="tong-quan" tabs={TABS} />);
    for (const a of screen.getAllByRole("link")) expect(a.className).toContain("min-h-11");
  });

  it("href đổi tab giữ kỳ, bỏ bộ lọc Sổ chi phí", () => {
    nav.search = "tab=so-chi-phi&danh_muc=ads&tu=2026-11-01&den=2026-11-30&trang=2";
    render(<ThanhTabTaiChinh tab="chi-phi" tabs={TABS} />);
    expect(screen.getByRole("link", { name: "Lãi/Lỗ" }).getAttribute("href")).toBe(
      "/tai-chinh?tab=loi-lo&tu=2026-11-01&den=2026-11-30",
    );
  });

  it("huy hiệu + ô nút Ghi được render", () => {
    render(
      <ThanhTabTaiChinh
        tab="tong-quan"
        tabs={[{ tab: "tong-quan", nhan: "Tổng quan", huyHieu: <span data-testid="dem-viec">3</span> }]}
        nutGhi={<button type="button">Ghi</button>}
      />,
    );
    expect(screen.getByTestId("dem-viec").textContent).toBe("3");
    expect(screen.getByRole("button", { name: "Ghi" })).toBeTruthy();
  });
});
