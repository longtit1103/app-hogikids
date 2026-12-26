/**
 * Một dòng sản phẩm của bảng (và dòng tổng). Cả dòng là MỘT nút trong suốt phủ kín (`aria-label="Mở chi tiết: …"`)
 * để bấm đâu cũng mở; nội dung nằm dưới nút và không nhận chuột (`pointer-events-none`) — riêng chữ vẫn chọn được
 * bằng bàn phím qua nút. Một cấu trúc HTML duy nhất cho cả dạng thẻ (dưới 1024px) lẫn dạng bảng.
 * Bản che chỉ có ô Đã bán · Doanh thu · Tồn · Còn bán được: không có ô Lãi và Giá vốn trong DOM.
 */
import { CanhBaoNho, SoSanhNho, Tien } from "@/components/san-pham/danh-sach/dinh-dang-san-pham";
import { DanhSachNhan } from "@/components/san-pham/danh-sach/huy-hieu-nhan-san-pham";
import { laDongDay, type DongHienThi } from "@/components/san-pham/danh-sach/kieu-xem-san-pham";
import { AnhSanPham, NetNho } from "@/components/san-pham/danh-sach/net-nho-san-pham";
import {
  KHUNG_DONG,
  NHAN_O,
  O_BAN,
  O_CON,
  O_DOANH_THU,
  O_LAI,
  O_TEN,
  O_TON,
  O_VON,
  luoiBang,
} from "@/components/san-pham/danh-sach/bo-cuc-bang-san-pham";
import { OConBanDuoc } from "@/components/san-pham/danh-sach/o-con-ban-duoc-san-pham";
import type { TongLoc } from "@/components/san-pham/danh-sach/tong-loc-san-pham";
import { formatSoDem } from "@/lib/format";
import { phanTramTiLe } from "@/lib/san-pham/nhan-xet-san-pham";
import { cn } from "@/lib/utils";

const SO = "font-semibold whitespace-nowrap text-tq-chu-dam";
/**
 * Ô Doanh thu ở dạng thẻ (<1024px) chỉ rộng 1/3 thẻ (~95px ở màn 360): số ≥ 1 tỷ ("1.234.567.890 ₫") dài hơn ô ~5px và
 * tràn sang khe cột. Cho phép xuống dòng ĐÚNG ở dấu cách trước "₫" (phần số không có dấu cách nên không bị cắt giữa);
 * số thường vẫn một dòng vì vừa ô. Từ 1024px là bảng, cột đủ rộng ⇒ giữ một dòng.
 */
const TIEN_O_HEP = "max-lg:whitespace-normal";

function OVon({ d }: { d: Extract<DongHienThi, { giaVonThap: number | null }> }) {
  const khoang =
    d.giaVonThap === null || d.giaVonCao === null ? null : d.giaVonThap === d.giaVonCao ? <Tien v={d.giaVonThap} /> : (
      <>
        <Tien v={d.giaVonThap} /> – <Tien v={d.giaVonCao} />
      </>
    );
  return (
    <>
      {khoang ? <span className={SO}>{khoang}</span> : null}
      {d.soMaChuaGiaVon > 0 ? (
        <div className="font-semibold text-tq-xau-chu">
          Chưa có <span className="text-xs font-normal text-tq-chu-phu">({d.soMaChuaGiaVon}/{d.soMa} mã)</span>
        </div>
      ) : null}
    </>
  );
}

function OLai({ d }: { d: Extract<DongHienThi, { lai: number }> }) {
  if (d.daBan === 0) return <span className="text-tq-chu-phu">—</span>;
  const am = d.bien !== null && d.bien < 0;
  return (
    <>
      <span className={cn(SO, d.lai < 0 && "text-tq-xau-chu")}>
        <Tien v={d.lai} />
      </span>
      <div className={cn("mt-0.5 text-xs leading-[1.35] text-tq-chu-phu", am && !d.laiChuaDu && "text-tq-xau-chu")}>
        {d.laiChuaDu ? <CanhBaoNho>chưa đủ giá vốn</CanhBaoNho> : phanTramTiLe(d.bien)}
      </div>
    </>
  );
}

type Props = {
  d: DongHienThi;
  /** Thứ tự danh mục — chọn màu ô vuông chữ cái đầu. */
  chiSoDanhMuc: number;
  onMo: (id: string) => void;
};

