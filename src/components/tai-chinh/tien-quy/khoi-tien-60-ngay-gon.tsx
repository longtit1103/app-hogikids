/**
 * Khối "Tiền 60 ngày tới" GỌN cho Tổng quan: đường quỹ 30 ngày qua + 60 ngày tới, kết luận điểm thấp nhất, 5 dòng
 * "Sắp tới", link tới `?tab=tien#lich-tien`. Cùng nguồn `LichTien60Ngay` với khối đủ ở tab Tiền & quỹ (chỉ hiển thị,
 * không đổi quỹ). `LOI` ⇒ cùng hộp lỗi — Tổng quan vẫn trả 200.
 */
import Link from "next/link";

import { SoQuyBieuDoDuBao } from "@/components/finance/so-quy-bieu-do-du-bao";
import { formatVnd } from "@/lib/format";
import { lichTienTheoTuan } from "@/lib/tai-chinh/lich-tien-theo-tuan";
import type { LichTien60Ngay } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";
import { cn } from "@/lib/utils";

import { HopLoiDuBao } from "./hop-loi-du-bao";
import { ngayNganLich } from "./khoi-lich-tien";

const SO_DONG_SAP_TOI = 5;
const HREF_LICH_TIEN = "/tai-chinh?tab=tien#lich-tien";

/**
 * Thân khối (không khung, không tiêu đề) — Tổng quan đã có khung "Tiền 60 ngày tới" riêng (`TabTongQuan`) nên chỉ
 * cắm phần này (khung + "?" + nhãn "Mới" ở `KhungTien60Ngay` của Tổng quan).
 */
export function NoiDungTien60NgayGon({ lich }: { lich: LichTien60Ngay }) {
  return (
    <div data-testid="khoi-tien-60-ngay-gon">
      {lich.trangThai === "LOI" ? (
        <div className="mt-2">
          <HopLoiDuBao />
        </div>
      ) : lich.trangThai === "CHUA_MO_SO" ? (
        <p className="mt-2 text-sm text-tq-chu">Chưa mở sổ quỹ — chưa có lịch tiền.</p>
      ) : (
        <Co lich={lich} />
      )}
      <Link
        href={HREF_LICH_TIEN}
        className="mt-3 inline-flex min-h-11 items-center text-[13px] font-medium text-tq-chu-dam underline-offset-2 hover:underline"
      >
        Xem đủ lịch 60 ngày →
      </Link>
    </div>
  );
}

function Co({ lich }: { lich: Extract<LichTien60Ngay, { trangThai: "CO_SO" }> }) {
  const dong = lichTienTheoTuan(lich.khoanDuKien, lich.tietKiemDaoHan, lich.quyHomNay, lich.homNay)
    .flatMap((n) => n.dong)
    .slice(0, SO_DONG_SAP_TOI);
  const duMucToiThieu = lich.cham === null && lich.quyHomNay >= lich.nguong;
  return (
    <>
      <SoQuyBieuDoDuBao
        lichSu={lich.lichSu}
        duBao={lich.duBao}
        nguong={lich.nguong}
        nguongDaDat={lich.nguongDaDat}
        soNgayLichSu={30}
        suKien={lich.tietKiemDaoHan}
        cao={190}
      />
      <p
        className={cn("mt-2 flex items-center gap-1.5 text-[13px] font-medium", duMucToiThieu ? "text-tq-loi-nhuan-chu" : "text-tq-xau-chu")}
        data-testid="tien-60-ket-luan"
      >
        {duMucToiThieu ? "✓" : "⚠"} Thấp nhất 60 ngày tới: {formatVnd(lich.thapNhat.soDu)} ngày {ngayNganLich(lich.thapNhat.ngay)} —{" "}
        {duMucToiThieu
          ? lich.nguongDaDat
            ? "vẫn trên mức tối thiểu"
            : "quỹ không xuống âm"
          : lich.nguongDaDat
            ? `thấp hơn mức tối thiểu ${formatVnd(lich.nguong)}`
            : "quỹ sẽ âm"}
      </p>
      {dong.length > 0 && (
        <ul className="mt-3 border-t border-hairline" aria-label="Sắp tới">
          {dong.map((d, i) => (
            <li
              key={`${d.ngay}-${i}`}
              className={cn("grid grid-cols-[52px_minmax(0,1fr)_auto] items-baseline gap-2.5 border-b border-hairline py-2 text-[13px]", d.quySau === null && "text-tq-chu-phu")}
            >
              <span className="text-[12.5px] text-tq-chu-phu">{ngayNganLich(d.ngay)}</span>
              <span>
                {d.moTa}
                {d.quySau === null && <span className="block text-[11.5px] text-tq-chu-phu">chưa tính vào dự báo</span>}
              </span>
              <span className={cn("text-right font-semibold whitespace-nowrap tabular-nums", d.quySau !== null && (d.soTien < 0 ? "text-error" : "text-success"))}>
                {d.soTien > 0 ? "+" : d.soTien < 0 ? "−" : ""}
                {formatVnd(Math.abs(d.soTien))}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
