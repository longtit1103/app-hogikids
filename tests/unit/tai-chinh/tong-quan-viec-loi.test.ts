import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/tai-chinh/doc-viec-can-lam", () => ({
  docViecCanLam: vi.fn(() => Promise.reject(new Error("DB sập"))),
}));
vi.mock("@/lib/tai-chinh/doc-quy-tong-quan", () => ({ docQuyTongQuan: vi.fn(async () => null) }));
vi.mock("@/lib/tai-chinh/doc-lai-lo-tong-quan", () => ({ docLaiLoTongQuan: vi.fn() }));

import { docDuLieuTongQuan, VIEC_KHI_LOI } from "@/lib/tai-chinh/doc-du-lieu-tong-quan";
import type { QuyenTaiChinh } from "@/lib/tai-chinh/quyen-tai-chinh";

import { nguoiDungGia } from "../../helpers/nguoi-dung-gia";

afterEach(() => {
  vi.restoreAllMocks();
});

const Q: QuyenTaiChinh = {
  xemLaiLo: false,
  xemGiaVon: false,
  xemDongTien: false,
  suaDongTien: false,
  xemSoQuy: true,
  suaSoQuy: false,
  xemChiPhi: false,
  suaChiPhi: false,
  suaCaiDat: false,
  xuatDuLieu: false,
  laChuShop: false,
};

describe("Tổng quan — Việc cần làm lỗi", () => {
  it("không reject (UI dùng use()), trả mục đỏ báo lỗi thay vì danh sách rỗng", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const now = new Date("2026-12-15T02:00:00Z");
    const d = await docDuLieuTongQuan({ from: now, to: now }, Q, nguoiDungGia(), now);
    const viec = await d.viec;
    expect(viec).toEqual([...VIEC_KHI_LOI]);
    expect(viec[0].muc).toBe("do");
  });
});
