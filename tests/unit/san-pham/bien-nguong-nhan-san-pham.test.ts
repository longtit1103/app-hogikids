/**
 * Ca biên của từng ngưỡng nhãn: mỗi ngưỡng có một ca ĐÚNG ngưỡng (có nhãn) và một ca sát ngay phía bên kia (không nhãn),
 * để đổi ngưỡng đi một đơn vị là có ca đỏ.
 */
import { describe, expect, it } from "vitest";

import { dungKhoiChe } from "@/lib/san-pham/dung-dong-san-pham";
import type { DongMaGop, MaSanPhamDayDu, NguCanhTinh, NhanSanPham, SanPhamDayDu, SoBan } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { lapChiMucBan } from "@/lib/san-pham/tinh-chi-so-san-pham";
import { tinhNhan, tinhTapBanChay } from "@/lib/san-pham/tinh-nhan-san-pham";

const KHONG: SoBan = { soLuong: 0, doanhThu: 0 };
const ban = (soLuong: number): SoBan => ({ soLuong, doanhThu: soLuong * 100 });
const CTX: NguCanhTinh = { homNay: "2026-12-18", nguongMacDinh: 5 };

function sp(id: string, ton: number, nguong: number | null = null): SanPhamDayDu {
  const ma: MaSanPhamDayDu = { variantId: `${id}-v`, sku: `${id}-sku`, nhan: "M", giaBan: 100, ton, nguong, giaVon: 50 };
  return { id, ten: `Sản phẩm ${id}`, danhMuc: null, ma: [ma] };
}

function gop(id: string, p: { ngay30?: number; ngay60?: number; nay?: number; ngayBanDau?: string | null }): DongMaGop {
  const ngay30 = p.ngay30 ?? 0;
  return {
    variantId: `${id}-v`,
    kenhId: "shopee",
    nay: ban(p.nay ?? ngay30),
    truoc: KHONG,
    ngay30: ban(ngay30),
    ngay60: ban(p.ngay60 ?? ngay30),
    ngayBanDau: p.ngayBanDau ?? null,
  };
}

function nhanCua(s: SanPhamDayDu, dong: DongMaGop[], ctx: NguCanhTinh = CTX): NhanSanPham[] {
  const chiMuc = lapChiMucBan(dong);
  return tinhNhan(s, chiMuc, ctx, tinhTapBanChay([s], chiMuc));
}

describe("sắp hết: còn bán được ≤ 14 ngày", () => {
  // Bán 30 cái/30 ngày ⇒ tốc độ 1 cái/ngày ⇒ còn bán được = tồn.
  const ctx0: NguCanhTinh = { homNay: "2026-12-18", nguongMacDinh: 0 };
  it("đúng 14 ngày ⇒ sắp hết", () => expect(nhanCua(sp("a", 14), [gop("a", { ngay30: 30 })], ctx0)).toContain("sap-het"));
  it("15 ngày ⇒ không", () => expect(nhanCua(sp("a", 15), [gop("a", { ngay30: 30 })], ctx0)).not.toContain("sap-het"));
  it("không bán 30 ngày (tốc độ 0) ⇒ không sắp hết dù tồn thấp", () => {
    expect(nhanCua(sp("a", 1), [gop("a", { ngay30: 0, ngay60: 3 })], ctx0)).not.toContain("sap-het");
  });
});

describe("sắp hết: có mã tồn ≤ ngưỡng (riêng hoặc mặc định)", () => {
  // Bán 1 cái/30 ngày ⇒ còn bán được rất lâu, nên nhãn chỉ có thể đến từ ngưỡng mã.
  const cham = (id: string) => [gop(id, { ngay30: 1 })];
  it("tồn đúng bằng ngưỡng mặc định ⇒ sắp hết", () => expect(nhanCua(sp("a", 5), cham("a"))).toContain("sap-het"));
  it("tồn hơn ngưỡng mặc định một cái ⇒ không", () => expect(nhanCua(sp("a", 6), cham("a"))).not.toContain("sap-het"));
  it("ngưỡng riêng thắng mặc định: tồn 2 với ngưỡng 2 ⇒ có; tồn 3 ⇒ không", () => {
    expect(nhanCua(sp("a", 2, 2), cham("a"))).toContain("sap-het");
    expect(nhanCua(sp("a", 3, 2), cham("a"))).not.toContain("sap-het");
  });
  it("số mã dưới ngưỡng trên dòng bảng: tồn = ngưỡng tính, tồn = ngưỡng + 1 không tính", () => {
    const dem = (ton: number) => dungKhoiChe([sp("a", ton)], { dongGop: cham("a"), kenh: "tat-ca", ctx: CTX, kenhLoc: [] }).dong[0].soMaDuoiNguong;
    expect(dem(5)).toBe(1);
    expect(dem(6)).toBe(0);
  });
});

