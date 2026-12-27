/**
 * Loader `/san-pham`: một lần đọc cho cả trang. Page giải kỳ gốc + quyền + tham số URL rồi gọi hàm này; hàm chạy độc
 * lập được để test tích hợp gọi thẳng.
 *
 * Đọc song song: câu gộp (biến thể × kênh × bốn cửa sổ), nét 30 ngày, danh sách kênh, sản phẩm + biến thể, ngưỡng mặc
 * định, và (đủ quyền giá vốn) danh sách mã đã bán thiếu giá vốn. Phần còn lại là hàm thuần của `src/lib/san-pham`.
 *
 * Quyền giá vốn: nhánh thiếu quyền KHÔNG đọc `costPrice` và KHÔNG gọi nguồn Pancake; đầu vào của hàm dựng không có
 * trường giá vốn nên không thể tính ra lãi/vốn. Khối lệch Pancake (nặng) trả `Promise` để page nạp trễ.
 */
import type { DateRange } from "@/lib/date-range";
import { serializeDateRange } from "@/lib/date-range";
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import { prisma } from "@/lib/prisma";
import type { QuyenGiaVon } from "@/lib/queries/che-gia-von-types";
import { getDefaultThreshold } from "@/lib/queries/variants";
import { cheDuLieuTrang } from "@/lib/san-pham/che-du-lieu-san-pham";
import { docLechPancakeSanPham } from "@/lib/san-pham/doc/doc-lech-pancake-san-pham";
import { docMaDaBanThieuGiaVon } from "@/lib/san-pham/doc/doc-ma-da-ban-thieu-gia-von";
import { docSanPhamChe, docSanPhamDayDu } from "@/lib/san-pham/doc/doc-san-pham-dau-vao";
import { dungDongMa, dungDongMaChe } from "@/lib/san-pham/dong-ma-san-pham";
import { dungKhoiChe, dungKhoiDayDu, type DauVaoDung } from "@/lib/san-pham/dung-dong-san-pham";
import {
  TAT_CA_KENH,
  type DuLieuTrangSanPhamTheoQuyen,
  type KenhLoc,
  type KetQuaKhoi,
  type LechPancake,
  type NguCanhTinh,
  type QuyenThaoTacSanPham,
  type ThongTinKySanPham,
  type TrangThaiUrlSanPham,
} from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { docGopBanSanPham, docNet30NgaySanPham, dungCuaSoDoc, tongKhongKhop } from "@/lib/san-pham/doc/sql-gop-ban-san-pham";

export type ThamSoDocDuLieuSanPham = {
  /** Kỳ tính đã kẹp về hôm nay. */
  kyTinh: DateRange;
  kySoSanh: DateRange;
  /** "cùng kỳ tháng trước" · "hôm qua" … */
  nhanKySoSanh: string;
  /** Tên preset; `null` khi "Tùy chọn". */
  nhanKy: string | null;
  thamSo: TrangThaiUrlSanPham;
  quyen: QuyenGiaVon;
  quyenThaoTac: QuyenThaoTacSanPham;
  now: Date;
  /**
   * `true` ⇒ KHÔNG đọc Bronze Pancake: `lechPancake` trả sẵn `{ ok: false }`. Dành cho caller không dùng khối đó (xuất
   * Excel chỉ cần nó khi lọc theo nhóm lệch Pancake). Mặc định `false` = hành vi của trang.
   */
  boQuaLechPancake?: boolean;
  /** Dựng thêm dòng từng mã (`dongMa`). Mặc định: chỉ khi đang xem "Từng cỡ/màu", để cách xem Sản phẩm không nặng thêm. */
  canDongMa?: boolean;
};

/** Nét 30 ngày của một kênh (hoặc cộng mọi kênh): `sản phẩm → mảng 30 số`. */
function net30TheoKenh(net: Map<string, Map<string, number[]>>, kenh: string): Map<string, number[]> {
  const ra = new Map<string, number[]>();
  for (const [sp, theoKenh] of net) {
    const mang = new Array<number>(30).fill(0);
    for (const [k, v] of theoKenh) if (kenh === TAT_CA_KENH || k === kenh) v.forEach((x, i) => (mang[i] += x));
    if (mang.some((x) => x > 0)) ra.set(sp, mang);
  }
  return ra;
}

