import { format } from "date-fns";

import { hrefXuatPnl } from "@/components/bao-cao/report-export-buttons";
import type { DateRange } from "@/lib/date-range";
import { ensureRecurringExpensesForMonths, monthStartsInRange } from "@/lib/expenses/ensure-recurring-expenses";
import { docCanhBaoTinDungTiktokTre } from "@/lib/no-phai-tra/canh-bao-tin-dung-tiktok-tre";
import { sumGmv } from "@/lib/reports/cash-flow";
import { laiChuaTinhHoanMotPhan } from "@/lib/reports/don-hoan-mot-phan";
import { buildPnlLineItems } from "@/lib/reports/pnl-line-items";
import { calcPnl } from "@/lib/reports/pnl";
import { phiHoanGhiNhamTrongKy } from "@/lib/reports/phi-hoan-ghi-nham";
import { computeBackfilledPlatformFee, computePlatformFeeComponents } from "@/lib/reports/platform-fee-breakdown";
import { computeVoucherBreakdown } from "@/lib/reports/voucher-breakdown";
import { boLoiChoSuspense } from "@/lib/tai-chinh/bo-loi-cho-suspense";
import { docChuoiLaiLo } from "@/lib/tai-chinh/doc-lai-lo-tong-quan";
import type { DuLieuLaiLo } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";
import type { QuyenTaiChinh } from "@/lib/tai-chinh/quyen-tai-chinh";
import { hrefTaiChinh, khoangThangChua, kyLaiLo } from "@/lib/tai-chinh/tham-so-tai-chinh";

/**
 * Loader tab Lãi/Lỗ — CHỈ P&L (nằm trong `FILE_CAM`). Dời nguyên các lời gọi của tab Lãi/Lỗ cũ (`tai-chinh/page.tsx`):
 * hai `calcPnl` + chi tiết phí sàn / voucher / phí sàn bù cho cả hai kỳ, Doanh số đặt hàng, cảnh báo độ tươi tín
 * dụng TikTok. Khác duy nhất: kỳ so = `kySoSanh` (chủ shop chốt 15/12) thay cho trọn tháng trước. Hai import ngoài
 * trục P&L (`sumGmv`, `docCanhBaoTinDungTiktokTre`) là ngoại lệ hẹp có lý do ghi ở lưới.
 */
export async function docDuLieuLaiLo(range: DateRange, q: QuyenTaiChinh, now: Date): Promise<DuLieuLaiLo> {
  if (!q.xemLaiLo) throw new Error("docDuLieuLaiLo: người xem không có quyền Lãi/Lỗ");
  const khoang = khoangThangChua(range);
  const ky = kyLaiLo(khoang, now);
  // Sinh chi phí định kỳ cho ĐÚNG hai tháng render TRƯỚC khi tính — thiếu là lợi nhuận tháng cũ cao ảo.
  await ensureRecurringExpensesForMonths([ky.tinh.from, ky.soSanh.from]);
  // Ảnh chụp tín dụng chỉ nói về 3 ngày gần nhất ⇒ chỉ hỏi khi tháng đang xem chạm tới đó. Lỗi đọc KHÔNG kéo sập
  // tab: `.catch` ⇒ không hiện chú thích (y tab cũ).
  const xetTinDungTre = ky.tinh.to.getTime() >= now.getTime() - 3 * 24 * 3600 * 1000;
  const chuoi12 = boLoiChoSuspense(docChuoiLaiLo(12), [], "chuỗi Lãi/Lỗ 12 tháng");
  const [b, bSoSanh, gmv, phi, phiSoSanh, voucher, voucherSoSanh, phiBu, phiBuSoSanh, canhBaoTinDung, hoanMotPhan, phiHoan] =
    await Promise.all([
      calcPnl(ky.tinh),
      calcPnl(ky.soSanh),
      sumGmv(ky.tinh),
      computePlatformFeeComponents(ky.tinh),
      computePlatformFeeComponents(ky.soSanh),
      computeVoucherBreakdown(ky.tinh),
      computeVoucherBreakdown(ky.soSanh),
      computeBackfilledPlatformFee(ky.tinh),
      computeBackfilledPlatformFee(ky.soSanh),
      xetTinDungTre
        ? docCanhBaoTinDungTiktokTre().catch((e: unknown) => {
            console.error("[tai-chinh] docCanhBaoTinDungTiktokTre lỗi — tab Lãi/Lỗ vẫn hiện, chỉ ẩn chú thích độ tươi", e);
            return null;
          })
        : Promise.resolve(null),
      // Dòng THÔNG TIN đứng ngoài bảng — không vào `b`/`items`. Lỗi đọc chỉ ẩn dòng, không sập tab.
      laiChuaTinhHoanMotPhan(ky.tinh).catch((e: unknown) => {
        console.error("[tai-chinh] laiChuaTinhHoanMotPhan lỗi — ẩn dòng đơn hoàn một phần", e);
        return null;
      }),
      phiHoanGhiNhamTrongKy(ky.tinh).catch((e: unknown) => {
        console.error("[tai-chinh] phiHoanGhiNhamTrongKy lỗi — ẩn cảnh báo phí đơn hoàn", e);
        return null;
      }),
    ]);
  const hrefDoiSoat = q.xemDongTien
    ? hrefTaiChinh(
        { tu: format(ky.tinh.from, "yyyy-MM-dd"), den: format(ky.tinh.to, "yyyy-MM-dd") },
        { tab: "tien", neo: "tien-san" },
      )
    : null;
  return {
    ky,
    b,
    bSoSanh,
    items: buildPnlLineItems(b, phi, voucher, phiBu),
    itemsSoSanh: buildPnlLineItems(bSoSanh, phiSoSanh, voucherSoSanh, phiBuSoSanh),
    gmv,
    canhBaoTinDung,
    hoanMotPhan: hoanMotPhan && { ...hoanMotPhan, href: hrefDoiSoat },
    phiHoanGhiNham: phiHoan && {
      soDon: phiHoan.length,
      soTien: phiHoan.reduce((s, d) => s + d.truThua, 0),
      href: hrefDoiSoat,
    },
    hrefXuat: q.xuatDuLieu ? hrefXuatPnl(format(khoang.from, "yyyy-MM")) : null,
    dongBo: q.suaCaiDat,
    chuoi12,
  };
}

/**
 * Tín dụng quảng cáo TikTok TẶNG đã trừ ở Lãi/Lỗ cho ĐÚNG khoảng `range` của Sổ chi phí (câu "?" thẻ Quảng cáo):
 * lấy thẳng `calcPnl(range).adsTinDungTang` — CÙNG một số Lãi/Lỗ trừ, không truy vấn bảng tín dụng riêng. Sinh chi
 * phí định kỳ của các tháng trong khoảng TRƯỚC khi tính (y tab Lãi/Lỗ). Chỉ gọi khi người xem có quyền Lãi/Lỗ.
 */
export async function docTinDungTiktokTrongKhoang(range: DateRange, q: QuyenTaiChinh): Promise<number> {
  if (!q.xemLaiLo) throw new Error("docTinDungTiktokTrongKhoang: người xem không có quyền Lãi/Lỗ");
  await ensureRecurringExpensesForMonths(monthStartsInRange(range));
  return (await calcPnl(range)).adsTinDungTang;
}
