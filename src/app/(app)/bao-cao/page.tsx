import { redirect } from "next/navigation";

import { chuanHoaSearchParams, type SearchParamsTho } from "@/lib/chuan-hoa-search-params";
import { yeuCauQuyenTrang } from "@/lib/quyen/cong-trang";

import { dichTuTrangBaoCao, type ThamSoBaoCaoCu } from "./dich-chuyen-huong";

/**
 * Trang Báo cáo đã bỏ (nội dung nằm ở Sản phẩm và Tài chính); địa chỉ cũ chỉ còn chuyển hướng cho bookmark và link đã
 * gửi đi. Chuyển hướng TẠM, không vĩnh viễn — cùng lý do với `/ton-kho`.
 *
 * Ở đây chỉ đòi đăng nhập: hai đích cần hai quyền khác nhau và mỗi trang đích tự từ chối người thiếu quyền
 * (`/khong-co-quyen` không dẫn ngược về đây nên không có vòng lặp).
 */
export default async function BaoCaoPage({ searchParams }: { searchParams: Promise<SearchParamsTho<ThamSoBaoCaoCu>> }) {
  await yeuCauQuyenTrang("/bao-cao");
  // Tham số lặp (?sp=a&sp=b) Next trả MẢNG — chuẩn hoá trước khi dựng đích.
  redirect(dichTuTrangBaoCao(chuanHoaSearchParams(await searchParams)));
}
