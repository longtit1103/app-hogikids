/**
 * Tham số URL của trang Sản phẩm (spec §1): đọc `searchParams` → trạng thái đã chuẩn hoá, và hàm ngược `dungQuery`.
 * Hàm THUẦN (không Next/Prisma).
 *
 * Luật:
 *  - `kenh` lạ / kênh không có đơn trong cửa sổ ⇒ về tất cả kênh.
 *  - Người thiếu quyền giá vốn: bỏ `loc` giá vốn (`viec-daBanThieuGiaVon`, `viec-lechPancake`, `chua-co-gia-von`,
 *    `ban-lo`) và `xep=lai|bien` — không báo lỗi, rơi về mặc định.
 *  - Link cũ (`da_ban_thieu_gia_von`, `thieu_gia_von`, `sap_het`) đổi sang từ vựng mới, bỏ `trang` (không còn nghĩa);
 *    `daDungAlias = true` để page chuyển hướng 308 tới `hrefSanPham(trangThai)`.
 */
import { chuoiDauTien } from "@/lib/chuan-hoa-search-params";
import {
  TAT_CA_KENH,
  type ChieuXep,
  type KhoaViec,
  type KhoaXep,
  type NhanSanPham,
  type TrangThaiUrlSanPham,
} from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { laNhanChiChuShop, NHAN_TEN } from "@/lib/san-pham/tinh-nhan-san-pham";
import { CHIEU_XEP_MAC_DINH, KHOA_XEP, KHOA_XEP_MAC_DINH, khoaXepChoPhep } from "@/lib/san-pham/xep-loc-san-pham";

export type SearchParamsSanPham = Record<string, string | string[] | undefined>;

const KHOA_VIEC: readonly KhoaViec[] = ["sapHet", "daBanThieuGiaVon", "lechPancake", "tonDong"];
/** Hai nhóm việc nói về giá vốn — người thiếu quyền không vào được. */
const VIEC_CHU_SHOP: readonly KhoaViec[] = ["daBanThieuGiaVon", "lechPancake"];

const DO_DAI_Q_TOI_DA = 80;
const DO_DAI_ID_TOI_DA = 120;
const TRANG_TOI_DA = 1_000_000;

const laKhoaViec = (x: string): x is KhoaViec => (KHOA_VIEC as readonly string[]).includes(x);
const laNhan = (x: string): x is NhanSanPham => Object.hasOwn(NHAN_TEN, x);
const laKhoaXep = (x: string): x is KhoaXep => (KHOA_XEP as readonly string[]).includes(x);

export type KetQuaGiaiThamSo = {
  trangThai: TrangThaiUrlSanPham;
  /** URL có dùng alias cũ ⇒ page chuyển hướng tới từ vựng mới. */
  daDungAlias: boolean;
};

function docLoc(tho: string | undefined, coQuyenGiaVon: boolean): { viec: KhoaViec | null; nhan: NhanSanPham | null; alias: boolean } {
  const khong = { viec: null, nhan: null, alias: false };
  if (!tho) return khong;
  const viecHopLe = (v: KhoaViec) => (coQuyenGiaVon || !VIEC_CHU_SHOP.includes(v) ? v : null);
  // Link cũ: ngữ nghĩa đã đổi sang nhóm/nhãn mới (spec §1.2).
  if (tho === "da_ban_thieu_gia_von") return { viec: viecHopLe("daBanThieuGiaVon"), nhan: null, alias: true };
  if (tho === "sap_het") return { viec: "sapHet", nhan: null, alias: true };
  if (tho === "thieu_gia_von") return { viec: null, nhan: coQuyenGiaVon ? "chua-co-gia-von" : null, alias: true };
  if (tho.startsWith("viec-")) {
    const v = tho.slice(5);
    return laKhoaViec(v) ? { viec: viecHopLe(v), nhan: null, alias: false } : khong;
  }
  if (laNhan(tho) && (coQuyenGiaVon || !laNhanChiChuShop(tho))) return { viec: null, nhan: tho, alias: false };
  return khong;
}

/**
 * `tapKenhHopLe` = id các kênh có đơn hợp lệ trong cửa sổ đang đọc (nút của thanh lọc kênh).
 */
