/**
 * Dựng file Excel của trang Sản phẩm từ dữ liệu ĐÃ lọc + ĐÃ sắp (route gọi đúng hàm lọc + sắp của màn hình trên đúng khối
 * dữ liệu của trang). Hàm THUẦN: không Prisma/Next, không đọc đồng hồ.
 *
 * Bất biến:
 *  - Bản đủ quyền và bản che là HAI hàm dựng riêng, kiểu dòng của bản che không mang giá vốn / lãi / biên / giá trị tồn
 *    nên không có đường nào đưa số đó ra file; bộ cột bản che là danh sách khác hẳn, không phải "ẩn cột".
 *  - Tiền và số lượng là SỐ nguyên trong ô. Ô không có nghĩa (lãi chưa đủ giá vốn, biên khi doanh thu 0, còn bán được khi
 *    hết tồn mà không bán) để TRỐNG HẲN (không khoá trong dòng) — không chữ "—" trong cột số, tổng cột không bị lệch.
 *  - Chữ lấy từ dữ liệu ngoài (tên sản phẩm, danh mục, ô tìm) mà bắt đầu bằng `= + - @` hoặc tab/CR được chèn dấu `'` đầu
 *    chuỗi, cùng luật với các file xuất khác.
 *  - Xem theo sản phẩm: `San pham` · `Tung ma` (mọi mã của các sản phẩm trong file) · `Thong tin`. Xem từng cỡ/màu:
 *    `Tung ma` · `Thong tin`. Tiêu đề cột cố định kể cả khi rỗng; `Thong tin` ghi kỳ, kênh, bộ lọc, cách sắp, chú thích.
 */
import { TEN_TINH_TRANG_MA } from "@/lib/san-pham/dong-ma-san-pham";
import type {
  DongMa,
  DongMaChe,
  DongSanPham,
  DongSanPhamChe,
  DuLieuTrangSanPham,
  DuLieuTrangSanPhamChe,
  DuLieuTrangSanPhamTheoQuyen,
  KhoaViec,
  KhoaXep,
  KhoaXepMa,
} from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { TAT_CA_KENH } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { NHAN_TEN } from "@/lib/san-pham/tinh-nhan-san-pham";
import { TEN_VIEC } from "@/lib/san-pham/xep-loc-san-pham";
import {
  anToanO,
  khongBanChu,
  lam2,
  maTheoSanPham,
  sheetMaChe,
  sheetMaDayDu,
  type DongXlsx,
  type GiaTriO,
  type SheetXuatSanPham,
} from "@/lib/san-pham/xuat-ma-san-pham-xlsx";

export type { SheetXuatSanPham };

export const TEN_SHEET_BANG = "San pham";
export const TEN_SHEET_THONG_TIN = "Thong tin";

export const HEADER_XUAT_SAN_PHAM_CHUNG: readonly string[] = [
  "Sản phẩm",
  "Danh mục",
  "Số mã",
  "Nhãn",
  "Đã bán",
  "Đã bán kỳ so sánh",
  "Doanh thu",
  "Doanh thu kỳ so sánh",
  "Tồn",
  "Tốc độ bán mỗi ngày",
  "Còn bán được (ngày)",
  "Không bán",
  "Số mã dưới ngưỡng",
];

/** Cột chỉ người có quyền giá vốn thấy — nối SAU cột chung. */
export const HEADER_XUAT_SAN_PHAM_GIA_VON: readonly string[] = [
  "Giá vốn kỳ này",
  "Lãi trước phí sàn và voucher",
  "Biên lãi (%)",
  "Giá trị tồn",
  "Ghi chú giá vốn",
];

const HEADER_THONG_TIN = ["Mục", "Nội dung"];

/** Chữ tiêu đề cột của từng khoá sắp xếp (khớp tiêu đề cột trong bảng). */
const TEN_COT_XEP: Readonly<Record<KhoaXep, string>> = {
  ten: "Sản phẩm (tên)",
  daBan: "Đã bán",
  doanhThu: "Doanh thu",
  lai: "Lãi trước phí sàn và voucher",
  bien: "Biên lãi",
  ton: "Tồn",
  con: "Còn bán được (ngày)",
};

