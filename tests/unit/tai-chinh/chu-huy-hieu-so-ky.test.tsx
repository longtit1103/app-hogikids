/**
 * Mức đổi từ 1.000% trở lên: mọi nơi vẽ huy hiệu so kỳ đều hiện "hơn 10 lần", số đủ nằm ở `title` và chữ cho trình
 * đọc màn hình. Quên một nơi vẽ thẳng `huyHieu.chu` thì con số đủ mất hẳn ở nơi đó.
 */
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SoSanhNho } from "@/components/san-pham/danh-sach/dinh-dang-san-pham";
import { HuyHieuSoSanh } from "@/components/tai-chinh/lai-lo/the-so-lai-lo";
import { HuyHieuThayDoi } from "@/components/trang-chu/huy-hieu-thay-doi";
import { huyHieuSoSanh } from "@/lib/tai-chinh/huy-hieu-so-sanh";

const html = (e: ReactElement) => renderToStaticMarkup(e);

describe("huy hiệu so kỳ khi mức đổi quá lớn", () => {
  it.each([
    ["viên thuốc Tài chính, Kênh", <HuyHieuSoSanh key="a" huyHieu={huyHieuSoSanh(50_070, 1_000, true)} />, "▲"],
    ["chữ nhỏ bảng Sản phẩm", <SoSanhNho key="b" nay={50_070} truoc={1_000} />, "▲"],
    ["thẻ Trang chủ, Đơn hàng", <HuyHieuThayDoi key="c" phanTram={4_907} tangLaTot />, "↗"],
  ])("%s: hiện 'hơn 10 lần', số đủ ở title và chữ đọc màn hình", (_ten, e, muiTen) => {
    const h = html(e);
    expect(h).toContain(`<span aria-hidden="true">${muiTen} hơn 10 lần</span>`);
    expect(h).toContain(`title="${muiTen} 4.907%"`);
    expect(h).toContain(`<span class="sr-only">${muiTen} 4.907%</span>`);
  });

  it("thẻ Trang chủ: giảm quá lớn giữ màu xấu; 999,9% và 'Mới' giữ nguyên", () => {
    const giam = html(<HuyHieuThayDoi phanTram={-2_000} tangLaTot />);
    expect(giam).toContain("↘ hơn 10 lần");
    expect(giam).toContain("bg-tq-xau-nen");
    const duoi = html(<HuyHieuThayDoi phanTram={999.9} tangLaTot />);
    expect(duoi).toContain("↗ 999,9%");
    expect(duoi).not.toContain("title=");
    expect(html(<HuyHieuThayDoi phanTram={null} tangLaTot />)).toContain("Mới");
  });
});
