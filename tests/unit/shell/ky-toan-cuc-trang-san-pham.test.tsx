// @vitest-environment jsdom
/**
 * Bộ chọn kỳ toàn cục phải hiện ở trang Sản phẩm (danh sách + ngăn kéo theo kỳ) nhưng KHÔNG ở màn đồng bộ giá vốn
 * (`/san-pham/dong-bo-gia-von` làm việc trên giá vốn hiện hành, không theo kỳ) — route con bị tiền tố `/san-pham/` kéo
 * theo nên phải có danh sách loại trừ. Các route đã có từ trước không được đổi.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DateRangeProvider, useDateRange } from "@/components/shell/date-range-provider";

const nav = vi.hoisted(() => ({ pathname: "/", search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));
vi.mock("@/lib/actions/khoang-ngay", () => ({ luuLuaChonKhoangNgay: vi.fn(async () => ({ ok: true, data: null })) }));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

function Hien() {
  return <output data-testid="ap-dung">{String(useDateRange().isApplicableRoute)}</output>;
}

function apDung(duongDan: string, search = ""): boolean {
  nav.pathname = duongDan;
  nav.search = search;
  render(
    <DateRangeProvider luaChonDaLuu={null}>
      <Hien />
    </DateRangeProvider>,
  );
  const v = screen.getByTestId("ap-dung").textContent === "true";
  cleanup();
  return v;
}

afterEach(() => cleanup());

describe("thanh chọn kỳ toàn cục theo route", () => {
  it("/san-pham áp dụng, kể cả khi URL mang bộ lọc, ngăn kéo hay kỳ", () => {
    expect(apDung("/san-pham")).toBe(true);
    expect(apDung("/san-pham", "loc=viec-sapHet&kenh=shopee&sp=abc&dien=1")).toBe(true);
    expect(apDung("/san-pham", "tu=2026-12-01&den=2026-12-18")).toBe(true);
  });

  it("/san-pham/dong-bo-gia-von KHÔNG áp dụng (kể cả có query hay dấu gạch cuối)", () => {
    expect(apDung("/san-pham/dong-bo-gia-von")).toBe(false);
    expect(apDung("/san-pham/dong-bo-gia-von", "che_do=chi-thieu")).toBe(false);
    expect(apDung("/san-pham/dong-bo-gia-von/")).toBe(false);
  });

  it("không kéo theo route chỉ giống tiền tố", () => {
    expect(apDung("/san-pham-khac")).toBe(false);
  });

  it("các route đã có từ trước giữ nguyên", () => {
    for (const p of ["/", "/tai-chinh", "/kenh", "/kenh/abc", "/bao-cao", "/marketing"]) expect(apDung(p), p).toBe(true);
    for (const p of ["/don-hang", "/quan-tri", "/cai-dat"]) expect(apDung(p), p).toBe(false);
  });
});