/** Như trên cho cách xem từng mã. `von`/`gt` chỉ tới được đây ở bản đủ quyền (`khoaXepMaChoPhep` đã bỏ từ khâu đọc URL). */
const TEN_COT_XEP_MA: Readonly<Record<KhoaXepMa, string>> = {
  con: "Còn bán được (ngày)",
  ton: "Tồn",
  daBan: "Đã bán",
  ten: "Sản phẩm (tên)",
  nguong: "Ngưỡng",
  von: "Giá vốn",
  gt: "Giá trị tồn",
};

/** `yyyy-MM-dd` → `dd/MM/yyyy`. */
const ngayVn = (s: string): string => s.split("-").reverse().join("/");
const khoangNgay = (k: { tu: string; den: string }): string => (k.tu === k.den ? ngayVn(k.tu) : `${ngayVn(k.tu)} – ${ngayVn(k.den)}`);

/** `yyyy-MM-dd` → `yyMMdd` cho tên file. */
const ngayGon = (s: string): string => s.slice(2).replaceAll("-", "");

/**
 * Phần trăm làm tròn 1 số lẻ: làm tròn trên TRỊ TUYỆT ĐỐI rồi gắn dấu (`Math.round` lệch về +∞ nên −12,35 thành −12,3),
 * kết quả 0 luôn là +0 (ô không ra "-0").
 */
function phanTram(tyLe: number): number {
  const phanNghin = Math.round(Math.abs(tyLe) * 1000);
  return phanNghin === 0 ? 0 : (Math.sign(tyLe) * phanNghin) / 10;
}

/** Cột chung. Khoá nào không có nghĩa thì không có trong dòng (ô trống). */
function cotChung(d: DongSanPham | DongSanPhamChe): DongXlsx {
  const dong: DongXlsx = {
    "Sản phẩm": anToanO(d.ten),
    "Danh mục": anToanO(d.danhMuc),
    "Số mã": d.soMa,
    Nhãn: d.nhan.map((n) => NHAN_TEN[n]).join(", "),
    "Đã bán": d.daBan,
    "Đã bán kỳ so sánh": d.daBanTruoc,
    "Doanh thu": d.doanhThu,
    "Doanh thu kỳ so sánh": d.doanhThuTruoc,
    Tồn: d.ton,
    "Tốc độ bán mỗi ngày": lam2(d.tocDo),
    "Không bán": khongBanChu(d.khongBan),
    "Số mã dưới ngưỡng": d.soMaDuoiNguong,
  };
  if (d.conBanDuoc !== null) dong["Còn bán được (ngày)"] = d.conBanDuoc;
  return dong;
}

/** Cột giá vốn. Lãi/biên bỏ trống khi chưa đủ giá vốn (số sẽ cao ảo) hoặc không có doanh thu để chia. */
function cotGiaVon(d: DongSanPham): DongXlsx {
  const ghiChu: string[] = [];
  if (d.laiChuaDu) ghiChu.push("Lãi chưa đủ giá vốn: có mã đã bán mà giá vốn 0, lãi và biên để trống");
  if (d.tonThieuGiaVon) ghiChu.push("Giá trị tồn chưa gồm mã thiếu giá vốn");
  const dong: DongXlsx = { "Giá vốn kỳ này": d.giaVonKy, "Giá trị tồn": d.giaTriTon, "Ghi chú giá vốn": ghiChu.join("; ") };
  if (d.daBan > 0 && !d.laiChuaDu) {
    dong["Lãi trước phí sàn và voucher"] = d.lai;
    if (d.bien !== null) dong["Biên lãi (%)"] = phanTram(d.bien);
  }
  return dong;
}

type ThongTinXuat = Pick<DuLieuTrangSanPhamTheoQuyen, "ky" | "thamSo" | "kenhLoc" | "dongKhongKhopSku">;

function tenKenh(du: ThongTinXuat): string {
  if (du.thamSo.kenh === TAT_CA_KENH) return "Tất cả kênh";
  return du.kenhLoc.find((k) => k.id === du.thamSo.kenh)?.ten ?? du.thamSo.kenh;
}

