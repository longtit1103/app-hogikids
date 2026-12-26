import { endOfMonth, format, subMonths } from "date-fns";

import { demKhoanVayCoKyCho } from "@/components/finance/dem-khoan-vay-co-ky-cho";
import { listCashMovements } from "@/lib/cash-movements/cash-movement-queries";
import type { DateRange } from "@/lib/date-range";
import { ensureRecurringExpensesForMonths } from "@/lib/expenses/ensure-recurring-expenses";
import { docMocM } from "@/lib/no-phai-tra/cong-bat-no-phai-tra";
import { docPhieuConNo } from "@/lib/no-phai-tra/phieu-nhap-no-queries";
import { prisma } from "@/lib/prisma";
import { computeCashFlow } from "@/lib/reports/cash-flow";
import { dongTienKhongLaiTietKiem } from "@/lib/reports/cash-flow-theo-quyen";
import { hasPurchaseSpend } from "@/lib/reports/co-nhap-hang-trong-ky";
import { doiSoatTienVe } from "@/lib/reports/doi-soat-tien-ve";
import { doiSoatTienVeShopee } from "@/lib/reports/doi-soat-tien-ve-shopee";
import { docSoDuChot, ghepDoiChieuSoDuChot, tinhKhoanCauTruc } from "@/lib/so-quy/doi-chieu-so-du-chot";
import { docSoQuyDongChay } from "@/lib/so-quy/dong-chay-so-quy-queries";
import { listKhoanVay } from "@/lib/so-quy/khoan-vay-queries";
import { tinhSoQuyThang } from "@/lib/so-quy/so-quy-queries";
import { boLoiChoSuspense } from "@/lib/tai-chinh/bo-loi-cho-suspense";
import type { DuLieuTienQuy } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";
import { docLichTien60Ngay } from "@/lib/tai-chinh/lich-tien-60-ngay";
import type { QuyenTaiChinh } from "@/lib/tai-chinh/quyen-tai-chinh";
import { khoangThangChua } from "@/lib/tai-chinh/tham-so-tai-chinh";
import { tongDangGui } from "@/lib/tiet-kiem/so-tiet-kiem-queries";
import { docViTiktokConLaiToiThieu } from "@/lib/vi-san/vi-tiktok-con-lai-toi-thieu-queries";

/**
 * Loader tab Tiền & quỹ — DỜI nguyên các lời gọi của hai tab cũ Dòng tiền + Sổ quỹ (`tai-chinh/page.tsx`), cùng kỳ
 * (tháng chứa `range.to`), cùng thứ tự sinh định kỳ → đọc, cùng cổng từng khối:
 * - `quy` ⇐ `so-quy:xem` (thẻ Quỹ, Sổ quỹ gộp, Lịch tiền 60 ngày — lịch CHỈ khi xem tháng đang chạy);
 * - `ghiTay` ⇐ `dong-tien:xem` HOẶC `so-quy:xem` — bản đầy đủ (tên khoản vay/sổ/thẻ) CHỈ khi có `so-quy:xem`,
 *   không thì bản cơ bản (y bảng ghi tay cũ);
 * - `chot` ⇐ `dong-tien:xem` + `so-quy:xem` (không có sổ quỹ thì không có gì để đối chiếu);
 * - `dongTien` ⇐ `dong-tien:xem`; thiếu `so-quy:xem` ⇒ lãi tiết kiệm bị bỏ khỏi dòng tiền (`dongTienKhongLaiTietKiem`).
 * Thiếu quyền ⇒ khối `null` và KHÔNG truy vấn. Không công thức tiền mới.
 */
