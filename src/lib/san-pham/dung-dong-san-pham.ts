/**
 * Dựng dòng bảng, thẻ số, việc cần làm, nhận xét của trang Sản phẩm từ dòng gộp — phần HÀM THUẦN mà loader
 * của trang và golden test cùng gọi. Hai nhánh tách hẳn:
 *  - `dungKhoiDayDu` đọc giá vốn, ra kiểu đầy đủ;
 *  - `dungKhoiChe` KHÔNG đọc giá vốn (đầu vào không có field đó), ra kiểu "che-trường" rồi `che-du-lieu-san-pham.ts`
 *    gắn nhãn `DaChe`.
 * Hàm không ghi gì, không biết SQL/Prisma/React.
 */
import type {
  BoViec,
  BoViecCheTruong,
  DongMaGop,
  DongSanPham,
  DongSanPhamChung,
  DongSanPhamCheTruong,
  KenhLoc,
  NguCanhTinh,
  NhanSanPham,
  NhanXet,
  NhanXetDayDu,
  SanPhamDauVao,
  SanPhamDayDu,
  TheSoSanPham,
  TheSoSanPhamCheTruong,
} from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { tinhNhanXetChe, tinhNhanXetDayDu } from "@/lib/san-pham/nhan-xet-san-pham";
import {
  conBanDuoc,
  giaTriTonSanPham,
  khongBanSanPham,
  lapChiMucBan,
  tinhChiSoBan,
  tinhChiSoSanPham,
  tocDoBan,
  tonSanPham,
  type ChiMucBan,
} from "@/lib/san-pham/tinh-chi-so-san-pham";
import { tongBanKy, tongKho, tongQuan } from "@/lib/san-pham/tong-quan-san-pham";
import { nguongHieuLuc, tinhNhan, tinhNhanChe, tinhTapBanChay } from "@/lib/san-pham/tinh-nhan-san-pham";
import {
  tinhViecCanLam,
  tinhViecCanLamChe,
  type MaDaBanThieuGiaVon,
  type NhanTheoSanPham,
} from "@/lib/san-pham/viec-can-lam-san-pham";
import { khongDau } from "@/lib/san-pham/xep-loc-san-pham";

export const DANH_MUC_CHUA_PHAN_LOAI = "Chưa phân loại";

export type DauVaoDung = {
  dongGop: readonly DongMaGop[];
  /** `TAT_CA_KENH` hoặc `Channel.id` hợp lệ. */
  kenh: string;
  ctx: NguCanhTinh;
  kenhLoc: readonly KenhLoc[];
  /** Số cái theo ngày 30 ngày gần nhất theo kênh đang chọn, theo id sản phẩm (nét nhỏ cột Đã bán); vắng ⇒ không nét. */
  chuoi30?: ReadonlyMap<string, number[]>;
};

function dungChung(sp: SanPhamDauVao, chiMuc: ChiMucBan, d: DauVaoDung): DongSanPhamChung {
  const ban = tinhChiSoBan(sp, chiMuc, d.kenh, "nay");
  const banTruoc = tinhChiSoBan(sp, chiMuc, d.kenh, "truoc");
  const chuoi = d.chuoi30?.get(sp.id);
  return {
    id: sp.id,
    ten: sp.ten,
    danhMuc: sp.danhMuc?.trim() || DANH_MUC_CHUA_PHAN_LOAI,
    soMa: sp.ma.length,
    daBan: ban.soLuong,
    daBanTruoc: banTruoc.soLuong,
    doanhThu: ban.doanhThu,
    doanhThuTruoc: banTruoc.doanhThu,
    ton: tonSanPham(sp),
    tocDo: tocDoBan(sp, chiMuc),
    conBanDuoc: conBanDuoc(sp, chiMuc),
    khongBan: khongBanSanPham(sp, chiMuc),
    soMaDuoiNguong: sp.ma.filter((m) => m.ton <= nguongHieuLuc(m, d.ctx)).length,
    tuKhoaTim: khongDau([sp.ten, ...sp.ma.map((m) => m.sku), ...sp.ma.map((m) => m.nhan)].join("\n")),
    ...(chuoi ? { chuoi30: chuoi } : {}),
  };
}

export function dungDongSanPham(sp: SanPhamDayDu, chiMuc: ChiMucBan, d: DauVaoDung, banChay: ReadonlySet<string>): DongSanPham {
  const nay = tinhChiSoSanPham(sp, chiMuc, d.kenh, "nay");
  const truoc = tinhChiSoSanPham(sp, chiMuc, d.kenh, "truoc");
  const coVon = sp.ma.filter((m) => m.giaVon > 0).map((m) => m.giaVon);
  return {
    ...dungChung(sp, chiMuc, d),
    nhan: tinhNhan(sp, chiMuc, d.ctx, banChay),
    giaVonKy: nay.giaVonKy,
    lai: nay.lai,
    laiTruoc: truoc.lai,
    bien: nay.bien,
    laiChuaDu: nay.laiChuaDu,
    giaTriTon: giaTriTonSanPham(sp),
    tonThieuGiaVon: sp.ma.some((m) => m.ton > 0 && m.giaVon === 0),
    soMaChuaGiaVon: sp.ma.length - coVon.length,
    giaVonThap: coVon.length ? Math.min(...coVon) : null,
    giaVonCao: coVon.length ? Math.max(...coVon) : null,
  };
}

