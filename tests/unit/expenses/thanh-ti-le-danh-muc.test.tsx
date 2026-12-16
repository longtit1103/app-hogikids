// @vitest-environment jsdom
/**
 * Thanh tỉ lệ danh mục của Sổ chi phí (bộ số bản mẫu: tổng 55.180.000): chip "Tên số · %", Σ bề rộng đoạn = 100,
 * chip là link bật/tắt `danh_muc` (luôn bỏ `trang`), đoạn thanh chỉ bấm được từ 768.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { chiaTiLeDoan, ThanhTiLeDanhMuc } from "@/components/expenses/thanh-ti-le-danh-muc";
import type { ExpenseSummary } from "@/lib/expenses/expense-queries";

afterEach(cleanup);

const TONG = 55_180_000;
const breakdown: ExpenseSummary["breakdown"] = [
  { categoryId: "ads", name: "Quảng cáo", amount: 32_700_000, pct: 0 },
  { categoryId: "fixed", name: "Mặt bằng - cố định", amount: 12_000_000, pct: 0 },
  { categoryId: "shipping", name: "Vận chuyển", amount: 4_200_000, pct: 0 },
  { categoryId: "packaging", name: "Đóng gói", amount: 2_650_000, pct: 0 },
  { categoryId: "other", name: "Khác", amount: 1_800_000, pct: 0 },
  { categoryId: "return_bom", name: "Hoàn/Bom hàng", amount: 1_180_000, pct: 0 },
  { categoryId: "interest", name: "Lãi vay", amount: 650_000, pct: 0 },
];

const paramsCua = (a: HTMLElement) => new URL(a.getAttribute("href") ?? "", "http://x").searchParams;
const chip = (id: string) => document.querySelector<HTMLAnchorElement>(`a[data-chip-danh-muc="${id}"]`)!;

describe("chiaTiLeDoan", () => {
  it("tổng bề rộng đúng 100 dù làm tròn lệch (đoạn cuối nhận phần dư)", () => {
    const w = chiaTiLeDoan([1, 1, 1]);
    expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 10);
    expect(w).toEqual([33.3, 33.3, 33.4]);
  });

  it("bộ số bản mẫu: Σ = 100 và đoạn đầu 59,3", () => {
    const w = chiaTiLeDoan(breakdown.map((b) => b.amount));
    expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 10);
    expect(w[0]).toBe(59.3);
  });

  it("rỗng hoặc tổng 0 ⇒ toàn 0, không chia cho 0", () => {
    expect(chiaTiLeDoan([])).toEqual([]);
    expect(chiaTiLeDoan([0, 0])).toEqual([0, 0]);
  });
});

describe("ThanhTiLeDanhMuc", () => {
  it("chip ghi tên + số tiền + %", () => {
    render(<ThanhTiLeDanhMuc breakdown={breakdown} tong={TONG} dangLoc={[]} sp={{}} />);
    expect(chip("ads").textContent).toBe("Quảng cáo 32.700.000 · 59,3%");
    expect(chip("interest").textContent).toBe("Lãi vay 650.000 · 1,2%");
  });

  it("Σ bề rộng các đoạn trong thanh = 100", () => {
    render(<ThanhTiLeDanhMuc breakdown={breakdown} tong={TONG} dangLoc={[]} sp={{}} />);
    const doan = [...document.querySelectorAll<HTMLElement>("[data-doan-danh-muc]")];
    expect(doan).toHaveLength(7);
    const tong = doan.reduce((t, d) => t + Number.parseFloat(d.style.width), 0);
    expect(tong).toBeCloseTo(100, 5);
  });

  it("đoạn thanh chỉ bấm được từ 768 (pointer-events-none md:pointer-events-auto)", () => {
    render(<ThanhTiLeDanhMuc breakdown={breakdown} tong={TONG} dangLoc={[]} sp={{}} />);
    for (const d of document.querySelectorAll("[data-doan-danh-muc]")) {
      expect(d.className).toContain("pointer-events-none");
      expect(d.className).toContain("md:pointer-events-auto");
    }
  });

  it("chip chưa lọc ⇒ link thêm danh_muc; aria-pressed=false", () => {
    render(<ThanhTiLeDanhMuc breakdown={breakdown} tong={TONG} dangLoc={[]} sp={{ tab: "chi-phi" }} />);
    expect(chip("ads").getAttribute("aria-pressed")).toBe("false");
    expect(paramsCua(chip("ads")).get("danh_muc")).toBe("ads");
  });

  it("chip đang lọc ⇒ aria-pressed=true; bấm lại bỏ riêng danh mục đó, giữ các danh mục khác", () => {
    render(<ThanhTiLeDanhMuc breakdown={breakdown} tong={TONG} dangLoc={["ads", "fixed"]} sp={{ danh_muc: "ads,fixed" }} />);
    expect(chip("ads").getAttribute("aria-pressed")).toBe("true");
    expect(paramsCua(chip("ads")).get("danh_muc")).toBe("fixed");
    expect(paramsCua(chip("shipping")).get("danh_muc")).toBe("ads,fixed,shipping");
  });

  it("bỏ danh mục cuối cùng ⇒ không còn danh_muc trên URL", () => {
    render(<ThanhTiLeDanhMuc breakdown={breakdown} tong={TONG} dangLoc={["ads"]} sp={{ danh_muc: "ads" }} />);
    expect(paramsCua(chip("ads")).has("danh_muc")).toBe(false);
  });

  it("luôn bỏ trang, giữ các tham số khác và kỳ", () => {
    render(
      <ThanhTiLeDanhMuc
        breakdown={breakdown}
        tong={TONG}
        dangLoc={[]}
        sp={{ tab: "so-chi-phi", trang: "4", q: "tiktok", tu: "2026-12-01", den: "2026-12-31" }}
      />,
    );
    const p = paramsCua(chip("ads"));
    expect(p.has("trang")).toBe(false);
    expect(p.get("q")).toBe("tiktok");
    expect(p.get("tu")).toBe("2026-12-01");
    expect(p.get("tab")).toBe("chi-phi");
  });

  it("dòng phí sàn chỉ hiện khi có số", () => {
    render(<ThanhTiLeDanhMuc breakdown={breakdown} tong={TONG} dangLoc={[]} sp={{}} phiSan={27_430_000} />);
    expect(screen.getByText(/Phí sàn 27\.430\.000 ₫ không nằm trong sổ/)).toBeTruthy();
    cleanup();
    render(<ThanhTiLeDanhMuc breakdown={breakdown} tong={TONG} dangLoc={[]} sp={{}} phiSan={null} />);
    expect(screen.queryByText(/Phí sàn/)).toBeNull();
  });

  it("không có danh mục nào ⇒ không vẽ gì", () => {
    const { container } = render(<ThanhTiLeDanhMuc breakdown={[]} tong={0} dangLoc={[]} sp={{}} />);
    expect(container.textContent).toBe("");
  });
});