export async function docDuLieuTienQuy(range: DateRange, q: QuyenTaiChinh, now: Date): Promise<DuLieuTienQuy> {
  const khoang = khoangThangChua(range);
  const laThangHienTai = format(khoang.from, "yyyy-MM") === format(now, "yyyy-MM");
  // Sinh chi phí định kỳ TRƯỚC khi đọc (computeCashFlow / sổ quỹ không tự sinh) — cùng thứ tự tab cũ.
  await ensureRecurringExpensesForMonths([khoang.from]);

  const coGhiTay = q.xemDongTien || q.xemSoQuy;
  const coChot = q.xemDongTien && q.xemSoQuy;
  const [nhomQuy, ghiTay, banChot, nhomDongTien, mocM, soVi] = await Promise.all([
    q.xemSoQuy
      ? Promise.all([
          tinhSoQuyThang(khoang),
          docSoQuyDongChay(khoang),
          listKhoanVay(),
          tongDangGui(),
          docPhieuConNo(),
        ])
      : null,
    coGhiTay ? listCashMovements(khoang, { coQuyenSoQuy: q.xemSoQuy }) : null,
    coChot ? Promise.all([docSoDuChot(khoang.from), docSoDuChot(subMonths(khoang.from, 1))]) : null,
    q.xemDongTien
      ? Promise.all([
          computeCashFlow(khoang),
          doiSoatTienVe(khoang),
          doiSoatTienVeShopee(khoang),
          // Ô "Còn ở ví TikTok" — thông tin, KHÔNG vào số quỹ. Lỗi đọc chỉ ẩn ô, không sập tab.
          docViTiktokConLaiToiThieu().catch((e: unknown) => {
            console.error("[tai-chinh] docViTiktokConLaiToiThieu lỗi — ẩn ô Còn ở ví TikTok", e);
            return null;
          }),
        ])
      : null,
    // Mốc M chỉ là MỘT ngày (không số quỹ) ⇒ đọc cho mọi người xem dòng tiền / chốt (đổi luật "chưa ghi Nhập hàng").
    q.xemDongTien || coChot ? docMocM() : null,
    coChot ? prisma.viAdsTraTruoc.count() : 0,
  ]);

  let quy: DuLieuTienQuy["quy"] = null;
  let chot: DuLieuTienQuy["chot"] = null;
  if (nhomQuy) {
    const [soQuy, so, loans, dangGui] = nhomQuy;
    const cauTruc = tinhKhoanCauTruc(loans, dangGui.tong);
    quy = {
      soQuy,
      so,
      soKhoanVayCoKyCho: demKhoanVayCoKyCho(loans),
      tongDangGui: dangGui,
      duNoThauChi: cauTruc.duNoThauChi,
      // Lịch 60 ngày nói về HÔM NAY trở đi, không theo kỳ đang xem (spec §1) — xem tháng cũ vẫn phải thấy cảnh báo
      // quỹ sắp cạn, vì dải vàng trên trang này đã nhường chỗ cho nó.
      lich: boLoiChoSuspense(docLichTien60Ngay(), { trangThai: "LOI" }, "Lịch tiền 60 ngày"),
    };
    if (banChot) {
      const doiChieu = ghepDoiChieuSoDuChot(khoang, soQuy, { thangNay: banChot[0], thangTruoc: banChot[1] }, cauTruc);
      chot = {
        doiChieu,
        nguCanhChot: {
          // Y thẻ chốt cũ: tháng có mốc bật (hoặc sau đó) so theo công thức quỹ mới.
          sauBatNoPhaiTra:
            mocM !== null && format(mocM, "yyyy-MM-dd") <= format(endOfMonth(doiChieu.thang), "yyyy-MM-dd"),
          coHoSoViAds: soVi > 0,
        },
      };
    }
  }

  let dongTien: DuLieuTienQuy["dongTien"] = null;
  if (nhomDongTien) {
    const [flow, tiktok, shopee, viTiktok] = nhomDongTien;
    // Thiếu quyền Sổ quỹ ⇒ không biết phiếu nợ nào đang mở ⇒ coi như nghĩa vụ đã ghi nhận (y tab cũ).
    const coPhieuMo = nhomQuy ? nhomQuy[4].some((p) => p.conNo > 0) : true;
    const coSupplierPayTrongKy = (ghiTay ?? []).some((m) => m.kind === "SUPPLIER_PAY");
    dongTien = {
      cashFlow: q.xemSoQuy ? flow : dongTienKhongLaiTietKiem(flow),
      coNhapHang: hasPurchaseSpend(flow.outBreakdown, mocM !== null ? { coSupplierPayTrongKy, coPhieuMo } : undefined),
      tiktok,
      shopee,
      viTiktok,
    };
  }

  return { laThangHienTai, quy, ghiTay, chot, dongTien, quyen: q };
}
