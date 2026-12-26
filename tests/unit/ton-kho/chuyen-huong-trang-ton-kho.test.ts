import { beforeEach, describe, expect, it, vi } from "vitest";

import { nguoiDungGia } from "../../helpers/nguoi-dung-gia";
import type { Quyen } from "@/lib/quyen/danh-muc-quyen";
import type { NguoiDung } from "@/lib/quyen/nguoi-dung-phien";

/** Người dùng phiên mà mock trả về — mỗi test đặt lại. */
let nguoiHienTai: NguoiDung | null = null;

vi.mock("@/lib/quyen/nguoi-dung-phien", async (goc) => ({
  ...(await goc<typeof import("@/lib/quyen/nguoi-dung-phien")>()),
  docNguoiDungPhien: async () => nguoiHienTai,
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
  // Chuyển hướng VĨNH VIỄN bị trình duyệt nhớ lâu dài — địa chỉ này còn để dành dùng lại.
  permanentRedirect: (url: string) => {
    throw new Error(`PERMANENT:${url}`);
  },
}));

import TonKhoPage from "@/app/(app)/ton-kho/page";
import { dichTuTrangTonKho } from "@/app/(app)/ton-kho/dich-chuyen-huong";
import { giaiThamSoSanPham } from "@/lib/san-pham/tham-so-san-pham";

const moTrang = (sp: Record<string, string | string[] | undefined>) => TonKhoPage({ searchParams: Promise.resolve(sp) });

beforeEach(() => {
  nguoiHienTai = nguoiDungGia({ role: "STAFF", quyen: new Set<Quyen>(["san-pham:xem"]) });
});

describe("dichTuTrangTonKho", () => {
  it("không tham số ⇒ cách xem từng cỡ/màu", () => {
    expect(dichTuTrangTonKho({})).toBe("/san-pham?xem=ma");
  });

  it("loc=sap_het ⇒ loc=duoi-nguong; q giữ nguyên", () => {
    expect(dichTuTrangTonKho({ loc: "sap_het" })).toBe("/san-pham?xem=ma&loc=duoi-nguong");
    expect(dichTuTrangTonKho({ q: "BMN07" })).toBe("/san-pham?xem=ma&q=BMN07");
  });

  it("loc lạ và tham số không còn nghĩa bị bỏ", () => {
    const sp = { loc: "thieu_gia_von", trang: "9", sap_xep: "von", chieu: "asc" } as { q?: string; loc?: string };
    expect(dichTuTrangTonKho(sp)).toBe("/san-pham?xem=ma");
  });

  it("đích đọc lại đúng trạng thái ở trang Sản phẩm, q có ký tự đặc biệt không bị vỡ", () => {
    const q = "áo & quần #1?x=y";
    const url = new URL(dichTuTrangTonKho({ q, loc: "sap_het" }), "http://noi-bo");
    expect(url.pathname).toBe("/san-pham");
    const { trangThai, daDungAlias } = giaiThamSoSanPham(Object.fromEntries(url.searchParams), false, []);
    expect(daDungAlias).toBe(false);
    expect(trangThai).toMatchObject({ xem: "ma", tinhTrangMa: "duoi-nguong", q, trang: 1 });
  });
});

describe("trang /ton-kho", () => {
  it("chuyển hướng TẠM sang trang Sản phẩm; tham số lặp lấy giá trị đầu", async () => {
    await expect(moTrang({ q: ["a", "b"], loc: "sap_het", trang: "9" })).rejects.toThrow(
      /^REDIRECT:\/san-pham\?xem=ma&loc=duoi-nguong&q=a$/,
    );
    await expect(moTrang({ loc: ["sap_het", "x"] })).rejects.toThrow(/^REDIRECT:\/san-pham\?xem=ma&loc=duoi-nguong$/);
  });

  it("chưa đăng nhập ⇒ về đăng nhập", async () => {
    nguoiHienTai = null;
    await expect(moTrang({})).rejects.toThrow(/^REDIRECT:\/dang-nhap/);
  });

  it("thiếu san-pham:xem (kể cả còn mã ton-kho:xem cũ) ⇒ không có quyền", async () => {
    nguoiHienTai = nguoiDungGia({ role: "STAFF", quyen: new Set(["ton-kho:xem" as Quyen, "don-hang:xem"]) });
    await expect(moTrang({ loc: "sap_het" })).rejects.toThrow(/^REDIRECT:\/khong-co-quyen/);
  });
});
