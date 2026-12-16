/** Hộp báo "không dựng được dự báo quỹ" — dùng chung khối Lịch tiền và khối "Tiền 60 ngày" gọn; tab vẫn trả 200. */
export function HopLoiDuBao() {
  return (
    <div
      className="rounded-xl border border-hairline p-4 text-sm text-muted-foreground"
      data-testid="so-quy-du-bao-loi"
    >
      Không dựng được dự báo quỹ — tải lại trang; nếu vẫn lỗi báo lại để kiểm.
    </div>
  );
}
