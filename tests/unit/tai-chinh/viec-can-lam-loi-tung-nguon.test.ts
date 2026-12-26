/**
 * Một nguồn phụ của "Việc cần làm" đọc lỗi KHÔNG được xoá cả danh sách: mục đỏ nêu đúng nguồn hỏng, các việc khác
 * (vd câu nhắc giá vốn từ tín hiệu đã đọc được) vẫn hiện — dải vàng trên trang Tài chính đã nhường chỗ cho danh sách.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/nhac-viec/doc-tin-hieu-nhac-viec", () => ({
  docTinHieuNhacViec: vi.fn(async () => ({
    lechGiaVon: { soLech: 3, mocLuc: null, gioTruoc: null, muc: "co-lech" },
    soKhoanVayCoKyCho: 0,
    phieuNhapChuaGhi: { soChoDuyet: 0, soViecHauKiem: 0, mocLuc: null, muc: "khop", ghiVaoSoNo: false },
    canhBaoSapCanQuy: null,
  })),
}));
vi.mock("@/lib/so-quy/khoan-vay-queries", () => ({ listKhoanVay: vi.fn(() => Promise.reject(new Error("DB sập"))) }));
vi.mock("@/lib/no-phai-tra/cong-bat-no-phai-tra", () => ({ docMocM: vi.fn(async () => null) }));
vi.mock("@/lib/no-phai-tra/the-tin-dung-queries", () => ({ docTheKemTrangThai: vi.fn(async () => []) }));
vi.mock("@/lib/tai-chinh/doc-chot-thang-truoc", () => ({ thangTruocChuaChot: vi.fn(async () => null) }));

import { docViecCanLam } from "@/lib/tai-chinh/doc-viec-can-lam";
import type { QuyenTaiChinh } from "@/lib/tai-chinh/quyen-tai-chinh";

import { nguoiDungGia } from "../../helpers/nguoi-dung-gia";

afterEach(() => {
  vi.restoreAllMocks();
});

const CHU: QuyenTaiChinh = {
  xemLaiLo: true,
  xemGiaVon: true,
  xemDongTien: true,
  suaDongTien: true,
  xemSoQuy: true,
  suaSoQuy: true,
  xemChiPhi: true,
  suaChiPhi: true,
  suaCaiDat: true,
  xuatDuLieu: true,
  laChuShop: true,
};

describe("docViecCanLam — lỗi từng nguồn", () => {
  it("khoản vay lỗi ⇒ mục đỏ 'Không đọc được khoản vay' đứng đầu, việc giá vốn vẫn còn", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const nd = nguoiDungGia({
      quyen: new Set(["san-pham:xem", "san-pham:sua", "gia-von-loi-nhuan:xem"]) as never,
    });
    const ds = await docViecCanLam(nd, CHU, new Date("2026-12-15T02:00:00Z"));
    expect(ds[0]).toMatchObject({ khoa: "viec-can-lam:loi-nguon", muc: "do", cauChinh: "Không đọc được khoản vay" });
    expect(ds.some((v) => v.khoa.startsWith("gia-von"))).toBe(true);
  });
});
