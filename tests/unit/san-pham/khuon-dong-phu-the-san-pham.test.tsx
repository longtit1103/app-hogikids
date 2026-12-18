// @vitest-environment jsdom
/**
 * Khuôn dòng phụ của thẻ sản phẩm (dưới 1024px) và việc từ 1024px giữ y như bảng cũ:
 * lớp Tailwind là hợp đồng bố cục (không đo được pixel trong jsdom), nên khoá thẳng trên DOM thật của một dòng và dòng tổng.
 */
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { HangSanPham, HangTongSanPham } from "@/components/san-pham/danh-sach/hang-san-pham";
import type { TongLoc } from "@/components/san-pham/danh-sach/tong-loc-san-pham";
import type { DongSanPham } from "@/lib/san-pham/kieu-du-lieu-san-pham";

afterEach(cleanup);

// Dòng đủ quyền tối thiểu dựng ngay trong test (không dùng fixture dữ liệu mẫu: tệp đó bị gột khỏi bản public).
const DONG: DongSanPham = {
  id: "sp-1",
  ten: "Váy mẫu",
  danhMuc: "Váy",
  soMa: 2,
  daBan: 10,
  daBanTruoc: 8,
  doanhThu: 1_000_000,
  doanhThuTruoc: 900_000,
  ton: 20,
  tocDo: 0.5,
  conBanDuoc: 40,
  khongBan: null,
  soMaDuoiNguong: 0,
  tuKhoaTim: "vay mau",
  nhan: [],
  giaVonKy: 600_000,
  lai: 400_000,
  laiTruoc: 300_000,
  bien: 0.4,
  laiChuaDu: false,
  giaTriTon: 2_000_000,
  tonThieuGiaVon: false,
  soMaChuaGiaVon: 0,
  giaVonThap: 100_000,
  giaVonCao: 120_000,
};
const TONG: TongLoc = { soSanPham: 1, daBan: 10, doanhThu: 1_000_000, ton: 20, lai: 400_000, laiChuaDu: false };

function dungHang() {
  return render(<HangSanPham d={DONG} chiSoDanhMuc={0} onMo={() => {}} />).container;
}
function dungTong() {
  return render(<HangTongSanPham tong={TONG} day />).container;
}
const lop = (e: Element | null | undefined) => (e?.getAttribute("class") ?? "").split(/\s+/);

describe("khuôn dòng phụ của thẻ sản phẩm", () => {
  it("Đã bán: flex-col dưới 1024px (% ở dòng riêng), từ 1024px flex-row căn phải như bảng cũ", () => {
    const c = dungHang();
    const bao = c.querySelector('[data-sp] [data-o="da-ban"] > div');
    expect(lop(bao)).toEqual(expect.arrayContaining(["flex", "flex-col", "items-start", "lg:flex-row", "lg:justify-end"]));
  });

  it("Doanh thu: cùng khuôn flex-col dưới 1024px, dòng phụ là con trực tiếp (contents); từ 1024px về khối", () => {
    const c = dungHang();
    const bao = c.querySelector('[data-sp] [data-o="doanh-thu"] > div');
    expect(lop(bao)).toEqual(expect.arrayContaining(["flex", "flex-col", "items-start", "gap-y-0.5", "lg:block"]));
    const boc = bao?.querySelector(":scope > div");
    expect(lop(boc)).toEqual(expect.arrayContaining(["contents", "lg:block"]));
    expect(boc?.querySelector("[data-tone]")).not.toBeNull();
  });

  it("dòng tổng: ô giữ chỗ 'Còn bán được' chỉ hiện từ 1024px", () => {
    const c = dungTong();
    expect(lop(c.querySelector('[data-tong] [data-o="con"]'))).toEqual(expect.arrayContaining(["hidden", "lg:block"]));
  });
});