describe("tồn đọng: còn tồn mà 60 ngày không bán cái nào", () => {
  it("60 ngày không bán ⇒ tồn đọng", () => expect(nhanCua(sp("a", 10), [])).toContain("ton-dong"));
  it("bán đúng 1 cái trong 60 ngày ⇒ không", () => {
    expect(nhanCua(sp("a", 10), [gop("a", { ngay30: 0, ngay60: 1 })])).not.toContain("ton-dong");
  });
  it("hết tồn ⇒ không tồn đọng dù không bán", () => expect(nhanCua(sp("a", 0), [])).not.toContain("ton-dong"));
});

describe("bán chậm: còn bán được > 180 ngày", () => {
  const ctx0: NguCanhTinh = { homNay: "2026-12-18", nguongMacDinh: 0 };
  it("đúng 180 ngày ⇒ chưa phải bán chậm", () => expect(nhanCua(sp("a", 180), [gop("a", { ngay30: 30 })], ctx0)).not.toContain("ban-cham"));
  it("181 ngày ⇒ bán chậm", () => expect(nhanCua(sp("a", 181), [gop("a", { ngay30: 30 })], ctx0)).toContain("ban-cham"));
});

describe("mới: ngày bán đầu cách hôm nay < 14 ngày", () => {
  const dong = (dau: string) => [gop("a", { ngay30: 5, ngayBanDau: dau })];
  it("13 ngày trước ⇒ mới", () => expect(nhanCua(sp("a", 50), dong("2026-12-05"))).toContain("moi"));
  it("14 ngày trước ⇒ không", () => expect(nhanCua(sp("a", 50), dong("2026-12-04"))).not.toContain("moi"));
  it("hôm nay ⇒ mới", () => expect(nhanCua(sp("a", 50), dong("2026-12-18"))).toContain("moi"));
});

describe("bán chạy: top 20% số cái kỳ này, làm tròn, tối thiểu 1, chỉ sản phẩm có bán", () => {
  const dau = (n: number, coBan: number) => {
    const sanPham = Array.from({ length: n }, (_, i) => sp(`s${i}`, 10));
    // Sản phẩm thứ i bán (coBan − i) cái nếu i < coBan, còn lại không bán.
    const dong = sanPham.flatMap((s, i) => (i < coBan ? [gop(s.id, { nay: coBan - i, ngay30: coBan - i })] : []));
    return tinhTapBanChay(sanPham, lapChiMucBan(dong));
  };
  it("12 sản phẩm (20% = 2,4) ⇒ 2 suất", () => expect(dau(12, 12).size).toBe(2));
  it("13 sản phẩm (20% = 2,6) ⇒ 3 suất", () => expect(dau(13, 13).size).toBe(3));
  it("3 sản phẩm (20% = 0,6) ⇒ tối thiểu 1 suất", () => expect(dau(3, 3).size).toBe(1));
  it("chỉ 1 sản phẩm có bán trong 10 ⇒ chỉ nó được nhãn", () => expect([...dau(10, 1)]).toEqual(["s0"]));
  it("không sản phẩm nào có bán ⇒ không ai bán chạy", () => expect(dau(10, 0).size).toBe(0));
});

describe("bán chạy: hoà số cái ở ranh giới không phụ thuộc thứ tự đầu vào", () => {
  // 6 sản phẩm ⇒ 1 suất. Ba sản phẩm cùng bán 5 cái; tên khác nhau, một cặp trùng tên khác id.
  const ten: Record<string, string> = { a: "Mũ", b: "Áo", c: "Áo", d: "Quần", e: "Váy", f: "Tất" };
  const ds = Object.keys(ten).map((id) => ({ ...sp(id, 10), ten: ten[id] }));
  const dong = ["a", "b", "c"].map((id) => gop(id, { nay: 5, ngay30: 5 })).concat(gop("d", { nay: 1, ngay30: 1 }));
  const chiMuc = lapChiMucBan(dong);

  it("lấy theo tên (Áo trước Mũ), hoà tên lấy id nhỏ hơn, mọi hoán vị đầu vào ra cùng một kết quả", () => {
    const ketQua = new Set<string>();
    const hoanVi = [ds, [...ds].reverse(), [ds[2], ds[0], ds[5], ds[1], ds[4], ds[3]]];
    for (const d of hoanVi) ketQua.add([...tinhTapBanChay(d, chiMuc)].join(","));
    expect([...ketQua]).toEqual(["b"]);
  });
});
