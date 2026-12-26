// @vitest-environment jsdom
/** Bảng Lãi/Lỗ: cây thật, gập/bung theo cỡ, "?" mọi dòng, link drill theo tháng, huy hiệu, cảnh báo tín dụng. */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BangLaiLo } from "@/components/tai-chinh/lai-lo/bang-lai-lo";
import { buildPnlLineItems } from "@/lib/reports/pnl-line-items";
import { kyLaiLo } from "@/lib/tai-chinh/tham-so-tai-chinh";
import {
  B_T12,
  HOM_NAY,
  ITEMS_CUNG_KY_T11,
  ITEMS_T12,
  KY_T12,
  PHI_SAN_T12,
  VOUCHER_T12,
} from "./du-lieu-mau-lai-lo";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(""),
  usePathname: () => "/tai-chinh",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
}));

/** Giả lập `matchMedia`: chỉ truy vấn "min-width: 1024px" trả `lon`. */
function datManHinh(lon: boolean) {
  window.matchMedia = ((q: string) => ({
    matches: lon && q.includes("1024"),
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
    onchange: null,
  })) as unknown as typeof window.matchMedia;
}

const render_ = (rieng: Partial<React.ComponentProps<typeof BangLaiLo>> = {}) =>
  render(
    <BangLaiLo
      ky={KY_T12}
      items={ITEMS_T12}
      itemsSoSanh={ITEMS_CUNG_KY_T11}
      doanhThu={166_250_000}
      canhBaoTinDung={null}
      {...rieng}
    />,
  );

const coDong = (ten: string) => screen.queryByText(ten) !== null;

beforeEach(() => datManHinh(false));
afterEach(() => cleanup());

