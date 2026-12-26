// @vitest-environment jsdom
/**
 * Link cũ có neo (`?tab=dong-tien#khoan-vay`, `#ghi-tay`…) — neo không tới server nên trang chỉ chuyển được ở client.
 * Chuyển sai = người dùng rơi vào tab không có khối mình cần; chuyển khi thiếu quyền = đẩy sang trang từ chối.
 */
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => {
  const replace = vi.fn();
  // Router của Next GIỮ NGUYÊN qua các lần render — mock cũng phải vậy.
  return { replace, search: "", router: { replace, push: vi.fn(), refresh: vi.fn() } };
});
vi.mock("next/navigation", () => ({
  useRouter: () => nav.router,
  useSearchParams: () => new URLSearchParams(nav.search),
}));

import { ChuyenNeoCu } from "@/components/tai-chinh/chuyen-neo-cu";
import type { TabTaiChinh } from "@/lib/tai-chinh/tham-so-tai-chinh";

const DU_5_TAB: TabTaiChinh[] = ["tong-quan", "loi-lo", "tien", "vay-no", "chi-phi"];

function mo(url: string, tab: TabTaiChinh, tabDuocXem: TabTaiChinh[] = DU_5_TAB, neoMacDinh: string | null = null) {
  window.history.replaceState(null, "", url);
  nav.search = window.location.search.slice(1);
  render(<ChuyenNeoCu tab={tab} neoMacDinh={neoMacDinh} tabDuocXem={tabDuocXem} />);
}

/** Thêm một phần tử có id để đo `scrollIntoView`. */
function themNeo(id: string) {
  const el = document.createElement("div");
  el.id = id;
  el.scrollIntoView = vi.fn();
  document.body.appendChild(el);
  return el.scrollIntoView as ReturnType<typeof vi.fn>;
}

beforeEach(() => {
  nav.replace.mockClear();
  document.body.innerHTML = "";
});
afterEach(cleanup);

describe("ChuyenNeoCu", () => {
  it("link cũ ?tab=dong-tien#khoan-vay (trang mở tab Tiền) + xem được Vay & nợ ⇒ chuyển sang tab Vay & nợ giữ neo", () => {
    mo("/tai-chinh?tab=dong-tien#khoan-vay", "tien");
    expect(nav.replace).toHaveBeenCalledWith("/tai-chinh?tab=vay-no#khoan-vay");
  });

  it("mọi neo khối cũ của tab Dòng tiền (tiết kiệm, thẻ, phiếu nhập, ví ads) đều sang Vay & nợ", () => {
    for (const neo of ["tiet-kiem", "the-tin-dung", "no-phieu-nhap", "vi-ads"]) {
      nav.replace.mockClear();
      mo(`/tai-chinh?tab=tien#${neo}`, "tien");
      expect(nav.replace).toHaveBeenCalledWith(`/tai-chinh?tab=vay-no#${neo}`);
      cleanup();
    }
  });

  it("chuyển giữ khoảng ngày đang xem", () => {
    mo("/tai-chinh?tab=dong-tien&tu=2026-11-01&den=2026-11-30#khoan-vay", "tien");
    const dich = nav.replace.mock.calls[0][0] as string;
    expect(dich.startsWith("/tai-chinh?")).toBe(true);
    const q = new URLSearchParams(dich.slice("/tai-chinh?".length).split("#")[0]);
    expect(q.get("tab")).toBe("vay-no");
    expect(q.get("tu")).toBe("2026-11-01");
    expect(q.get("den")).toBe("2026-11-30");
    expect(dich.endsWith("#khoan-vay")).toBe(true);
  });

  it("không xem được tab Vay & nợ ⇒ ở yên, không replace", () => {
    mo("/tai-chinh?tab=dong-tien#khoan-vay", "tien", ["tien"]);
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it("#ghi-tay ⇒ tab Tiền & quỹ, neo Sổ quỹ", () => {
    mo("/tai-chinh?tab=dong-tien#ghi-tay", "tien");
    expect(nav.replace).toHaveBeenCalledWith("/tai-chinh?tab=tien#so-quy");
  });

  it("#ghi-tay mà không xem được tab Tiền & quỹ ⇒ không replace", () => {
    mo("/tai-chinh#ghi-tay", "chi-phi", ["chi-phi"]);
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it("đang ở tab Vay & nợ + #khoan-vay ⇒ chỉ cuộn tới khối, không replace", () => {
    const cuon = themNeo("khoan-vay");
    mo("/tai-chinh?tab=vay-no#khoan-vay", "vay-no");
    expect(nav.replace).not.toHaveBeenCalled();
    expect(cuon).toHaveBeenCalledTimes(1);
  });

  it("bí danh ?tab=so-quy (không neo) ⇒ cuộn tới neo mặc định so-quy", () => {
    const cuon = themNeo("so-quy");
    mo("/tai-chinh?tab=so-quy", "tien", DU_5_TAB, "so-quy");
    expect(nav.replace).not.toHaveBeenCalled();
    expect(cuon).toHaveBeenCalledTimes(1);
  });

  it("server trả lại trang (mảng tab MỚI cùng nội dung, vd sau khi ghi) ⇒ không cuộn lại", () => {
    const cuon = themNeo("so-quy");
    window.history.replaceState(null, "", "/tai-chinh?tab=tien#so-quy");
    nav.search = window.location.search.slice(1);
    const { rerender } = render(<ChuyenNeoCu tab="tien" neoMacDinh={null} tabDuocXem={[...DU_5_TAB]} />);
    rerender(<ChuyenNeoCu tab="tien" neoMacDinh={null} tabDuocXem={[...DU_5_TAB]} />);
    expect(cuon).toHaveBeenCalledTimes(1);
  });

  it("không neo, không neo mặc định ⇒ không làm gì", () => {
    const cuon = themNeo("so-quy");
    mo("/tai-chinh?tab=tien", "tien");
    expect(nav.replace).not.toHaveBeenCalled();
    expect(cuon).not.toHaveBeenCalled();
  });
});
