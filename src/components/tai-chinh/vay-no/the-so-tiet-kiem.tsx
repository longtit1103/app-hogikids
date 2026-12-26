"use client";

/**
 * Thẻ MỘT sổ tiết kiệm của tab Vay & nợ. Sổ đang gửi: tên + ngân hàng · "Số tiền gửi" (số lớn, suy từ dòng
 * tiền) · "đáo hạn … · còn N ngày" · lãi dự kiến + "dồn tới nay ≈" (chỉ để biết, KHÔNG vào Lãi/Lỗ hay quỹ — lãi
 * ghi trọn vào tháng tất toán) + "?" · dòng chênh lệch với khoản vay (nếu có) · menu ⋯ (chỉ khi có quyền sửa Sổ
 * quỹ). Sổ đã tất toán: một dòng gọn trong `<details>`. Chữ lấy từ các hàm thuần của bảng cũ (nơi DUY NHẤT
 * quyết định cách in lãi/chênh lệch) — không suy lại số.
 */
import { Badge } from "@/components/ui/badge";
import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import { SoTietKiemRowActions } from "@/components/finance/so-tiet-kiem-row-actions";
import { dongChenhLechText, laiColumnLines, tongBangSoTietKiem } from "@/components/finance/so-tiet-kiem-table";
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import { formatVnd } from "@/lib/format";
import type { KhoanVayRow } from "@/lib/so-quy/khoan-vay-queries";
import { CAU_LAI_TIET_KIEM } from "@/lib/tai-chinh/tu-dien-thuat-ngu";
import type { SoTietKiemRow } from "@/lib/tiet-kiem/so-tiet-kiem-queries";

import { conMayNgay } from "./chu-vay-no";

export type TheSoTietKiemProps = {
  so: SoTietKiemRow;
  loans: KhoanVayRow[];
  d0: Date | null;
  choPhepSua: boolean;
  homNay: Date;
};

const phanTramNam = (bp: number) => (bp ? `${(bp / 100).toLocaleString("vi-VN")}%/năm` : "không lãi");

export function TheSoTietKiem({ so, loans, d0, choPhepSua, homNay }: TheSoTietKiemProps) {
  const lai = laiColumnLines(so);
  const chenh = dongChenhLechText(so);
  const conNgay = conMayNgay(so.maturityDate, homNay);

  return (
    <article data-testid={`the-so-tiet-kiem-${so.id}`} className="min-w-0 rounded-xl bg-tq-the p-4 shadow-tq-the">
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[15px] leading-snug font-semibold text-tq-chu-dam">{so.name}</h3>
          <p className="text-xs text-tq-chu-phu">
            {so.bank || "—"} · gửi {formatNgayVn(so.startDate, "dd/MM/yyyy")} · {so.termMonths} tháng ·{" "}
            {phanTramNam(so.annualRateBp)}
          </p>
        </div>
        {choPhepSua && <SoTietKiemRowActions so={so} loans={loans} d0={d0} />}
      </header>

      <p className="mt-3 text-xs text-tq-chu-phu">Số tiền gửi</p>
      <p className="text-[26px] leading-tight font-semibold tracking-[-0.3px] text-tq-chu-dam tabular-nums">
        {formatVnd(so.dangGui)}
      </p>
      <p className="mt-1.5 text-[13px] font-semibold text-tq-chu-dam">
        đáo hạn {formatNgayVn(so.maturityDate, "dd/MM/yyyy")} ·{" "}
        {conNgay >= 0 ? `còn ${conNgay} ngày` : `quá hạn ${Math.abs(conNgay)} ngày`}
      </p>
      <p className="mt-0.5 text-[13px] text-tq-chu">
        lãi {lai.dong1}
        {lai.dong2 !== null && <> · {lai.dong2}</>}
        <DauHoiThuatNgu noiDung={CAU_LAI_TIET_KIEM} nhan="Lãi tiết kiệm" />
      </p>
      {chenh !== null && <p className="mt-0.5 text-xs text-tq-chu-phu">{chenh}</p>}
    </article>
  );
}

/** Một sổ đã tất toán — dòng gọn trong `<details>`; vẫn có menu ⋯ (Mở lại). */
export function DongSoDaTatToan({ so, loans, d0, choPhepSua }: Omit<TheSoTietKiemProps, "homNay">) {
  return (
    <li className="flex items-start justify-between gap-2 py-2 text-[13px] text-tq-chu" data-testid={`so-da-tat-toan-${so.id}`}>
      <span className="min-w-0">
        {so.name} · {formatVnd(so.principal)} · tất toán {so.closedAt === null ? "—" : formatNgayVn(so.closedAt, "dd/MM/yyyy")}{" "}
        · lãi thực nhận {formatVnd(so.laiThucNhan ?? 0)}
        {so.rutTruocHan && (
          <Badge variant="outline" className="ml-1.5">
            rút trước hạn
          </Badge>
        )}
      </span>
      {choPhepSua && <SoTietKiemRowActions so={so} loans={loans} d0={d0} />}
    </li>
  );
}

/**
 * Dòng tổng cuối khối: Σ đang gửi (suy từ dòng tiền) · Σ lãi dự kiến (sổ đang gửi) · lãi đã nhận THÁNG NÀY — tab Vay & nợ
 * luôn nói về hôm nay (loader đọc tháng hiện tại), nên nhãn không được nói "trong kỳ" khi bộ chọn đang ở tháng khác.
 */
export function TongSoTietKiem({ sos, laiNhanTrongKy }: { sos: SoTietKiemRow[]; laiNhanTrongKy: number }) {
  const tong = tongBangSoTietKiem(sos);
  return (
    <p className="mt-2 text-xs text-tq-chu-phu">
      Đang gửi Σ {formatVnd(tong.dangGui)} · Lãi dự kiến Σ {formatVnd(tong.laiDuKienSum)} · Lãi đã nhận tháng này Σ{" "}
      {formatVnd(laiNhanTrongKy)}
    </p>
  );
}
