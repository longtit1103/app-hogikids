/**
 * Tham số URL + href của trang Kênh (spec §1). GIỮ đúng tên + giá trị link cũ của `/kenh/:id`
 * (`tab=don-hang|quang-cao`, `q`, `trang`, `trang_thai` = slug `ORDER_STATUS_META` cách dấu phẩy). `?so_sanh=` cũ bị
 * bỏ qua lặng lẽ. Kỳ gốc giải bằng `giaiKyGocKenh` (cùng thứ tự #254, cookie do page đọc rồi truyền vào); tham số kỳ
 * được chép để link trong trang giữ kỳ.
 * Thuần: không Prisma/Next.
 */
import { chuoiDauTien } from "@/lib/chuan-hoa-search-params";
import { NHAN_PRESET, resolveRangePreset, selectionFromQuery, type DateRange, type DateRangeSelection } from "@/lib/date-range";
import type {
  TabKenh,
  ThamSoKy,
  ThamSoMotKenh,
  ThamSoSoKenh,
  ThamSoSoKenhChe,
  ThuTuXep,
} from "@/lib/kenh/kieu-du-lieu-kenh";
import { ORDER_STATUS_META, slugToStatus } from "@/lib/orders/order-status-meta";
import { docSoTrang } from "@/lib/pagination";

/** `searchParams` thô của Next (giá trị là mảng khi tham số lặp). */
export type SearchParamsKenh = Record<string, string | string[] | undefined>;

/**
 * Kỳ GỐC của trang Kênh theo hợp đồng #254 (URL `tu/den` > `range` > lựa chọn đã lưu > "Tháng này") — cùng thứ tự
 * `resolveRangeFromParams` — kèm TÊN preset đang chọn cho dòng kỳ ("Tháng này", "7 ngày"…; `null` khi "Tùy chọn").
 * `daLuu` = `docLuaChonDaLuu()` (page đọc cookie rồi truyền vào; hàm này không đụng Next).
 */
export function giaiKyGocKenh(
  sp: SearchParamsKenh,
  now: Date,
  daLuu: DateRangeSelection | null
): { rangeGoc: DateRange; nhanKy: string | null } {
  const luaChon: DateRangeSelection = selectionFromQuery(
    { tu: chuoiDauTien(sp.tu), den: chuoiDauTien(sp.den), range: chuoiDauTien(sp.range) },
    now
  ) ??
    daLuu ?? { preset: "this_month", range: resolveRangePreset("this_month", now) };
  return { rangeGoc: luaChon.range, nhanKy: luaChon.preset === "custom" ? null : NHAN_PRESET[luaChon.preset] };
}

const XEP_HOP_LE: readonly ThuTuXep[] = ["loi-nhuan", "doanh-thu", "so-don"];

/** Tham số kỳ cần giữ: đủ cặp `tu`+`den` ⇒ giữ cặp; không thì `range` nếu có (như `hrefChuyenTabGiuKhoangNgay`). */
export function docThamSoKy(sp: SearchParamsKenh): ThamSoKy {
  const tu = chuoiDauTien(sp.tu);
  const den = chuoiDauTien(sp.den);
  if (tu && den) return { tu, den };
  const range = chuoiDauTien(sp.range);
  return range ? { range } : {};
}

/**
 * `/kenh?xep=`: thiếu/lạ ⇒ `loi-nhuan`; người không xem lợi nhuận ⇒ `doanh-thu` thay cho `loi-nhuan`.
 */
export function docThamSoSoKenh(sp: SearchParamsKenh, coLoiNhuan: true): ThamSoSoKenh;
export function docThamSoSoKenh(sp: SearchParamsKenh, coLoiNhuan: false): ThamSoSoKenhChe;
export function docThamSoSoKenh(sp: SearchParamsKenh, coLoiNhuan: boolean): ThamSoSoKenh | ThamSoSoKenhChe;
export function docThamSoSoKenh(sp: SearchParamsKenh, coLoiNhuan: boolean): ThamSoSoKenh | ThamSoSoKenhChe {
  const tho = chuoiDauTien(sp.xep);
  const xin: ThuTuXep = tho !== undefined && (XEP_HOP_LE as readonly string[]).includes(tho) ? (tho as ThuTuXep) : "loi-nhuan";
  const ky = docThamSoKy(sp);
  if (coLoiNhuan) return { xep: xin, ky };
  return { xep: xin === "loi-nhuan" ? "doanh-thu" : xin, ky };
}

const laTabKenh = (x: string | undefined): x is TabKenh => x === "don-hang" || x === "quang-cao";

/** `/kenh/:id?tab=&q=&trang=&trang_thai=` — y hệt cách `kenh/[id]/page.tsx` đọc trước 16/12. */
export function docThamSoMotKenh(sp: SearchParamsKenh): ThamSoMotKenh {
  const tab = chuoiDauTien(sp.tab);
  return {
    tab: laTabKenh(tab) ? tab : "don-hang",
    q: chuoiDauTien(sp.q) ?? "",
    trang: docSoTrang(chuoiDauTien(sp.trang)),
    trangThai: slugToStatus(chuoiDauTien(sp.trang_thai) ?? ""),
    ky: docThamSoKy(sp),
  };
}

function chuoiKy(ky: ThamSoKy): URLSearchParams {
  const p = new URLSearchParams();
  if (ky.tu && ky.den) {
    p.set("tu", ky.tu);
    p.set("den", ky.den);
  } else if (ky.range) {
    p.set("range", ky.range);
  }
  return p;
}

const gan = (duongDan: string, p: URLSearchParams): string => {
  const qs = p.toString();
  return qs ? `${duongDan}?${qs}` : duongDan;
};

/** `/kenh` giữ kỳ (+ `xep` khi truyền — client `replaceState` khi đổi "Xếp theo"). */
export function hrefSoKenh(ky: ThamSoKy, xep?: ThuTuXep): string {
  const p = chuoiKy(ky);
  if (xep) p.set("xep", xep);
  return gan("/kenh", p);
}

/** `/kenh/:id` giữ kỳ (dòng xếp hạng, câu "Đáng chú ý", bộ chuyển kênh). */
export function hrefMotKenh(kenhId: string, ky: ThamSoKy): string {
  return gan(`/kenh/${encodeURIComponent(kenhId)}`, chuoiKy(ky));
}

/** Slug "hoàn hàng,huỷ/bom" — lấy từ `ORDER_STATUS_META` (không gõ tay). */
const SLUG_HOAN_HUY = `${ORDER_STATUS_META.RETURNED.slug},${ORDER_STATUS_META.CANCELLED.slug}`;

/**
 * "Xem các đơn hoàn/huỷ ↓" (B4): `/kenh/:id?tab=don-hang&<kỳ>&trang_thai=hoan_hang,huy_bom#don-hang`.
 * Dấu phẩy để nguyên (không `%2C`) — đúng dạng link cũ người dùng đã lưu.
 */
export function hrefXemDonHoanHuy(kenhId: string, ky: ThamSoKy): string {
  const p = chuoiKy(ky);
  const qs = ["tab=don-hang", p.toString(), `trang_thai=${SLUG_HOAN_HUY}`].filter(Boolean).join("&");
  return `/kenh/${encodeURIComponent(kenhId)}?${qs}#don-hang`;
}
