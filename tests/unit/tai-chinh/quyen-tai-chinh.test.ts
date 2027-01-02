/**
 * Quyền trang Tài chính mới: ma trận tab ↔ quyền, mục "+ Ghi" theo cổng thật của action, trường dữ liệu
 * form chỉ nạp khi có quyền GHI form dùng nó (spec §2).
 */
import { describe, expect, it } from "vitest";

import { nguoiDungGia } from "../../helpers/nguoi-dung-gia";
import type { Quyen } from "@/lib/quyen/danh-muc-quyen";
import {
  mucGhiNhanhDuocMo,
  quyenTaiChinh,
  quyenTruongGhiNhanh,
  tabDuocXem,
} from "@/lib/tai-chinh/quyen-tai-chinh";

const nhanVien = (...quyen: Quyen[]) => quyenTaiChinh(nguoiDungGia({ role: "STAFF", quyen: new Set(quyen) }));
const chuShop = quyenTaiChinh(nguoiDungGia());
const BAT = { daBat: true, soTheMo: 2, soPhieuConNo: 1 };

describe("tabDuocXem", () => {
  it("chủ shop thấy đủ 5 tab theo thứ tự", () => {
    expect(tabDuocXem(chuShop)).toEqual(["tong-quan", "loi-lo", "tien", "vay-no", "chi-phi"]);
  });

  it("chỉ chi-phi ⇒ chỉ Sổ chi phí", () => {
    expect(tabDuocXem(nhanVien("chi-phi:xem", "chi-phi:sua"))).toEqual(["chi-phi"]);
  });

  it("chỉ dòng tiền xem ⇒ chỉ Tiền & quỹ", () => {
    expect(tabDuocXem(nhanVien("tai-chinh-dong-tien:xem"))).toEqual(["tien"]);
  });

  it("chỉ sổ quỹ xem ⇒ Tổng quan, Tiền & quỹ, Vay & nợ", () => {
    expect(tabDuocXem(nhanVien("tai-chinh-so-quy:xem"))).toEqual(["tong-quan", "tien", "vay-no"]);
  });

  it("Lãi/Lỗ cần cả quyền giá vốn", () => {
    expect(tabDuocXem(nhanVien("tai-chinh-loi-lo:xem", "gia-von-loi-nhuan:xem"))).toEqual(["tong-quan", "loi-lo"]);
    expect(tabDuocXem(nhanVien("tai-chinh-loi-lo:xem"))).toEqual([]);
  });
});

describe("mucGhiNhanhDuocMo", () => {
  it("chủ shop + đã bật + 2 thẻ + 1 phiếu ⇒ đủ 6 mục đúng thứ tự", () => {
    expect(mucGhiNhanhDuocMo(chuShop, BAT)).toEqual([
      "chi-phi",
      "tien-vao",
      "tien-ra",
      "tra-the",
      "tra-tien-hang",
      "chot-so-du",
    ]);
  });

  it("chưa bật nợ phải trả ⇒ không Trả thẻ, không Trả tiền hàng", () => {
    expect(mucGhiNhanhDuocMo(chuShop, { ...BAT, daBat: false })).toEqual(["chi-phi", "tien-vao", "tien-ra", "chot-so-du"]);
  });

  it("không thẻ mở / không phiếu còn nợ ⇒ ẩn mục tương ứng", () => {
    expect(mucGhiNhanhDuocMo(chuShop, { daBat: true, soTheMo: 0, soPhieuConNo: 0 })).not.toContain("tra-the");
    expect(mucGhiNhanhDuocMo(chuShop, { daBat: true, soTheMo: 0, soPhieuConNo: 0 })).not.toContain("tra-tien-hang");
  });

  it("nhân viên so-quy:sua + đã bật + có phiếu ⇒ CÓ Trả tiền hàng (cổng traTienNhaCungCap), không mục cần dòng tiền", () => {
    expect(mucGhiNhanhDuocMo(nhanVien("tai-chinh-so-quy:xem", "tai-chinh-so-quy:sua"), BAT)).toEqual(["tra-tien-hang"]);
  });

  it("nhân viên chi phí ⇒ chỉ mục Chi phí; chỉ dòng tiền sửa (không sổ quỹ) ⇒ không Trả thẻ, không Chốt số dư", () => {
    expect(mucGhiNhanhDuocMo(nhanVien("chi-phi:xem", "chi-phi:sua"), BAT)).toEqual(["chi-phi"]);
    expect(mucGhiNhanhDuocMo(nhanVien("tai-chinh-dong-tien:xem", "tai-chinh-dong-tien:sua"), BAT)).toEqual([
      "tien-vao",
      "tien-ra",
    ]);
  });

  it("dòng tiền sửa + sổ quỹ xem ⇒ có Chốt số dư nhưng không Trả thẻ (cần sổ quỹ sửa)", () => {
    expect(
      mucGhiNhanhDuocMo(nhanVien("tai-chinh-dong-tien:xem", "tai-chinh-dong-tien:sua", "tai-chinh-so-quy:xem"), BAT),
    ).toEqual(["tien-vao", "tien-ra", "chot-so-du"]);
  });
});

describe("quyenTruongGhiNhanh", () => {
  const dung = (r: Record<string, boolean>) =>
    Object.entries(r)
      .filter(([, v]) => v)
      .map(([k]) => k)
      .sort();

  it("vai chi-phi:sua ⇒ chỉ categories, channels; đã bật ⇒ thêm mốc khoá sổ chi phí (không phải mocM của Sổ quỹ)", () => {
    const q = nhanVien("chi-phi:xem", "chi-phi:sua");
    expect(dung(quyenTruongGhiNhanh(q, false))).toEqual(["categories", "channels"]);
    expect(dung(quyenTruongGhiNhanh(q, true))).toEqual(["categories", "channels", "coHoSoViShopeeAds", "mocKhoaSoChiPhi"]);
  });

  it("chi-phi:sua + so-quy:sua ⇒ thêm theTruThe; đã bật ⇒ thêm phiếu/vân tay/mốc M", () => {
    const q = nhanVien("chi-phi:xem", "chi-phi:sua", "tai-chinh-so-quy:xem", "tai-chinh-so-quy:sua");
    expect(dung(quyenTruongGhiNhanh(q, false))).toEqual(["categories", "channels", "theTruThe"]);
    expect(dung(quyenTruongGhiNhanh(q, true))).toEqual(["categories", "channels", "coHoSoViShopeeAds", "mocKhoaSoChiPhi", "mocM", "noiNo", "phieu", "theTruThe", "vanTay"]);
  });

  it("dòng tiền sửa + sổ quỹ sửa ⇒ loans/soTietKiem/d0/noPhaiTra + chotThangTruoc", () => {
    const q = nhanVien("tai-chinh-dong-tien:xem", "tai-chinh-dong-tien:sua", "tai-chinh-so-quy:xem", "tai-chinh-so-quy:sua");
    expect(dung(quyenTruongGhiNhanh(q, false))).toEqual(["chotThangTruoc", "d0", "loans", "noPhaiTra", "soTietKiem"]);
  });

  it("dòng tiền sửa + sổ quỹ chỉ xem ⇒ chỉ chotThangTruoc", () => {
    const q = nhanVien("tai-chinh-dong-tien:xem", "tai-chinh-dong-tien:sua", "tai-chinh-so-quy:xem");
    expect(dung(quyenTruongGhiNhanh(q, true))).toEqual(["chotThangTruoc"]);
  });

  it("chủ shop đã bật ⇒ mọi trường", () => {
    expect(Object.values(quyenTruongGhiNhanh(chuShop, true)).every(Boolean)).toBe(true);
  });
});