export function dungDongSanPhamChe(sp: SanPhamDauVao, chiMuc: ChiMucBan, d: DauVaoDung, banChay: ReadonlySet<string>): DongSanPhamCheTruong {
  return { ...dungChung(sp, chiMuc, d), nhan: tinhNhanChe(sp, chiMuc, d.ctx, banChay) };
}

const theoSanPham = (dong: readonly { id: string; nhan: readonly NhanSanPham[] }[]): NhanTheoSanPham => new Map(dong.map((x) => [x.id, x.nhan]));

export type KhoiDayDu = {
  dong: DongSanPham[];
  theSo: TheSoSanPham;
  viec: BoViec;
  nhanXet: NhanXetDayDu[];
  /** Để loader dùng tiếp cho khối lệch Pancake. */
  chiMuc: ChiMucBan;
};

/** Phần đồng bộ của trang đủ quyền. `maThieuGiaVon` là kết quả của `docMaDaBanThieuGiaVon` (cùng nguồn số đỏ thanh bên). */
export function dungKhoiDayDu(sanPham: readonly SanPhamDayDu[], d: DauVaoDung, maThieuGiaVon: readonly MaDaBanThieuGiaVon[]): KhoiDayDu {
  const chiMuc = lapChiMucBan(d.dongGop);
  const banChay = tinhTapBanChay(sanPham, chiMuc);
  const dong = sanPham.map((s) => dungDongSanPham(s, chiMuc, d, banChay));
  const nhan = theoSanPham(dong);
  const viec = tinhViecCanLam(sanPham, chiMuc, nhan, maThieuGiaVon);
  const q = tongQuan(sanPham, chiMuc, d.kenh);
  const theSo: TheSoSanPham = {
    daBan: { nay: q.nay.daBan, truoc: q.truoc.daBan },
    doanhThu: { nay: q.nay.doanhThu, truoc: q.truoc.doanhThu },
    lai: { nay: q.nay.lai, truoc: q.truoc.lai },
    bien: q.nay.bien,
    laiChuaDu: q.nay.laiChuaDu,
    giaTriTon: q.giaTriTon,
    soSanPhamThieuGiaVonCoTon: q.soSanPhamThieuGiaVonCoTon,
    soSanPhamCoBan: q.nay.soSanPhamCoBan,
    giaTrungBinh: q.nay.giaTrungBinh,
    tongTon: q.tongTon,
    soNgayDuBan: q.soNgayDuBan,
    tongSanPham: q.tongSanPham,
    tongMa: q.tongMa,
  };
  const nhanXet = tinhNhanXetDayDu(sanPham, { chiMuc, kenh: d.kenh, kenhLoc: d.kenhLoc, nhan, viec });
  return { dong, theSo, viec, nhanXet, chiMuc };
}

export type KhoiChe = { dong: DongSanPhamCheTruong[]; theSo: TheSoSanPhamCheTruong; viec: BoViecCheTruong; nhanXet: NhanXet[]; chiMuc: ChiMucBan };

/** Phần đồng bộ của trang bản che: đầu vào KHÔNG có giá vốn, nên không thể tính ra lãi/vốn dù muốn. */
export function dungKhoiChe(sanPham: readonly SanPhamDauVao[], d: DauVaoDung): KhoiChe {
  const chiMuc = lapChiMucBan(d.dongGop);
  const banChay = tinhTapBanChay(sanPham, chiMuc);
  const dong = sanPham.map((s) => dungDongSanPhamChe(s, chiMuc, d, banChay));
  const nhan = theoSanPham(dong);
  const viec = tinhViecCanLamChe(sanPham, chiMuc, nhan);
  const nay = tongBanKy(sanPham, chiMuc, d.kenh, "nay");
  const truoc = tongBanKy(sanPham, chiMuc, d.kenh, "truoc");
  const theSo: TheSoSanPhamCheTruong = {
    daBan: { nay: nay.daBan, truoc: truoc.daBan },
    doanhThu: { nay: nay.doanhThu, truoc: truoc.doanhThu },
    soSanPhamCoBan: nay.soSanPhamCoBan,
    giaTrungBinh: nay.giaTrungBinh,
    ...tongKho(sanPham, chiMuc),
  };
  const nhanXet = tinhNhanXetChe(sanPham, { chiMuc, kenh: d.kenh, kenhLoc: d.kenhLoc, nhan, viec });
  return { dong, theSo, viec, nhanXet, chiMuc };
}
