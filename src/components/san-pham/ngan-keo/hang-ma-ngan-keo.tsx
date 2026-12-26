"use client";
/**
 * Một mã (cỡ/màu) trong bảng của ngăn kéo. Một đoạn mã cho cả hai cỡ: từ 768px là một hàng của bảng 6 cột (5 cột ở bản
 * che), dưới 768px là một thẻ — `md:contents` làm hai khối con trở thành ô của lưới cha nên KHÔNG cuộn ngang.
 * Bản che: mã không có `giaVon`, nên không có ô giá vốn và không có chữ nào về giá vốn / Pancake / lãi.
 */
import { soNgay, Tien } from "@/components/san-pham/danh-sach/dinh-dang-san-pham";
import { trangThaiGiaVon, trangThaiNguong, GIA_VON_TOI_DA, NGUONG_TOI_DA } from "@/components/san-pham/ngan-keo/ban-nhap-ngan-keo";
import { OnhapSoNganKeo, type KieuO } from "@/components/san-pham/ngan-keo/o-nhap-so-ngan-keo";
import { formatSoDem } from "@/lib/format";
import type { MaChiTiet, MaChiTietChe } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { cn } from "@/lib/utils";

export type DongNhap = { von?: string; nguong?: string };
type Ma = MaChiTiet | MaChiTietChe;

type Props = {
  m: Ma;
  /** `san-pham:sua`: có ô sửa ngưỡng; kèm quyền giá vốn (mã đủ quyền) thì có ô sửa giá vốn. */
  coQuyenSua: boolean;
  nguongMacDinh: number;
  nhap: DongNhap | undefined;
  giaPancake: number | null;
  hienGiaBan: boolean;
  banNhieuNhat: boolean;
  datChu: (truong: "von" | "nguong", chu: string | undefined) => void;
};

const NHAN_O = "mb-0.5 block text-xs text-tq-chu-phu md:hidden";
const CHU_LOI = "text-tq-xau-chu";

