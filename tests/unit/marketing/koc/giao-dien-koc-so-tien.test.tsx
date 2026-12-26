// @vitest-environment jsdom
/**
 * Số trên màn hình tab KOC phải đúng là field dữ liệu đã định dạng: lãi, doanh thu, số đơn hoàn theo từng KOC và từng
 * nhóm, lãi trong ngăn chi tiết. Tỉ lệ hoàn KHÔNG gồm đơn hủy; lãi mỗi đơn chia cho MỌI đơn.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { NganChiTietKoc } from "@/components/marketing/koc/ngan-chi-tiet-koc";
import { TabKoc } from "@/components/marketing/koc/tab-koc";
import { formatPercent, formatSoDem, formatVnd } from "@/lib/format";
import { chiTietKocMau, duLieuTabKocMau } from "@/lib/marketing/koc/du-lieu-mau-koc";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
afterEach(cleanup);

const duLieu = duLieuTabKocMau(true);
const ve = () =>
  render(<TabKoc duLieu={duLieu} ky={{ tu: "2026-11-25", den: "2026-12-24" }} hrefDuocPhep={[]} sp={{}} xep="lai" q="" trang={1} />);

/** Số chính của một ô (bỏ dòng chữ nhỏ bên dưới). */
const soO = (dong: Element, cot: string) => dong.querySelector(`td[data-n="${cot}"] > span`)!.firstChild!.textContent;
const tiLe = (tu: number, mau: number) => formatPercent((tu / mau) * 100);
const LAI = "Lãi còn lại (trước quảng cáo)";

describe("số trên bảng KOC", () => {
  it("lãi, doanh thu, số đơn hoàn và tỉ lệ hoàn đúng field của từng người", () => {
    ve();
    for (const k of duLieu.nay.koc) {
      const dong = document.querySelector(`tr[data-koc="${k.koc}"]`)!;
      expect(soO(dong, LAI), k.koc).toBe(formatVnd(k.tien!.lai));
      expect(soO(dong, "Doanh thu"), k.koc).toBe(formatVnd(k.doanhThu));
      expect(soO(dong, "Hoàn"), k.koc).toBe(formatSoDem(k.hoan));
      expect(dong.querySelector('td[data-n="Hoàn"] > span > span')!.textContent, k.koc).toBe(tiLe(k.hoan, k.don));
    }
  });
});

describe("số trên bảng KOC so với đơn không qua KOC", () => {
  const dongNhom = () => [...duLieu.nay.nhom.map((n) => [n.nhom, n] as const), ["tong", duLieu.nay.tong] as const];
  const hang = (ma: string) => document.querySelector(`tr[data-nhom="${ma}"]`)!;

  it("số đơn từng nhóm đúng field, gồm cả hoàn và hủy", () => {
    ve();
    for (const [ma, so] of dongNhom()) expect(soO(hang(ma), "Đơn"), ma).toBe(formatSoDem(so.don));
  });

  it("lãi từng nhóm đúng field", () => {
    ve();
    for (const [ma, so] of dongNhom()) expect(soO(hang(ma), LAI), ma).toBe(formatVnd(so.tien!.lai));
  });

  it("lãi mỗi đơn chia cho mọi đơn của nhóm, gồm cả hoàn và hủy", () => {
    ve();
    for (const [ma, so] of dongNhom()) {
      expect(so.don).toBeGreaterThan(so.donHopLe);
      expect(soO(hang(ma), "Lãi mỗi đơn (trước quảng cáo)"), ma).toBe(formatVnd(so.tien!.lai / so.don));
    }
  });

  it("tỉ lệ hoàn ở nhóm và ở thẻ không gồm đơn hủy", () => {
    ve();
    expect(duLieu.nay.tong.huy).toBeGreaterThan(0);
    for (const [ma, so] of dongNhom()) expect(soO(hang(ma), "Tỉ lệ hoàn"), ma).toBe(tiLe(so.hoan, so.don));
    // Thẻ là của riêng đơn qua KOC.
    const koc = duLieu.nay.nhom.filter((n) => n.nhom.startsWith("koc-"));
    const cong = (f: (n: (typeof koc)[number]) => number) => koc.reduce((s, n) => s + f(n), 0);
    const the = document.querySelectorAll('[data-the="hoan"] > p')[1];
    expect(the.textContent).toBe(tiLe(cong((n) => n.hoan), cong((n) => n.don)));
  });
});

describe("số trong danh sách cần xem lại", () => {
  it("đơn hoàn chia cho MỌI đơn của KOC", () => {
    ve();
    for (const k of duLieu.canXemLai) {
      expect(k.don).toBeGreaterThan(k.donHopLe);
      const dong = document.querySelector(`[data-can-xem="${k.koc}"]`)!;
      expect(dong.textContent, k.koc).toContain(`Hoàn ${k.hoan}/${k.don} đơn (${tiLe(k.hoan, k.don)})`);
    }
  });
});

describe("số trong ngăn chi tiết", () => {
  it("thẻ Hoàn: số đơn hoàn và tỉ lệ trên MỌI đơn của KOC", () => {
    const { nay } = chiTietKocMau(true);
    render(<NganChiTietKoc chiTiet={chiTietKocMau(true)} nhanKy="30 ngày qua" coQuyenGiaVon tiLeHoanChung={0.15} />);
    expect(nay.don).toBeGreaterThan(nay.donHopLe);
    expect(screen.getByText("Hoàn").nextElementSibling!.textContent).toBe(`${nay.hoan} (${tiLe(nay.hoan, nay.don)})`);
  });

  it("lãi đúng field của KOC đang mở", () => {
    const ct = chiTietKocMau(true);
    render(<NganChiTietKoc chiTiet={ct} nhanKy="30 ngày qua" coQuyenGiaVon tiLeHoanChung={0.15} />);
    const nhan = screen.getByText("Lãi còn lại (trước quảng cáo)");
    expect(nhan.nextElementSibling!.textContent).toBe(formatVnd(ct.nay.tien!.lai));
  });
});
