/**
 * Bốn ô tóm tắt đầu tab Vay & nợ (số tại hôm nay): Nợ cần trả · Vay theo lịch còn nợ · Tiết kiệm đang gửi ·
 * Khoản tới hạn gần nhất. Số lấy từ `tomTatVayNo` (không tự cộng). Điện thoại hiện số rút gọn ("71,8 tr"), từ 768px
 * số đầy đủ qua `formatVnd`. Ô Vay theo lịch giữ `data-testid="so-quy-vay-ky-han-tham-khao"`: vay theo lịch KHÔNG
 * trừ vào "Sau khi trả hết nợ" — nói rõ ở "?" của Nợ cần trả.
 */
import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import { formatVnd } from "@/lib/format";
import { rutTrieu } from "@/lib/tai-chinh/rut-gon-so";
import type { TomTatVayNo } from "@/lib/tai-chinh/tom-tat-vay-no";
import { cauNoCanTra } from "@/lib/tai-chinh/tu-dien-thuat-ngu";
import { cn } from "@/lib/utils";

import { conMayNgay } from "./chu-vay-no";

const LOP_THE = "min-w-0 rounded-xl bg-tq-the p-3 shadow-tq-the sm:p-4";
const LOP_NHAN = "text-xs text-tq-chu-phu";
const LOP_SO = "mt-1 block text-xl leading-tight font-semibold tracking-[-0.3px] text-tq-chu-dam tabular-nums md:text-2xl";
const LOP_PHU = "mt-1 block text-xs text-tq-chu-phu";

/** Số tiền: rút gọn ở điện thoại, đầy đủ từ 768px. */
function SoTien({ vnd }: { vnd: number }) {
  return (
    <>
      <span className="md:hidden">{rutTrieu(vnd)}</span>
      <span className="hidden md:inline">{formatVnd(vnd)}</span>
    </>
  );
}

function nhanNgayHan(ngay: Date, homNay: Date): string {
  const n = conMayNgay(ngay, homNay);
  if (n === 0) return "Hôm nay";
  if (n < 0) return `Quá hạn từ ${formatNgayVn(ngay, "dd/MM")}`;
  return formatNgayVn(ngay, "dd/MM");
}

export function OTomTatVayNo({
  tomTat,
  soSoDangGui,
  homNay,
}: {
  tomTat: TomTatVayNo;
  soSoDangGui: number;
  homNay: Date;
}) {
  const han = tomTat.toiHanGanNhat;
  return (
    <section aria-label="Tóm tắt nợ" className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4" data-testid="vay-no-tom-tat">
      <div className={LOP_THE} data-testid="o-no-can-tra">
        <span className={LOP_NHAN}>
          Nợ cần trả
          <DauHoiThuatNgu noiDung={cauNoCanTra(tomTat.vayTheoLich)} nhan="Nợ cần trả" />
        </span>
        <span className={LOP_SO}>{tomTat.noCanTra === null ? "—" : <SoTien vnd={tomTat.noCanTra} />}</span>
        <span className={LOP_PHU}>
          {tomTat.noCanTra === null ? "chưa bật theo dõi nợ phải trả" : "thẻ + NCC + thấu chi"}
        </span>
      </div>

      <div className={LOP_THE} data-testid="so-quy-vay-ky-han-tham-khao">
        <span className={LOP_NHAN}>
          Vay theo lịch còn nợ
          <DauHoiThuatNgu khoa="vay-theo-lich" nhan="Vay theo lịch còn nợ" />
        </span>
        <span className={LOP_SO}>
          <SoTien vnd={tomTat.vayTheoLich} />
        </span>
        <span className={LOP_PHU}>{tomTat.soKhoanVayTheoLich} khoản</span>
      </div>

      <div className={LOP_THE}>
        <span className={LOP_NHAN}>
          Tiết kiệm đang gửi
          <DauHoiThuatNgu khoa="tiet-kiem-dang-gui" nhan="Tiết kiệm đang gửi" />
        </span>
        <span className={LOP_SO}>
          <SoTien vnd={tomTat.tietKiemDangGui} />
        </span>
        <span className={LOP_PHU}>{soSoDangGui} sổ đang gửi</span>
      </div>

      <div className={LOP_THE} data-testid="o-toi-han-gan-nhat">
        <span className={LOP_NHAN}>Khoản tới hạn gần nhất</span>
        {han === null ? (
          <>
            <span className={cn(LOP_SO, "text-base md:text-lg")}>—</span>
            <span className={LOP_PHU}>không có kỳ trả nào sắp tới</span>
          </>
        ) : (
          <>
            <span className={cn(LOP_SO, "text-base break-words md:text-lg", han.quaHanHoacHomNay && "text-tq-xau-chu")}>
              {nhanNgayHan(han.ngay, homNay)} · {han.nganHang ?? han.ten} {formatVnd(han.soTien)}
            </span>
            {han.nganHang !== null && <span className={LOP_PHU}>{han.ten}</span>}
          </>
        )}
      </div>
    </section>
  );
}
