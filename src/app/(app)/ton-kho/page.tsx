import { redirect } from "next/navigation";

import { chuanHoaSearchParams, type SearchParamsTho } from "@/lib/chuan-hoa-search-params";
import { yeuCauQuyenTrang } from "@/lib/quyen/cong-trang";

import { dichTuTrangTonKho } from "./dich-chuyen-huong";

/**
 * Trang Tồn kho đã gộp vào Sản phẩm; địa chỉ cũ chỉ còn chuyển hướng cho bookmark và link đã gửi đi. Dùng chuyển
 * hướng TẠM, không vĩnh viễn: trình duyệt nhớ chuyển hướng vĩnh viễn rất lâu, sau này muốn dùng lại địa chỉ này sẽ vướng.
 */
export default async function TonKhoPage({
  searchParams,
}: {
  searchParams: Promise<SearchParamsTho<{ q?: string; loc?: string }>>;
}) {
  await yeuCauQuyenTrang("/ton-kho", "san-pham:xem");
  // Tham số lặp (?q=a&q=b) Next trả MẢNG — chuẩn hoá trước khi dựng đích.
  redirect(dichTuTrangTonKho(chuanHoaSearchParams(await searchParams)));
}
