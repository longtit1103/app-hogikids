/** Cách xem "Từng cỡ/màu": dựng dòng, lọc, xếp, cộng tổng, bản che, URL. */
import { describe, expect, it } from "vitest";

import { tinhTrangThaiMoi } from "@/components/san-pham/danh-sach/tinh-trang-thai-moi";
import { dungDongMa, dungDongMaChe, khoaXepMaChoPhep, locMa, tongMa, xepMa } from "@/lib/san-pham/dong-ma-san-pham";
import { TAT_CA_KENH, type DongMaGop, type NguCanhTinh, type SanPhamDayDu } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { dungQuery, giaiThamSoSanPham, hrefSanPham, TRANG_THAI_MAC_DINH } from "@/lib/san-pham/tham-so-san-pham";
import { giaTriTonSanPham, lapChiMucBan } from "@/lib/san-pham/tinh-chi-so-san-pham";

const ctx: NguCanhTinh = { homNay: "2026-12-24", nguongMacDinh: 5 };
const GIA_VON_DO = 77_123;

const ma = (variantId: string, ton: number, them: Partial<SanPhamDayDu["ma"][number]> = {}) => ({
  variantId, sku: `SKU-${variantId}`, nhan: variantId, giaBan: 100_000, ton, nguong: null, giaVon: GIA_VON_DO, ...them,
});
const SP: SanPhamDayDu[] = [
  { id: "a", ten: "Áo Đỏ", danhMuc: "Áo", ma: [ma("het-dang-ban", 0), ma("het-khong-ban", 0), ma("am-dang-ban", -3), ma("con-it", 4)] },
  { id: "b", ten: "Váy Kem", danhMuc: null, ma: [ma("con-nhieu", 60, { nguong: 80 }), ma("khong-ban", 50, { giaVon: 0 }), ma("nguong-0", 0, { nguong: 0 })] },
];
const ban = (variantId: string, ngay30: number, kenhId = "shopee"): DongMaGop => {
  const s = (n: number) => ({ soLuong: n, doanhThu: n * 100_000 });
  return { variantId, kenhId, nay: s(ngay30), truoc: s(0), ngay30: s(ngay30), ngay60: s(ngay30), ngayBanDau: "2026-11-20" };
};
const chiMuc = lapChiMucBan([ban("het-dang-ban", 30), ban("am-dang-ban", 60), ban("con-it", 30), ban("con-nhieu", 30), ban("con-nhieu", 30, "tiktok")]);
const DS = dungDongMa(SP, chiMuc, ctx, TAT_CA_KENH);
const id = (ds: readonly { variantId: string }[]) => ds.map((d) => d.variantId);
const tatCa = { tinhTrang: null, dm: null, q: "" } as const;

describe("lọc từng mã", () => {
  it("dưới ngưỡng = tồn ≤ ngưỡng hiệu lực, gồm tồn 0, tồn âm, ngưỡng riêng cao và ngưỡng 0 với tồn 0", () => {
    expect(id(locMa(DS, { ...tatCa, tinhTrang: "duoi-nguong" })).sort()).toEqual(["am-dang-ban", "con-it", "con-nhieu", "het-dang-ban", "het-khong-ban", "nguong-0"]);
  });
  it("hết hàng = tồn ≤ 0, gồm tồn âm", () => {
    expect(id(locMa(DS, { ...tatCa, tinhTrang: "het-hang" })).sort()).toEqual(["am-dang-ban", "het-dang-ban", "het-khong-ban", "nguong-0"]);
  });
  it("tìm theo tên không dấu, SKU, cỡ màu; danh mục trống thành Chưa phân loại", () => {
    expect(locMa(DS, { ...tatCa, q: "ao do" })).toHaveLength(4);
    expect(id(locMa(DS, { ...tatCa, q: "sku-CON-it" }))).toEqual(["con-it"]);
    expect(locMa(DS, { ...tatCa, dm: "Chưa phân loại" })).toHaveLength(3);
  });
});

describe("xếp từng mã", () => {
  it("mặc định: hết mà đang bán (bán nhanh trước) → ít ngày → nhiều ngày → còn hàng không bán → hết không bán", () => {
    expect(id(xepMa(DS, "con", "tang"))).toEqual(["am-dang-ban", "het-dang-ban", "con-it", "con-nhieu", "khong-ban", "het-khong-ban", "nguong-0"]);
  });
  it("đảo chiều: nhóm hết và không bán vẫn ở cuối", () => {
    expect(id(xepMa(DS, "con", "giam"))).toEqual(["khong-ban", "con-nhieu", "con-it", "am-dang-ban", "het-dang-ban", "het-khong-ban", "nguong-0"]);
  });
  it("giá vốn / giá trị tồn: mã chưa có giá vốn luôn ở cuối, cả hai chiều", () => {
    for (const k of ["von", "gt"] as const) for (const c of ["tang", "giam"] as const) expect(id(xepMa(DS, k, c)).at(-1), `${k}.${c}`).toBe("khong-ban");
  });
  it("theo tên: cỡ trong cùng sản phẩm đi từ nhỏ tới lớn, không theo tốc độ bán", () => {
    const co = DS.slice(0, 3).map((d, i) => ({ ...d, ten: "Áo", nhan: ["10-11T", "2-3T", "5-6T"][i], tocDo: i }));
    expect(xepMa(co, "ten", "tang").map((d) => d.nhan)).toEqual(["2-3T", "5-6T", "10-11T"]);
    const chu = DS.slice(0, 4).map((d, i) => ({ ...d, ten: "Áo", nhan: ["Đỏ / XL", "Đỏ / L", "Đỏ / S", "Đỏ / M"][i], tocDo: i }));
    expect(xepMa(chu, "ten", "tang").map((d) => d.nhan)).toEqual(["Đỏ / S", "Đỏ / M", "Đỏ / L", "Đỏ / XL"]);
  });
  it("không đổi mảng đầu vào", () => {
    const truoc = id(DS);
    xepMa(DS, "ton", "giam");
    expect(id(DS)).toEqual(truoc);
  });
});

