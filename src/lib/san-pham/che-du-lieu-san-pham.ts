/**
 * BẢN CHE trang Sản phẩm cho người thiếu `gia-von-loi-nhuan:xem`: dựng ĐỐI TƯỢNG MỚI chỉ gồm trường được phép —
 * pick từng trường, KHÔNG spread rồi xoá — nên thêm trường mới vào kiểu đầy đủ thì mặc định KHÔNG lọt ra bản che.
 * Nhãn `DaChe` chỉ gắn ở đây (cùng khuôn `src/lib/kenh/che-du-lieu-kenh.ts`).
 *
 * Hàm nhận kiểu "nguồn" tối thiểu: truyền được dữ liệu đủ quyền (thừa trường — bị bỏ) lẫn dữ liệu loader dựng riêng
 * cho vai che (không có giá vốn). Tồn kho KHÔNG bị che: ai xem được trang đều thấy tồn, còn bán được, nhãn kho.
 * Thuần: không Prisma/Next.
 */
import type {
  ChiTietSanPhamChe,
  DiemNgaySanPham,
  DongMaChe,
  DongMaChung,
  DongSanPhamChe,
  DongSanPhamChung,
  DuLieuTrangSanPhamChe,
  DongKhongKhopSku,
  KenhLoc,
  MaChiTietChe,
  MaChiTietChung,
  NhanSanPham,
  NhanSanPhamChe,
  NhanXet,
  QuyenThaoTacSanPham,
  ThongTinKySanPham,
  TheSoSanPhamChe,
  TheSoSanPhamCheTruong,
  TrangThaiUrlSanPham,
  ViecSapHet,
  BoViecChe,
} from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { laNhanChiChuShop } from "@/lib/san-pham/tinh-nhan-san-pham";

const giuNhanChe = (nhan: readonly NhanSanPham[]): NhanSanPhamChe[] => nhan.filter((n) => !laNhanChiChuShop(n)) as NhanSanPhamChe[];

export function cheDongSanPham(d: DongSanPhamChung & { nhan: readonly NhanSanPham[] }): DongSanPhamChe {
  const che = {
    id: d.id,
    ten: d.ten,
    danhMuc: d.danhMuc,
    soMa: d.soMa,
    daBan: d.daBan,
    daBanTruoc: d.daBanTruoc,
    doanhThu: d.doanhThu,
    doanhThuTruoc: d.doanhThuTruoc,
    ton: d.ton,
    tocDo: d.tocDo,
    conBanDuoc: d.conBanDuoc,
    khongBan: d.khongBan,
    soMaDuoiNguong: d.soMaDuoiNguong,
    tuKhoaTim: d.tuKhoaTim,
    ...(d.chuoi30 ? { chuoi30: d.chuoi30 } : {}),
    nhan: giuNhanChe(d.nhan),
  };
  return che as DongSanPhamChe;
}

export function cheDongMa(d: DongMaChung): DongMaChe {
  const che: DongMaChung = {
    variantId: d.variantId,
    spId: d.spId,
    ten: d.ten,
    danhMuc: d.danhMuc,
    sku: d.sku,
    nhan: d.nhan,
    ton: d.ton,
    nguong: d.nguong,
    nguongHieuLuc: d.nguongHieuLuc,
    duoiNguong: d.duoiNguong,
    daBan: d.daBan,
    tocDo: d.tocDo,
    conBanDuoc: d.conBanDuoc,
    khongBan: d.khongBan,
  };
  return che as DongMaChe;
}

export function cheTheSo(t: TheSoSanPhamCheTruong): TheSoSanPhamChe {
  const che: TheSoSanPhamCheTruong = {
    daBan: { nay: t.daBan.nay, truoc: t.daBan.truoc },
    doanhThu: { nay: t.doanhThu.nay, truoc: t.doanhThu.truoc },
    soSanPhamCoBan: t.soSanPhamCoBan,
    giaTrungBinh: t.giaTrungBinh,
    tongTon: t.tongTon,
    soNgayDuBan: t.soNgayDuBan,
    tongSanPham: t.tongSanPham,
    tongMa: t.tongMa,
  };
  return che as TheSoSanPhamChe;
}

/** Bản che chỉ có hai nhóm kho; nhóm tồn đọng bỏ "vốn nằm trong đó". */
export function cheViecCanLam(v: { sapHet: ViecSapHet; tonDong: { khoa: "tonDong"; soLuong: number; danhSach: string[] } }): BoViecChe {
  const che = {
    sapHet: {
      khoa: v.sapHet.khoa,
      soLuong: v.sapHet.soLuong,
      danhSach: [...v.sapHet.danhSach],
      soPhu: v.sapHet.soPhu,
      soSapHet: v.sapHet.soSapHet,
      soDaHet: v.sapHet.soDaHet,
    },
    tonDong: { khoa: v.tonDong.khoa, soLuong: v.tonDong.soLuong, danhSach: [...v.tonDong.danhSach] },
  };
  return che as BoViecChe;
}

/** Câu nhận xét: bỏ câu `nhayCam` (nhắc lãi/vốn), pick bốn trường còn lại. */
export function cheNhanXet(ds: readonly (NhanXet & { nhayCam?: boolean })[]): NhanXet[] {
  return ds
    .filter((x) => !x.nhayCam)
    .map((x) => ({ loai: x.loai, mucDo: x.mucDo, chu: x.chu, locLienQuan: { ...x.locLienQuan } }));
}

