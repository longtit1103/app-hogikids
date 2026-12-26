import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/** Trên điện thoại Sản phẩm nằm ở thanh tab dưới nên số "đã bán mà chưa có giá vốn" phải theo ra đó. */
vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

import { BottomTabBar } from "@/components/shell/bottom-tab-bar";

const ve = (soThieu: number, href = ["/", "/don-hang", "/san-pham"]) =>
  renderToStaticMarkup(<BottomTabBar hrefDuocPhep={href} missingCostCount={soThieu} moreOpen={false} onOpenMore={() => {}} />);

describe("số thiếu giá vốn ở tab Sản phẩm", () => {
  it("có mã thiếu ⇒ hiện đúng một số, kèm chữ cho trình đọc màn hình", () => {
    const html = ve(7);
    expect(html.match(/data-slot="so-thieu-gia-von"/g)).toHaveLength(1);
    expect(html).toContain("7 mã đã bán chưa có giá vốn");
  });
  it("0 mã (gồm người thiếu quyền giá vốn) hoặc không vào được Sản phẩm ⇒ không hiện", () => {
    expect(ve(0)).not.toContain("so-thieu-gia-von");
    expect(ve(7, ["/", "/don-hang"])).not.toContain("so-thieu-gia-von");
  });
  it("trên 99 thì rút gọn thành 99+", () => {
    expect(ve(140)).toMatch(/>99\+</);
  });
});