describe("số liệu + tổng", () => {
  it("tồn âm: còn bán được là 0 ngày, không ra số âm", () => {
    expect(DS.find((d) => d.variantId === "am-dang-ban")).toMatchObject({ ton: -3, conBanDuoc: 0, duoiNguong: true });
  });
  it("đã bán theo kênh đang chọn; còn bán được theo mọi kênh", () => {
    const tiktok = dungDongMa(SP, chiMuc, ctx, "tiktok").find((d) => d.variantId === "con-nhieu");
    expect(tiktok).toMatchObject({ daBan: 30, conBanDuoc: 30 });
  });
  it("tổng giá trị tồn từng mã = giá trị tồn của các sản phẩm; đếm mã còn hàng chưa có giá vốn", () => {
    const t = tongMa(DS, true);
    expect(t.giaTriTon).toBe(SP.reduce((a, s) => a + giaTriTonSanPham(s), 0));
    expect(t).toMatchObject({ soMa: 7, soMaThieuGiaVonCoTon: 1 });
  });
});

describe("bản che", () => {
  it("không có trường hay con số giá vốn kể cả khi đầu vào lỡ mang giá vốn; tổng không có giá trị tồn", () => {
    const che = dungDongMaChe(SP, chiMuc, ctx, TAT_CA_KENH);
    expect(che).toHaveLength(7);
    expect(JSON.stringify(che)).not.toMatch(/giaVon|giaTriTon|77123/);
    expect(tongMa(che, false).giaTriTon).toBeNull();
  });
  it("không có hai khoá xếp lộ giá vốn", () => {
    expect(khoaXepMaChoPhep("von", false) || khoaXepMaChoPhep("gt", false)).toBe(false);
    expect(giaiThamSoSanPham({ xem: "ma", xep: "gt.giam" }, false, []).trangThai).toMatchObject({ xepMa: "con", chieuMa: "tang" });
    expect(giaiThamSoSanPham({ xem: "ma", xep: "gt.giam" }, true, []).trangThai).toMatchObject({ xepMa: "gt", chieuMa: "giam" });
  });
});

describe("URL", () => {
  it("đi rồi về giữ nguyên trạng thái", () => {
    const tt = { ...TRANG_THAI_MAC_DINH, xem: "ma", tinhTrangMa: "duoi-nguong", xepMa: "ton", chieuMa: "giam", q: "kem", trang: 2 } as const;
    expect(giaiThamSoSanPham(Object.fromEntries(dungQuery(tt)), true, []).trangThai).toEqual(tt);
    expect(hrefSanPham({ ...TRANG_THAI_MAC_DINH, xem: "ma", tinhTrangMa: "duoi-nguong" })).toBe("/san-pham?xem=ma&loc=duoi-nguong");
  });
  it("xem=ma không nhận nhóm việc, nhãn sản phẩm, link cũ; giá trị xem lạ về cách xem Sản phẩm", () => {
    for (const loc of ["viec-sapHet", "sap-het", "sap_het", "constructor"]) {
      expect(giaiThamSoSanPham({ xem: "ma", loc }, true, []), loc).toMatchObject({ daDungAlias: false, trangThai: { xem: "ma", viec: null, nhan: null, tinhTrangMa: null } });
    }
    expect(giaiThamSoSanPham({ xem: "la", loc: "het-hang" }, true, []).trangThai).toMatchObject({ xem: "san-pham", nhan: "het-hang", tinhTrangMa: null });
  });
  it("đổi cách xem giữ ô tìm, danh mục, kênh; bỏ lọc tình trạng; về trang 1", () => {
    const cu = { ...TRANG_THAI_MAC_DINH, viec: "tonDong", q: "kem", dm: "Áo", kenh: "shopee", trang: 3 } as const;
    expect(tinhTrangThaiMoi(cu, { xem: "ma" })).toEqual({ ...cu, xem: "ma", viec: null, trang: 1 });
  });
  it("chọn nhóm việc / nhãn khi đang xem từng mã thì về cách xem Sản phẩm; bỏ lọc thì không đổi cách xem", () => {
    const cu = { ...TRANG_THAI_MAC_DINH, xem: "ma", tinhTrangMa: "het-hang" } as const;
    expect(tinhTrangThaiMoi(cu, { viec: "tonDong" })).toMatchObject({ xem: "san-pham", viec: "tonDong", tinhTrangMa: null });
    expect(tinhTrangThaiMoi(cu, { tinhTrangMa: null })).toMatchObject({ xem: "ma", tinhTrangMa: null });
    expect(tinhTrangThaiMoi(TRANG_THAI_MAC_DINH, { tinhTrangMa: "het-hang" })).toMatchObject({ xem: "ma", tinhTrangMa: "het-hang" });
  });
});
