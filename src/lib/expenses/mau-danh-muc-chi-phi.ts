/**
 * Màu ổn định theo `categoryId` cho thanh tỉ lệ + chấm danh mục của Sổ chi phí. Danh mục hệ thống (seed) không
 * có cột màu trong schema nên khai HEX ở đây: bảy màu đầu đồng bộ token `globals.css`, `interest` là màu riêng
 * chưa có token. Dùng HEX (không `var(--…)`) vì `backgroundColor` inline cần giá trị chắc chắn resolve ở mọi nơi.
 */
const MAU_THEO_DANH_MUC: Readonly<Record<string, string>> = Object.freeze({
  purchase: "#cc785c",
  ads: "#2c6ecb",
  shipping: "#29845a",
  packaging: "#e8a55a",
  return_bom: "#c64545",
  fixed: "#4d4d4d",
  interest: "#7a5c99",
  other: "#8a8a8a",
});

/** Danh mục tự tạo ngoài các id hệ thống. */
const MAU_DANH_MUC_KHAC = "#a9583e";

export function mauDanhMuc(categoryId: string): string {
  return MAU_THEO_DANH_MUC[categoryId] ?? MAU_DANH_MUC_KHAC;
}