export function HangMaNganKeo({ m, coQuyenSua, nguongMacDinh, nhap, giaPancake, hienGiaBan, banNhieuNhat, datChu }: Props) {
  const day = "giaVon" in m;
  const maNhap = { variantId: m.variantId, nguong: m.nguong, giaVon: day ? m.giaVon : undefined };
  const von = trangThaiGiaVon(maNhap, nhap?.von);
  const ng = trangThaiNguong(maNhap, nhap?.nguong);
  const giaVonHieuLuc = day ? (von.daSua && !von.loi && von.giaTri !== null ? von.giaTri : m.giaVon) : 0;

  const kieuVon: KieuO = von.loi ? "loi" : von.doi ? "sua" : day && giaVonHieuLuc === 0 ? "chua-co" : "thuong";
  const kieuNguong: KieuO = ng.loi ? "loi" : ng.doi ? "sua" : "thuong";

  const duoiVon = day ? (
    <>
      {von.loi ? <span className={CHU_LOI}>Chỉ nhập số nguyên từ 0 đến {formatSoDem(GIA_VON_TOI_DA)}</span> : null}
      {!von.loi && von.xoaTrang ? <span className="text-tq-chu-phu">Để trống = giữ số cũ. Gõ 0 nếu muốn xoá giá vốn.</span> : null}
      {!von.loi && giaVonHieuLuc === 0 ? <span className={CHU_LOI}>Chưa có</span> : null}
      {!von.loi && giaVonHieuLuc > m.giaBan ? <span className="text-[#7a4f01]">Cao hơn giá bán</span> : null}
      {!von.loi && giaPancake != null && giaPancake !== giaVonHieuLuc ? (
        <span className="flex flex-wrap items-center justify-end gap-1.5 text-tq-chu-phu">
          Pancake: <Tien v={giaPancake} />
          <button type="button" data-dung-pancake={m.variantId} onClick={() => datChu("von", formatSoDem(giaPancake))} className="min-h-7 px-0.5 text-[11.5px] text-[#2c6ecb] underline max-md:min-h-11">
            Dùng số này
          </button>
        </span>
      ) : null}
    </>
  ) : null;

  const nguongHienTai = m.nguong == null ? "" : formatSoDem(m.nguong);
  return (
    <div
      data-ma={m.variantId}
      className={cn(
        "grid items-start gap-2.5 border-t border-[#ececec] p-3 text-[13px] first:border-t-0 md:gap-x-2 md:gap-y-0 md:px-3 md:py-2.5",
        day ? "md:grid-cols-[minmax(0,1fr)_44px_70px_84px_112px_104px]" : "md:grid-cols-[minmax(0,1fr)_44px_70px_84px_104px]",
        m.duoiNguong && "bg-[#fff6ea]",
      )}
    >
      <div className="min-w-0">
        <b className="block truncate font-semibold text-tq-chu-dam" title={m.nhan}>
          {m.nhan}
        </b>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-tq-chu-phu">
          <span>{m.sku}</span>
          {hienGiaBan ? <span>Giá bán <Tien v={m.giaBan} /></span> : null}
          {banNhieuNhat ? <span className="rounded-full bg-tq-tot-nen px-[7px] text-[11px] font-semibold text-tq-tot-chu">Bán nhiều nhất</span> : null}
          {m.duoiNguong ? <span>dưới ngưỡng</span> : null}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 md:contents">
        <div className="text-right md:text-right"><span className={NHAN_O}>Tồn</span>{formatSoDem(m.ton)}</div>
        <div className="text-right"><span className={NHAN_O}>Đã bán (kỳ)</span>{formatSoDem(m.daBan)}</div>
        <div className="text-right">
          <span className={NHAN_O}>Còn bán được</span>
          {m.ton <= 0 ? "Hết" : m.conBanDuoc == null ? `Không bán ${m.khongBan ?? 30}\u00A0ngày` : `≈\u00A0${soNgay(m.conBanDuoc)}`}
        </div>
      </div>
      <div className={cn("grid gap-x-3 gap-y-2 md:contents", day ? "grid-cols-2" : "grid-cols-[minmax(0,200px)]")}>
        {day ? (
          <div className="min-w-0">
            <span className={NHAN_O}>Giá vốn</span>
            {coQuyenSua ? (
              <OnhapSoNganKeo
                nhan={`Giá vốn mã ${m.sku}`}
                chu={nhap?.von ?? (m.giaVon ? formatSoDem(m.giaVon) : "")}
                daSua={nhap?.von !== undefined}
                kieu={kieuVon}
                toiDa={GIA_VON_TOI_DA}
                placeholder="Chưa có"
                khiDoi={(c) => datChu("von", c)}
                khiHuy={() => datChu("von", undefined)}
                duoi={duoiVon}
              />
            ) : (
              <div className="text-right">{m.giaVon ? <Tien v={m.giaVon} /> : <span className={CHU_LOI}>Chưa có</span>}</div>
            )}
          </div>
        ) : null}
        <div className="min-w-0">
          <span className={NHAN_O}>Ngưỡng cảnh báo</span>
          {coQuyenSua ? (
            <OnhapSoNganKeo
              nhan={`Ngưỡng cảnh báo mã ${m.sku}`}
              chu={nhap?.nguong ?? nguongHienTai}
              daSua={nhap?.nguong !== undefined}
              kieu={kieuNguong}
              toiDa={NGUONG_TOI_DA}
              placeholder={`Mặc định ${nguongMacDinh}`}
              khiDoi={(c) => datChu("nguong", c)}
              khiHuy={() => datChu("nguong", undefined)}
              duoi={ng.loi ? <span className={CHU_LOI}>Chỉ nhập số nguyên từ 0 đến {formatSoDem(NGUONG_TOI_DA)}</span> : null}
            />
          ) : (
            <div className="text-right">{formatSoDem(m.nguongHieuLuc)}</div>
          )}
        </div>
      </div>
    </div>
  );
}