/** Mô tả bộ lọc đang áp (`null` khi không lọc gì). Bản che không bao giờ có nhóm/nhãn giá vốn nên không in chúng. */
function moTaBoLoc(t: ThongTinXuat["thamSo"]): string {
  const phan: string[] = [];
  if (t.tinhTrangMa) phan.push(`Tình trạng: ${TEN_TINH_TRANG_MA[t.tinhTrangMa]}`);
  if (t.viec) phan.push(`Nhóm việc: ${TEN_VIEC[t.viec as KhoaViec]}`);
  if (t.nhan) phan.push(`Nhãn: ${NHAN_TEN[t.nhan]}`);
  if (t.dm) phan.push(`Danh mục: ${t.dm}`);
  if (t.q.trim()) phan.push(`Tìm: ${t.q.trim()}`);
  return phan.length ? phan.join("; ") : "Không lọc";
}

type DongThongTin = [muc: string, noiDung: GiaTriO];

/** Số dòng của các sheet bảng; `sanPham = null` ⇔ file của cách xem từng mã (không có sheet `San pham`). */
type SoDongFile = { sanPham: number | null; ma: number };

function sheetThongTin(du: ThongTinXuat, so: SoDongFile, ghiChuRieng: readonly string[]): SheetXuatSanPham {
  const { ky, thamSo } = du;
  const chiMa = so.sanPham === null;
  const [cotXep, chieu] = chiMa ? [TEN_COT_XEP_MA[thamSo.xepMa], thamSo.chieuMa] : [TEN_COT_XEP[thamSo.xep], thamSo.chieu];
  const muc: DongThongTin[] = [["Kỳ", `${khoangNgay(ky.kyTinh)}${ky.nhanKy ? ` (${ky.nhanKy})` : ""}`]];
  // Sheet từng mã không có cột kỳ so sánh.
  if (!chiMa) muc.push(["So sánh với", `${ky.nhanKySoSanh} (${khoangNgay(ky.kySoSanh)})`]);
  muc.push(["Kênh", tenKenh(du)], ["Bộ lọc", moTaBoLoc(thamSo)], ["Sắp xếp", `${cotXep}, ${chieu === "tang" ? "tăng dần" : "giảm dần"}`]);
  if (so.sanPham !== null) muc.push(["Số sản phẩm trong file", so.sanPham]);
  muc.push(["Số mã trong file", so.ma]);
  if (thamSo.kenh !== TAT_CA_KENH) {
    muc.push([
      "Chú thích",
      chiMa
        ? "Đã bán tính theo kênh đã chọn; Tồn, Tốc độ bán, Còn bán được luôn tính trên mọi kênh."
        : "Đã bán và Doanh thu tính theo kênh đã chọn; Tồn, Tốc độ bán, Còn bán được, Nhãn và nhóm việc luôn tính trên mọi kênh.",
    ]);
  }
  for (const c of ghiChuRieng) muc.push(["Chú thích", c]);
  if (du.dongKhongKhopSku) {
    const k = du.dongKhongKhopSku;
    muc.push(["Chú thích", `${k.soDong} dòng hàng (${k.soCai} cái) bán trong kỳ chưa có mã nên không nằm trong bảng.`]);
  }
  return {
    name: TEN_SHEET_THONG_TIN,
    header: HEADER_THONG_TIN,
    rows: muc.map(([m, n]) => ({ Mục: m, "Nội dung": typeof n === "string" ? anToanO(n) : n })),
  };
}

const CHU_THICH_DOANH_THU = "Doanh thu là tiền hàng sau giảm giá từng dòng, chưa trừ voucher cả đơn và phí sàn.";
const CHU_THICH_NGUONG = "Ngưỡng là ngưỡng riêng của mã, mã không đặt riêng thì là ngưỡng mặc định; tồn bằng hoặc thấp hơn ngưỡng là dưới ngưỡng.";
const CHU_THICH_GIA_TRI_TON = "Giá trị tồn từng mã = Tồn × Giá vốn hiện hành; mã chưa có giá vốn để trống hai cột này.";

