/** Bảng nhóm và bảng KOC cộng từ CÙNG một tập đơn nên phải khớp tổng từng đồng; đơn không rõ trạng thái đếm vào Hủy. */
import { describe, expect, it } from "vitest";

import type { DonNguon, SoKoc } from "@/lib/marketing/koc/kieu-du-lieu-koc";
import { tongHopKoc } from "@/lib/marketing/koc/tong-hop-koc";

import { donGia, tienGia } from "./don-gia-koc";

const KHOA_SO = ["don", "donHopLe", "doanhThu", "hoaHong", "hoan", "huy", "khongRo"] as const;
const KHOA_TIEN = ["lai", "phiSan", "giaVon", "matViHoan", "donChuaChotPhi", "donThieuGiaVon"] as const;

function congHet(ds: readonly SoKoc[]): Record<string, number> {
  const ra: Record<string, number> = {};
  for (const k of KHOA_SO) ra[k] = ds.reduce((s, x) => s + x[k], 0);
  for (const k of KHOA_TIEN) ra[k] = ds.reduce((s, x) => s + x.tien![k], 0);
  return ra;
}

const SP = (ten: string, soLuong = 1) => ({ ten, soLuong });
const bo: DonNguon[] = [
  donGia({ koc: "a", nhom: "koc-video", doanhThu: 100, hoaHong: 5, tien: tienGia({ lai: 40, phiSan: 20, giaVon: 40, thieuGiaVon: true }) }),
  donGia({ koc: "a", nhom: "koc-video", ketCuc: "hoan", hoaHong: 7, sanPham: [SP("Váy"), SP("Áo")], tien: tienGia({ lai: -9, matViHoan: 9 }) }),
  donGia({ koc: "a", nhom: "koc-live", ketCuc: "hoan", sanPham: [SP("Váy")], tien: tienGia({ chuaChotPhi: true }) }),
  donGia({ koc: "b", nhom: "koc-gian-hang", ketCuc: "huy", hoaHong: 3, nhieuKoc: true, tien: tienGia({ lai: -2, matViHoan: 2 }) }),
  donGia({ koc: "b", nhom: "koc-gian-hang", ketCuc: "khong-ro" }),
  donGia({ koc: "", nhom: "koc-khac", doanhThu: 30, hoaHong: 1, tien: tienGia({ lai: 10, phiSan: 5, giaVon: 15 }) }),
  donGia({ koc: null, nhom: "khong-koc", doanhThu: 200, tien: tienGia({ lai: 90, phiSan: 30, giaVon: 80 }) }),
  donGia({ koc: null, nhom: "chua-ro", doanhThu: 50, tien: tienGia({ lai: 20, phiSan: 10, giaVon: 20 }) }),
];

