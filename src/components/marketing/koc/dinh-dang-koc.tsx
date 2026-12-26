/**
 * Mảnh dùng chung của tab KOC: tên nhóm nguồn, "?" lấy từ từ điển KOC, khung khối và bảng tự thành thẻ.
 *
 * Bảng đổi dạng theo bề rộng KHỐI CHỨA (`@container`, mốc 680px) chứ không theo màn hình: có thanh bên thì màn 900px
 * chỉ còn chừng 580px cho bảng, xét theo màn hình là phải cuộn ngang.
 */
import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import { formatPercent } from "@/lib/format";
import type { NhomNguon } from "@/lib/marketing/koc/kieu-du-lieu-koc";
import { TU_DIEN_KOC, type KhoaTuDienKoc } from "@/lib/marketing/koc/tu-dien-koc";
import { cn } from "@/lib/utils";

export const NHAN_NHOM: Readonly<Record<NhomNguon, string>> = {
  "koc-video": "KOC qua video",
  "koc-live": "KOC qua live",
  "koc-gian-hang": "KOC qua gian hàng",
  "koc-link": "KOC qua link chia sẻ",
  "koc-khac": "KOC khác",
  "khong-koc": "Không qua KOC",
  "chua-ro": "Chưa rõ nguồn",
};

const KENH_CHINH: Readonly<Partial<Record<NhomNguon, string>>> = {
  "koc-video": "video",
  "koc-live": "live",
  "koc-gian-hang": "gian hàng",
  "koc-link": "link chia sẻ",
};

export const chuKenhChinh = (n: NhomNguon) => `chủ yếu qua ${KENH_CHINH[n] ?? "kênh khác"}`;
export const tenKoc = (koc: string) => (koc === "" ? "(TikTok không báo tên)" : koc);
export const phanTram = (tu: number, mau: number) => (mau > 0 ? formatPercent((tu / mau) * 100) : "—");
export const ngayThang = (ngay: string) => ngay.split("-").slice(1).reverse().join("/");
export const mauLai = (lai: number) => (lai < 0 ? "text-tq-xau-chu" : "text-tq-loi-nhuan-chu");

export function HoiKoc({ khoa, nhan }: { khoa: KhoaTuDienKoc; nhan: string }) {
  return <DauHoiThuatNgu noiDung={TU_DIEN_KOC[khoa]} nhan={nhan} />;
}

export const KHOI = "@container min-w-0 rounded-xl bg-tq-the p-4 text-tq-chu shadow-tq-the";
export const TIEU_DE = "m-0 flex flex-wrap items-center gap-x-1.5 font-sans text-[15px] font-semibold text-tq-chu-dam";
export const GHI_CHU = "m-0 text-[12.5px] leading-snug text-tq-chu-phu";
export const LIEN_KET = "text-[#1d4f91] underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2c6ecb]";

export const BANG = "block w-full text-[13px] @min-[680px]:table";
export const DAU_BANG = "hidden @min-[680px]:table-header-group";
export const THAN_BANG = "block @min-[680px]:table-row-group";
export const DONG = "grid grid-cols-2 gap-x-3.5 gap-y-1.5 border-b border-[#ebebeb] py-3 last:border-0 @min-[680px]:table-row";
export const O_DAU_COT = "border-b border-[#ebebeb] px-1.5 py-2 text-right align-bottom text-xs font-medium text-tq-chu-phu first:pl-0 first:text-left last:pr-0";
export const O_TEN = "col-span-2 block min-w-0 @min-[680px]:table-cell @min-[680px]:py-2.5 @min-[680px]:pr-1.5 @min-[680px]:text-left @min-[680px]:align-top";

/** Một ô số. Dạng thẻ: nhãn cột (`nhan`) đứng trước số; dạng bảng: canh phải, nhãn ở hàng đầu. */
export function O({ nhan, rong, className, children }: { nhan: string; rong?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <td
      data-n={nhan}
      className={cn(
        "flex min-w-0 flex-wrap items-baseline justify-between gap-x-1 before:text-xs before:font-normal before:text-tq-chu-phu before:content-[attr(data-n)]",
        "@min-[680px]:table-cell @min-[680px]:px-1 @min-[680px]:py-2.5 @min-[680px]:text-right @min-[680px]:align-top @min-[680px]:before:content-none @min-[680px]:last:pr-0",
        rong && "col-span-2",
      )}
    >
      <span className={cn("ml-auto block text-right whitespace-nowrap", className)}>{children}</span>
    </td>
  );
}

/** Dòng chữ nhỏ dưới số (so kỳ trước, chưa ghi phí, thiếu giá vốn). */
export function Phu({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("block text-xs font-normal whitespace-nowrap text-tq-chu-phu", className)}>{children}</span>;
}
