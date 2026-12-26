/**
 * Một trường phụ của nút "+ Ghi" đọc lỗi KHÔNG được tắt cả nút: loader vẫn trả dữ liệu, chỉ bỏ mục menu cần đúng
 * trường hỏng (danh mục ⇒ bỏ "Chi phí"; chốt tháng trước ⇒ bỏ "Chốt số dư").
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const loi = vi.hoisted(() => ({ danhMuc: false, khoanVay: false, chot: false }));
const hong = () => Promise.reject(new Error("DB sập"));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    expenseCategory: { findMany: vi.fn(() => (loi.danhMuc ? hong() : Promise.resolve([{ id: "c1", name: "Ship" }]))) },
    channel: { findMany: vi.fn(async () => []) },
  },
}));
vi.mock("@/lib/no-phai-tra/cong-bat-no-phai-tra", () => ({ docMocM: vi.fn(async () => null) }));
vi.mock("@/lib/no-phai-tra/lua-chon-dong-tien-no", () => ({ docLuaChonDongTienNo: vi.fn(async () => null) }));
vi.mock("@/lib/no-phai-tra/phieu-nhap-no-queries", () => ({ docPhieuConNo: vi.fn(async () => []), vanTayPhieuConNo: vi.fn(() => "") }));
vi.mock("@/lib/no-phai-tra/the-tin-dung-queries", () => ({ docTheKemTrangThai: vi.fn(async () => []) }));
vi.mock("@/lib/so-quy/khoan-vay-queries", () => ({ listKhoanVay: vi.fn(() => (loi.khoanVay ? hong() : Promise.resolve([]))) }));
vi.mock("@/lib/so-quy/so-quy-queries", () => ({ ngayMoSo: vi.fn(async () => null) }));
vi.mock("@/lib/tiet-kiem/so-tiet-kiem-queries", () => ({ listSoTietKiem: vi.fn(async () => []) }));
vi.mock("@/lib/tai-chinh/doc-chot-thang-truoc", () => ({ docChotThangTruoc: vi.fn(() => (loi.chot ? hong() : Promise.resolve(null))) }));

import { docDuLieuGhiNhanh } from "@/lib/tai-chinh/doc-du-lieu-ghi-nhanh";
import type { QuyenTaiChinh } from "@/lib/tai-chinh/quyen-tai-chinh";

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
const NOW = new Date("2026-12-15T02:00:00Z");

afterEach(() => {
  Object.assign(loi, { danhMuc: false, khoanVay: false, chot: false });
  vi.restoreAllMocks();
});

describe("docDuLieuGhiNhanh — lỗi từng trường", () => {
  it("khoản vay lỗi ⇒ vẫn trả dữ liệu, giữ đủ mục, loans null", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    loi.khoanVay = true;
    const du = await docDuLieuGhiNhanh(CHU, NOW);
    expect(du.loans).toBeNull();
    expect(du.muc).toEqual(["chi-phi", "tien-vao", "tien-ra", "chot-so-du"]);
  });

  it("danh mục lỗi ⇒ bỏ mục Chi phí; chốt tháng trước lỗi ⇒ bỏ mục Chốt số dư", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    loi.danhMuc = true;
    loi.chot = true;
    const du = await docDuLieuGhiNhanh(CHU, NOW);
    expect(du.muc).toEqual(["tien-vao", "tien-ra"]);
  });
});
