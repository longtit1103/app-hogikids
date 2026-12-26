/**
 * Kỳ đang xem có ngày nào dữ liệu KOC phủ tới không. Hàm thuần.
 *
 * Không ngày nào phủ tới (thường là "Hôm nay": TikTok gửi dữ liệu KOC vào rạng sáng hôm sau) thì số 0 của các nhóm KOC
 * và "Không qua KOC" là CHƯA BIẾT, không phải "không có". Phủ một phần kỳ thì hiện như thường. Một đơn đã mang hoa hồng
 * Pancake KHÔNG làm cả kỳ thành đã biết: nhóm có đơn hiện số của nó, nhóm 0 đơn vẫn là chưa biết.
 */
import type { KhoangPhuKoc } from "@/lib/marketing/koc/kieu-du-lieu-koc";

/** `chua-ve` = sẽ có sau lượt đồng bộ rạng sáng; `qua-cu` = trước ngày bắt đầu có dữ liệu; `khong-co` = không hứa gì. */
export type KyChuaCoDuLieu = "chua-ve" | "qua-cu" | "khong-co";

export function kyChuaCoDuLieuKoc(
  ky: { tu: string; den: string },
  phu: Pick<KhoangPhuKoc, "tu" | "den" | "dongBoHong">,
): KyChuaCoDuLieu | null {
  if (phu.den === null || phu.den < phu.tu) return "khong-co";
  if (ky.den < phu.tu) return "qua-cu";
  if (ky.tu > phu.den) return phu.dongBoHong ? "khong-co" : "chua-ve";
  return null;
}

export function cauKyChuaCo(loai: KyChuaCoDuLieu, phuTu: string): string {
  const cau = "Chưa có dữ liệu KOC cho kỳ này.";
  if (loai === "chua-ve") return `${cau} TikTok gửi vào rạng sáng, bạn xem lại vào ngày mai.`;
  if (loai === "qua-cu") return `${cau} Dữ liệu KOC chỉ có từ ngày ${phuTu.split("-").reverse().join("/")}.`;
  return cau;
}
