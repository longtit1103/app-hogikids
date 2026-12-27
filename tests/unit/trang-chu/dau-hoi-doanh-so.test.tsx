// @vitest-environment jsdom
/** Dấu hỏi "Doanh số" ở Trang chủ: đứng ngoài nút chọn chỉ số, bấm vào không đổi chỉ số đang chọn. */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TheSo } from "@/components/trang-chu/the-so";
import { TienDiDau } from "@/components/trang-chu/tien-di-dau";
import { CAU_DOANH_SO } from "@/lib/tai-chinh/tu-dien-thuat-ngu";

afterEach(cleanup);

const the = (onChon = () => {}, hoi: string | undefined = CAU_DOANH_SO) => (
  <TheSo
    nhan="Doanh số"
    hoi={hoi}
    giaTri="1.000.000 ₫"
    soSanh={{ hienTai: 1_000_000, kyTruoc: 900_000, phanTram: 11.1 }}
    tangLaTot
    dongPhu="TB 100.000 ₫/đơn"
    duongNho={{ hienTai: [1, 2], kyTruoc: null }}
    mau="#000"
    dangChon={false}
    onChon={onChon}
  />
);

describe("dấu hỏi Doanh số", () => {
  it("thẻ số: không lồng nút trong nút; bấm dấu hỏi mở giải thích, không chọn thẻ", () => {
    const onChon = vi.fn();
    const { container } = render(the(onChon));
    expect(container.querySelector("button button")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Giải thích: Doanh số" }));
    expect(screen.getByRole("tooltip").textContent).toContain("CHƯA trừ voucher shop");
    expect(onChon).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /^Doanh số/ }));
    expect(onChon).toHaveBeenCalledTimes(1);
  });

  it("thẻ không truyền câu giải thích thì không có dấu hỏi", () => {
    render(<div>{the(() => {}, "")}</div>);
    expect(screen.queryByRole("button", { name: /Giải thích/ })).toBeNull();
  });

  it("khối Tiền bán hàng đi đâu có dấu hỏi cạnh dòng Doanh số", () => {
    render(
      <TienDiDau
        choPhepXemLoiLo={false}
        du={{ doanhSo: 100, voucher: 10, giaVon: 40, quangCao: 10, phiSan: 10, vanHanhKhac: 10, chiPhi: 80, thuNhapTaiChinh: 0, loiNhuan: 20, mauSo: 90 }}
      />,
    );
    expect(screen.getByRole("button", { name: "Giải thích: Doanh số" })).toBeTruthy();
  });
});