export function HangSanPham({ d, chiSoDanhMuc, onMo }: Props) {
  const day = laDongDay(d);
  return (
    <div data-sp={d.id} className={cn(KHUNG_DONG, luoiBang(day), "hover:bg-[#f7f7f7]")}>
      <button
        type="button"
        onClick={() => onMo(d.id)}
        aria-label={`Mở chi tiết: ${d.ten}`}
        className="absolute inset-0 z-[1] size-full cursor-pointer border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:-outline-offset-3 focus-visible:outline-tq-chu-dam"
      />
      <div data-o="ten" className={cn(O_TEN, "pointer-events-none flex min-w-0 items-start gap-2.5")}>
        <AnhSanPham ten={d.ten} chiSoDanhMuc={chiSoDanhMuc} />
        <div className="min-w-0">
          <div className="line-clamp-2 leading-[1.35] font-semibold [overflow-wrap:anywhere] text-tq-chu-dam">{d.ten}</div>
          <div className="mt-[3px] flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-tq-chu-phu">
            <span>
              {d.danhMuc} · {d.soMa} mã
            </span>
            <DanhSachNhan nhan={d.nhan} />
          </div>
        </div>
      </div>
      <div data-o="da-ban" className={cn(O_BAN, "pointer-events-none")}>
        <span className={NHAN_O}>Đã bán</span>
        {/* Dưới 1024px: % so kỳ trước ở dòng riêng dưới số (khuôn 3 tầng); từ 1024px nằm cạnh số, căn phải như bảng cũ. */}
        <div className="flex flex-col items-start gap-y-0.5 lg:flex-row lg:flex-wrap lg:items-center lg:gap-x-1.5 lg:justify-end">
          <span className={SO}>{formatSoDem(d.daBan)}</span>
          <SoSanhNho nay={d.daBan} truoc={d.daBanTruoc} />
        </div>
        {d.chuoi30 ? <NetNho gia={d.chuoi30} className="hidden lg:@min-[1000px]/bang:block" /> : null}
      </div>
      <div data-o="doanh-thu" className={cn(O_DOANH_THU, "pointer-events-none")}>
        <span className={NHAN_O}>Doanh thu</span>
        {/* Dưới 1024px cùng cấu trúc flex-col như ô Đã bán (dòng phụ là con trực tiếp, `contents` bỏ lớp bọc) nên hai dòng phụ
            thẳng hàng đúng từng px; từ 1024px về khối như bảng cũ: số, rồi dòng phụ ở dòng riêng. */}
        <div className="flex flex-col items-start gap-y-0.5 lg:block">
          <span className={SO}>
            <Tien v={d.doanhThu} className={TIEN_O_HEP} />
          </span>
          <div className="contents lg:block">
            <SoSanhNho nay={d.doanhThu} truoc={d.doanhThuTruoc} />
          </div>
        </div>
      </div>
      {day ? (
        <div data-o="lai" className={cn(O_LAI, "pointer-events-none")}>
          <span className={NHAN_O}>Lãi trước phí sàn và voucher</span>
          <OLai d={d} />
        </div>
      ) : null}
      <div data-o="ton" className={cn(O_TON, "pointer-events-none")}>
        <span className={NHAN_O}>Tồn</span>
        <span className={SO}>{formatSoDem(d.ton)}</span>
        {d.soMaDuoiNguong > 0 && d.ton > 0 ? (
          <div className="mt-0.5 text-xs text-[#7a3e00] lg:text-right">
            <i aria-hidden className="mr-[5px] inline-block size-2 rounded-full bg-[#e8a55a]" />
            {d.soMaDuoiNguong} mã dưới ngưỡng
          </div>
        ) : null}
      </div>
      <div data-o="con" className={cn(O_CON, "pointer-events-none")}>
        <span className={NHAN_O}>Còn bán được</span>
        <OConBanDuoc d={d} />
      </div>
      {day ? (
        <div data-o="von" className={cn(O_VON, "pointer-events-none")}>
          <OVon d={d} />
        </div>
      ) : null}
    </div>
  );
}

/** Dòng tổng của tập đang lọc (không bấm được). */
export function HangTongSanPham({ tong, day }: { tong: TongLoc; day: boolean }) {
  return (
    <div data-tong className={cn(KHUNG_DONG, luoiBang(day), "border-t-[#d4d4d4] bg-[#fafafa] font-semibold")}>
      <div data-o="ten" className={cn(O_TEN, "flex items-center text-tq-chu-dam")}>
        <span>Tổng {formatSoDem(tong.soSanPham)} sản phẩm đang lọc</span>
      </div>
      <div data-o="da-ban" className={O_BAN}>
        <span className={NHAN_O}>Đã bán</span>
        <span className={SO}>{formatSoDem(tong.daBan)}</span>
      </div>
      <div data-o="doanh-thu" className={O_DOANH_THU}>
        <span className={NHAN_O}>Doanh thu</span>
        <span className={SO}>
          <Tien v={tong.doanhThu} className={TIEN_O_HEP} />
        </span>
      </div>
      {day && tong.lai !== null ? (
        <div data-o="lai" className={O_LAI}>
          <span className={NHAN_O}>Lãi trước phí sàn và voucher</span>
          <span className={cn(SO, tong.lai < 0 && "text-tq-xau-chu")}>
            <Tien v={tong.lai} />
          </span>
          {tong.laiChuaDu ? (
            <div className="mt-0.5 text-xs font-normal">
              <CanhBaoNho>chưa đủ giá vốn</CanhBaoNho>
            </div>
          ) : null}
        </div>
      ) : null}
      <div data-o="ton" className={O_TON}>
        <span className={NHAN_O}>Tồn</span>
        <span className={SO}>{formatSoDem(tong.ton)}</span>
      </div>
      {/* Ô giữ chỗ của cột "Còn bán được" ở dạng bảng; dạng thẻ không có gì để hiện nên ẩn (khỏi chừa hàng trống). */}
      <div data-o="con" className={cn(O_CON, "hidden lg:block")} />
      {day ? <div data-o="von" className={O_VON} /> : null}
    </div>
  );
}
