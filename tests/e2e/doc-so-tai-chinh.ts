import type { Locator, Page } from "./fixture-cho-trang-stream-xong";

/**
 * Đọc số / chọn chip trên trang Tài chính (bố cục 5 tab) — dùng chung cho các spec e2e cũ đã chuyển sang giao diện
 * mới. Chỉ là cách TÌM phần tử; ý kiểm (số tiền, quyền, cảnh báo) nằm ở từng spec.
 */

/** "−35.000 ₫" → -35000; "480.000 ₫" → 480000. Đảo ngược `formatVnd()` (U+2212 MINUS SIGN hoặc "-"). */
export function docTienVnd(text: string): number {
  const am = /[-−]/.test(text);
  const chuSo = text.replace(/[^\d]/g, "");
  const n = chuSo === "" ? 0 : Number(chuSo);
  return am ? -n : n;
}

/**
 * Cột "Số tiền" (ô thứ hai) của một dòng bảng Lãi/Lỗ theo NHÃN HIỂN THỊ (vd "Giá vốn hàng bán", "Lợi nhuận gộp").
 * Bảng là lưới `role="row"`/`role="cell"`; nhãn khớp NGUYÊN VẸN (regex neo) để "Phí sàn" không trùng "Phí sàn đơn
 * hoàn/hủy". Tháng chưa có dữ liệu ⇒ tab hiện thẻ rỗng thay bảng — trả 0 (mốc hợp lệ trên DB sạch).
 *
 * `innerText` (chữ người dùng thấy): bản in ẩn chú thích dưới nhãn — không lẫn vào ô số.
 */
export async function docSoDongLaiLo(page: Page, nhan: string): Promise<number> {
  if ((await page.getByText(/Chưa có dữ liệu tháng/).count()) > 0) return 0;
  const thoat = nhan.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const dong = page
    .locator('[role="row"]')
    .filter({ has: page.getByText(new RegExp(`^${thoat}$`)) })
    .first();
  return docTienVnd(await dong.locator('[role="cell"]').nth(1).innerText());
}

/** Bấm một chip/đoạn trong nhóm nút (`role="group"` mang `aria-label`) của form F1/F2 — thay `Select` cũ. */
export async function chonTrongNhom(phamVi: Page | Locator, nhom: string, ten: string): Promise<void> {
  await phamVi.getByRole("group", { name: nhom, exact: true }).getByRole("button", { name: ten, exact: true }).click();
}

/**
 * Chọn loại khoản ở form "Ghi khoản tiền" (F2): đoạn chiều "Tiền vào | Tiền ra" rồi chip loại của chiều đó.
 */
export async function chonLoaiKhoanTien(phamVi: Page | Locator, chieu: "Tiền vào" | "Tiền ra", loai: string): Promise<void> {
  await chonTrongNhom(phamVi, "Chiều tiền", chieu);
  await chonTrongNhom(phamVi, "Loại khoản", loai);
}

/**
 * Mở form "Ghi khoản tiền" (F2, thêm mới) từ nút "+ Ghi khoản tiền" của khối Sổ quỹ (tab Tiền & quỹ) — chỗ thay
 * nút "+ Nhập quỹ" của bảng ghi tay `#ghi-tay` cũ. Trả về hộp thoại.
 */
export async function moFormGhiKhoanTien(page: Page): Promise<Locator> {
  await page.goto("/tai-chinh?tab=tien");
  await page.locator("#so-quy").getByRole("button", { name: "+ Ghi khoản tiền" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("heading", { name: "Ghi khoản tiền" }).waitFor();
  return dialog;
}

/**
 * Dòng Sổ quỹ (gộp) mang `moTa`: gõ vào ô "Tìm diễn giải…" để không phụ thuộc trang (20 dòng/trang, mới nhất
 * trước) trên DB e2e tích luỹ. Trả về locator các dòng khớp (kể cả nhóm "Đã ghi trước").
 */
export async function timDongSoQuy(page: Page, moTa: string): Promise<Locator> {
  const soQuy = page.locator("#so-quy");
  await soQuy.getByRole("searchbox").fill(moTa);
  return soQuy.getByTestId("so-quy-dong-chay-row").filter({ hasText: moTa });
}
