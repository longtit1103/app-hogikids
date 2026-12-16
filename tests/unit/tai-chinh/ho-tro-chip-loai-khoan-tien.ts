/**
 * Trợ giúp test cho form "Ghi khoản tiền": loại khoản là chip theo chiều (Tiền vào | Tiền ra), mỗi lúc chỉ
 * hiện chip của MỘT chiều. Hàm ở đây bấm lần lượt hai chiều rồi gom chip để so với danh sách loại mong đợi.
 * Chạy trong ngữ cảnh jsdom của test gọi (dùng `document`).
 */
import { fireEvent, screen } from "@testing-library/react";

type ChieuChip = "VAO" | "RA";

function bamChieu(chieu: ChieuChip): void {
  const nut = document.querySelector<HTMLButtonElement>(`button[data-chieu="${chieu}"]`);
  if (!nut) throw new Error(`không thấy nút chiều ${chieu}`);
  fireEvent.click(nut);
}

function chipDangHien(): { value: string; nhan: string }[] {
  return Array.from(document.querySelectorAll<HTMLButtonElement>("button[data-loai]")).map((b) => ({
    value: b.getAttribute("data-loai") ?? "",
    nhan: b.textContent ?? "",
  }));
}

/** Mọi chip loại khoản của cả hai chiều (kết thúc ở chiều "Tiền ra"). */
export function docMoiChipLoai(): { values: string[]; nhan: string[] } {
  bamChieu("VAO");
  const vao = chipDangHien();
  bamChieu("RA");
  const ra = chipDangHien();
  const tat = [...vao, ...ra];
  return { values: tat.map((c) => c.value), nhan: tat.map((c) => c.nhan) };
}

/** Bấm chip loại theo nhãn, sau khi chuyển đúng chiều của nó. */
export function chonChipLoai(chieu: ChieuChip, nhan: string): void {
  bamChieu(chieu);
  fireEvent.click(screen.getByRole("button", { name: nhan }));
}
