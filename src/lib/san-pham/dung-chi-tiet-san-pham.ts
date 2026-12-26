/**
 * Dựng dữ liệu ngăn kéo chi tiết một sản phẩm từ dòng gộp của riêng các mã của nó + chuỗi 60 ngày × kênh do loader
 * đọc. Hàm THUẦN; nhánh che (`dungChiTietChe`) không nhận giá vốn nên không thể lộ giá vốn/lãi.
 */
import {
  type ChiTietSanPham,
  type DiemNgaySanPham,
  type DongMaGop,
  type MaChiTiet,
  type MaChiTietChung,
  type MaSanPham,
  type NguCanhTinh,
  type SanPhamDauVao,
  type SanPhamDayDu,
} from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { cheChiTiet } from "@/lib/san-pham/che-du-lieu-san-pham";
import { DANH_MUC_CHUA_PHAN_LOAI } from "@/lib/san-pham/dung-dong-san-pham";
import {
  congMa,
  conBanDuocMa,
  goiYNhap,
  khongBanMa,
  lapChiMucBan,
  tinhChiSoMa,
  tocDoBanMa,
  type ChiMucBan,
} from "@/lib/san-pham/tinh-chi-so-san-pham";
import { nguongHieuLuc } from "@/lib/san-pham/tinh-nhan-san-pham";
import type { ChiTietSanPhamChe } from "@/lib/san-pham/kieu-du-lieu-san-pham";

/** Số liệu kho + bán của MỘT mã — nguồn chung của ngăn kéo và cách xem từng mã, nên hai nơi không thể lệch số. */
export function soLieuMa(m: MaSanPham, chiMuc: ChiMucBan, ctx: NguCanhTinh, kenh: string): Omit<MaChiTietChung, "canThem"> {
  const con = conBanDuocMa(m, chiMuc);
  const nguong = nguongHieuLuc(m, ctx);
  return {
    variantId: m.variantId,
    sku: m.sku,
    nhan: m.nhan,
    giaBan: m.giaBan,
    ton: m.ton,
    nguong: m.nguong,
    nguongHieuLuc: nguong,
    duoiNguong: m.ton <= nguong,
    daBan: congMa(chiMuc, m.variantId, kenh, "nay").soLuong,
    tocDo: tocDoBanMa(chiMuc, m.variantId),
    conBanDuoc: con,
    khongBan: m.ton > 0 && con === null ? khongBanMa(chiMuc, m.variantId) : null,
  };
}

const maChung = (m: MaSanPham, chiMuc: ChiMucBan, ctx: NguCanhTinh, kenh: string, canThem: number): MaChiTietChung => ({
  ...soLieuMa(m, chiMuc, ctx, kenh),
  canThem,
});

const theoKenhKyNay = (dongGop: readonly DongMaGop[]): Record<string, number> => {
  const ra: Record<string, number> = {};
  for (const d of dongGop) ra[d.kenhId] = (ra[d.kenhId] ?? 0) + d.nay.soLuong;
  return ra;
};

type Chung = { id: string; ten: string; danhMuc: string; chuoiNgay: DiemNgaySanPham[]; theoKenh: Record<string, number>; tongCanThem: number };

function dungChung(sp: SanPhamDauVao, chiMuc: ChiMucBan, dongGop: readonly DongMaGop[], chuoiNgay: readonly DiemNgaySanPham[]): Chung & { canThem: Map<string, number> } {
  const goiY = goiYNhap(sp, chiMuc);
  return {
    id: sp.id,
    ten: sp.ten,
    danhMuc: sp.danhMuc?.trim() || DANH_MUC_CHUA_PHAN_LOAI,
    chuoiNgay: chuoiNgay.map((d) => ({ ngay: d.ngay, kenh: { ...d.kenh } })),
    theoKenh: theoKenhKyNay(dongGop),
    tongCanThem: goiY.tong,
    canThem: new Map(goiY.dong.map((x) => [x.variantId, x.canThem])),
  };
}

export function dungChiTietSanPham(
  sp: SanPhamDayDu,
  dongGop: readonly DongMaGop[],
  ctx: NguCanhTinh,
  kenh: string,
  chuoiNgay: readonly DiemNgaySanPham[],
): ChiTietSanPham {
  const chiMuc = lapChiMucBan(dongGop);
  const { canThem, ...chung } = dungChung(sp, chiMuc, dongGop, chuoiNgay);
  const ma: MaChiTiet[] = sp.ma.map((m) => ({
    ...maChung(m, chiMuc, ctx, kenh, canThem.get(m.variantId) ?? 0),
    giaVon: m.giaVon,
    lai: tinhChiSoMa(m, chiMuc, kenh, "nay").lai,
  }));
  return { coQuyenGiaVon: true, ...chung, ma };
}

export function dungChiTietChe(
  sp: SanPhamDauVao,
  dongGop: readonly DongMaGop[],
  ctx: NguCanhTinh,
  kenh: string,
  chuoiNgay: readonly DiemNgaySanPham[],
): ChiTietSanPhamChe {
  const chiMuc = lapChiMucBan(dongGop);
  const { canThem, ...chung } = dungChung(sp, chiMuc, dongGop, chuoiNgay);
  return cheChiTiet({ ...chung, ma: sp.ma.map((m) => maChung(m, chiMuc, ctx, kenh, canThem.get(m.variantId) ?? 0)) });
}
