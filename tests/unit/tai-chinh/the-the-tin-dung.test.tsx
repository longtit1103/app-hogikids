// @vitest-environment jsdom
/**
 * Thẻ một thẻ tín dụng của tab Vay & nợ: trạng thái kỳ sao kê (màu + chữ), "Trả thẻ" mở form ghi tiền điền sẵn,
 * "Nhập sao kê PDF" chỉ chủ shop, "?" dư nợ động theo neo sao kê, dải vàng hoá đơn TikTok trễ.
 * Hôm nay 15/12/2026; MB: dư nợ 12.450.000, sao kê 20/11 = 9.800.000, phải trả 24.000.000 hạn 20/12.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, replace: () => {}, push: () => {} }) }));
vi.mock("@/lib/actions/the-tin-dung", () => ({
  taoThe: vi.fn(),
  suaThe: vi.fn(),
  dongThe: vi.fn(),
  xoaThe: vi.fn(),
  ganNenTang: vi.fn(),
  xoaGanNenTang: vi.fn(),
}));
vi.mock("@/lib/actions/chot-sao-ke", () => ({ chotSaoKe: vi.fn() }));
vi.mock("@/lib/actions/uoc-tinh-sao-ke", () => ({ docUocTinhSaoKe: vi.fn() }));
vi.mock("@/lib/actions/sao-ke-the", () => ({ xemTruocSaoKeThe: vi.fn(), chotSaoKeTuPdf: vi.fn() }));

import { NguCanhGhiNhanh, type GiaTriGhiNhanh } from "@/components/tai-chinh/ghi-nhanh-ngu-canh";
import { TheTheTinDung, type TheTheTinDungProps } from "@/components/tai-chinh/vay-no/the-the-tin-dung";
import { TU_DIEN } from "@/lib/tai-chinh/tu-dien-thuat-ngu";

import { HOM_NAY, theTinDung, vn } from "./mau-vay-no";

afterEach(cleanup);

const CHU_SHOP = { suaSoQuy: true, laChuShop: true };
const NHAN_VIEN_SUA = { suaSoQuy: true, laChuShop: false };
const NHAN_VIEN_XEM = { suaSoQuy: false, laChuShop: false };

function dung(p: Partial<TheTheTinDungProps> = {}, ghiNhanh?: Partial<GiaTriGhiNhanh>) {
  const gia: GiaTriGhiNhanh = { moForm: vi.fn(), duocMo: () => true, ...ghiNhanh };
  render(
    <NguCanhGhiNhanh.Provider value={gia}>
      <TheTheTinDung the={theTinDung()} quyen={CHU_SHOP} daBat mocM="2026-10-15" homNay={HOM_NAY} {...p} />
    </NguCanhGhiNhanh.Provider>,
  );
  return gia;
}

describe("TheTheTinDung — trạng thái kỳ", () => {
  it("phải trả: chữ 'Phải trả … · hạn dd/MM · còn N ngày' + lớp cam", () => {
    dung();
    const nhan = screen.getByTestId("the-trang-thai-ky");
    expect(nhan.textContent).toBe("Phải trả 24.000.000 ₫ · hạn 20/12 · còn 5 ngày");
    expect(nhan.className).toContain("text-warning");
  });

  it("quá hạn ⇒ lớp đỏ + 'quá hạn từ dd/MM'; đến hạn hôm nay có chữ riêng", () => {
    dung({ the: theTinDung({ phaiTra: { nghiaVuKy: 5_000_000, phanTruoc: null, phanMoi: { soTien: 5_000_000, hanTra: vn("2026-12-12"), quaHan: true, denHanHomNay: false } } }) });
    expect(screen.getByTestId("the-trang-thai-ky").textContent).toBe("Phải trả 5.000.000 ₫ · quá hạn từ 12/12");
    expect(screen.getByTestId("the-trang-thai-ky").className).toContain("text-error");
    cleanup();
    dung({ the: theTinDung({ phaiTra: { nghiaVuKy: 5_000_000, phanTruoc: null, phanMoi: { soTien: 5_000_000, hanTra: HOM_NAY, quaHan: false, denHanHomNay: true } } }) });
    expect(screen.getByTestId("the-trang-thai-ky").textContent).toBe("Phải trả 5.000.000 ₫ · đến hạn hôm nay");
  });

  it("kỳ gồm hai phần ⇒ tổng ở nhãn, mỗi phần một dòng", () => {
    dung({
      the: theTinDung({
        phaiTra: {
          nghiaVuKy: 5_000_000,
          phanTruoc: { soTien: 2_000_000, hanTra: vn("2026-12-12"), quaHan: true, denHanHomNay: false },
          phanMoi: { soTien: 3_000_000, hanTra: vn("2026-12-20"), quaHan: false, denHanHomNay: false },
        },
      }),
    });
    expect(screen.getByTestId("the-trang-thai-ky").textContent).toBe("Phải trả 5.000.000 ₫");
    expect(screen.getByText("2.000.000 ₫ · quá hạn từ 12/12")).toBeTruthy();
    expect(screen.getByText("3.000.000 ₫ · hạn 20/12 · còn 5 ngày")).toBeTruthy();
  });

  it("đã trả đủ ⇒ xanh, không 'Phải trả'; chưa có kỳ ⇒ 'Chưa có kỳ sao kê'", () => {
    dung({ the: theTinDung({ phaiTra: { nghiaVuKy: 0, phanTruoc: null, phanMoi: null } }) });
    expect(screen.getByTestId("the-trang-thai-ky").textContent).toBe("Đã trả đủ kỳ 20/11");
    expect(screen.getByTestId("the-trang-thai-ky").className).toContain("text-tq-tot-chu");
    cleanup();
    dung({ the: theTinDung({ phaiTra: null }) });
    expect(screen.getByTestId("the-trang-thai-ky").textContent).toBe("Chưa có kỳ sao kê");
  });

  it("nhắc chốt sao kê + 'chưa có neo' khi chưa có dư nợ", () => {
    dung({ the: theTinDung({ chuaChotKyGanNhat: true, duNo: null, phaiTra: null, kyGanNhat: null }) });
    expect(screen.getByTestId("the-nhac-chot-sao-ke")).toBeTruthy();
    expect(screen.getByText("chưa có neo")).toBeTruthy();
  });
});

describe("TheTheTinDung — Trả thẻ / Nhập sao kê PDF", () => {
  it("'Trả thẻ' mở form tiền RA, kind CARD_PAY, điền sẵn thẻ + số phải trả", () => {
    const gia = dung();
    fireEvent.click(screen.getByRole("button", { name: "Trả thẻ" }));
    expect(gia.moForm).toHaveBeenCalledWith({ loai: "tien", chieu: "RA", kind: "CARD_PAY", cardId: "mb", soTien: 24_000_000 });
  });

  it("đã trả đủ ⇒ vẫn có 'Trả thẻ' nhưng không điền số tiền", () => {
    const gia = dung({ the: theTinDung({ phaiTra: { nghiaVuKy: 0, phanTruoc: null, phanMoi: null } }) });
    fireEvent.click(screen.getByRole("button", { name: "Trả thẻ" }));
    expect(gia.moForm).toHaveBeenCalledWith({ loai: "tien", chieu: "RA", kind: "CARD_PAY", cardId: "mb" });
  });

  it("form không mở được (duocMo=false) hoặc chưa bật theo dõi nợ hoặc không quyền sửa ⇒ không nút", () => {
    dung({}, { duocMo: () => false });
    expect(screen.queryByRole("button", { name: "Trả thẻ" })).toBeNull();
    cleanup();
    dung({ daBat: false });
    expect(screen.queryByRole("button", { name: "Trả thẻ" })).toBeNull();
    cleanup();
    dung({ quyen: NHAN_VIEN_XEM });
    expect(screen.queryByRole("button", { name: "Trả thẻ" })).toBeNull();
  });

  it("thẻ đã đóng còn dư nợ > 0 vẫn trả được; đóng + hết nợ thì không", () => {
    dung({ the: theTinDung({ closedAt: vn("2026-10-01"), duNo: 400_000, phaiTra: null }) });
    expect(screen.getByRole("button", { name: "Trả thẻ" })).toBeTruthy();
    cleanup();
    dung({ the: theTinDung({ closedAt: vn("2026-10-01"), duNo: 0, phaiTra: null }) });
    expect(screen.queryByRole("button", { name: "Trả thẻ" })).toBeNull();
  });

  it("'Nhập sao kê PDF' CHỈ chủ shop, đã bật, thẻ còn mở", () => {
    dung();
    expect(screen.getByRole("button", { name: "Nhập sao kê PDF" })).toBeTruthy();
    cleanup();
    dung({ quyen: NHAN_VIEN_SUA });
    expect(screen.queryByRole("button", { name: "Nhập sao kê PDF" })).toBeNull();
    expect(screen.getByRole("button", { name: "Trả thẻ" })).toBeTruthy();
    cleanup();
    dung({ daBat: false });
    expect(screen.queryByRole("button", { name: "Nhập sao kê PDF" })).toBeNull();
  });
});

describe("TheTheTinDung — dấu '?' dư nợ và dải vàng", () => {
  it("'?' dư nợ tách neo sao kê + phát sinh", () => {
    dung();
    fireEvent.click(screen.getByRole("button", { name: "Giải thích: Dư nợ ước tính của thẻ" }));
    const cau = screen.getByRole("tooltip").textContent ?? "";
    expect(cau).toContain("20/11");
    expect(cau).toContain("9.800.000 ₫");
    expect(cau).toContain("2.650.000 ₫");
  });

  it("thẻ chưa có neo ⇒ câu chung du-no-the-uoc-tinh", () => {
    dung({ the: theTinDung({ kyGanNhat: null, duNo: null }) });
    fireEvent.click(screen.getByRole("button", { name: "Giải thích: Dư nợ ước tính của thẻ" }));
    expect(screen.getByRole("tooltip").textContent).toBe(TU_DIEN["du-no-the-uoc-tinh"]);
  });

  it("thẻ gánh TikTok Ads ⇒ câu '?' thêm hoá đơn TikTok", () => {
    dung({ the: theTinDung({ nenTangDangGan: ["TIKTOK_ADS"] }) });
    fireEvent.click(screen.getByRole("button", { name: "Giải thích: Dư nợ ước tính của thẻ" }));
    expect(screen.getByRole("tooltip").textContent).toContain("hoá đơn");
  });

  it("dải vàng hoá đơn TikTok trễ hiện đúng ngày khi được truyền", () => {
    dung({ canhBaoHoaDonTiktok: { tuNgay: "2026-12-13" } });
    expect(screen.getByTestId("the-canh-bao-hoa-don-tiktok").textContent).toContain("từ 13/12");
    cleanup();
    dung();
    expect(screen.queryByTestId("the-canh-bao-hoa-don-tiktok")).toBeNull();
  });

  it("thiếu provider ghi nhanh ⇒ không ném, không có nút Trả thẻ", () => {
    render(<TheTheTinDung the={theTinDung()} quyen={CHU_SHOP} daBat mocM="2026-10-15" homNay={HOM_NAY} />);
    expect(screen.queryByRole("button", { name: "Trả thẻ" })).toBeNull();
  });
});
