/**
 * Khối "Lịch tiền 60 ngày" (MỚI, chỉ tháng hiện tại): đường quỹ 90 ngày qua + 60 ngày tới, kết luận điểm thấp
 * nhất, ô Quỹ tối thiểu sửa tại chỗ, bảng theo tuần, chân "dự báo thận trọng". Dự báo CHỈ hiển thị — không đổi
 * số quỹ, không cộng tiền sàn sẽ về, sổ tiết kiệm đáo hạn chỉ ghi để biết (không cộng).
 * `LOI` ⇒ hộp lỗi (tab vẫn trả 200); `CHUA_MO_SO` ⇒ lời mời mở sổ.
 */
import { SoQuyBieuDoDuBao } from "@/components/finance/so-quy-bieu-do-du-bao";
import { SoQuyDuBaoCanhBao } from "@/components/finance/so-quy-du-bao-canh-bao";
import { SoQuyQuyToiThieuForm } from "@/components/finance/so-quy-quy-toi-thieu-form";
import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import { NhanMoi } from "@/components/tai-chinh/nhan-moi";
import { formatVnd } from "@/lib/format";
import { lichTienTheoTuan, type DongLich } from "@/lib/tai-chinh/lich-tien-theo-tuan";
import type { LichTien60Ngay } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";
import { CAU_DU_BAO_THAN_TRONG } from "@/lib/tai-chinh/tu-dien-thuat-ngu";
import { cn } from "@/lib/utils";

import { HopLoiDuBao } from "./hop-loi-du-bao";
import { NhanLoaiLich } from "./nhan-loai-lich";

/** Khoản chi từ mức này trở lên được đánh dấu trên đường quỹ. */
const NGUONG_KHOAN_LON = 6_000_000;

export function ngayNganLich(ngay: string): string {
  return `${ngay.slice(8, 10)}/${ngay.slice(5, 7)}`;
}

function DongLichTien({ d, homNay }: { d: DongLich; homNay: string }) {
  const tinh = d.quySau !== null;
  return (
    <li
      data-testid="lich-tien-dong"
      className={cn(
        "grid grid-cols-[auto_minmax(0,1fr)_auto] items-baseline gap-x-2.5 gap-y-0.5 border-b border-hairline px-3 py-2.5 text-[13px] last:border-b-0 lg:grid-cols-[136px_minmax(0,1fr)_96px_130px_190px] lg:items-center lg:gap-x-3",
        !tinh && "text-tq-chu-phu",
      )}
    >
      <span className="col-start-1 row-start-1 whitespace-nowrap lg:col-auto lg:row-auto">
        {ngayNganLich(d.ngay)}
        {d.ngay === homNay ? " (hôm nay)" : ""}
        <span className="lg:hidden"> · <NhanLoaiLich loai={d.loai} /></span>
      </span>
      <span className="col-span-2 col-start-1 row-start-2 min-w-0 text-tq-chu lg:col-auto lg:row-auto lg:col-span-1">
        {d.moTa}
        {!tinh && <span className="block text-[11.5px] text-tq-chu-phu">chưa tính vào dự báo</span>}
      </span>
      <span className="hidden lg:block"><NhanLoaiLich loai={d.loai} /></span>
      <span className={cn("col-start-3 row-start-1 text-right font-semibold tabular-nums whitespace-nowrap lg:col-auto lg:row-auto", tinh && (d.soTien < 0 ? "text-error" : "text-success"))}>
        {d.soTien > 0 ? "+" : d.soTien < 0 ? "−" : ""}
        {formatVnd(Math.abs(d.soTien))}
      </span>
      <span className="col-start-3 row-start-2 text-right text-xs whitespace-nowrap text-tq-chu-phu lg:col-auto lg:row-auto lg:text-[13px]">
        {tinh ? `Quỹ sau: ${formatVnd(d.quySau ?? 0)}` : "không tính"}
      </span>
    </li>
  );
}