/** Bản đủ quyền, xem theo sản phẩm. `dong` đã lọc và sắp; mã lấy từ `du.dongMa` theo đúng các sản phẩm đó. */
export function dungXuatSanPhamDayDu(du: DuLieuTrangSanPham, dong: readonly DongSanPham[]): SheetXuatSanPham[] {
  const ma = maTheoSanPham(dong, du.dongMa);
  return [
    {
      name: TEN_SHEET_BANG,
      header: [...HEADER_XUAT_SAN_PHAM_CHUNG, ...HEADER_XUAT_SAN_PHAM_GIA_VON],
      rows: dong.map((d) => ({ ...cotChung(d), ...cotGiaVon(d) })),
    },
    sheetMaDayDu(ma),
    sheetThongTin(du, { sanPham: dong.length, ma: ma.length }, [
      `${CHU_THICH_DOANH_THU} Vì vậy tổng cao hơn Doanh thu ở trang Lãi/Lỗ đúng bằng voucher shop áp cho cả đơn.`,
      "Lãi trước phí sàn và voucher = Doanh thu − Giá vốn kỳ này; chưa trừ phí sàn, voucher cả đơn, quảng cáo.",
      "Dòng có ghi chú \"Lãi chưa đủ giá vốn\" để trống Lãi và Biên vì có mã đã bán mà chưa có giá vốn.",
      CHU_THICH_NGUONG,
      CHU_THICH_GIA_TRI_TON,
    ]),
  ];
}

/** Bản che, xem theo sản phẩm: chỉ cột chung. Kiểu dòng không có giá vốn / lãi / biên / giá trị tồn. */
export function dungXuatSanPhamChe(du: DuLieuTrangSanPhamChe, dong: readonly DongSanPhamChe[]): SheetXuatSanPham[] {
  const ma = maTheoSanPham(dong, du.dongMa);
  return [
    { name: TEN_SHEET_BANG, header: [...HEADER_XUAT_SAN_PHAM_CHUNG], rows: dong.map(cotChung) },
    sheetMaChe(ma),
    sheetThongTin(du, { sanPham: dong.length, ma: ma.length }, [CHU_THICH_DOANH_THU, CHU_THICH_NGUONG]),
  ];
}

/** Bản đủ quyền, xem từng cỡ/màu. `ma` đã lọc và sắp (`locVaXepMa`). */
export function dungXuatMaDayDu(du: DuLieuTrangSanPham, ma: readonly DongMa[]): SheetXuatSanPham[] {
  return [sheetMaDayDu(ma), sheetThongTin(du, { sanPham: null, ma: ma.length }, [CHU_THICH_NGUONG, CHU_THICH_GIA_TRI_TON])];
}

/** Bản che, xem từng cỡ/màu. */
export function dungXuatMaChe(du: DuLieuTrangSanPhamChe, ma: readonly DongMaChe[]): SheetXuatSanPham[] {
  return [sheetMaChe(ma), sheetThongTin(du, { sanPham: null, ma: ma.length }, [CHU_THICH_NGUONG])];
}

/** Tên file: `san-pham-<yyMMdd>-<yyMMdd>-<kênh>.xlsx` (kênh = `tat-ca` hoặc id kênh). */
export function tenFileXuatSanPham(du: ThongTinXuat): string {
  return `san-pham-${ngayGon(du.ky.kyTinh.tu)}-${ngayGon(du.ky.kyTinh.den)}-${du.thamSo.kenh}.xlsx`;
}

/**
 * Tập id sản phẩm của một nhóm việc, đúng nguồn với thẻ việc trên trang. Bản che không có nhóm giá vốn ⇒ TẬP RỖNG
 * (không bao giờ "không lọc" — nếu tham số lọt qua thì file rỗng chứ không lộ ra tập sản phẩm thiếu giá vốn).
 * `idLechPancake` là danh sách của khối nạp trễ (chỉ bản đủ quyền, route nạp riêng); thiếu ⇒ tập rỗng.
 */
export function tapIdTheoViec(du: DuLieuTrangSanPhamTheoQuyen, khoa: KhoaViec, idLechPancake: readonly string[] | null): ReadonlySet<string> {
  switch (khoa) {
    case "sapHet":
      return new Set(du.viec.sapHet.danhSach);
    case "tonDong":
      return new Set(du.viec.tonDong.danhSach);
    case "daBanThieuGiaVon":
      return new Set(du.coQuyenGiaVon ? du.viec.daBanThieuGiaVon.danhSach : []);
    case "lechPancake":
      return new Set(du.coQuyenGiaVon ? (idLechPancake ?? []) : []);
  }
}
