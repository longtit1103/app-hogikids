// @vitest-environment jsdom
/**
 * Mức đổi từ 1.000% trở lên: mọi nơi vẽ huy hiệu so kỳ đều hiện "hơn 10 lần" và là một nút mở được số đủ (chạm, bàn
 * phím); trình đọc màn hình đọc số đủ. Quên một nơi vẽ thẳng `huyHieu.chu` thì con số đủ mất hẳn ở nơi đó. Nút này
 * không được lọt vào trong `<a>`/`<button>`, và chạm nó không được bấm luôn hàng chứa.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ONguonDoanhSo } from "@/components/marketing/tong-quan/o-nguon-doanh-so";
import { SoSanhNho } from "@/components/san-pham/danh-sach/dinh-dang-san-pham";
import { HuyHieuSoSanh } from "@/components/tai-chinh/lai-lo/the-so-lai-lo";
import { HuyHieuThayDoi } from "@/components/trang-chu/huy-hieu-thay-doi";
import { TheSo } from "@/components/trang-chu/the-so";
import { huyHieuSoSanh } from "@/lib/tai-chinh/huy-hieu-so-sanh";

afterEach(cleanup);

const html = (e: ReactElement) => renderToStaticMarkup(e);
const LONG_NHAU = "a button, button button, button a, a a";

const theTrangChu = (phanTram: number, onChon = () => {}) => (
  <TheSo
    nhan="Doanh số"
    giaTri="1.000.000 ₫"
    soSanh={{ hienTai: 1_000_000, kyTruoc: 20_000, phanTram }}
    tangLaTot
    dongPhu="TB 100.000 ₫/đơn"
    duongNho={{ hienTai: [1, 2], kyTruoc: null }}
    mau="#000"
    dangChon={false}
    onChon={onChon}
  />
);
const oNguon = (truoc: number) => (
  <ONguonDoanhSo ma="shop-video" ten="Video của shop" href="/marketing?tab=video-shop" doanhSo={50_070} truoc={truoc} don={4} tiTrong={0.1} />
);

describe("huy hiệu so kỳ khi mức đổi quá lớn", () => {
  it.each([
    ["viên thuốc Tài chính, Kênh", <HuyHieuSoSanh key="a" huyHieu={huyHieuSoSanh(50_070, 1_000, true)} />, "▲"],
    ["chữ nhỏ bảng Sản phẩm", <SoSanhNho key="b" nay={50_070} truoc={1_000} />, "▲"],
    ["thẻ Trang chủ, Đơn hàng", <HuyHieuThayDoi key="c" phanTram={4_907} tangLaTot />, "↗"],
  ])("%s: hiện 'hơn 10 lần', chạm mở số đủ, chạm lần nữa đóng", (_ten, e, muiTen) => {
    const h = html(e);
    expect(h).toContain(`<span aria-hidden="true">${muiTen} hơn 10 lần</span>`);
    expect(h).toContain(`<span class="sr-only">${muiTen} 4.907%</span>`);
    render(e);
    const nut = screen.getByRole("button", { name: `${muiTen} 4.907%` });
    expect(screen.queryByRole("tooltip")).toBeNull();
    fireEvent.click(nut);
    expect(screen.getByRole("tooltip").textContent).toBe(`Số đầy đủ: ${muiTen} 4.907%`);
    fireEvent.click(nut);
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("bàn phím: focus là hiện số đủ, Esc đóng", () => {
    render(<HuyHieuThayDoi phanTram={4_907} tangLaTot />);
    fireEvent.focus(screen.getByRole("button"));
    expect(screen.getByRole("tooltip").textContent).toContain("4.907%");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("chạm vào ô số đủ không bấm luôn hàng chứa", () => {
    const bamHang = vi.fn();
    render(
      <div onClick={bamHang}>
        <HuyHieuThayDoi phanTram={4_907} tangLaTot />
      </div>,
    );
    fireEvent.click(screen.getByRole("button"));
    bamHang.mockClear();
    fireEvent.click(screen.getByRole("tooltip"));
    expect(bamHang).not.toHaveBeenCalled();
  });

  it("thẻ Trang chủ: huy hiệu không lồng trong nút chọn chỉ số, chạm nó không đổi chỉ số", () => {
    const onChon = vi.fn();
    const { container } = render(theTrangChu(4_907, onChon));
    expect(container.querySelector(LONG_NHAU)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "↗ 4.907%" }));
    expect(onChon).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /^Doanh số/ }));
    expect(onChon).toHaveBeenCalledTimes(1);
  });

  it("ô nguồn Marketing: huy hiệu không lồng trong link, ô vẫn mở đúng tab; mức thường thì cả ô là link", () => {
    const { container } = render(oNguon(1_000));
    expect(container.querySelector(LONG_NHAU)).toBeNull();
    expect(screen.getByRole("button", { name: "▲ 4.907%" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Video của shop" }).getAttribute("href")).toBe("/marketing?tab=video-shop");
    cleanup();
    render(oNguon(40_000));
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByRole("link").getAttribute("data-nguon")).toBe("shop-video");
  });

  it("thẻ Trang chủ: giảm quá lớn giữ màu xấu; 999,9% và 'Mới' giữ nguyên, không thành nút", () => {
    const giam = html(<HuyHieuThayDoi phanTram={-2_000} tangLaTot />);
    expect(giam).toContain("↘ hơn 10 lần");
    expect(giam).toContain("bg-tq-xau-nen");
    const duoi = html(<HuyHieuThayDoi phanTram={999.9} tangLaTot />);
    expect(duoi).toContain("↗ 999,9%");
    expect(duoi).not.toContain("<button");
    expect(html(<HuyHieuThayDoi phanTram={null} tangLaTot />)).toContain("Mới");
  });
});
