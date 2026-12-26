/**
 * Luật "KOC cần xem lại" và nhắc phụ thuộc một KOC. Hàm thuần.
 *
 * Danh sách này dùng để quyết định gỡ người, nên thà bỏ sót còn hơn chỉ nhầm: ít đơn thì chưa kết luận, và nhóm TikTok
 * không báo tên (gộp nhiều người) không bao giờ được nêu ra như một người.
 */
import type { DongCanXemLai, DongKoc, DuLieuTabKoc } from "@/lib/marketing/koc/kieu-du-lieu-koc";

/** KOC dưới số đơn này trong kỳ: chưa đủ để kết luận. */
export const NGUONG_IT_DON = 5;
/** Từ số đơn hoàn này trở lên là "hoàn nhiều". */
export const NGUONG_HOAN = 3;
/** Một KOC chiếm từ tỉ lệ này của đơn KOC là phụ thuộc. */
export const NGUONG_PHU_THUOC = 0.3;
/** Kỳ có ít đơn KOC hơn số này thì không nhắc phụ thuộc. */
export const MIN_DON_PHU_THUOC = 20;
/** Chênh dưới số điểm phần trăm này so với mức chung thì coi là ngang. */
export const NGUONG_CHENH_DIEM = 2;

function mucHoan(k: DongKoc, chung: number | null): DongCanXemLai["mucHoan"] {
  if (chung === null) return "ngang";
  // Làm tròn 6 chữ số để sai số dấu phẩy động không kéo ca chênh đúng 2 điểm về "ngang".
  const chenh = Math.round((k.hoan / k.don - chung) * 100 * 1e6) / 1e6;
  if (Math.abs(chenh) < NGUONG_CHENH_DIEM) return "ngang";
  return chenh > 0 ? "cao" : "thap";
}

/**
 * Lỗ nặng nhất lên đầu, rồi mất vì hoàn giảm dần. Bị che tiền ⇒ chỉ còn luật hoàn, xếp theo số đơn hoàn. `tiktokVanTra` để
 * trống: số quyết toán không có trong `DongKoc`, bộ đọc dữ liệu điền sau.
 */
export function canXemLaiKoc(ds: readonly DongKoc[], tiLeHoanChung: number | null): DongCanXemLai[] {
  const ra: DongCanXemLai[] = [];
  for (const k of ds) {
    if (k.koc === "" || k.don < NGUONG_IT_DON) continue;
    const lyDo: DongCanXemLai["lyDo"] = [];
    if (k.tien && k.tien.lai < 0) lyDo.push("lo");
    if (k.hoan >= NGUONG_HOAN) lyDo.push("hoan-nhieu");
    if (lyDo.length > 0) ra.push({ ...k, lyDo, mucHoan: mucHoan(k, tiLeHoanChung), tiktokVanTra: null });
  }
  const lo = (k: DongKoc) => Math.min(k.tien?.lai ?? 0, 0);
  const mat = (k: DongKoc) => k.tien?.matViHoan ?? 0;
  return ra.sort((a, b) => lo(a) - lo(b) || mat(b) - mat(a) || b.hoan - a.hoan || (a.koc < b.koc ? -1 : 1));
}

/** KOC lớn nhất nếu chiếm từ 30% đơn KOC. Mẫu số gồm cả đơn TikTok không báo tên. */
export function phuThuocMotKoc(ds: readonly DongKoc[]): DuLieuTabKoc["phuThuoc"] {
  const tongDon = ds.reduce((s, k) => s + k.don, 0);
  if (tongDon < MIN_DON_PHU_THUOC) return null;
  let lon: DongKoc | null = null;
  for (const k of ds) {
    if (k.koc !== "" && (!lon || k.don > lon.don || (k.don === lon.don && k.koc < lon.koc))) lon = k;
  }
  return lon && lon.don / tongDon >= NGUONG_PHU_THUOC ? { koc: lon.koc, don: lon.don, tongDon } : null;
}
