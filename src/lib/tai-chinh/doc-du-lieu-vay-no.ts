import { endOfMonth, startOfMonth } from "date-fns";

import { ensureRecurringExpensesForMonths } from "@/lib/expenses/ensure-recurring-expenses";
import { docMocM } from "@/lib/no-phai-tra/cong-bat-no-phai-tra";
import { docKhoiNoPhaiTra } from "@/lib/no-phai-tra/doc-khoi-no-phai-tra";
import { tinhSauKhiTraHetNo } from "@/lib/no-phai-tra/sau-khi-tra-het-no";
import { docDuLieuNhaCungCap } from "@/lib/no-phai-tra/tach-no/doc-du-lieu-nha-cung-cap";
import { docHoSoViAds } from "@/lib/no-phai-tra/vi-ads-queries";
import { listKhoanVay } from "@/lib/so-quy/khoan-vay-queries";
import { tinhSoQuyThang } from "@/lib/so-quy/so-quy-queries";
import type { DuLieuVayNo } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";
import type { QuyenTaiChinh } from "@/lib/tai-chinh/quyen-tai-chinh";
import { listSoTietKiem, tongDangGui, tongLaiDaNhanTrongKy } from "@/lib/tiet-kiem/so-tiet-kiem-queries";

/**
 * Loader tab Vay & nợ — "số tại hôm nay" (không theo kỳ chung): khoản vay + kỳ chờ, thẻ tín dụng + phiếu nhập còn
 * nợ (`docKhoiNoPhaiTra`), sổ tiết kiệm, Σ lãi tiết kiệm đã nhận trong THÁNG NÀY, "Sau khi trả hết nợ" (chưa bật ⇒
 * null), ví quảng cáo trả trước (CHỈ chủ shop, như hôm nay). Cả tab đòi `so-quy:xem` — gọi thiếu quyền là lỗi
 * cổng của trang ⇒ ném (đóng, không trả dữ liệu).
 */
export async function docDuLieuVayNo(q: QuyenTaiChinh, now: Date = new Date()): Promise<DuLieuVayNo> {
  if (!q.xemSoQuy) throw new Error("docDuLieuVayNo: người xem không có quyền Sổ quỹ");
  const thangNay = { from: startOfMonth(now), to: endOfMonth(now) };
  // Quỹ hôm nay của dòng "Sau khi trả hết nợ" phải bằng số thẻ Quỹ ⇒ cùng thứ tự sinh định kỳ → đọc.
  await ensureRecurringExpensesForMonths([thangNay.from]);
  const [loans, khoi, sos, dangGui, laiNhanTrongKy, soQuy, viAds, nhaCungCap] = await Promise.all([
    listKhoanVay(),
    docKhoiNoPhaiTra(),
    listSoTietKiem(),
    tongDangGui(),
    tongLaiDaNhanTrongKy(thangNay),
    tinhSoQuyThang(thangNay),
    q.laChuShop ? docHoSoViAds() : Promise.resolve(null),
    docMocM().then((m) => docDuLieuNhaCungCap({ daBat: m !== null, xemGiaVon: q.xemGiaVon })),
  ]);
  return {
    loans,
    khoi,
    sos,
    tongDangGui: dangGui,
    laiNhanTrongKy,
    sauTraNo: khoi.mocM === null ? null : tinhSauKhiTraHetNo(soQuy.quyHomNay, khoi.the, khoi.phieu, loans),
    viAds,
    nhaCungCap,
  };
}
