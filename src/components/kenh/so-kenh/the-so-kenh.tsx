"use client";

/**
 * A2 — bốn thẻ số của trang so các kênh. Mỗi thẻ là MỘT nút (`aria-pressed`, phủ kín thẻ): bấm ⇒ biểu đồ theo ngày
 * bên dưới đổi sang chỉ số đó. Các "?" nằm TRÊN nút phủ (z cao hơn) để bấm "?" không đổi biểu đồ. Số to rút gọn
 * theo bề rộng KHUNG CHỨA (container query), không theo bề rộng màn hình: lưới 2×2 ở khung hẹp, 4 cột từ 600px.
 */
import Link from "next/link";

import { HoiKenh, HuyHieuPhanTram, Tien } from "@/components/kenh/so-kenh/dinh-dang-kenh";
import { laChiSoDay, type ChiSoHienThi } from "@/components/kenh/so-kenh/kieu-xem";
import { formatSoDem, formatVnd } from "@/lib/format";
import { pt } from "@/components/kenh/so-kenh/dinh-dang-kenh";
import { rutTrieu } from "@/lib/tai-chinh/rut-gon-so";
import type { KhoaTuDienKenh } from "@/lib/tai-chinh/tu-dien-thuat-ngu";
import { cn } from "@/lib/utils";

/** "?" trong thẻ phải nằm TRÊN nút phủ thẻ (z-[1]) — không thì bấm "?" lại đổi biểu đồ và ô giải thích không mở. */
const TREN_NUT_PHU = "z-[2]";

export type KhoaChiSo = "doanhThu" | "loiNhuan" | "quangCao" | "soDon";

type MoTaThe = { khoa: KhoaChiSo; nhan: string; hoi: KhoaTuDienKenh; tangLaTot: boolean; chiChuShop?: boolean };

export const CAC_THE: readonly MoTaThe[] = [
  { khoa: "doanhThu", nhan: "Doanh thu", hoi: "kenh-doanh-thu", tangLaTot: true },
  { khoa: "loiNhuan", nhan: "Lợi nhuận các kênh", hoi: "loi-nhuan-kenh", tangLaTot: true, chiChuShop: true },
  { khoa: "quangCao", nhan: "Quảng cáo", hoi: "kenh-quang-cao", tangLaTot: false },
  { khoa: "soDon", nhan: "Số đơn", hoi: "so-don", tangLaTot: true },
];

/** Số ở thẻ: dùng đúng một chỉ số của hàng tổng (kỳ này / kỳ trước). Lợi nhuận chỉ có ở bản chủ shop. */
export function giaTriThe(c: ChiSoHienThi, khoa: KhoaChiSo): number {
  if (khoa === "loiNhuan") return laChiSoDay(c) ? c.loiNhuan : 0;
  return c[khoa];
}

/** Số tiền ở thẻ: dạng đầy đủ hay rút gọn "187,5 tr" tuỳ bề rộng khung chứa (cả hai nằm trong DOM; bản rút gọn ẩn với trình đọc). */
function SoTienThe({ v, className }: { v: number; className: string }) {
  return (
    <div className={cn("overflow-hidden text-ellipsis whitespace-nowrap text-xl font-semibold tracking-[-0.4px] @min-[860px]:text-2xl", className)}>
      <span className="hidden @min-[440px]:@max-[599px]:inline @min-[860px]:inline">{formatVnd(v)}</span>
      <span aria-hidden className="inline @min-[440px]:@max-[599px]:hidden @min-[860px]:hidden">
        {rutTrieu(v)}
      </span>
    </div>
  );
}

