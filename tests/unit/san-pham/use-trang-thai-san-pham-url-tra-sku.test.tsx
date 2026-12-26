// @vitest-environment jsdom
/**
 * `q` do tra SKU sinh ra (dấu `tra=sku` trên URL) và `q` do người dùng gõ phải phân biệt được bằng dấu TƯỜNG MINH:
 * đóng ngăn kéo chỉ bỏ `q` khi có dấu; URL `?q=<lọc của người>&sp=…` (người dùng đang lọc rồi bấm một dòng, rồi tải lại
 * hoặc chia sẻ link) phải giữ nguyên bộ lọc. Chạy hook thật trên History API của jsdom.
 */
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { boDauTraSku } from "@/components/san-pham/danh-sach/tinh-trang-thai-moi";
import { useTrangThaiSanPhamUrl } from "@/components/san-pham/danh-sach/use-trang-thai-san-pham-url";
import type { TrangThaiUrlSanPham } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { giaiThamSoSanPham, hrefSanPhamTuTraSku, TRANG_THAI_MAC_DINH } from "@/lib/san-pham/tham-so-san-pham";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));

const IDKENH: readonly string[] = [];

/** Dựng hook từ chính URL hiện tại, như server giải `searchParams` rồi truyền xuống. */
function dung(url: string) {
  window.history.replaceState(null, "", url);
  const { trangThai } = giaiThamSoSanPham(Object.fromEntries(new URL(window.location.href).searchParams), true, IDKENH);
  return renderHook(() => useTrangThaiSanPhamUrl({ thamSo: trangThai, coQuyenGiaVon: true, idKenh: IDKENH }));
}
const query = () => new URL(window.location.href).searchParams;

beforeEach(() => window.history.replaceState(null, "", "/san-pham"));
// Unmount mọi hook sau mỗi ca (Vitest không bật globals nên Testing Library không tự dọn): hook sót lại vẫn nghe
// `popstate`, ca Lùi/Tới phát sự kiện sẽ làm chúng lên lịch render sau khi jsdom đã dọn ⇒ lỗi "window is not defined".
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/san-pham");
});

describe("hàm thuần", () => {
  it("hrefSanPhamTuTraSku: thêm dấu tra=sku, giữ kỳ; boDauTraSku bỏ đúng dấu đó", () => {
    const tt: TrangThaiUrlSanPham = { ...TRANG_THAI_MAC_DINH, sp: "p1", q: "AKH09-02" };
    const href = hrefSanPhamTuTraSku(tt, { tu: "2026-12-01", den: "2026-12-18" });
    expect(new URL(href, "http://x").searchParams.get("tra")).toBe("sku");
    expect(new URL(href, "http://x").searchParams.get("sp")).toBe("p1");
    expect(new URL(href, "http://x").searchParams.get("tu")).toBe("2026-12-01");
    const sach = boDauTraSku(`${href}#x`);
    expect(new URL(sach, "http://x").searchParams.has("tra")).toBe(false);
    expect(new URL(sach, "http://x").searchParams.get("q")).toBe("AKH09-02");
    expect(sach.endsWith("#x")).toBe(true);
    expect(boDauTraSku("/san-pham?q=a")).toBe("/san-pham?q=a");
  });
});

describe("đóng ngăn kéo mở từ URL có cả sp lẫn q", () => {
  it("URL do tra SKU sinh (tra=sku) ⇒ đóng bỏ q và bỏ luôn dấu", () => {
    const { result } = dung("/san-pham?sp=p1&q=AKH09-02&tra=sku");
    act(() => result.current.dongSanPham());
    expect(query().has("sp")).toBe(false);
    expect(query().has("q")).toBe(false);
    expect(query().has("tra")).toBe(false);
  });

  it("URL do người dùng (không có tra=sku): tải lại rồi đóng ngăn kéo ⇒ GIỮ q của họ", () => {
    const { result } = dung("/san-pham?q=%C3%A1o&sp=p1");
    act(() => result.current.dongSanPham());
    expect(query().has("sp")).toBe(false);
    expect(query().get("q")).toBe("áo");
  });

  it("mở sản phẩm khác từ trang tra SKU ⇒ q thành của người dùng: đóng giữ q, dấu bị bỏ", () => {
    const { result } = dung("/san-pham?sp=p1&q=AKH09-02&tra=sku");
    act(() => result.current.moSanPham("p2"));
    expect(query().get("sp")).toBe("p2");
    expect(query().has("tra")).toBe(false);
    act(() => result.current.dongSanPham());
    expect(query().get("q")).toBe("AKH09-02");
  });

  it("bắt đầu sửa dở trên ngăn kéo từ tra SKU: mục danh sách bỏ q + dấu, mục ngăn kéo giữ cả hai; ngăn kéo từ link của người ⇒ mục danh sách giữ q", () => {
    const ghi = vi.spyOn(window.history, "replaceState");
    const day = vi.spyOn(window.history, "pushState");
    const tra = dung("/san-pham?sp=p1&q=AKH09-02&tra=sku");
    act(() => tra.result.current.baoDangSua());
    const muc = (m: ReturnType<typeof vi.spyOn>, i: number) => new URL(String(m.mock.calls[i]?.[2]), "http://x").searchParams;
    expect(muc(ghi, ghi.mock.calls.length - 1).has("q")).toBe(false);
    expect(muc(ghi, ghi.mock.calls.length - 1).has("tra")).toBe(false);
    expect(muc(day, day.mock.calls.length - 1).get("q")).toBe("AKH09-02");
    expect(muc(day, day.mock.calls.length - 1).get("tra")).toBe("sku");

    const nguoi = dung("/san-pham?q=%C3%A1o&sp=p1");
    act(() => nguoi.result.current.baoDangSua());
    expect(muc(ghi, ghi.mock.calls.length - 1).get("q")).toBe("áo");
    ghi.mockRestore();
    day.mockRestore();
  });
});

describe("Lùi/Tới về mục lịch sử còn dấu tra=sku", () => {
  /** Giả lập trình duyệt về một mục lịch sử: URL đổi trước, rồi phát `popstate` (jsdom không tự phát khi replaceState). */
  function veMuc(url: string) {
    window.history.replaceState(null, "", url);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }

  it("về mục tra SKU rồi đóng ngăn kéo ⇒ bỏ q + dấu (tải lại không mở lại ngăn kéo vừa đóng)", () => {
    const { result } = dung("/san-pham?q=%C3%A1o");
    act(() => veMuc("/san-pham?sp=p1&q=AKH09-02&tra=sku"));
    expect(result.current.tt.sp).toBe("p1");
    act(() => result.current.dongSanPham());
    expect(query().has("sp")).toBe(false);
    expect(query().has("q")).toBe(false);
    expect(query().has("tra")).toBe(false);
  });

  it("về mục KHÔNG có dấu (q của người dùng) rồi đóng ngăn kéo ⇒ giữ q", () => {
    const { result } = dung("/san-pham?sp=p1&q=AKH09-02&tra=sku");
    act(() => veMuc("/san-pham?q=%C3%A1o&sp=p2"));
    act(() => result.current.dongSanPham());
    expect(query().has("sp")).toBe(false);
    expect(query().get("q")).toBe("áo");
  });

  it("dấu tra=sku lạc trên mục không có ngăn kéo ⇒ không coi là q do tra SKU (đóng/lọc giữ q)", () => {
    const { result } = dung("/san-pham");
    act(() => veMuc("/san-pham?q=AKH09-02&tra=sku"));
    act(() => result.current.moSanPham("p3"));
    act(() => result.current.dongSanPham());
    expect(query().get("q")).toBe("AKH09-02");
  });
});
