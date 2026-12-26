/**
 * Tham số URL của trang Marketing: đọc `searchParams` thành trạng thái đã chuẩn hoá, và dựng link giữ kỳ. Hàm thuần.
 *
 * Luật:
 *  - Không có `tab` (hoặc giá trị lạ) ⇒ Tổng quan. Có `creator` ⇒ KOC và mở ngăn, ở bất kỳ tab nào.
 *  - Link cũ vẫn mở đúng chỗ: `creator` ⇒ KOC; `san-pham` ⇒ Thẻ sản phẩm; `noi-dung` chia theo `xem`.
 *  - `creator` giữ NGUYÊN VĂN, không cắt khoảng trắng: `""` là nhóm TikTok không báo tên, khác với không có tham số.
 *  - Thiếu quyền giá vốn: hai kiểu xếp theo tiền rơi về doanh thu, vì thứ tự dòng cũng để lộ lãi.
 */
import type { TabMarketing, XemKoc, XepKoc } from "@/lib/marketing/koc/kieu-du-lieu-koc";

type ThamSo = Record<string, string | undefined>;
type Cho = { tab: TabMarketing; xem: XemKoc };

const TAB: readonly TabMarketing[] = ["tong-quan", "koc", "video-shop", "live-shop", "the-san-pham", "quang-cao"];
const XEP: readonly XepKoc[] = ["lai", "doanh-thu", "so-don", "mat-vi-hoan"];
const XEP_CAN_QUYEN: readonly XepKoc[] = ["lai", "mat-vi-hoan"];
/** Tham số chọn kỳ — thứ duy nhất mang theo khi đổi tab. */
const THAM_SO_KY = ["tu", "den", "range"] as const;
/** Bộ lọc của các bảng cũ: tab đã quyết định thay. */
const THAM_SO_BO = ["taikhoan", "nguon"] as const;

function choDung(sp: ThamSo): Cho {
  if (sp.creator !== undefined || sp.tab === "creator") return { tab: "koc", xem: "nguoi" };
  if (sp.tab === "san-pham") return { tab: "the-san-pham", xem: "nguoi" };
  if (sp.tab === "noi-dung") {
    if (sp.xem === "san-pham") return { tab: "the-san-pham", xem: "nguoi" };
    if (sp.xem === "luot-xem") return { tab: "tong-quan", xem: "nguoi" };
    return { tab: "koc", xem: sp.xem === "live" ? "live" : "video" };
  }
  const tab = TAB.find((t) => t === sp.tab) ?? "tong-quan";
  return { tab, xem: tab === "koc" && (sp.xem === "video" || sp.xem === "live") ? sp.xem : "nguoi" };
}

/** Đưa link cũ về dạng hiện tại, giữ nguyên các tham số còn lại. Giá trị mặc định (`tong-quan`, `nguoi`) không ghi ra. */
export function chuanHoaThamSoMarketing(sp: ThamSo): ThamSo {
  const { tab, xem } = choDung(sp);
  const ra: ThamSo = { ...sp, tab, xem };
  if (tab === "tong-quan") delete ra.tab;
  if (xem === "nguoi") delete ra.xem;
  for (const k of THAM_SO_BO) delete ra[k];
  return ra;
}

export function docThamSoMarketing(sp: ThamSo, coQuyenGiaVon: boolean): Cho & { xep: XepKoc; q: string; creator: string | null } {
  const xep = XEP.find((x) => x === sp.xep) ?? "lai";
  return {
    ...choDung(sp),
    xep: !coQuyenGiaVon && XEP_CAN_QUYEN.includes(xep) ? "doanh-thu" : xep,
    q: (sp.q ?? "").trim(),
    creator: sp.creator ?? null,
  };
}

/**
 * Link tới `/marketing` sau khi áp `doi` lên tham số đang có (`null` = bỏ tham số). `doi` có `tab` ⇒ chỉ mang theo kỳ:
 * số trang, ô tìm, ngăn chi tiết của tab cũ vô nghĩa ở tab mới. Không có `tab` ⇒ ở lại đúng tab đang xem.
 */
export function hrefMarketing(sp: ThamSo, doi: Record<string, string | null>): string {
  const goc: ThamSo = Object.hasOwn(doi, "tab") ? Object.fromEntries(THAM_SO_KY.map((k) => [k, sp[k]])) : chuanHoaThamSoMarketing(sp);
  const p = new URLSearchParams();
  for (const [khoa, giaTri] of Object.entries({ ...goc, ...doi })) {
    if (giaTri !== undefined && giaTri !== null) p.set(khoa, giaTri);
  }
  const qs = p.toString();
  return qs ? `/marketing?${qs}` : "/marketing";
}
