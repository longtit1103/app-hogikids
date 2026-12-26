import { capNhatSoPhieuNhapChuaGhi } from "./cap-nhat-so-phieu-nhap";

/**
 * Cập nhật lại số đếm trên dải nhắc việc NGAY sau một lượt ghi (duyệt chi phí nhập hàng, sổ nợ nhà cung cấp).
 *
 * NUỐT LỖI cố ý (cùng lý do với `dong-bo-gia-von-pancake.ts`): đây là tín hiệu nhắc việc, hỏng nó KHÔNG được
 * biến một lượt ghi THÀNH CÔNG thành câu báo lỗi. Mốc không nhích thì lưới "quá 26 giờ" tự lo.
 *
 * Mỗi lần gọi quét trọn Bronze phiếu nhập ⇒ ghi nhiều phiếu một lượt thì chỉ gọi ở phiếu cuối.
 */
export async function demLaiPhieuNhapSauKhiGhi(): Promise<void> {
  try {
    await capNhatSoPhieuNhapChuaGhi();
  } catch (e) {
    console.error("Không cập nhật được số phiếu nhập chờ ghi sau lượt ghi (lượt đêm sẽ tự sửa).", e);
  }
}
