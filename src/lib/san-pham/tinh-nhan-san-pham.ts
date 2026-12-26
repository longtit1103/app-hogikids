/**
 * Nhãn tình trạng của sản phẩm (hết hàng, sắp hết, tồn đọng, bán chậm, bán lỗ, chưa có giá vốn, bán chạy, mới).
 * Hàm THUẦN; nhãn tính theo MỌI kênh nên không đổi khi người dùng lọc một kênh.
 *
 * Bản che dùng `tinhNhanChe`: không biết giá vốn nên không bao giờ ra `ban-lo` / `chua-co-gia-von`.
 */
import {
  TAT_CA_KENH,
  type MaSanPham,
  type NguCanhTinh,
  type NhanSanPham,
  type NhanSanPhamChe,
  type SanPhamDauVao,
  type SanPhamDayDu,
} from "@/lib/san-pham/kieu-du-lieu-san-pham";
import {
  ban60Ngay,
  conBanDuoc,
  ngayBanDauSanPham,
  tinhChiSoBan,
  tocDoBan,
  tonSanPham,
  type ChiMucBan,
} from "@/lib/san-pham/tinh-chi-so-san-pham";

export const NHAN_TEN: Readonly<Record<NhanSanPham, string>> = Object.freeze({
  "het-hang": "Hết hàng",
  "sap-het": "Sắp hết",
  "ton-dong": "Tồn đọng",
  "ban-cham": "Bán chậm",
  "ban-lo": "Bán lỗ",
  "chua-co-gia-von": "Chưa có giá vốn",
  "ban-chay": "Bán chạy",
  moi: "Mới",
});

/** Tông màu huy hiệu: `xau` đỏ · `cam` · `vang` · `tot` xanh · `bang` xám. */
export type ToneNhan = "xau" | "cam" | "vang" | "tot" | "bang";
export const NHAN_TONE: Readonly<Record<NhanSanPham, ToneNhan>> = Object.freeze({
  "het-hang": "xau",
  "sap-het": "cam",
  "ton-dong": "vang",
  "ban-cham": "bang",
  "ban-lo": "xau",
  "chua-co-gia-von": "vang",
  "ban-chay": "tot",
  moi: "tot",
});

/** Hai nhãn liên quan giá vốn — chỉ người có quyền giá vốn thấy. */
export const NHAN_CHI_CHU_SHOP: readonly NhanSanPham[] = ["ban-lo", "chua-co-gia-von"];

/** Thứ tự chip lọc tình trạng (đầu danh sách là "Tất cả"). */
export const CHIP_TINH_TRANG: readonly ("tat-ca" | NhanSanPham)[] = [
  "tat-ca",
  "ban-chay",
  "sap-het",
  "het-hang",
  "ton-dong",
  "ban-lo",
  "chua-co-gia-von",
];

export const laNhanChiChuShop = (n: NhanSanPham): boolean => NHAN_CHI_CHU_SHOP.includes(n);

/** Số ngày một sản phẩm còn được coi là "Mới" kể từ ngày bán đầu tiên. */
const SO_NGAY_MOI = 14;
const NGAY_BAN_CHAM = 180;
const NGAY_SAP_HET = 14;

/** Ngưỡng cảnh báo hiệu lực của một mã: ngưỡng riêng, không có thì mặc định. */
export const nguongHieuLuc = (m: MaSanPham, ctx: NguCanhTinh): number => m.nguong ?? ctx.nguongMacDinh;

/** Số ngày từ `ngay` tới `homNay` (cả hai `yyyy-MM-dd`, không phụ thuộc múi giờ máy chạy). */
export function soNgayCach(homNay: string, ngay: string): number {
  const mili = (s: string) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
  return Math.round((mili(homNay) - mili(ngay)) / 86_400_000);
}

/**
 * Top 20% sản phẩm bán nhiều CÁI nhất kỳ này (mọi kênh): số suất = làm tròn 20% tổng số sản phẩm, tối thiểu 1; chỉ
 * lấy sản phẩm có bán. Hoà số cái ⇒ theo tên (`localeCompare("vi")`) rồi id, nên kết quả không phụ thuộc thứ tự đầu vào.
 */
export function tinhTapBanChay(sanPham: readonly SanPhamDauVao[], chiMuc: ChiMucBan): Set<string> {
  const xep = sanPham
    .map((s) => ({ id: s.id, ten: s.ten, q: tinhChiSoBan(s, chiMuc, TAT_CA_KENH, "nay").soLuong }))
    .filter((x) => x.q > 0)
    .sort((a, b) => b.q - a.q || a.ten.localeCompare(b.ten, "vi") || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return new Set(xep.slice(0, Math.max(1, Math.round(0.2 * sanPham.length))).map((x) => x.id));
}

/** Nhãn dùng chung hai bản; `giaVon` = hàm báo hai nhãn giá vốn (bản che truyền `null`). */
function nhanTheoLuat(
  sp: SanPhamDauVao,
  chiMuc: ChiMucBan,
  ctx: NguCanhTinh,
  banChay: ReadonlySet<string>,
  giaVon: ((sp: SanPhamDauVao) => { banLo: boolean; chuaCo: boolean }) | null,
): NhanSanPham[] {
  const ra: NhanSanPham[] = [];
  const ton = tonSanPham(sp);
  const toc = tocDoBan(sp, chiMuc);
  const con = conBanDuoc(sp, chiMuc);
  if (ton <= 0) ra.push("het-hang");
  if (ton > 0 && toc > 0 && ((con !== null && con <= NGAY_SAP_HET) || sp.ma.some((m) => m.ton <= nguongHieuLuc(m, ctx)))) ra.push("sap-het");
  if (ton > 0 && ban60Ngay(sp, chiMuc) === 0) ra.push("ton-dong");
  if (con !== null && con > NGAY_BAN_CHAM) ra.push("ban-cham");
  if (giaVon) {
    const g = giaVon(sp);
    if (g.banLo) ra.push("ban-lo");
    if (g.chuaCo) ra.push("chua-co-gia-von");
  }
  if (banChay.has(sp.id)) ra.push("ban-chay");
  const dau = ngayBanDauSanPham(sp, chiMuc);
  if (dau !== null && soNgayCach(ctx.homNay, dau) < SO_NGAY_MOI) ra.push("moi");
  return ra;
}

/** Nhãn đủ quyền, xếp theo ưu tiên (một sản phẩm có thể mang nhiều nhãn). */
export function tinhNhan(sp: SanPhamDayDu, chiMuc: ChiMucBan, ctx: NguCanhTinh, banChay: ReadonlySet<string>): NhanSanPham[] {
  return nhanTheoLuat(sp, chiMuc, ctx, banChay, (s) => {
    const ma = (s as SanPhamDayDu).ma;
    return { banLo: ma.some((m) => m.giaVon > 0 && m.giaBan < m.giaVon), chuaCo: ma.some((m) => m.giaVon === 0) };
  });
}

/** Nhãn bản che: không `ban-lo`, không `chua-co-gia-von`. */
export function tinhNhanChe(sp: SanPhamDauVao, chiMuc: ChiMucBan, ctx: NguCanhTinh, banChay: ReadonlySet<string>): NhanSanPhamChe[] {
  return nhanTheoLuat(sp, chiMuc, ctx, banChay, null) as NhanSanPhamChe[];
}
