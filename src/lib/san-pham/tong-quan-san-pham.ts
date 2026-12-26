/**
 * Thẻ số đầu trang Sản phẩm: tổng bán của kỳ (không cần giá vốn, dùng cho cả bản che), thẻ đủ quyền có lãi/biên, và số
 * kho. Hàm THUẦN trên các chỉ số của `tinh-chi-so-san-pham.ts`.
 */
import {
  type CuaSoBan,
  type GhiDeGiaVon,
  type SanPhamDauVao,
  type SanPhamDayDu,
} from "@/lib/san-pham/kieu-du-lieu-san-pham";
import {
  giaTriTonSanPham,
  giaVonMa,
  tinhChiSoBan,
  tinhChiSoSanPham,
  tocDoBan,
  tonSanPham,
  type ChiMucBan,
} from "@/lib/san-pham/tinh-chi-so-san-pham";

export type TongBanKy = { daBan: number; doanhThu: number; soSanPhamCoBan: number; giaTrungBinh: number | null };

/** Phần của thẻ số không cần giá vốn. */
export function tongBanKy(sanPham: readonly SanPhamDauVao[], chiMuc: ChiMucBan, kenh: string, cuaSo: CuaSoBan): TongBanKy {
  let daBan = 0;
  let doanhThu = 0;
  let soSanPhamCoBan = 0;
  for (const sp of sanPham) {
    const t = tinhChiSoBan(sp, chiMuc, kenh, cuaSo);
    daBan += t.soLuong;
    doanhThu += t.doanhThu;
    if (t.soLuong > 0) soSanPhamCoBan++;
  }
  return { daBan, doanhThu, soSanPhamCoBan, giaTrungBinh: daBan > 0 ? doanhThu / daBan : null };
}

export type TongQuanKy = TongBanKy & { giaVonKy: number; lai: number; bien: number | null; laiChuaDu: boolean };

/** Thẻ số đủ quyền của một kỳ (đã bán, doanh thu, giá vốn kỳ, lãi, biên). */
export function tongQuanKy(sanPham: readonly SanPhamDayDu[], chiMuc: ChiMucBan, kenh: string, cuaSo: CuaSoBan, ghiDe?: GhiDeGiaVon): TongQuanKy {
  let giaVonKy = 0;
  let laiChuaDu = false;
  for (const sp of sanPham) {
    const t = tinhChiSoSanPham(sp, chiMuc, kenh, cuaSo, ghiDe);
    giaVonKy += t.giaVonKy;
    if (t.laiChuaDu) laiChuaDu = true;
  }
  const ban = tongBanKy(sanPham, chiMuc, kenh, cuaSo);
  const lai = ban.doanhThu - giaVonKy;
  return { ...ban, giaVonKy, lai, bien: ban.doanhThu > 0 ? lai / ban.doanhThu : null, laiChuaDu };
}

export type TongKho = { tongTon: number; soNgayDuBan: number | null; tongSanPham: number; tongMa: number };

/** Số kho của thẻ (không đổi theo kênh): tổng tồn, số ngày đủ bán của cả shop. */
export function tongKho(sanPham: readonly SanPhamDauVao[], chiMuc: ChiMucBan): TongKho {
  let tongTon = 0;
  let toc = 0;
  let tongMa = 0;
  for (const sp of sanPham) {
    toc += tocDoBan(sp, chiMuc);
    tongTon += tonSanPham(sp);
    tongMa += sp.ma.length;
  }
  return { tongTon, soNgayDuBan: toc > 0 ? Math.floor(tongTon / toc) : null, tongSanPham: sanPham.length, tongMa };
}

export type TongQuan = {
  nay: TongQuanKy;
  truoc: TongQuanKy;
  giaTriTon: number;
  soSanPhamThieuGiaVonCoTon: number;
} & TongKho;

/** Bốn thẻ số đủ quyền: kỳ này, kỳ so sánh, giá trị tồn theo vốn, số sản phẩm còn tồn mà có mã thiếu giá vốn. */
export function tongQuan(sanPham: readonly SanPhamDayDu[], chiMuc: ChiMucBan, kenh: string, ghiDe?: GhiDeGiaVon): TongQuan {
  let giaTriTon = 0;
  let thieu = 0;
  for (const sp of sanPham) {
    giaTriTon += giaTriTonSanPham(sp, ghiDe);
    if (sp.ma.some((m) => m.ton > 0 && giaVonMa(m, ghiDe) === 0)) thieu++;
  }
  return {
    nay: tongQuanKy(sanPham, chiMuc, kenh, "nay", ghiDe),
    truoc: tongQuanKy(sanPham, chiMuc, kenh, "truoc", ghiDe),
    giaTriTon,
    soSanPhamThieuGiaVonCoTon: thieu,
    ...tongKho(sanPham, chiMuc),
  };
}
