/**
 * Bản nháp ô nhập của ngăn kéo (hàm thuần): ô giá vốn để TRỐNG = giữ số cũ và KHÔNG gửi; gõ 0 = xoá giá vốn (gửi 0);
 * ô ngưỡng để trống = về mặc định (gửi null). Mỗi trường gửi đi kèm giá trị gốc lúc mở ngăn kéo.
 */
import { describe, expect, it } from "vitest";

import { dauVaoLuuTuNhap, docSoNhap, tomTatBanNhap, trangThaiGiaVon, trangThaiNguong, type MaNhap } from "@/components/san-pham/ngan-keo/ban-nhap-ngan-keo";
import { kyTuUrlTrang, taiChiTietQuaFetch, urlChiTietSanPham } from "@/components/san-pham/ngan-keo/tai-chi-tiet-qua-fetch";
import { tomTatDienNhanh, nhomTheoSanPham } from "@/components/san-pham/ngan-keo/tinh-dien-nhanh-ngan-keo";

const MA: MaNhap[] = [
  { variantId: "a", nguong: null, giaVon: 76_000 },
  { variantId: "b", nguong: 8, giaVon: 0 },
];

describe("docSoNhap", () => {
  it("nhận dấu chấm nghìn, dấu phẩy, đơn vị đ; từ chối chữ, số âm, số thập phân, vượt trần", () => {
    expect(docSoNhap("85.000", 1e9)).toEqual({ loai: "so", v: 85_000 });
    expect(docSoNhap("85,000 đ", 1e9)).toEqual({ loai: "so", v: 85_000 });
    expect(docSoNhap("  ", 1e9)).toEqual({ loai: "rong" });
    for (const x of ["abc", "-5", "1.5", "12,34", "1000000001"]) expect(docSoNhap(x, 1e9).loai).toBe("loi");
  });
});

describe("ô giá vốn", () => {
  it("để trống = giữ số cũ: không gửi, không đổi, nhưng báo 'xoaTrang' khi mã đang có giá vốn", () => {
    expect(trangThaiGiaVon(MA[0], "")).toMatchObject({ daSua: true, gui: false, doi: false, xoaTrang: true });
    expect(trangThaiGiaVon(MA[1], "")).toMatchObject({ gui: false, xoaTrang: false });
  });
  it("gõ 0 trên mã đang có giá vốn = xoá giá vốn: GỬI 0", () => {
    expect(trangThaiGiaVon(MA[0], "0")).toMatchObject({ gui: true, doi: true, giaTri: 0 });
  });
  it("gõ đúng số cũ = không đổi", () => {
    expect(trangThaiGiaVon(MA[0], "76.000")).toMatchObject({ gui: false, doi: false });
  });
  it("bản che (mã không có giaVon) bỏ qua mọi chữ ở ô giá vốn", () => {
    expect(trangThaiGiaVon({ variantId: "c", nguong: null }, "5")).toMatchObject({ daSua: false, gui: false });
  });
});

describe("ô ngưỡng", () => {
  it("trống = về mặc định (gửi null) khi đang có ngưỡng riêng; không gửi khi đã là mặc định", () => {
    expect(trangThaiNguong(MA[1], "")).toMatchObject({ gui: true, giaTri: null });
    expect(trangThaiNguong(MA[0], "")).toMatchObject({ gui: false });
  });
});

describe("tomTatBanNhap + dauVaoLuuTuNhap", () => {
  it("chỉ mã có ô đổi thật đi vào lời gọi, mỗi trường kèm giá trị gốc; ô trống không sinh costPrice", () => {
    const nhap = { a: { von: "80.000" }, b: { von: "", nguong: "3" } };
    const dv = dauVaoLuuTuNhap("sp", MA, nhap);
    expect(dv).toEqual({
      productId: "sp",
      dong: [
        { variantId: "a", costPrice: 80_000, costPriceGoc: 76_000 },
        { variantId: "b", lowStockThreshold: 3, lowStockThresholdGoc: 8 },
      ],
    });
    expect(JSON.stringify(dv.dong[1])).not.toContain("costPrice");
  });
  it("gõ 0 đếm số mã sẽ thành chưa có giá vốn; ô lỗi chặn lưu", () => {
    expect(tomTatBanNhap(MA, { a: { von: "0" } })).toMatchObject({ soDoi: 1, soSeThanhChuaCo: 1, coLoi: false });
    expect(tomTatBanNhap(MA, { a: { von: "abc" } }).coLoi).toBe(true);
  });
  it("không có thay đổi ⇒ không có dòng nào", () => {
    expect(dauVaoLuuTuNhap("sp", MA, { a: { von: "76000" } }).dong).toEqual([]);
  });
});

describe("cầu nối chi tiết", () => {
  it("chép tu/den/range đầu tiên của URL trang vào lời gọi", () => {
    expect(kyTuUrlTrang("?kenh=shopee&tu=2026-12-01&den=2026-12-10&range=custom&tu=x")).toEqual({ tu: "2026-12-01", den: "2026-12-10", range: "custom" });
    expect(kyTuUrlTrang("?kenh=shopee")).toEqual({});
    const u = new URL(urlChiTietSanPham({ sp: "sp07", kenh: "shopee", tu: "2026-12-01", den: "2026-12-10", range: "custom" }), "http://x");
    expect(u.pathname).toBe("/api/san-pham/chi-tiet");
    expect(Object.fromEntries(u.searchParams)).toEqual({ sp: "sp07", kenh: "shopee", tu: "2026-12-01", den: "2026-12-10", range: "custom" });
  });
  it("lỗi HTTP ⇒ từ chối (giao diện hiện 'Thử lại')", async () => {
    const goi = (async () => new Response("x", { status: 500 })) as typeof fetch;
    await expect(taiChiTietQuaFetch(goi)({ sp: "a", kenh: "tat-ca" })).rejects.toThrow();
  });
});

describe("điền nhanh (thuần)", () => {
  const ds = [
    { productId: "p1", tenSanPham: "A", variantId: "a", sku: "A1", nhan: "S", giaBan: 100, daBan: 10 },
    { productId: "p1", tenSanPham: "A", variantId: "b", sku: "A2", nhan: "M", giaBan: 100, daBan: 3 },
    { productId: "p2", tenSanPham: "B", variantId: "c", sku: "B1", nhan: "S", giaBan: 100, daBan: 0 },
  ];
  it("đã điền = ô > 0; 0 và trống không tính; lãi giảm = Σ đã bán × giá mới; gom theo sản phẩm", () => {
    const t = tomTatDienNhanh(ds, { a: "50", b: "0", c: "7" });
    expect(t).toMatchObject({ soDien: 2, coLoi: false, laiGiam: 10 * 50 + 0 });
    expect(nhomTheoSanPham(t.dongLuu).map((n) => [n.productId, n.dong.length])).toEqual([
      ["p1", 1],
      ["p2", 1],
    ]);
    expect(tomTatDienNhanh(ds, { a: "x" }).coLoi).toBe(true);
  });
});
