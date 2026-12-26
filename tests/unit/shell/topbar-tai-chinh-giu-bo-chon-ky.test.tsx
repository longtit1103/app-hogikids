// @vitest-environment jsdom
/**
 * Topbar trên `/tai-chinh` (chủ shop chốt 15/12): GIỮ bộ chọn kỳ #254 — một bộ chọn duy nhất, không bộ chọn
 * tháng trong trang; chỉ ẩn tiêu đề từ md (trang tự có h1) như `/don-hang`. Trang khác giữ tiêu đề.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DateRangeProvider } from "@/components/shell/date-range-provider";
import { Topbar } from "@/components/shell/topbar";

const nav = vi.hoisted(() => ({ pathname: "/tai-chinh", cache: new Map<string, URLSearchParams>() }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => {
    if (!nav.cache.has("")) nav.cache.set("", new URLSearchParams(""));
    return nav.cache.get("")!;
  },
}));
vi.mock("@/lib/actions/khoang-ngay", () => ({ luuLuaChonKhoangNgay: vi.fn(async () => ({ ok: true, data: null })) }));
vi.mock("@/lib/actions/sync", () => ({
  getLatestSync: vi.fn(async () => null),
  getTienDoDongBoNgay: vi.fn(async () => null),
  triggerSyncNow: vi.fn(async () => ({ ok: true, data: null })),
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

function moTai(pathname: string) {
  nav.pathname = pathname;
  return render(
    <DateRangeProvider luaChonDaLuu={null}>
      <Topbar />
    </DateRangeProvider>,
  );
}

// jsdom không có ResizeObserver (thanh chọn kỳ đo bề rộng để cuộn) — stub tối thiểu.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

afterEach(() => cleanup());

describe("Topbar — /tai-chinh giữ bộ chọn kỳ", () => {
  it("/tai-chinh VẪN render bộ chọn kỳ toàn cục; tiêu đề chỉ ẩn từ md", () => {
    moTai("/tai-chinh");
    expect(screen.getByRole("group", { name: "Chọn khoảng thời gian" })).toBeTruthy();
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1.textContent).toBe("Tài chính");
    expect(h1.className).toContain("md:hidden");
  });

  it("/kenh: tiêu đề không ẩn, bộ chọn kỳ vẫn có", () => {
    moTai("/kenh");
    expect(screen.getByRole("heading", { level: 1 }).className).not.toContain("md:hidden");
    expect(screen.getByRole("group", { name: "Chọn khoảng thời gian" })).toBeTruthy();
  });
});
