/**
 * Lớp CSS dùng chung của khối "Nhà cung cấp" và mọi hộp thoại của nó — theo bản mẫu đen trắng đã duyệt: nút chính đen
 * cùng màu nút "+ Ghi", nút phụ trắng viền xám, tiêu đề phụ chữ Inter, hộp thoại nền trắng. KHÔNG dùng màu nâu đỏ/be
 * mặc định của `Button`. Mã màu ngoài token `--tq-*` chỉ được viết ở tệp này.
 */
import { LOP_CHAN_FORM, LOP_HOP_THOAI_FORM } from "@/components/tai-chinh/ghi-nhanh/lop-hop-thoai-form";
import { cn } from "@/lib/utils";

const NUT =
  "h-auto min-h-11 rounded-lg border px-3.5 text-sm font-medium focus-visible:border-tq-chu-dam focus-visible:ring-tq-chu-dam/40";

export const NUT_CHINH = cn(
  NUT,
  "border-tq-chu-dam bg-tq-chu-dam text-tq-the hover:bg-tq-chu disabled:border-[#e3e3e3] disabled:bg-[#e3e3e3] disabled:text-[#6b6b6b] disabled:opacity-100",
);
export const NUT_PHU = cn(NUT, "border-[#d4d4d4] bg-tq-the text-tq-chu-dam hover:bg-[#f7f7f7] hover:text-tq-chu-dam");
export const NUT_CHU =
  "inline-flex min-h-11 items-center self-start px-1 text-[13.5px] text-[#1d4f91] underline underline-offset-2";
export const NUT_BO = "size-11 shrink-0 text-tq-chu-phu hover:bg-[#f7f7f7]";

export const THE = "rounded-xl bg-tq-the text-tq-chu shadow-tq-the";
export const KE = "border-[#ebebeb]";
export const NEN_CHI_TIET = "bg-[#fafafa]";
export const TIEU_DE_PHU = "font-sans text-base font-semibold text-tq-chu-dam";
export const SO_LON = "block font-semibold tracking-tight text-tq-chu-dam tabular-nums";

export const HUY_HIEU = "inline-block rounded-full px-2 py-0.5 text-xs font-medium";
export const MAU_XAM = "bg-tq-nen text-tq-chu-phu";
export const MAU_TOT = "bg-tq-tot-nen text-tq-tot-chu";
export const MAU_VANG = "bg-[#fff1d6] text-[#7a4f01]";
export const MAU_XAU = "bg-tq-xau-nen text-tq-xau-chu";
export const MAU_DEM = "bg-[#ffe8cc] text-[#7a3e00]";
export const O_CHU_XAM = "rounded-[10px] bg-tq-nen px-3 py-2.5 text-[13.5px]";

export const NHAN_O = "text-[13px] font-semibold text-tq-chu-dam";
export const O_NHAP =
  "h-11 w-full rounded-lg border border-[#d4d4d4] bg-tq-the px-3 text-base text-tq-chu-dam focus-visible:border-tq-chu-dam focus-visible:ring-3 focus-visible:ring-tq-chu-dam/20 focus-visible:outline-none md:text-base";
export const O_TIEN = cn(O_NHAP, "text-right font-semibold tabular-nums");
export const O_CHON_NOI =
  "flex min-h-12 cursor-pointer items-center gap-2.5 rounded-[10px] border border-[#d4d4d4] px-3.5 has-checked:border-tq-chu-dam has-checked:shadow-[inset_0_0_0_1px_var(--tq-chu-dam)]";

/** Trên điện thoại hộp phủ kín màn: hàng giữa giãn hết để nút chính nằm sát đáy như bản mẫu. */
export const LOP_HOP = cn(LOP_HOP_THOAI_FORM, "bg-tq-the text-tq-chu max-md:grid-rows-[auto_1fr_auto] md:max-w-[520px]");
export const LOP_CHAN = cn(LOP_CHAN_FORM, "border-[#ebebeb] bg-tq-the");