function cheMaChiTiet(m: MaChiTietChung): MaChiTietChe {
  const che: MaChiTietChung = {
    variantId: m.variantId,
    sku: m.sku,
    nhan: m.nhan,
    giaBan: m.giaBan,
    ton: m.ton,
    nguong: m.nguong,
    nguongHieuLuc: m.nguongHieuLuc,
    duoiNguong: m.duoiNguong,
    daBan: m.daBan,
    tocDo: m.tocDo,
    conBanDuoc: m.conBanDuoc,
    khongBan: m.khongBan,
    canThem: m.canThem,
  };
  return che as MaChiTietChe;
}

export type ChiTietCheNguon = {
  id: string;
  ten: string;
  danhMuc: string;
  ma: readonly MaChiTietChung[];
  chuoiNgay: readonly DiemNgaySanPham[];
  theoKenh: Readonly<Record<string, number>>;
  tongCanThem: number;
};

export function cheChiTiet(c: ChiTietCheNguon): ChiTietSanPhamChe {
  const che = {
    coQuyenGiaVon: false as const,
    id: c.id,
    ten: c.ten,
    danhMuc: c.danhMuc,
    ma: c.ma.map(cheMaChiTiet),
    chuoiNgay: c.chuoiNgay.map((d) => ({ ngay: d.ngay, kenh: Object.fromEntries(Object.entries(d.kenh).map(([k, v]) => [k, { soLuong: v.soLuong, doanhThu: v.doanhThu }])) })),
    theoKenh: { ...c.theoKenh },
    tongCanThem: c.tongCanThem,
  };
  return che as ChiTietSanPhamChe;
}

export type DuLieuTrangCheNguon = {
  ky: ThongTinKySanPham;
  thamSo: TrangThaiUrlSanPham;
  kenhLoc: readonly KenhLoc[];
  quyenThaoTac: QuyenThaoTacSanPham;
  nguongMacDinh: number;
  dongKhongKhopSku: DongKhongKhopSku | null;
  dong: readonly (DongSanPhamChung & { nhan: readonly NhanSanPham[] })[];
  dongMa: readonly DongMaChung[] | null;
  theSo: TheSoSanPhamCheTruong;
  viec: { sapHet: ViecSapHet; tonDong: { khoa: "tonDong"; soLuong: number; danhSach: string[] } };
  /**
   * Câu nhận xét của bản che PHẢI đến từ `tinhNhanXetChe` (đường `dungKhoiChe`). Kiểu cấm `nhayCam` nên không thể đưa
   * danh sách câu của bản đủ quyền vào đây — nếu không, hai đường che sẽ ra hai bộ câu khác nhau.
   */
  nhanXet: readonly (NhanXet & { nhayCam?: never })[];
};

/**
 * Dựng bản che của cả trang từ khối do `dungKhoiChe` trả (hoặc dữ liệu đủ quyền cho các phần dòng/thẻ/việc): bỏ nhóm
 * việc giá vốn, bỏ trường lãi/biên/giá trị tồn của từng dòng; nhóm tồn đọng mất "vốn nằm trong đó". Câu nhận xét luôn
 * là bộ của `tinhNhanXetChe`.
 */
export function cheDuLieuTrang(d: DuLieuTrangCheNguon): DuLieuTrangSanPhamChe {
  const che = {
    coQuyenGiaVon: false as const,
    ky: {
      kyTinh: { tu: d.ky.kyTinh.tu, den: d.ky.kyTinh.den },
      kySoSanh: { tu: d.ky.kySoSanh.tu, den: d.ky.kySoSanh.den },
      nhanKySoSanh: d.ky.nhanKySoSanh,
      nhanKy: d.ky.nhanKy,
    },
    thamSo: {
      xem: d.thamSo.xem,
      tinhTrangMa: d.thamSo.tinhTrangMa,
      xepMa: d.thamSo.xepMa,
      chieuMa: d.thamSo.chieuMa,
      kenh: d.thamSo.kenh,
      viec: d.thamSo.viec,
      nhan: d.thamSo.nhan,
      xep: d.thamSo.xep,
      chieu: d.thamSo.chieu,
      dm: d.thamSo.dm,
      q: d.thamSo.q,
      trang: d.thamSo.trang,
      sp: d.thamSo.sp,
      dien: d.thamSo.dien,
    },
    kenhLoc: d.kenhLoc.map((k) => ({ id: k.id, ten: k.ten, mau: k.mau, thuTu: k.thuTu })),
    quyenThaoTac: { coQuyenSua: d.quyenThaoTac.coQuyenSua, coQuyenXuat: d.quyenThaoTac.coQuyenXuat },
    nguongMacDinh: d.nguongMacDinh,
    dongKhongKhopSku: d.dongKhongKhopSku
      ? { soDong: d.dongKhongKhopSku.soDong, soCai: d.dongKhongKhopSku.soCai, doanhThu: d.dongKhongKhopSku.doanhThu }
      : null,
    dong: d.dong.map(cheDongSanPham),
    dongMa: d.dongMa ? d.dongMa.map(cheDongMa) : null,
    theSo: cheTheSo(d.theSo),
    viec: cheViecCanLam(d.viec),
    nhanXet: cheNhanXet(d.nhanXet),
  };
  return che as DuLieuTrangSanPhamChe;
}
