/**
 * Chữ nói một đơn hoàn hoặc hủy mất bao nhiêu — MỘT luật cho danh sách đơn trong ngăn và văn bản gửi TikTok. Hàm thuần.
 *
 * App ghi phí hoàn theo Pancake. Khi Pancake chưa ghi (`chuaChotPhi`) mà TikTok đã quyết toán thì lấy số của TikTok: in
 * "mất 0 ₫" trong lúc TikTok đã trừ tiền là nói sai. Chỉ là chữ hiện ra, không đổi lãi.
 */
import { formatVnd } from "@/lib/format";
import type { DonCuaKoc } from "@/lib/marketing/koc/kieu-du-lieu-koc";

/** `daChot: false` chỉ khi chưa bên nào có số. Bị che tiền (`tien: null`) ⇒ không có chữ nào, kể cả số quyết toán. */
export type TienDonHoan = { mat: string | null; daChot: boolean; vanTra: string | null };

export function tienDonHoan({ ketCuc, tien, quyetToan: q }: Pick<DonCuaKoc, "ketCuc" | "tien" | "quyetToan">): TienDonHoan {
  if (!tien || ketCuc === "hop-le") return { mat: null, daChot: true, vanTra: null };
  const vanTra = q && q.doanhThu > 0 && q.rong > 0 ? `TikTok vẫn trả ${formatVnd(q.rong)}` : null;
  if (!tien.chuaChotPhi) {
    const coGi = ketCuc === "hoan" || tien.matViHoan !== 0;
    return { mat: coGi ? `mất ${formatVnd(tien.matViHoan)}` : null, daChot: true, vanTra };
  }
  if (!q) return { mat: "chưa chốt phí", daChot: false, vanTra: null };
  if (q.rong < 0) return { mat: `TikTok trừ ${formatVnd(-q.rong)}`, daChot: true, vanTra: null };
  return { mat: vanTra ? null : `mất ${formatVnd(0)}`, daChot: true, vanTra };
}