describe("tongHopKoc", () => {
  const kq = tongHopKoc(bo);

  it("cộng đúng từng trường của tổng", () => {
    expect(kq.tong).toEqual({
      don: 8,
      donHopLe: 4,
      doanhThu: 380,
      hoaHong: 6, // chỉ đơn hợp lệ: bỏ 7 của đơn hoàn và 3 của đơn hủy
      hoan: 2,
      huy: 2, // gồm một đơn không rõ
      khongRo: 1,
      tien: { lai: 149, phiSan: 65, giaVon: 155, matViHoan: 11, donChuaChotPhi: 1, donThieuGiaVon: 1 },
    });
    expect(kq.donNhieuKoc).toBe(1);
  });

  it("Σ mọi trường của các nhóm = tổng; Σ các KOC = Σ bốn nhóm KOC", () => {
    expect(congHet(kq.nhom)).toEqual(congHet([kq.tong]));
    expect(congHet(kq.koc)).toEqual(congHet(kq.nhom.filter((n) => n.nhom.startsWith("koc-"))));
  });

  it("đủ sáu nhóm theo thứ tự cố định khi đều có đơn", () => {
    expect(kq.nhom.map((n) => n.nhom)).toEqual(["koc-video", "koc-live", "koc-gian-hang", "koc-khac", "khong-koc", "chua-ro"]);
  });

  it("đơn qua link chia sẻ có dòng riêng và nằm trong phép cộng của tổng", () => {
    const kq = tongHopKoc([donGia({ koc: "a", nhom: "koc-link", doanhThu: 70 }), donGia({ koc: "a", nhom: "koc-video", doanhThu: 30 })]);
    expect(kq.nhom.find((n) => n.nhom === "koc-link")).toMatchObject({ don: 1, doanhThu: 70 });
    expect(kq.nhom.reduce((s, n) => s + n.don, 0)).toBe(kq.tong.don);
    expect(kq.nhom.reduce((s, n) => s + n.doanhThu, 0)).toBe(kq.tong.doanhThu);
  });

  it("nhóm koc-khac và chua-ro vắng khi không có đơn; bốn nhóm còn lại luôn có", () => {
    const rong = tongHopKoc([]);
    expect(rong.nhom.map((n) => n.nhom)).toEqual(["koc-video", "koc-live", "koc-gian-hang", "khong-koc"]);
    expect(rong.koc).toEqual([]);
    expect(rong.tong.don).toBe(0);
  });

  it("một đơn bị che tiền ⇒ mọi số tiền lãi đều che, kể cả nhóm không có đơn", () => {
    const che = tongHopKoc([donGia({ doanhThu: 100, tien: null }), donGia({ koc: "b", tien: tienGia({ lai: 5 }) })]);
    expect(che.tong.tien).toBeNull();
    expect(che.nhom.every((n) => n.tien === null)).toBe(true);
    expect(che.koc.every((k) => k.tien === null)).toBe(true);
    expect(che.tong.doanhThu).toBe(100);
  });

  it("doanh thu chỉ cộng đơn hợp lệ, dù đơn hoàn hoặc hủy mang số khác 0", () => {
    const hong = (["hoan", "huy", "khong-ro"] as const).map((ketCuc) => donGia({ ketCuc, doanhThu: 900, giaTriDon: 900 }));
    expect(tongHopKoc([donGia({ doanhThu: 100, giaTriDon: 100 }), ...hong]).tong.doanhThu).toBe(100);
  });

  it("kênh chính: kênh đứng sau thắng khi nhiều đơn hơn, bằng nhau thì kênh đứng trước", () => {
    const chinh = (...nhom: DonNguon["nhom"][]) => tongHopKoc(nhom.map((n) => donGia({ nhom: n }))).koc[0].kenhChinh;
    expect(chinh("koc-video", "koc-gian-hang", "koc-gian-hang")).toBe("koc-gian-hang");
    expect(chinh("koc-gian-hang", "koc-live")).toBe("koc-live");
    expect(chinh("koc-live", "koc-video")).toBe("koc-video");
  });

  it("kênh chính = nhóm nhiều đơn nhất của KOC", () => {
    expect(kq.koc.find((k) => k.koc === "a")!.kenhChinh).toBe("koc-video");
    expect(kq.koc.find((k) => k.koc === "")!.kenhChinh).toBe("koc-khac");
  });

  it("mẫu hay hoàn đếm theo số ĐƠN hoàn, không theo số cái hay số dòng", () => {
    const hoan = (...sanPham: { ten: string; soLuong: number }[]) => donGia({ ketCuc: "hoan", sanPham });
    const mau = (...ds: DonNguon[]) => tongHopKoc(ds).koc[0].mauHayHoan;
    expect(kq.koc.find((k) => k.koc === "a")!.mauHayHoan).toBe("Váy");
    expect(mau(hoan(SP("A", 9), SP("A", 9)), hoan(SP("B")), hoan(SP("B")))).toBe("B");
    expect(mau(hoan(SP("B")), hoan(SP("A")))).toBe("A"); // hoà ⇒ tên nhỏ hơn
    expect(mau(donGia({ sanPham: [SP("A")] }), donGia({ ketCuc: "huy", sanPham: [SP("A")] }))).toBeNull();
  });
});
