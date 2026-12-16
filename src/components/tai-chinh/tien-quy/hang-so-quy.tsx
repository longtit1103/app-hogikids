/**
 * Một dòng Sổ quỹ — MỘT cấu trúc DOM duy nhất, bố cục đổi theo cỡ bằng lưới: dưới 1280 là thẻ 2 tầng
 * (ngày · nguồn · tiền / diễn giải · số dư), từ 1280 là bảng 7 cột. Không nhân đôi nội dung theo cỡ nên
 * `data-testid="so-quy-dong-chay-row"` đếm đúng một lần mỗi dòng.
 */
import type { ReactNode } from "react";

import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import { formatVnd } from "@/lib/format";
import type { DongSoQuy } from "@/lib/so-quy/dong-chay-so-quy-types";
import { NGUON_LABEL } from "@/lib/so-quy/nhan-nguon-dong-quy";
import { cn } from "@/lib/utils";

/** Cột bảng ≥1280; thiếu cột Số dư (người chỉ có Dòng tiền) thì bỏ cột đó. */
export const LUOI_COT_SO_QUY = {
  coSoDu: "xl:grid-cols-[84px_130px_minmax(0,1fr)_128px_128px_150px_44px]",
  khongSoDu: "xl:grid-cols-[84px_130px_minmax(0,1fr)_128px_128px_44px]",
} as const;

const MAU_NGUON: Record<DongSoQuy["nguon"], string> = {
  GHI_TAY: "bg-[#ececec] text-[#303030]",
  THU_NHAP: "bg-[#ececec] text-[#303030]",
  CHI_PHI: "bg-[#ffe8cc] text-[#7a3e00]",
  CHI_PHI_ADS_GOP: "bg-[#ffe8cc] text-[#7a3e00]",
  TIKTOK_VE_BANK: "bg-[#e1e1e1] text-[#141413]",
  ADS_TIKTOK_TRU_VI: "bg-[#e1e1e1] text-[#141413]",
  SHOPEE_RUT_VI: "bg-[#fbe3da] text-[#8a3a1f]",
  BAN_TRUC_TIEP: "bg-[#e3eefc] text-[#1d4f91]",
};

/** Ô ở lưới 2 tầng: `vi` = vị trí khi chưa tới 1280; từ 1280 trả về tự xếp theo cột. */
const O = {
  ngay: "col-start-1 row-start-1 xl:col-auto xl:row-auto",
  nguon: "col-start-2 row-start-1 justify-self-start xl:col-auto xl:row-auto",
  dienGiai: "col-span-2 col-start-1 row-start-2 xl:col-auto xl:row-auto xl:col-span-1",
  tien: "col-start-3 row-start-1 text-right xl:col-auto xl:row-auto",
  soDu: "col-span-2 col-start-3 row-start-2 text-right xl:col-auto xl:row-auto xl:col-span-1",
  menu: "col-start-4 row-start-1 justify-self-end xl:col-auto xl:row-auto",
} as const;

function vndCoDau(n: number, dau: "+" | "−"): string {
  return `${dau}${formatVnd(n)}`;
}

export function HangSoQuy({
  dong,
  coSoDu,
  chuaToiNgay = false,
  menu,
}: {
  dong: DongSoQuy;
  coSoDu: boolean;
  /** Khoản đã ghi trước, chưa tới ngày: chữ mờ, số dư là số DỰ KIẾN. */
  chuaToiNgay?: boolean;
  /** Menu ⋯ (chỉ dòng ghi tay có thao tác). */
  menu?: ReactNode;
}) {
  return (
    <li
      data-testid="so-quy-dong-chay-row"
      className={cn(
        "grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-2 gap-y-0.5 border-b border-hairline px-3 py-2.5 text-[13px] last:border-b-0 xl:gap-x-3",
        coSoDu ? LUOI_COT_SO_QUY.coSoDu : LUOI_COT_SO_QUY.khongSoDu,
        chuaToiNgay ? "text-tq-chu-phu" : "text-tq-chu",
      )}
    >
      <span className={cn(O.ngay, "whitespace-nowrap")}>{formatNgayVn(dong.ngay, "dd/MM")}</span>
      <span
        className={cn(O.nguon, "inline-flex items-center rounded-md px-2 py-px text-xs font-medium whitespace-nowrap", MAU_NGUON[dong.nguon])}
      >
        {NGUON_LABEL[dong.nguon]}
      </span>
      <span className={cn(O.dienGiai, "min-w-0 text-tq-chu xl:truncate")} title={dong.dienGiai}>
        {dong.dienGiai}
      </span>
      <span className={cn(O.tien, "font-semibold tabular-nums whitespace-nowrap text-success", dong.thu === 0 && "max-xl:hidden")}>
        {dong.thu > 0 ? vndCoDau(dong.thu, "+") : ""}
      </span>
      <span className={cn(O.tien, "font-semibold tabular-nums whitespace-nowrap text-error", dong.chi === 0 && "max-xl:hidden")}>
        {dong.chi > 0 ? vndCoDau(dong.chi, "−") : ""}
      </span>
      {coSoDu && (
        <span className={cn(O.soDu, "tabular-nums whitespace-nowrap")}>
          <span className="text-tq-chu-phu xl:hidden">{chuaToiNgay ? "dự kiến " : "số dư "}</span>
          {formatVnd(dong.soDu)}
        </span>
      )}
      {menu && <span className={cn(O.menu, "flex")}>{menu}</span>}
    </li>
  );
}