export function giaiThamSoSanPham(
  sp: SearchParamsSanPham,
  coQuyenGiaVon: boolean,
  tapKenhHopLe: ReadonlySet<string> | readonly string[],
): KetQuaGiaiThamSo {
  const tap = tapKenhHopLe instanceof Set ? tapKenhHopLe : new Set(tapKenhHopLe);
  const kenhTho = chuoiDauTien(sp.kenh);
  const kenh = kenhTho && kenhTho !== TAT_CA_KENH && tap.has(kenhTho) ? kenhTho : TAT_CA_KENH;

  const loc = docLoc(chuoiDauTien(sp.loc), coQuyenGiaVon);

  const [khoaTho = "", chieuTho = ""] = (chuoiDauTien(sp.xep) ?? "").split(".");
  const khoaDung = laKhoaXep(khoaTho) && khoaXepChoPhep(khoaTho, coQuyenGiaVon);
  const xep: KhoaXep = khoaDung ? (khoaTho as KhoaXep) : KHOA_XEP_MAC_DINH;
  const chieu: ChieuXep = khoaDung ? (chieuTho === "tang" ? "tang" : "giam") : CHIEU_XEP_MAC_DINH;

  const dm = (chuoiDauTien(sp.dm) ?? "").trim();
  const q = (chuoiDauTien(sp.q) ?? "").slice(0, DO_DAI_Q_TOI_DA);
  const trangTho = Number.parseInt(chuoiDauTien(sp.trang) ?? "", 10);
  const trang = loc.alias || !(trangTho >= 1) ? 1 : Math.min(trangTho, TRANG_TOI_DA);
  const spMo = (chuoiDauTien(sp.sp) ?? "").trim().slice(0, DO_DAI_ID_TOI_DA);

  return {
    trangThai: {
      kenh,
      viec: loc.viec,
      nhan: loc.nhan,
      xep,
      chieu,
      dm: dm || null,
      q,
      trang,
      sp: spMo || null,
      // Điền nhanh sửa giá vốn ⇒ thiếu quyền giá vốn thì cờ này luôn tắt, dù URL có `dien=1`.
      dien: coQuyenGiaVon && chuoiDauTien(sp.dien) === "1",
    },
    daDungAlias: loc.alias,
  };
}

/** Hàm ngược của `giaiThamSoSanPham`: bỏ mọi giá trị mặc định khỏi URL (đúng bản mẫu `capNhatUrl`). */
export function dungQuery(tt: TrangThaiUrlSanPham): URLSearchParams {
  const p = new URLSearchParams();
  if (tt.kenh !== TAT_CA_KENH) p.set("kenh", tt.kenh);
  const loc = tt.viec ? `viec-${tt.viec}` : tt.nhan;
  if (loc) p.set("loc", loc);
  if (!(tt.xep === KHOA_XEP_MAC_DINH && tt.chieu === CHIEU_XEP_MAC_DINH)) p.set("xep", `${tt.xep}.${tt.chieu}`);
  if (tt.dm) p.set("dm", tt.dm);
  if (tt.q.trim()) p.set("q", tt.q);
  if (tt.trang > 1) p.set("trang", String(tt.trang));
  if (tt.sp) p.set("sp", tt.sp);
  if (tt.dien) p.set("dien", "1");
  return p;
}

/** `/san-pham?...` — giữ thêm tham số kỳ nếu truyền (`tu`+`den` hoặc `range`). */
export function hrefSanPham(tt: TrangThaiUrlSanPham, giuKy?: { tu?: string; den?: string; range?: string }): string {
  const p = dungQuery(tt);
  if (giuKy?.tu && giuKy.den) {
    p.set("tu", giuKy.tu);
    p.set("den", giuKy.den);
  } else if (giuKy?.range) {
    p.set("range", giuKy.range);
  }
  const qs = p.toString();
  return qs ? `/san-pham?${qs}` : "/san-pham";
}

/**
 * Dấu TƯỜNG MINH cho "`q` này do tra SKU sinh ra": khi `?q=<sku>` khớp đúng một sản phẩm, server chuyển hướng sang
 * `?sp=<id>&q=<sku>&tra=sku`. Có `tra=sku` ⇒ `q` không phải bộ lọc người dùng gõ, nên đóng ngăn kéo được phép bỏ `q`
 * (nếu không, tải lại sẽ mở lại đúng ngăn kéo vừa đóng). Không có dấu ⇒ `q` là bộ lọc của người dùng, luôn giữ.
 * Không đoán từ việc "trang tải với cả `sp` lẫn `q`": người dùng đang lọc rồi bấm một dòng, tải lại, cũng ra URL đó.
 */
export const THAM_SO_TRA_SKU = "tra";
export const GIA_TRI_TRA_SKU = "sku";

/** Đích chuyển hướng của tra SKU: như `hrefSanPham` nhưng kèm dấu `tra=sku`. */
export function hrefSanPhamTuTraSku(tt: TrangThaiUrlSanPham, giuKy?: { tu?: string; den?: string; range?: string }): string {
  const href = hrefSanPham(tt, giuKy);
  return `${href}${href.includes("?") ? "&" : "?"}${THAM_SO_TRA_SKU}=${GIA_TRI_TRA_SKU}`;
}

/** Trạng thái mặc định (không lọc, xếp theo doanh thu giảm dần). */
export const TRANG_THAI_MAC_DINH: Readonly<TrangThaiUrlSanPham> = Object.freeze({
  kenh: TAT_CA_KENH,
  viec: null,
  nhan: null,
  xep: KHOA_XEP_MAC_DINH,
  chieu: CHIEU_XEP_MAC_DINH,
  dm: null,
  q: "",
  trang: 1,
  sp: null,
  dien: false,
});
