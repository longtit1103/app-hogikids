import {
  isCashMovementKind,
  isKindNoPhaiTraGhiTay,
  KIND_CUTOVER,
  kindGanSoQuy,
  type CashMovementKindTatCa,
} from "@/lib/cash-movements/cash-movement-kinds";

/**
 * Luật thao tác (sửa/xoá) MỘT dòng ghi tay `CashMovement` trên màn hình — hàm THUẦN dùng chung bảng ghi tay cũ
 * (`CashMovementTable`) và Sổ quỹ gộp của trang Tài chính, để hai nơi không bao giờ lệch luật. Đây là TIỆN DỤNG
 * giao diện (ẩn nút); cổng thật vẫn là action ở server.
 *
 * Thứ tự xét y bảng cũ:
 * 1. Thiếu `tai-chinh-dong-tien:sua` ⇒ không gì.
 * 2. Điều chỉnh mở sổ nợ (`CUTOVER_*`): CHỈ chủ shop sửa số/mô tả, KHÔNG ai xoá (một lần, cố định).
 * 3. Bốn kind nợ phải trả ghi tay (trả thẻ, trả NCC, NCC hoàn, nạp ví ads — kể cả nạp bằng thẻ không đi qua quỹ):
 *    cần `tai-chinh-so-quy:sua` + đã bật theo dõi nợ (form sửa cần danh sách hồ sơ).
 * 4. Kind không có form thường (vd lãi nhập gốc — đi cặp với dòng lãi kỳ) ⇒ không thao tác.
 * 5. Kind gắn khoản vay / sổ tiết kiệm ⇒ cần `tai-chinh-so-quy:sua`.
 */
export type ThaoTacDong = { sua: boolean; xoa: boolean; lyDo: string | null };

export type QuyenThaoTacDong = {
  suaDongTien: boolean;
  suaSoQuy: boolean;
  laChuShop: boolean;
  /** Đã bật theo dõi nợ VÀ có lựa chọn hồ sơ cho form (`docLuaChonDongTienNo` khác null). */
  noPhaiTraCoSan: boolean;
};

const KHONG = (lyDo: string): ThaoTacDong => ({ sua: false, xoa: false, lyDo });
const DU: ThaoTacDong = { sua: true, xoa: true, lyDo: null };

export function thaoTacDongGhiTay(row: { kind: CashMovementKindTatCa }, q: QuyenThaoTacDong): ThaoTacDong {
  if (!q.suaDongTien) return KHONG("Cần quyền sửa dòng tiền.");
  if (KIND_CUTOVER.includes(row.kind)) {
    if (!q.laChuShop) return KHONG("Điều chỉnh mở sổ nợ chỉ chủ shop sửa.");
    return { sua: true, xoa: false, lyDo: "Điều chỉnh mở sổ nợ chỉ sửa được số/mô tả, không xoá." };
  }
  if (isKindNoPhaiTraGhiTay(row.kind)) {
    if (!q.suaSoQuy) return KHONG("Dòng nợ phải trả cần quyền sửa Sổ quỹ.");
    if (!q.noPhaiTraCoSan) return KHONG("Chưa bật theo dõi nợ phải trả.");
    return DU;
  }
  if (!isCashMovementKind(row.kind)) return KHONG("Dòng do app sinh kèm kỳ vay — sửa qua kỳ vay.");
  if (kindGanSoQuy(row.kind) && !q.suaSoQuy) return KHONG("Dòng gắn khoản vay / sổ tiết kiệm cần quyền sửa Sổ quỹ.");
  return DU;
}