export function KhoiLichTien({
  lich,
  homNay,
  choPhepSuaNguong,
}: {
  lich: LichTien60Ngay;
  homNay: Date;
  /** `so-quy:sua` — ô Quỹ tối thiểu sửa được (action vẫn tự chặn). */
  choPhepSuaNguong: boolean;
}) {
  const tieuDe = (
    <div className="flex items-center gap-1">
      <h2 className="text-[17px] font-semibold text-tq-chu-dam">Lịch tiền 60 ngày</h2>
      <NhanMoi homNay={homNay} />
      <DauHoiThuatNgu noiDung={CAU_DU_BAO_THAN_TRONG} nhan="Lịch tiền 60 ngày" />
    </div>
  );
  if (lich.trangThai === "LOI") {
    return (
      <div className="flex flex-col gap-2">
        {tieuDe}
        <HopLoiDuBao />
      </div>
    );
  }
  if (lich.trangThai === "CHUA_MO_SO") {
    return (
      <div className="flex flex-col gap-2">
        {tieuDe}
        <div className="rounded-xl border border-hairline bg-white p-4 text-sm text-tq-chu" data-testid="lich-tien-chua-mo-so">
          Chưa mở sổ quỹ — ghi dòng tiền đầu tiên (góp vốn hoặc khoản vay) để có lịch tiền; sổ quỹ sẽ tính từ ngày đó.
        </div>
      </div>
    );
  }

  const nhom = lichTienTheoTuan(lich.khoanDuKien, lich.tietKiemDaoHan, lich.quyHomNay, lich.homNay);
  const khongCham = lich.cham === null && lich.quyHomNay >= lich.nguong;
  return (
    <div className="flex flex-col gap-2">
      {tieuDe}
      <div className="rounded-xl border border-hairline bg-white" data-testid="so-quy-du-bao">
        <div className="flex flex-col gap-3 p-4">
          {khongCham ? (
            <p
              className="flex items-center gap-1.5 text-[13px] font-medium text-tq-loi-nhuan-chu"
              data-testid="so-quy-du-bao-khong-cham"
            >
              ✓ Thấp nhất 60 ngày tới: {formatVnd(lich.thapNhat.soDu)} ngày {ngayNganLich(lich.thapNhat.ngay)} —{" "}
              {lich.nguongDaDat ? "vẫn trên mức tối thiểu" : "quỹ không xuống âm"}
            </p>
          ) : (
            <SoQuyDuBaoCanhBao
              homNay={lich.homNay}
              quyHomNay={lich.quyHomNay}
              nguong={lich.nguong}
              nguongDaDat={lich.nguongDaDat}
              cham={lich.cham}
              thapNhat={lich.thapNhat}
            />
          )}
          <SoQuyBieuDoDuBao
            lichSu={lich.lichSu}
            duBao={lich.duBao}
            nguong={lich.nguong}
            nguongDaDat={lich.nguongDaDat}
            soNgayLichSu={90}
            khoanLon={lich.khoanDuKien.filter((k) => -k.soTien >= NGUONG_KHOAN_LON)}
            suKien={lich.tietKiemDaoHan}
            cao={270}
          />
          <div className="flex items-center gap-2 text-[13px]">
            <DauHoiThuatNgu khoa="quy-toi-thieu" nhan="Quỹ tối thiểu" className="order-last" />
            <SoQuyQuyToiThieuForm nguong={lich.nguong} nguongDaDat={lich.nguongDaDat} choPhepSua={choPhepSuaNguong} />
          </div>
        </div>
        {nhom.length > 0 && (
          <div>
            <div
              className="sticky top-24 z-[5] hidden grid-cols-[136px_minmax(0,1fr)_96px_130px_190px] gap-x-3 border-y border-hairline bg-[#fafafa] px-3 py-2 text-xs font-medium text-tq-chu-phu lg:grid"
              aria-hidden="true"
            >
              <span>Ngày</span>
              <span>Khoản</span>
              <span>Loại</span>
              <span className="text-right">Số tiền</span>
              <span className="text-right">Quỹ dự kiến sau khoản</span>
            </div>
            {nhom.map((n) => (
              <section key={n.nhan} aria-label={n.nhan}>
                <p className="border-y border-hairline bg-[#fafafa] px-3 py-2 text-[13px] font-semibold text-tq-chu-dam">{n.nhan}</p>
                <ul>
                  {n.dong.map((d, i) => (
                    <DongLichTien key={`${d.ngay}-${i}`} d={d} homNay={lich.homNay} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
        <p className="px-4 pt-3 pb-3.5 text-[12.5px] text-tq-chu-phu">{CAU_DU_BAO_THAN_TRONG}</p>
      </div>
    </div>
  );
}
