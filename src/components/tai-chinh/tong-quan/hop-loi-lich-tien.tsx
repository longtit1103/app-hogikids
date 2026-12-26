/**
 * Hộp thay cho "Tiền 60 ngày tới" khi lịch không dựng được (dự báo ném lỗi) hoặc sổ quỹ chưa mở. Tab vẫn trả 200:
 * lỗi dự báo không được kéo sập cả Tổng quan.
 */
export function HopLoiLichTien() {
  return (
    <div
      data-testid="so-quy-du-bao-loi"
      role="status"
      className="rounded-xl border border-hairline p-4 text-sm text-tq-chu-phu"
    >
      Không dựng được dự báo quỹ — tải lại trang; nếu vẫn lỗi báo lại để kiểm.
    </div>
  );
}

export function HopChuaMoSoQuy() {
  return (
    <div data-testid="lich-tien-chua-mo-so" className="rounded-xl border border-hairline p-4 text-sm text-tq-chu-phu">
      Chưa mở sổ quỹ nên chưa có lịch tiền — ghi khoản tiền đầu tiên để bắt đầu.
    </div>
  );
}