export async function docDuLieuSanPham(p: ThamSoDocDuLieuSanPham): Promise<DuLieuTrangSanPhamTheoQuyen> {
  const cuaSo = dungCuaSoDoc(p.kyTinh, p.kySoSanh, p.now);
  const dayDu = p.quyen.coQuyenGiaVon;

  const [gop, net, kenhTho, nguongMacDinh, sanPhamDayDu, sanPhamChe, maThieuGiaVon] = await Promise.all([
    docGopBanSanPham(cuaSo),
    docNet30NgaySanPham(cuaSo, p.now),
    prisma.channel.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true, color: true, sortOrder: true } }),
    getDefaultThreshold(),
    dayDu ? docSanPhamDayDu() : Promise.resolve(null),
    dayDu ? Promise.resolve(null) : docSanPhamChe(),
    dayDu ? docMaDaBanThieuGiaVon(p.kyTinh) : Promise.resolve([]),
  ]);

  // Thanh lọc kênh: đúng nguồn /kenh (thứ tự, nhãn, màu), giữ kênh có hàng trong câu gộp.
  const kenhLoc: KenhLoc[] = kenhTho.filter((k) => gop.kenhCoDon.has(k.id)).map((k) => ({ id: k.id, ten: k.name, mau: k.color, thuTu: k.sortOrder }));
  const kenh = kenhLoc.some((k) => k.id === p.thamSo.kenh) ? p.thamSo.kenh : TAT_CA_KENH;
  const thamSo: TrangThaiUrlSanPham = { ...p.thamSo, kenh };

  const ctx: NguCanhTinh = { homNay: formatNgayVn(p.now, "yyyy-MM-dd"), nguongMacDinh };
  const dauVao: DauVaoDung = { dongGop: gop.dongGop, kenh, ctx, kenhLoc, chuoi30: net30TheoKenh(net, kenh) };
  const canDongMa = p.canDongMa ?? thamSo.xem === "ma";
  const ky: ThongTinKySanPham = {
    kyTinh: serializeDateRange(p.kyTinh),
    kySoSanh: serializeDateRange(p.kySoSanh),
    nhanKySoSanh: p.nhanKySoSanh,
    nhanKy: p.nhanKy,
  };
  const chung = { ky, thamSo, kenhLoc, quyenThaoTac: p.quyenThaoTac, nguongMacDinh, dongKhongKhopSku: tongKhongKhop(gop.khongKhopTheoKenh, kenh) };

  if (sanPhamDayDu) {
    const khoi = dungKhoiDayDu(sanPhamDayDu, dauVao, maThieuGiaVon);
    return {
      coQuyenGiaVon: true,
      ...chung,
      dong: khoi.dong,
      dongMa: canDongMa ? dungDongMa(sanPhamDayDu, khoi.chiMuc, ctx, kenh) : null,
      theSo: khoi.theSo,
      viec: khoi.viec,
      nhanXet: khoi.nhanXet,
      lechPancake: p.boQuaLechPancake
        ? Promise.resolve<KetQuaKhoi<LechPancake>>({ ok: false, loi: "Khối lệch Pancake không được đọc ở lượt này." })
        : docLechPancakeSanPham(sanPhamDayDu, khoi.chiMuc, maThieuGiaVon),
    };
  }
  const khoi = dungKhoiChe(sanPhamChe ?? [], dauVao);
  const dongMa = canDongMa ? dungDongMaChe(sanPhamChe ?? [], khoi.chiMuc, ctx, kenh) : null;
  return cheDuLieuTrang({ ...chung, dong: khoi.dong, dongMa, theSo: khoi.theSo, viec: khoi.viec, nhanXet: khoi.nhanXet });
}
