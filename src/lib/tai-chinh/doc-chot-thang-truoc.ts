import { endOfMonth, format, subMonths } from "date-fns";

import { ensureRecurringExpensesForMonths } from "@/lib/expenses/ensure-recurring-expenses";
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import { docMocM } from "@/lib/no-phai-tra/cong-bat-no-phai-tra";
import { prisma } from "@/lib/prisma";
import { docSoDuChot, thangChot, tinhKhoanCauTruc } from "@/lib/so-quy/doi-chieu-so-du-chot";
import { listKhoanVay } from "@/lib/so-quy/khoan-vay-queries";
import { ngayMoSo, tinhSoQuyThang } from "@/lib/so-quy/so-quy-queries";
import type { ChotThangTruoc } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";
import { tongDangGui } from "@/lib/tiet-kiem/so-tiet-kiem-queries";

/**
 * Tháng liền trước tháng chứa `now` đã tới lúc chốt mà CHƯA có bản chốt số dư — CÙNG luật
 * `ghepDoiChieuSoDuChot` (tháng đó không nằm trước tháng mở sổ). `null` = đã chốt / chưa mở sổ / chưa tới lúc.
 * Rẻ (2 câu đọc) — dùng cho "Việc cần làm".
 */
export async function thangTruocChuaChot(now: Date): Promise<Date | null> {
  const thangTruoc = subMonths(thangChot(now), 1);
  const [d0, chot] = await Promise.all([ngayMoSo(), docSoDuChot(thangTruoc)]);
  if (d0 === null || chot !== null) return null;
  return thangTruoc.getTime() >= thangChot(d0).getTime() ? thangTruoc : null;
}

/**
 * Đích của F4 "Chốt số dư cuối tháng" trong "+ Ghi": tháng liền trước khi còn chưa chốt, không thì tháng đang
 * chạy (mở F4 ở chế độ sửa nếu tháng đó đã có bản chốt). Đủ props form cũ + cuối kỳ sổ để so tại chỗ. `null` =
 * chưa mở sổ (không có gì để so). Sinh chi phí định kỳ của tháng đích TRƯỚC khi đọc sổ — cùng thứ tự với tab Dòng
 * tiền cũ, không thì "cuối kỳ" F4 so lệch "cuối kỳ" của thẻ chốt.
 */
export async function docChotThangTruoc(now: Date): Promise<ChotThangTruoc | null> {
  const truoc = await thangTruocChuaChot(now);
  const thang = truoc ?? thangChot(now);
  await ensureRecurringExpensesForMonths([thang]);
  const khoang = { from: thang, to: endOfMonth(thang) };
  const [soQuy, chot, loans, dangGui, mocM, soVi] = await Promise.all([
    tinhSoQuyThang(khoang),
    truoc !== null ? Promise.resolve(null) : docSoDuChot(thang),
    listKhoanVay(),
    tongDangGui(),
    docMocM(),
    prisma.viAdsTraTruoc.count(),
  ]);
  if (soQuy.d0 === null) return null;
  return {
    thangIso: thang.toISOString(),
    thangNhan: formatNgayVn(thang, "MM/yyyy"),
    chuaChot: truoc !== null,
    chot: chot === null ? null : { soDuBank: chot.soDuBank, tienMat: chot.tienMat, note: chot.note },
    cauTruc: tinhKhoanCauTruc(loans, dangGui.tong),
    nguCanhChot: {
      // Y thẻ chốt cũ (`cash-flow-tab.tsx`): tháng có mốc bật (hoặc sau đó) so theo công thức quỹ mới.
      sauBatNoPhaiTra: mocM !== null && format(mocM, "yyyy-MM-dd") <= format(endOfMonth(thang), "yyyy-MM-dd"),
      coHoSoViAds: soVi > 0,
    },
    cuoiKySo: soQuy.cuoiKy,
  };
}
