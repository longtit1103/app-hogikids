/**
 * Thẻ MỘT khoản vay của tab Vay & nợ: tên + ngân hàng · huy hiệu loại · "Dư nợ gốc" (số lớn) · lãi + ngày trả
 * · tiến độ kỳ · "Kỳ tới" · menu ⋯ (`KhoanVayRowActions`, chỉ khi có quyền sửa Sổ quỹ) · "Lịch N kỳ tới".
 * Mọi số là số `listKhoanVay` / `duKienNKy` đã tính — thẻ không tự suy dư nợ hay lãi.
 */
import { Badge } from "@/components/ui/badge";
import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import { DongDuNoGomLaiNhapGoc, NhanLaiNhapGoc } from "@/components/finance/khoan-vay-lai-nhap-goc-nhan";
import { KhoanVayRowActions } from "@/components/finance/khoan-vay-row-actions";
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import { formatVnd } from "@/lib/format";
import type { KhoanVayRow } from "@/lib/so-quy/khoan-vay-queries";
import { coLich, ngayTraKy } from "@/lib/so-quy/lich-tra-no";
import { kyDuKienCuaKhoan, SO_KY_LICH_VAY, tienDoKyVay } from "@/lib/tai-chinh/tom-tat-vay-no";

import { dongKyToi, dongLaiVaNgayTra, KHOA_HOI_LOAI_VAY, NHAN_LOAI_VAY } from "./chu-vay-no";
import { LichKyVay } from "./lich-ky-vay";

export type TheKhoanVayProps = {
  loan: KhoanVayRow;
  d0: Date | null;
  /** `quyen.suaSoQuy` — false ⇒ ẩn menu ⋯ (server vẫn chặn ở cổng action). */
  choPhepSua: boolean;
  homNay: Date;
};

function ThanhTienDo({ daTra, tong }: { daTra: number; tong: number }) {
  const phanTram = tong > 0 ? Math.round((daTra / tong) * 100) : 0;
  return (
    <>
      <div
        role="progressbar"
        aria-valuenow={daTra}
        aria-valuemin={0}
        aria-valuemax={tong}
        aria-label={`Đã trả ${daTra} trên ${tong} kỳ`}
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-hairline"
      >
        <div className="h-full rounded-full bg-tq-chu-dam" style={{ width: `${phanTram}%` }} />
      </div>
      <p className="mt-1 text-xs text-tq-chu-phu">
        đã trả {daTra}/{tong} kỳ
      </p>
    </>
  );
}

/** Dòng riêng của khoản trả gốc cuối kỳ: tiền gửi bắt buộc + ngày trả trọn gốc. */
function DongTienGuiBatBuoc({ loan }: { loan: KhoanVayRow }) {
  const ngayCuoi =
    loan.kind === "BULLET" && coLich(loan) && loan.termMonths !== null
      ? formatNgayVn(ngayTraKy(loan, loan.termMonths), "dd/MM/yyyy")
      : null;
  if (loan.kind !== "BULLET") {
    return loan.tienGuiDangGiu > 0 ? (
      <p className="mt-0.5 text-xs text-tq-chu-phu">Sổ tiết kiệm NH giữ: {formatVnd(loan.tienGuiDangGiu)}</p>
    ) : null;
  }
  if (loan.tienGuiBatBuocMoiKy <= 0 && loan.tienGuiDangGiu <= 0 && ngayCuoi === null) return null;
  return (
    <p className="mt-0.5 text-xs text-tq-chu-phu">
      tiền gửi bắt buộc
      <DauHoiThuatNgu khoa="tien-gui-bat-buoc" nhan="Tiền gửi bắt buộc" />
      {formatVnd(loan.tienGuiBatBuocMoiKy)}/kỳ · ngân hàng đang giữ {formatVnd(loan.tienGuiDangGiu)}
      {ngayCuoi !== null && <> · gốc trả trọn kỳ cuối {ngayCuoi}</>}
    </p>
  );
}

export function TheKhoanVay({ loan, d0, choPhepSua, homNay }: TheKhoanVayProps) {
  const tienDo = tienDoKyVay(loan);
  const ky = kyDuKienCuaKhoan(loan, homNay, SO_KY_LICH_VAY);
  const thauChi = loan.kind === "OVERDRAFT";
  const daDong = loan.closedAt !== null;
  const kyToi = dongKyToi(ky[0], thauChi, homNay);

  return (
    <article data-testid={`the-khoan-vay-${loan.id}`} className="min-w-0 rounded-xl bg-tq-the p-4 shadow-tq-the">
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[15px] leading-snug font-semibold text-tq-chu-dam">
            {loan.name}
            <NhanLaiNhapGoc loan={loan} />
          </h3>
          <p className="text-xs text-tq-chu-phu">{loan.lender || "—"}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Badge variant="secondary">{NHAN_LOAI_VAY[loan.kind]}</Badge>
          <DauHoiThuatNgu khoa={KHOA_HOI_LOAI_VAY[loan.kind]} nhan={NHAN_LOAI_VAY[loan.kind]} />
          {daDong && <Badge variant="outline">Đã tất toán</Badge>}
          {choPhepSua && <KhoanVayRowActions loan={loan} d0={d0} />}
        </div>
      </header>

      <p className="mt-3 text-xs text-tq-chu-phu">
        Dư nợ gốc
        <DauHoiThuatNgu khoa="du-no-goc" nhan="Dư nợ gốc" />
      </p>
      <p className="text-[26px] leading-tight font-semibold tracking-[-0.3px] text-tq-chu-dam tabular-nums">
        {formatVnd(loan.duNo)}
      </p>
      <DongDuNoGomLaiNhapGoc loan={loan} className="text-xs text-tq-chu-phu" />
      {thauChi && loan.duNo === 0 && !daDong && <p className="text-xs text-tq-chu-phu">đang không dùng</p>}
      {loan.laiTamTinh !== null && (
        <p className="text-xs text-tq-chu-phu">lãi tới nay ≈ {formatVnd(loan.laiTamTinh)}</p>
      )}
      <p className="mt-1.5 text-[13px] text-tq-chu">{dongLaiVaNgayTra(loan)}</p>
      <DongTienGuiBatBuoc loan={loan} />

      {tienDo !== null && <ThanhTienDo daTra={tienDo.daTra} tong={tienDo.tong} />}
      {kyToi !== null && <p className="mt-1 text-[13px] font-semibold text-tq-chu-dam">{kyToi}</p>}

      {ky.length > 0 && (
        <details className="mt-3 border-t border-hairline">
          <summary className="flex min-h-11 cursor-pointer items-center text-[13px] text-tq-chu">
            Lịch {ky.length} kỳ tới
          </summary>
          <LichKyVay loan={loan} ds={ky} />
        </details>
      )}
    </article>
  );
}