describe("BangLaiLo — gập/bung", () => {
  it("mặc định gập: dòng con của Phí sàn không có trong DOM, bấm mũi tên thì hiện", () => {
    render_();
    expect(coDong("Phí cố định")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Bung Phí sàn" }));
    expect(coDong("Phí cố định")).toBe(true);
    expect(coDong("Phí giao dịch")).toBe(true);
    expect(coDong("Phí dịch vụ")).toBe(true);
  });

  it("từ 1024: Doanh thu, Chi phí vận hành, Quảng cáo bung sẵn; Phí sàn và Giảm giá do người bán vẫn gập", () => {
    datManHinh(true);
    render_();
    expect(coDong("Giá niêm yết")).toBe(true);
    expect(coDong("Vận chuyển")).toBe(true);
    expect(coDong("Meta Ads")).toBe(true);
    expect(coDong("Phí cố định")).toBe(false);
    expect(coDong("Giảm giá sản phẩm")).toBe(false);
  });

  it("dưới 768 (không phải màn lớn): gập hết, chỉ còn mạch chính", () => {
    render_();
    for (const ten of ["Giá niêm yết", "Vận chuyển", "Meta Ads", "Phí cố định"]) expect(coDong(ten)).toBe(false);
    for (const ten of ["Doanh thu", "Phí sàn", "Thực nhận từ sàn", "Giá vốn hàng bán", "Lợi nhuận gộp", "Chi phí vận hành", "Lợi nhuận ròng"]) {
      expect(coDong(ten)).toBe(true);
    }
  });

  it("Bung tất cả ⇒ mọi dòng của cây; bấm lại ⇒ Thu gọn tất cả", () => {
    render_();
    fireEvent.click(screen.getAllByRole("button", { name: "Bung tất cả" })[0]);
    expect(document.querySelectorAll("[data-id]")).toHaveLength(ITEMS_T12.length);
    expect(screen.getAllByRole("button", { name: "Thu gọn tất cả" }).length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole("button", { name: "Thu gọn tất cả" })[0]);
    expect(document.querySelectorAll("[data-id]").length).toBeLessThan(ITEMS_T12.length);
  });

  it("thu/bung thủ công thành lựa chọn của người dùng, không bị cỡ màn hình đè", () => {
    datManHinh(true);
    render_();
    fireEvent.click(screen.getByRole("button", { name: "Thu gọn Chi phí vận hành" }));
    expect(coDong("Vận chuyển")).toBe(false);
    expect(coDong("Giá niêm yết")).toBe(true);
  });
});

describe("BangLaiLo — dấu '?'", () => {
  it("khi bung hết, số '?' ≥ số dòng hiển thị; mọi dòng đều có '?'", () => {
    render_();
    fireEvent.click(screen.getAllByRole("button", { name: "Bung tất cả" })[0]);
    const hoi = screen.getAllByRole("button", { name: /^Giải thích:/ });
    expect(hoi.length).toBeGreaterThanOrEqual(ITEMS_T12.length);
    for (const dong of Array.from(document.querySelectorAll("[data-id]"))) {
      expect(within(dong as HTMLElement).getAllByRole("button", { name: /^Giải thích:/ }).length, dong.getAttribute("data-id") ?? "").toBeGreaterThan(0);
    }
  });

  it("popover dòng Lợi nhuận ròng có câu từ điển + hint, không chữ 'biên'", () => {
    const items = buildPnlLineItems({ ...B_T12, financialIncome: 500_000 }, PHI_SAN_T12, VOUCHER_T12);
    render_({ items });
    fireEvent.click(screen.getByRole("button", { name: "Giải thích: Lợi nhuận ròng" }));
    const ndung = screen.getByRole("tooltip").textContent ?? "";
    expect(ndung).toContain("tỉ lệ lợi nhuận ròng trên doanh thu");
    expect(ndung).not.toMatch(/biên/);
  });

  it("hint/note không in thường trực trên màn hình (chỉ khối in)", () => {
    render_();
    const chuIn = document.querySelectorAll("p.print\\:block");
    for (const p of Array.from(chuIn)) expect(p.className).toContain("hidden");
  });
});

describe("BangLaiLo — link dòng, cảnh báo, huy hiệu", () => {
  it("dòng danh mục tháng 10: link Quảng cáo neo trọn tháng 10", () => {
    const ky10 = kyLaiLo({ from: new Date(2026, 9, 1), to: new Date(2026, 9, 31, 23, 59, 59, 999) }, HOM_NAY);
    render_({ ky: ky10 });
    fireEvent.click(screen.getAllByRole("button", { name: "Bung tất cả" })[0]);
    const href = screen.getByRole("link", { name: "Vận chuyển" }).getAttribute("href") ?? "";
    expect(href).toContain("danh_muc=shipping");
    expect(href).toContain("tu=2026-10-01&den=2026-10-31");
  });

  it("dòng warn (giá vốn thiếu) có lớp text-warning + link tới danh sách sản phẩm thiếu giá vốn", () => {
    const items = buildPnlLineItems({ ...B_T12, skuMissingCount: 3 }, PHI_SAN_T12, VOUCHER_T12);
    render_({ items });
    const dong = document.querySelector('[data-id="cogs"]') as HTMLElement;
    const lienKet = within(dong).getByRole("link", { name: /thiếu giá vốn/ });
    expect(lienKet.className).toContain("text-warning");
    // Nhóm "đã bán mà chưa có giá vốn" tính THEO KỲ ⇒ link mang kỳ của tab (tháng 12) để số mã khớp cảnh báo COGS.
    expect(lienKet.getAttribute("href")).toBe("/san-pham?loc=da_ban_thieu_gia_von&tu=2026-12-01&den=2026-12-31");
    expect(within(dong).getByText("Giá vốn hàng bán").className).toContain("text-warning");
  });

  it("nhóm giảm giá của người bán tăng ⇒ huy hiệu trung tính (không xanh/đỏ)", () => {
    render_();
    fireEvent.click(screen.getAllByRole("button", { name: "Bung tất cả" })[0]);
    for (const id of ["sellerDiscount", "sellerDiscount:san-pham", "sellerDiscount:voucher-shop"]) {
      const o = document.querySelector(`[data-id="${id}"] [data-tone]`) as HTMLElement;
      expect(o.getAttribute("data-tone"), id).toBe("trung");
      expect(o.textContent).toMatch(/▲|▼|—/);
    }
  });

  it("chi phí tăng ⇒ đỏ, doanh thu tăng ⇒ xanh", () => {
    render_();
    expect(document.querySelector('[data-id="platformFee"] [data-tone]')?.getAttribute("data-tone")).toBe("xau");
    expect(document.querySelector('[data-id="netOfDiscount"] [data-tone]')?.getAttribute("data-tone")).toBe("tot");
  });

  it("kỳ trước không có dòng (hoặc bằng 0) ⇒ 'mới phát sinh'", () => {
    render_();
    fireEvent.click(screen.getAllByRole("button", { name: "Bung tất cả" })[0]);
    const o = document.querySelector('[data-id="ads:TIKTOK_ADS:tin-dung"] [data-tone]') as HTMLElement;
    expect(o.textContent).toContain("mới phát sinh");
    expect(o.getAttribute("data-tone")).toBe("trung");
  });

  it("cảnh báo tín dụng TikTok: đúng MỘT phần tử, ở chân bảng khi dòng tín dụng đang gập, dưới dòng tín dụng khi bung", () => {
    render_({ canhBaoTinDung: "Ảnh chụp tín dụng TikTok chưa về từ 10/12" });
    expect(screen.getAllByTestId("pnl-canh-bao-tin-dung-tiktok")).toHaveLength(1);
    fireEvent.click(screen.getAllByRole("button", { name: "Bung tất cả" })[0]);
    const canhBao = screen.getAllByTestId("pnl-canh-bao-tin-dung-tiktok");
    expect(canhBao).toHaveLength(1);
    expect(canhBao[0].previousElementSibling?.getAttribute("data-id")).toBe("ads:TIKTOK_ADS:tin-dung");
  });

  it("kỳ không có dòng tín dụng (ảnh chụp ngừng về nên không trừ gì) ⇒ cảnh báo neo dưới dòng TikTok Ads", () => {
    render_({
      items: ITEMS_T12.filter((i) => i.id !== "ads:TIKTOK_ADS:tin-dung"),
      canhBaoTinDung: "Ảnh chụp tín dụng TikTok chưa về từ 10/12",
    });
    fireEvent.click(screen.getAllByRole("button", { name: "Bung tất cả" })[0]);
    expect(document.querySelector('[data-id="ads:TIKTOK_ADS:tin-dung"]')).toBeNull();
    const canhBao = screen.getAllByTestId("pnl-canh-bao-tin-dung-tiktok");
    expect(canhBao).toHaveLength(1);
    expect(canhBao[0].previousElementSibling?.getAttribute("data-id")).toBe("ads:TIKTOK_ADS");
  });

  it("dòng tín dụng hiển thị dương có dấu +, dòng 'Voucher sàn hỗ trợ' bọc ngoặc", () => {
    render_();
    fireEvent.click(screen.getAllByRole("button", { name: "Bung tất cả" })[0]);
    expect(document.querySelector('[data-id="ads:TIKTOK_ADS:tin-dung"]')?.textContent).toContain("+1.300.000 ₫");
    expect(document.querySelector('[data-id="platformFunded"]')?.textContent).toContain("(2.180.000 ₫)");
  });
});
