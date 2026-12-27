import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SanPhamTrenKenh } from "@/components/kenh/mot-kenh/san-pham-tren-kenh";
import type { BangSanPhamKenh } from "@/lib/kenh/kieu-du-lieu-kenh";
import { UNMATCHED_PRODUCT_ID } from "@/lib/reports/san-pham-khong-khop-sku";

const dong = (productId: string, ten: string) => ({
  productId,
  ten,
  sku: null,
  soLuong: 2,
  doanhThu: 200_000,
  lai: 90_000,
  chuaCoGiaVon: false,
  oKenhKhac: [],
});
const bang = (hrefXemTatCa: string | null): BangSanPhamKenh => ({
  dong: [dong("p1", "Áo thun gấu"), dong(UNMATCHED_PRODUCT_ID, "SKU không khớp")],
  demChip: { lai: 2, mong: 0, chay: 2 },
  kenhKhac: [],
  hrefXemTatCa,
});
const ve = (href: string | null) =>
  renderToStaticMarkup(<SanPhamTrenKenh che={false} tenKenh="TikTok" homNay={new Date(2026, 11, 26)} bang={bang(href)} />);

describe("khối Sản phẩm trên kênh — link sang trang Sản phẩm", () => {
  it("vào được ⇒ link tất cả + link từng sản phẩm mang kênh và kỳ; nhóm SKU không khớp không link", () => {
    const html = ve("/san-pham?kenh=tiktok&tu=2026-06-01&den=2026-06-30");
    expect(html).toContain("Xem tất cả ở Sản phẩm ›");
    expect(html).toContain('href="/san-pham?kenh=tiktok&amp;tu=2026-06-01&amp;den=2026-06-30&amp;sp=p1"');
    expect(html).toContain("SKU không khớp");
    expect(html).not.toContain(`sp=${UNMATCHED_PRODUCT_ID}`);
    expect(html).not.toContain("Báo cáo");
  });

  it("không vào được ⇒ chữ thường, không link nào", () => {
    const html = ve(null);
    expect(html).toContain("Áo thun gấu");
    expect(html).not.toContain("/san-pham");
    expect(html).not.toContain("Xem tất cả");
  });
});
