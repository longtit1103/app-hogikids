/**
 * Một dòng cỡ/màu và dòng tổng của cách xem "Từng cỡ/màu". Cả dòng là một nút trong suốt phủ kín (như `HangSanPham`); một
 * cấu trúc HTML cho cả dạng thẻ (dưới 1024px) lẫn dạng bảng. Bản che: dòng không mang giá vốn nên hai ô đó không tồn tại
 * trong DOM.
 */
import { Tien } from "@/components/san-pham/danh-sach/dinh-dang-san-pham";
import { laMaDay, type DongMaHienThi } from "@/components/san-pham/danh-sach/kieu-xem-san-pham";
import { AnhSanPham } from "@/components/san-pham/danh-sach/net-nho-san-pham";
import { KHUNG_DONG, luoiBangMa, NHAN_O, O_CON_MA, O_SO_MA, O_TEN_MA } from "@/components/san-pham/danh-sach/bo-cuc-bang-san-pham";
import { OConBanDuoc } from "@/components/san-pham/danh-sach/o-con-ban-duoc-san-pham";
import { formatSoDem } from "@/lib/format";
import type { TongMa } from "@/lib/san-pham/dong-ma-san-pham";
import { cn } from "@/lib/utils";

const SO = "font-semibold whitespace-nowrap text-tq-chu-dam";
const HUY_HIEU = "inline-flex w-max items-center rounded-full px-[7px] py-px text-[11.5px] font-medium whitespace-nowrap";

/** Hết mà đang bán không lặp huy hiệu: ô "Còn bán được" đã ghi "Hết hàng". */
function HuyHieuMa({ d }: { d: DongMaHienThi }) {
  if (d.ton <= 0) return d.conBanDuoc === null ? <span className={cn(HUY_HIEU, "bg-tq-nen text-tq-chu-phu")}>Hết hàng, không bán 30 ngày</span> : null;
  return d.duoiNguong ? <span className={cn(HUY_HIEU, "bg-[#ffe8cc] text-[#7a3e00]")}>Dưới ngưỡng</span> : null;
}

type Props = {
  d: DongMaHienThi;
  /** Thứ tự danh mục — chọn màu ô vuông chữ cái đầu. */
  chiSoDanhMuc: number;
  onMo: (spId: string, variantId: string) => void;
};

export function HangMaSanPham({ d, chiSoDanhMuc, onMo }: Props) {
  const day = laMaDay(d);
  const hetBan = d.ton <= 0 && d.conBanDuoc === null;
  return (
    <div data-dong-ma={d.variantId} className={cn(KHUNG_DONG, luoiBangMa(day), "hover:bg-[#f7f7f7]", hetBan && "text-tq-chu-phu")}>
      <button
        type="button"
        onClick={() => onMo(d.spId, d.variantId)}
        aria-label={`Mở chi tiết: ${d.ten}, ${d.nhan}`}
        className="absolute inset-0 z-[1] size-full cursor-pointer border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:-outline-offset-3 focus-visible:outline-tq-chu-dam"
      />
      <div className={cn(O_TEN_MA, "pointer-events-none flex min-w-0 items-start gap-2.5")}>
        <AnhSanPham ten={d.ten} chiSoDanhMuc={chiSoDanhMuc} />
        <div className="min-w-0">
          <div
            title={d.ten}
            className={cn("line-clamp-1 leading-[1.35] [overflow-wrap:anywhere] text-tq-chu-dam lg:@max-[999px]/bang:line-clamp-2", hetBan ? "font-medium" : "font-semibold")}
          >
            {d.ten}
          </div>
          <div className="mt-[3px] flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-tq-chu-phu">
            <b className="font-semibold text-tq-chu-dam">{d.nhan}</b>
            {/* SKU Pancake có khi rất dài và không có dấu cách: cho ngắt giữa chữ để không tràn khỏi thẻ. */}
            <span className="min-w-0 [overflow-wrap:anywhere]">{d.sku}</span>
            <HuyHieuMa d={d} />
          </div>
        </div>
      </div>
      <div className={cn(O_SO_MA, "pointer-events-none")}>
        <span className={NHAN_O}>Tồn</span>
        <span className={SO}>{formatSoDem(d.ton)}</span>
      </div>
      <div className={cn(O_SO_MA, "pointer-events-none")}>
        <span className={NHAN_O}>Ngưỡng</span>
        {d.nguong === null ? (
          <span className="text-tq-chu-phu" title="Mức mặc định, mã này chưa đặt ngưỡng riêng">
            {formatSoDem(d.nguongHieuLuc)}
          </span>
        ) : (
          <b title="Ngưỡng riêng của mã này">{formatSoDem(d.nguongHieuLuc)}</b>
        )}
      </div>
      <div className={cn(O_SO_MA, "pointer-events-none")}>
        <span className={NHAN_O}>Đã bán</span>
        <span className={SO}>{formatSoDem(d.daBan)}</span>
      </div>
      <div className={cn(O_CON_MA, "pointer-events-none")}>
        <span className={NHAN_O}>Còn bán được</span>
        <OConBanDuoc d={d} />
      </div>
      {day ? (
        <>
          <div className={cn(O_SO_MA, "pointer-events-none")}>
            <span className={NHAN_O}>Giá vốn</span>
            {d.giaVon > 0 ? <Tien v={d.giaVon} /> : <span className="font-semibold text-tq-xau-chu">Chưa có</span>}
          </div>
          <div className={cn(O_SO_MA, "pointer-events-none")}>
            <span className={NHAN_O}>Giá trị tồn</span>
            {d.giaVon > 0 ? (
              <span className={SO}>
                <Tien v={d.giaTriTon} />
              </span>
            ) : (
              <span className="text-tq-chu-phu">—</span>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}

/** Dòng tổng của tập đang lọc (không bấm được). `giaTriTon = null` ⇔ bản che. */
export function HangTongMaSanPham({ tong }: { tong: TongMa }) {
  const day = tong.giaTriTon !== null;
  return (
    <div data-tong className={cn(KHUNG_DONG, luoiBangMa(day), "border-t-[#d4d4d4] bg-[#fafafa] font-semibold")}>
      <div className={cn(O_TEN_MA, "text-tq-chu-dam")}>
        <span>Tổng {formatSoDem(tong.soMa)} mã đang lọc</span>
        {day && tong.soMaThieuGiaVonCoTon > 0 ? (
          <span className="block text-xs font-normal text-tq-chu-phu">Giá trị tồn chưa gồm {formatSoDem(tong.soMaThieuGiaVonCoTon)} mã chưa có giá vốn</span>
        ) : null}
      </div>
      <div className={O_SO_MA}>
        <span className={NHAN_O}>Tồn</span>
        <span className={SO}>{formatSoDem(tong.ton)}</span>
      </div>
      <div />
      <div className={O_SO_MA}>
        <span className={NHAN_O}>Đã bán</span>
        <span className={SO}>{formatSoDem(tong.daBan)}</span>
      </div>
      <div />
      {tong.giaTriTon !== null ? (
        <>
          <div />
          <div className={O_SO_MA}>
            <span className={NHAN_O}>Giá trị tồn</span>
            <span className={SO}>
              <Tien v={tong.giaTriTon} />
            </span>
          </div>
        </>
      ) : null}
    </div>
  );
}
