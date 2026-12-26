/**
 * Href chuyển tab của các trang có thanh chọn khoảng ngày (`/tai-chinh`, `/bao-cao`, `/kenh/:id`).
 *
 * Luật chung (trước đây chép tay ở ba trang, nay một chỗ):
 *  - tab đích TRÙNG tab mặc định ⇒ bỏ hẳn `tab` khỏi URL (URL gọn, khớp đường vào mặc định);
 *  - giữ kỳ đang xem: có ĐỦ `tu` + `den` (Tùy chọn) thì giữ cặp đó, KHÔNG thì giữ `range` (preset) nếu có —
 *    không bao giờ giữ cả hai, vì `resolveRangeFromParams` ưu tiên `tu/den` và `range` thừa chỉ gây nhiễu;
 *  - KHÔNG giữ filter riêng của tab đang mở (danh mục, kênh, trang, trạng thái…) — sang tab khác là bộ lọc khác;
 *  - `soSanh` (chỉ `/kenh/:id` truyền) giữ chế độ so sánh, đặt SAU tham số kỳ;
 *  - không còn tham số nào ⇒ trả đúng `duongDan`, không đuôi `?`.
 *
 * Thứ tự khoá trong chuỗi query là một phần hợp đồng (test ghim): `tab` → `tu`/`den` hoặc `range` → `so_sanh`.
 */
export function hrefChuyenTabGiuKhoangNgay<T extends string>(tuyChon: {
  duongDan: string;
  tabDich: T;
  tabMacDinh: T;
  khoang: { tu?: string; den?: string; range?: string };
  soSanh?: string;
}): string {
  const { duongDan, tabDich, tabMacDinh, khoang, soSanh } = tuyChon;
  const params = new URLSearchParams();
  if (tabDich !== tabMacDinh) params.set("tab", tabDich);
  if (khoang.tu && khoang.den) {
    params.set("tu", khoang.tu);
    params.set("den", khoang.den);
  } else if (khoang.range) {
    params.set("range", khoang.range);
  }
  if (soSanh) params.set("so_sanh", soSanh);
  const qs = params.toString();
  return qs ? `${duongDan}?${qs}` : duongDan;
}
