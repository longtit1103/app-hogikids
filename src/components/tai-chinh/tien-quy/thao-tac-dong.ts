/**
 * Luật thao tác (sửa/xoá) một dòng ghi tay của Sổ quỹ gộp — dùng CHUNG hàm thuần với bảng ghi tay cũ để hai nơi
 * không bao giờ lệch luật. Ẩn nút chỉ để tiện; cổng thật vẫn là action ở server.
 */
export {
  thaoTacDongGhiTay as thaoTacDong,
  type QuyenThaoTacDong,
  type ThaoTacDong,
} from "@/lib/cash-movements/thao-tac-dong-ghi-tay";
