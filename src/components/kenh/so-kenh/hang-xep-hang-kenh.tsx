"use client";

/**
 * Một dòng của bảng "Xếp hạng kênh" (A3). MỘT markup, hai dạng theo bề rộng KHUNG CHỨA (`@container` ở khối cha,
 * mốc 980px — số đo để dòng không bị cắt): từ mốc = lưới cột thẳng hàng; dưới mốc = thẻ 4 tầng (tên · lợi nhuận |
 * doanh thu · thanh 100 đ · lãi/quảng cáo/hoàn-huỷ). Cả dòng là link `/kenh/:id` (giữ kỳ). "?" chỉ ở kênh hạng 1.
 * Bản che: không lợi nhuận, không thanh "mỗi 100 đ", không "Lãi mỗi đơn".
 */
import Link from "next/link";

import { HoiKenh, HuyHieuDiem, HuyHieuPhanTram, pt, TenCoDiemNgat, Tien, TienHoacGach } from "@/components/kenh/so-kenh/dinh-dang-kenh";
import { laChiSoDay, type ChiSoHienThi } from "@/components/kenh/so-kenh/kieu-xem";
import { ThanhMoi100 } from "@/components/kenh/so-kenh/thanh-moi-100";
import type { ThamSoKy, ThuTuXep } from "@/lib/kenh/kieu-du-lieu-kenh";
import { hrefMotKenh } from "@/lib/kenh/tham-so-kenh";
import { cn } from "@/lib/utils";

/** Cột bảng (từ 980px khung chứa) — viết nguyên chữ để Tailwind nhận diện. */
export const COT_BANG_CHU =
  "@min-[980px]:grid-cols-[minmax(170px,1.2fr)_140px_180px_minmax(160px,1.5fr)_140px_90px_16px]";
export const COT_BANG_CHE = "@min-[980px]:grid-cols-[minmax(200px,1.4fr)_minmax(180px,1.2fr)_170px_110px_16px]";

export type HangView = {
  /** `null` ⇒ hàng "Tổng các kênh" (không link, không hạng). */
  id: string | null;
  ten: string;
  mau: string;
  daTat: boolean;
  hang: number | null;
  a: ChiSoHienThi;
  b: ChiSoHienThi;
};

const NHAN_O = "mb-0.5 text-xs text-tq-chu-phu @min-[980px]:hidden";
const O_THE = "min-w-0 rounded-[10px] bg-[#fafafa] px-2.5 py-2 @min-[980px]:col-auto @min-[980px]:bg-transparent @min-[980px]:p-0";