function DongPhuThe({ khoa, nay, truoc }: { khoa: KhoaChiSo; nay: ChiSoHienThi; truoc: ChiSoHienThi }) {
  if (khoa === "doanhThu") {
    const hienVoucherSan = nay.voucherSan > 0 || truoc.voucherSan > 0;
    if (nay.voucher === 0 && nay.doanhThu === 0 && !hienVoucherSan) return null;
    return (
      <>
        <span className="block">
          voucher shop chịu <Tien v={nay.voucher} />
          <HoiKenh khoa="kenh-voucher-shop" nhan="Voucher shop chịu" className={TREN_NUT_PHU} />
        </span>
        {hienVoucherSan ? (
          // Cách dòng trên ≥ 24px: vùng chạm 44px của hai "?" xếp chồng không được phủ tâm nút "?" dòng trên.
          <span className="mt-2 block">
            voucher sàn hỗ trợ <Tien v={nay.voucherSan} />
            <HoiKenh khoa="voucher-san" nhan="Voucher sàn hỗ trợ" className={TREN_NUT_PHU} />
          </span>
        ) : null}
      </>
    );
  }
  if (khoa === "loiNhuan") return laChiSoDay(nay) && nay.tiLeLoiNhuan != null ? <>bằng {pt(nay.tiLeLoiNhuan)} doanh thu</> : null;
  if (khoa === "quangCao") {
    if (nay.quangCao === 0) return <>Không chạy quảng cáo</>;
    return nay.tiLeQuangCao != null ? <>bằng {pt(nay.tiLeQuangCao)} doanh thu</> : null;
  }
  return nay.giaTriDon != null ? (
    <>
      giá trị đơn trung bình <Tien v={nay.giaTriDon} />
      <HoiKenh khoa="gia-tri-don" nhan="Giá trị đơn trung bình" className={TREN_NUT_PHU} />
    </>
  ) : null;
}

export function TheSoKenh({
  mo,
  nay,
  truoc,
  dangChon,
  onChon,
}: {
  mo: MoTaThe;
  nay: ChiSoHienThi;
  truoc: ChiSoHienThi;
  dangChon: boolean;
  onChon: (k: KhoaChiSo) => void;
}) {
  const vNay = giaTriThe(nay, mo.khoa);
  const vTruoc = giaTriThe(truoc, mo.khoa);
  const laTien = mo.khoa !== "soDon";
  const doc = laTien ? formatVnd(vNay) : `${formatSoDem(vNay)} đơn`;
  const mauSo = mo.khoa === "loiNhuan" ? (vNay < 0 ? "text-tq-xau-chu" : "text-tq-loi-nhuan-chu") : "text-tq-chu-dam";
  return (
    <div
      data-chi-so={mo.khoa}
      className={cn(
        "relative flex h-full min-w-0 flex-col gap-1.5 rounded-xl bg-tq-the p-3 shadow-tq-the @min-[600px]:p-4",
        dangChon ? "shadow-[0_0_0_2px_var(--tq-chu-dam)]" : "hover:bg-[#f7f7f7]",
      )}
    >
      <button
        type="button"
        aria-pressed={dangChon}
        aria-label={`${mo.nhan}: ${doc}. Bấm để xem biểu đồ theo ngày`}
        onClick={() => onChon(mo.khoa)}
        className="absolute inset-0 z-[1] size-full cursor-pointer rounded-xl border-0 bg-transparent p-0 focus-visible:ring-2 focus-visible:ring-[#2c6ecb] focus-visible:ring-offset-2 focus-visible:outline-none"
      />
      <div className="flex flex-wrap items-center gap-0.5 text-xs font-medium text-tq-chu-phu">
        {mo.nhan}
        <HoiKenh khoa={mo.hoi} nhan={mo.nhan} className={TREN_NUT_PHU} />
      </div>
      {laTien ? <SoTienThe v={vNay} className={mauSo} /> : <div className="text-xl font-semibold tracking-[-0.4px] text-tq-chu-dam @min-[860px]:text-2xl">{formatSoDem(vNay)}</div>}
      <HuyHieuPhanTram nay={vNay} truoc={vTruoc} tangLaTot={mo.tangLaTot} className="mt-0.5" />
      <div className="text-xs leading-snug text-tq-chu-phu">
        <DongPhuThe khoa={mo.khoa} nay={nay} truoc={truoc} />
      </div>
      {mo.khoa === "quangCao" ? (
        // Lối sang chi tiết quảng cáo từng chiến dịch (giữ từ trang Kênh cũ). Nằm TRÊN nút phủ thẻ (z cao hơn).
        <Link
          href="/marketing?tab=quang-cao"
          className="relative z-[2] mt-auto inline-flex min-h-11 items-center self-start text-xs text-[#1d4f91] underline underline-offset-2 md:min-h-0"
        >
          Xem quảng cáo ›
        </Link>
      ) : null}
    </div>
  );
}
