"use client";
/**
 * Thanh dính đáy ngăn kéo: "N thay đổi chưa lưu · lãi kỳ này sẽ đổi từ A thành B · N mã sẽ thành chưa có giá vốn" + Bỏ / Lưu.
 *
 * Hai nút LUÔN là cùng một phần tử DOM suốt lúc gõ (chỉ đổi chữ ở vùng thông tin và thuộc tính `disabled`): thay nút
 * giữa lúc người dùng bấm Tab/nhấn chuột làm mất tiêu điểm hoặc nuốt cú bấm. Thanh ẩn bằng CSS khi không có gì để lưu
 * (vẫn nằm trong cây DOM, `inert` + `hidden`).
 */
import Link from "next/link";
import { useEffect, type MouseEvent } from "react";

import { HoiSanPham, Tien } from "@/components/san-pham/danh-sach/dinh-dang-san-pham";
import type { TomTatNhap } from "@/components/san-pham/ngan-keo/ban-nhap-ngan-keo";
import type { LaiDoiKhiLuu } from "@/lib/san-pham/tinh-chi-so-san-pham";
import { cn } from "@/lib/utils";

type Props = {
  tomTat: TomTatNhap;
  /**
   * `null` = bản che hoặc ô giá vốn chưa đổi ⇒ không có câu "lãi sẽ đổi". Có giá trị nhưng `chenh = 0` (sản phẩm không bán
   * trong kỳ, hoặc mã đổi giá vốn chưa bán cái nào) ⇒ cũng không có câu: "đổi từ 0 ₫ thành 0 ₫" không nói được gì. Sau lượt
   * lưu mà vẫn còn mã đã bán chưa có giá vốn thì số B kèm "(chưa đủ giá vốn)".
   */
  laiDoi: LaiDoiKhiLuu | null;
  dangLuu: boolean;
  day: boolean;
  khiLuu: () => void;
  khiBo: () => void;
  /** Đi qua cổng hỏi "Bỏ thay đổi chưa lưu?" của ngăn kéo trước khi rời trang bằng liên kết. */
  khiBamLienKet: (href: string, e: MouseEvent) => void;
};

/** Trang xem giá vốn đổi thì COGS từng tháng đổi thế nào (chỉ người xem được giá vốn mới có thanh "lãi sẽ đổi"). */
const TRANG_DONG_BO_GIA_VON = "/san-pham/dong-bo-gia-von";

export function ThanhDayNganKeo({ tomTat, laiDoi, dangLuu, day, khiLuu, khiBo, khiBamLienKet }: Props) {
  const hien = tomTat.soDoi > 0 || tomTat.coLoi;
  // Thanh vừa hiện (từ ẩn sang hiện) thì vùng cuộn của thân ngăn kéo bị thu lại đúng bằng chiều cao thanh: phần tử đang giữ
  // tiêu điểm trong thân (ô vừa gõ ở sát đáy, nút vừa bấm) có thể tụt xuống dưới mép và bị thanh che. Cuộn tối thiểu để nó
  // hiện lại; đã thấy thì không cuộn. Chỉ lúc thanh hiện, không mỗi lần gõ.
  useEffect(() => {
    if (!hien) return;
    const a = document.activeElement;
    if (a instanceof HTMLElement && a.closest("[data-than-ngan-keo]")) a.scrollIntoView?.({ block: "nearest" });
  }, [hien]);
  return (
    <div
      data-thanh-day
      hidden={!hien}
      className={cn("flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-[#ebebeb] bg-white px-4 py-2.5 shadow-[0_-6px_16px_rgba(0,0,0,0.06)]", hien ? "flex" : "hidden")}
    >
      <div className="min-w-0 flex-[1_1_220px] text-[13px] text-tq-chu-dam" aria-live="polite">
        <span>{tomTat.soDoi} thay đổi chưa lưu</span>
        {day && laiDoi && laiDoi.chenh !== 0 ? (
          <span>
            {" "}· lãi kỳ này của sản phẩm sẽ đổi từ <Tien v={laiDoi.laiHienHanh} /> thành <Tien v={laiDoi.laiSauKhiLuu} />
            {laiDoi.chuaDuSauKhiLuu ? " (chưa đủ giá vốn)" : null}
          </span>
        ) : null}
        {day && tomTat.soSeThanhChuaCo > 0 ? <span> · {tomTat.soSeThanhChuaCo} mã sẽ thành chưa có giá vốn</span> : null}
        {tomTat.coLoi ? <span> · có ô nhập chưa hợp lệ</span> : null}
        {day ? <HoiSanPham khoa="gia-von-hien-hanh" nhan="Giá vốn hiện hành" /> : null}
        {day && laiDoi ? (
          <>
            {" "}
            <Link href={TRANG_DONG_BO_GIA_VON} onClick={(e) => khiBamLienKet(TRANG_DONG_BO_GIA_VON, e)} className="text-[#2c6ecb] underline max-md:inline-block max-md:min-h-11 max-md:content-center">
              Xem ảnh hưởng từng tháng
            </Link>
          </>
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        <button type="button" disabled={dangLuu} onClick={khiBo} className="min-h-9 rounded-lg border border-[#d4d4d4] bg-white px-3.5 text-[13px] font-medium disabled:opacity-50 max-md:min-h-11">
          Bỏ
        </button>
        <button
          type="button"
          data-nut-luu
          disabled={tomTat.coLoi || tomTat.soDoi === 0 || dangLuu}
          onClick={khiLuu}
          className="min-h-9 rounded-lg bg-[#1a1a1a] px-4 text-[13px] font-semibold text-white disabled:opacity-50 max-md:min-h-11"
        >
          {dangLuu ? "Đang lưu…" : "Lưu"}
        </button>
      </div>
    </div>
  );
}
