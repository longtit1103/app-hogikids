/**
 * Promise được stream xuống khối `<Suspense>` (chuỗi Lãi/Lỗ 6/12 tháng, Việc cần làm, Lịch tiền) — UI đọc bằng
 * `use()` và KHÔNG tự bắt reject. Lỗi ⇒ log server kèm nhãn + trả `duPhong` (giá trị rỗng hoặc trạng thái lỗi của
 * khối), để một khối hỏng không đánh sập cả tab. Promise trả về không bao giờ reject ⇒ cũng không còn unhandled
 * rejection trong lúc chờ `<Suspense>` gắn vào. `muc` = nhãn mục đứng đầu dòng log, để biết lỗi của trang nào.
 */
export function boLoiChoSuspense<T>(p: Promise<T>, duPhong: T, nhan: string, muc = "tai-chinh"): Promise<T> {
  return p.catch((e: unknown) => {
    console.error(`[${muc}] ${nhan} lỗi — khối hiện giá trị dự phòng, tab vẫn hiện`, e);
    return duPhong;
  });
}
