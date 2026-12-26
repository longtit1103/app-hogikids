/**
 * Chú thích biểu đồ "Doanh thu và quảng cáo theo ngày" của một kênh. Đường quảng cáo vẽ số SÀN BÁO (chưa trừ tín dụng
 * TikTok tặng); chú thích nhắc điều đó phải tính theo CHÍNH chuỗi ngày đang vẽ, không theo kỳ tính (kỳ 1 ngày vẽ 7 ngày,
 * ngày có tín dụng có thể không nằm trong kỳ tính). Thuần: không Prisma/Next/React.
 */
import type { DiemNgayKenhCheTruong } from "@/lib/kenh/kieu-du-lieu-kenh";

/** Σ tín dụng TikTok tặng của các ngày trong chuỗi vẽ (đã kẹp theo ngày ở nguồn). */
export function tongTinDungChuoiNgay(diem: readonly Pick<DiemNgayKenhCheTruong, "tinDungTang">[]): number {
  return diem.reduce((tong, d) => tong + d.tinDungTang, 0);
}