export function HangXepHang({ v, che, kyThamSo, xep }: { v: HangView; che: boolean; kyThamSo: ThamSoKy; xep: ThuTuXep }) {
  const { a, b } = v;
  const tong = v.id === null;
  const co1 = !tong && v.hang === 1;
  // "?" phải nằm TRÊN link phủ cả hàng (z-[1]), nếu không bấm "?" lại mở trang kênh.
  const H = (khoa: Parameters<typeof HoiKenh>[0]["khoa"], nhan: string) => (co1 ? <HoiKenh khoa={khoa} nhan={nhan} className="z-[2]" /> : null);
  const day = laChiSoDay(a) && laChiSoDay(b) ? { a, b } : null;
  const hienVoucherSan = a.voucherSan > 0 || b.voucherSan > 0;
  const dHoanHuy = a.tiLeHoanHuy != null && b.tiLeHoanHuy != null ? a.tiLeHoanHuy - b.tiLeHoanHuy : null;
  const tong2 = tong ? "bg-white" : "";

  return (
    <div
      data-hang-kenh={v.id ?? "tong"}
      className={cn(
        "relative grid min-w-0 grid-cols-6 gap-2.5 border-t border-[#f0f0f0] px-3 py-3.5 text-[13px] @min-[980px]:items-center @min-[980px]:gap-x-2 @min-[980px]:px-4 @min-[980px]:py-3",
        che ? COT_BANG_CHE : COT_BANG_CHU,
        tong ? "border-t-[#d4d4d4] bg-[#fafafa] font-semibold" : "hover:bg-[#f7f7f7]",
      )}
    >
      {v.id ? (
        <Link href={hrefMotKenh(v.id, kyThamSo)} data-lien-ket-hang aria-label={`Xem kênh ${v.ten}`} className="absolute inset-0 z-[1] focus-visible:outline-2 focus-visible:-outline-offset-3 focus-visible:outline-[#2c6ecb]" />
      ) : null}

      {/* Kênh */}
      <div className={cn("col-span-6 flex min-w-0 items-center gap-2 pr-6 @min-[980px]:col-auto @min-[980px]:pr-0", tong && "pr-0")}>
        {v.hang ? <span className="grid size-[22px] flex-none place-items-center rounded-full bg-[#e8e8e8] text-xs font-bold text-tq-chu-dam">{v.hang}</span> : null}
        <div className="min-w-0">
          <b className={cn("flex flex-wrap items-center gap-y-0.5 text-[15px] break-words text-tq-chu-dam", tong ? "font-bold" : "font-semibold")}>
            {/* Chấm màu đi CÙNG tên: tên dài xuống dòng thì chấm không bị bỏ lại một mình ở dòng trên. */}
            <span className="min-w-0">
              {v.id ? <i aria-hidden className="mr-[7px] inline-block size-2.5 rounded-full" style={{ background: v.mau }} /> : null}
              <TenCoDiemNgat ten={v.ten} />
            </span>
            {v.daTat ? <span className="ml-1.5 rounded-md bg-[#ececec] px-1.5 py-px text-[11px] font-medium text-tq-chu-phu">đã tắt</span> : null}
          </b>
          <div className="mt-0.5 text-xs font-normal text-tq-chu-phu">
            {xep === "so-don" ? <b className="font-semibold text-tq-chu-dam">{a.soDon}</b> : a.soDon} đơn · mỗi đơn <TienHoacGach v={a.giaTriDon} />
          </div>
        </div>
      </div>

      {/* Lợi nhuận kênh (chỉ bản chủ shop) */}
      {day ? (
        <div className={cn("col-span-3", O_THE, tong2)}>
          <div className={NHAN_O}>
            Lợi nhuận kênh
            {H("loi-nhuan-kenh", "Lợi nhuận kênh")}
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className={cn("text-lg font-bold tracking-[-0.3px] whitespace-nowrap", day.a.loiNhuan < 0 ? "text-tq-xau-chu" : "text-tq-chu-dam")}>
              <Tien v={day.a.loiNhuan} />
            </span>
            <HuyHieuPhanTram nay={day.a.loiNhuan} truoc={day.b.loiNhuan} tangLaTot />
          </div>
          {day.a.tiLeLoiNhuan != null ? <div className="mt-0.5 text-xs font-normal text-tq-chu-phu">bằng {pt(day.a.tiLeLoiNhuan)} doanh thu</div> : null}
        </div>
      ) : null}

      {/* Doanh thu */}
      <div className={cn(day ? "col-span-3" : "col-span-6", O_THE, tong2)}>
        <div className={NHAN_O}>
          Doanh thu
          {H("kenh-doanh-thu", "Doanh thu")}
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="text-lg font-bold tracking-[-0.3px] whitespace-nowrap text-tq-chu-dam">
            <Tien v={a.doanhThu} />
          </span>
          <HuyHieuPhanTram nay={a.doanhThu} truoc={b.doanhThu} tangLaTot />
        </div>
        <div className={cn("mt-0.5 text-xs font-normal text-tq-chu-phu", a.voucher === 0 && a.doanhThu === 0 && "hidden")}>
          voucher shop chịu <Tien v={a.voucher} />
          {a.tiLeVoucher != null ? ` (${pt(a.tiLeVoucher)} giá bán)` : ""}
          {H("kenh-voucher-shop", "Voucher shop chịu")}
        </div>
        {hienVoucherSan ? (
          // Hàng có "?" (hạng 1): cách dòng trên đủ để vùng chạm 44px của hai "?" xếp chồng không phủ tâm nhau.
          <div className={cn("text-xs font-normal text-tq-chu-phu", co1 ? "mt-2" : "mt-0.5")}>
            voucher sàn hỗ trợ <Tien v={a.voucherSan} />
            {a.tiLeVoucherSan != null ? ` (${pt(a.tiLeVoucherSan)} giá bán)` : ""}
            {H("voucher-san", "Voucher sàn hỗ trợ")}
          </div>
        ) : null}
      </div>

      {/* Mỗi 100 đ doanh thu (chỉ bản chủ shop) */}
      {day ? (
        <div className="col-span-6 min-w-0 @min-[980px]:col-auto">
          <div className={NHAN_O}>Mỗi 100 đ doanh thu</div>
          {day.a.moi100 ? <ThanhMoi100 a={day.a} b={day.b} /> : <span className="text-xs text-tq-chu-phu">—</span>}
        </div>
      ) : null}

      {/* Mỗi đơn */}
      <div className="contents @min-[980px]:block">
        {day ? (
          <div className={cn("col-span-2", O_THE, tong2)}>
            <div className={cn(NHAN_O, "@min-[980px]:hidden")}>
              Lãi mỗi đơn
              {H("lai-moi-don", "Lãi mỗi đơn")}
            </div>
            <div className="flex items-center gap-1 text-[13px] whitespace-nowrap">
              <span className="hidden text-tq-chu-phu @min-[980px]:inline">Lãi</span>
              <span className={cn("text-sm font-semibold", day.a.laiMoiDon != null && day.a.laiMoiDon < 0 ? "text-tq-xau-chu" : "text-tq-chu-dam")}>
                <TienHoacGach v={day.a.laiMoiDon} />
              </span>
              <span className="hidden @min-[980px]:inline">{H("lai-moi-don", "Lãi mỗi đơn")}</span>
            </div>
          </div>
        ) : null}
        <div className={cn(day ? "col-span-2" : "col-span-3", O_THE, tong2, "@min-[980px]:mt-1.5")}>
          <div className={cn(NHAN_O, "@min-[980px]:hidden")}>
            Quảng cáo mỗi đơn
            {H("qc-moi-don", "Quảng cáo mỗi đơn")}
          </div>
          {a.qcMoiDon == null ? (
            <span className="text-[12.5px] leading-snug text-tq-chu-phu">Không chạy quảng cáo</span>
          ) : (
            <div className="flex items-center gap-1 text-[13px] whitespace-nowrap">
              <span className="hidden text-tq-chu-phu @min-[980px]:inline">Quảng cáo</span>
              <span className="text-sm font-semibold text-tq-chu-dam">
                <Tien v={a.qcMoiDon} />
              </span>
              <span className="hidden @min-[980px]:inline">{H("qc-moi-don", "Quảng cáo mỗi đơn")}</span>
            </div>
          )}
        </div>
      </div>

      {/* Hoàn/huỷ */}
      <div className={cn(day ? "col-span-2" : "col-span-3", O_THE, tong2)}>
        <div className={NHAN_O}>
          Hoàn/huỷ
          {H("ti-le-hoan-huy", "Hoàn/huỷ")}
        </div>
        <div className="text-[15px] font-semibold text-tq-chu-dam">{a.tiLeHoanHuy == null ? "—" : pt(a.tiLeHoanHuy)}</div>
        <HuyHieuDiem d={dHoanHuy} tangLaXau className="mt-0.5" />
      </div>

      {!tong ? (
        <span aria-hidden className="absolute top-3.5 right-3 text-[#6a6a6a] @min-[980px]:static">
          ›
        </span>
      ) : null}
    </div>
  );
}
