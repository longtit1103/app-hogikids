/**
 * Mảnh định dạng dùng chung của trang so các kênh: số tiền không bị ngắt dòng giữa số và "₫", "?" lấy từ từ điển
 * Kênh, huy hiệu so cùng kỳ (theo % và theo điểm). Khoảng ngày ở `src/lib/kenh/khoang-ngay-kenh.ts` (chung hai trang).
 * Chỉ dựng chữ từ số đã có sẵn — KHÔNG tính lại tỉ lệ ở đây (tỉ lệ nằm ở `src/lib/kenh/chi-so-kenh.ts`).
 */
import { Fragment } from "react";

import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import { HuyHieuSoSanh } from "@/components/tai-chinh/lai-lo/the-so-lai-lo";
import { huyHieuDiem } from "@/lib/kenh/chenh-diem-va-mau-kenh";
import { phanTramMotLe, soMotLe } from "@/lib/kenh/nhan-xet-kenh";
import { formatVnd } from "@/lib/format";
import { huyHieuSoSanh } from "@/lib/tai-chinh/huy-hieu-so-sanh";
import { TU_DIEN_KENH, type KhoaTuDienKenh } from "@/lib/tai-chinh/tu-dien-thuat-ngu";
import { cn } from "@/lib/utils";

export const pt = phanTramMotLe;
export const le1 = soMotLe;

/** "1.250.000 ₫" — một khối không ngắt dòng. Số âm dùng "−" (U+2212) do `formatVnd`. */
export function Tien({ v, className }: { v: number; className?: string }) {
  return <span className={cn("whitespace-nowrap", className)}>{formatVnd(v)}</span>;
}

/** Tên kênh có dấu "/" cho phép ngắt dòng ngay sau "/" (Facebook/ ⏎ Instagram), không bẻ giữa chữ. */
export function TenCoDiemNgat({ ten }: { ten: string }) {
  const phan = ten.split("/");
  return (
    <>
      {phan.map((p, i) => (
        <Fragment key={i}>
          {p}
          {i < phan.length - 1 ? (
            <>
              /<wbr />
            </>
          ) : null}
        </Fragment>
      ))}
    </>
  );
}

/** Tiền hoặc "—" khi chưa có số (mẫu số ≤ 0). */
export function TienHoacGach({ v, className }: { v: number | null; className?: string }) {
  return v == null ? <span className={className}>—</span> : <Tien v={v} className={className} />;
}

/** "?" của trang Kênh: nội dung lấy đúng từ `TU_DIEN_KENH`, nhãn đọc cho trình đọc màn hình. */
export function HoiKenh({ khoa, nhan, noiDung, className }: { khoa: KhoaTuDienKenh; nhan: string; noiDung?: string; className?: string }) {
  return <DauHoiThuatNgu noiDung={noiDung ?? TU_DIEN_KENH[khoa]} nhan={nhan} className={className} />;
}

/** Tiêu đề khối: chữ + "?" tuỳ chọn + nhãn "Mới" tuỳ chọn, cùng một dòng. */
export function TieuDeKhoi({ children, phai }: { children: React.ReactNode; phai?: React.ReactNode }) {
  return (
    <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
      <h2 className="m-0 flex font-sans flex-wrap items-center gap-x-1 text-base font-semibold text-tq-chu-dam">{children}</h2>
      {phai ? <div className="ml-auto flex flex-wrap items-center gap-2">{phai}</div> : null}
    </div>
  );
}

export const KHOI = "min-w-0 rounded-xl bg-tq-the p-3 shadow-tq-the md:px-4 md:py-3.5";

/** Huy hiệu theo % thay đổi. `tangLaTot`: true = doanh thu/lợi nhuận/số đơn, false = chi phí. Hai kỳ cùng bằng 0 ⇒ không hiện. */
export function HuyHieuPhanTram({ nay, truoc, tangLaTot, className }: { nay: number; truoc: number; tangLaTot: boolean | null; className?: string }) {
  if (nay === 0 && truoc === 0) return null;
  return <HuyHieuSoSanh huyHieu={huyHieuSoSanh(nay, truoc, tangLaTot)} className={className} />;
}

const MAU_DIEM = { tot: "bg-tq-tot-nen text-tq-tot-chu", xau: "bg-tq-xau-nen text-tq-xau-chu", trung: "bg-tq-nen text-tq-chu-phu" } as const;

/**
 * Huy hiệu theo ĐIỂM (tỉ lệ so tỉ lệ): "▲ 1,7 điểm". `hienKhiDuoi`: chênh nhỏ hơn mức này ⇒ không vẽ gì
 * (ô chi phí A4); bỏ trống ⇒ chênh bé hiện "không đổi" (cột Hoàn/huỷ). Thiếu một bên ⇒ "—".
 */
export function HuyHieuDiem({
  d,
  tangLaXau,
  chiHienTu,
  className,
}: {
  d: number | null;
  tangLaXau: boolean | null;
  chiHienTu?: number;
  className?: string;
}) {
  if (chiHienTu !== undefined && (d == null || Math.abs(d) < chiHienTu)) return null;
  const hh = huyHieuDiem(d, tangLaXau);
  const chu = hh ? hh.chu : d == null ? "—" : "không đổi";
  const tone = hh ? hh.tone : "trung";
  return (
    <span
      data-tone={tone}
      className={cn("inline-flex w-max items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", MAU_DIEM[tone], className)}
    >
      {chu}
    </span>
  );
}

