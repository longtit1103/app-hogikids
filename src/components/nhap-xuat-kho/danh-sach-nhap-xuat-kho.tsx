"use client";
/**
 * Danh sách gom theo ngày. MỘT cấu trúc HTML cho cả hai khổ: dưới 768px mỗi lần là ba dòng chữ (tên · cỡ/màu và SKU ·
 * giờ và việc), từ 768px các ô xếp thành cột. Tổng cạnh tên ngày là của CẢ ngày theo bộ lọc, do server tính.
 * "Giá nhập" chỉ có khi server trả `giaNhap` (người được xem giá vốn) và chỉ ở lần Nhập hàng có giá.
 */
import {
  ArrowRight, CircleHelp, ClipboardCheck, FilePenLine, PackageMinus, PackagePlus, ShoppingCart, SlidersHorizontal, Undo2, type LucideIcon,
} from "lucide-react";
import type { MouseEvent } from "react";

import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import { formatSoDem, formatVnd } from "@/lib/format";
import { CAU_CON_BAN_DUOC, gomTheoNgay, soCoDau, soTon, tenNgay } from "@/lib/nhap-xuat-kho/dien-giai-nhap-xuat-kho";
import type { DongNhapXuatKho } from "@/lib/nhap-xuat-kho/doc-nhap-xuat-kho";
import { TEN_LOAI_BIEN_DONG_KHO, type LoaiBienDongKho } from "@/lib/nhap-xuat-kho/loai-bien-dong-kho";
import { cn } from "@/lib/utils";

const BIEU_TUONG: Readonly<Record<LoaiBienDongKho, LucideIcon>> = {
  nhap: PackagePlus, "sua-nhap": FilePenLine, ban: ShoppingCart, hoan: Undo2, kiem: ClipboardCheck, xuat: PackageMinus, "dieu-chinh": SlidersHorizontal, khac: CircleHelp,
};
const LUOI = "md:grid md:grid-cols-[48px_minmax(0,1fr)_minmax(0,250px)_64px_124px] md:items-center md:gap-x-4";

export type LienKet = (href: string) => { href: string; onClick: (e: MouseEvent<HTMLAnchorElement>) => void };
type Props = { dong: readonly DongNhapXuatKho[]; now: Date; lienKet: LienKet; hrefMa: (ma: string) => string | null };

const mauSo = (n: number) => (n > 0 ? "text-tq-tot-chu" : n < 0 ? "text-tq-xau-chu" : "text-tq-chu-dam");

function Viec({ d }: { d: DongNhapXuatKho }) {
  const Icon = BIEU_TUONG[d.loai];
  // Câu gốc của Pancake chỉ in khi app chưa biết loại này; loại đã biết thì mã đơn/phiếu có ích hơn.
  const phu = d.loai === "khac" ? d.moTa || "Pancake không ghi lý do" : d.chungTu;
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-tq-chu-phu">
      <span className="inline-flex items-center gap-1 rounded-full bg-tq-nen px-2 py-0.5 font-medium whitespace-nowrap text-tq-chu">
        <Icon className="size-3" aria-hidden />
        {TEN_LOAI_BIEN_DONG_KHO[d.loai]}
      </span>
      {phu ? <span className="min-w-0 [overflow-wrap:anywhere]">{phu}</span> : null}
      {d.giaNhap ? <span className="whitespace-nowrap">giá nhập {formatVnd(d.giaNhap)}</span> : null}
    </span>
  );
}

function SanPham({ d, href, lienKet }: { d: DongNhapXuatKho; href: string | null; lienKet: LienKet }) {
  const chu = (
    <>
      <span className="line-clamp-1 text-sm leading-[1.4] font-semibold text-tq-chu-dam [overflow-wrap:anywhere] group-hover:underline">
        {d.tenSanPham ?? d.sku ?? "Mã hàng không còn trong app"}
      </span>
      <span className="line-clamp-1 text-xs leading-[1.5] text-tq-chu-phu [overflow-wrap:anywhere]">
        {d.phanLoai ? <b className="font-semibold text-tq-chu">{d.phanLoai}</b> : null}
        {d.phanLoai && d.sku ? " · " : null}
        {d.sku}
      </span>
    </>
  );
  const lop = "col-span-2 row-span-2 flex min-h-11 min-w-0 flex-col justify-center md:col-span-1 md:col-start-2 md:row-span-1 md:row-start-1";
  return href ? (
    <a
      {...lienKet(href)}
      title="Xem riêng lịch sử của mã này"
      className={cn(lop, "group rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tq-chu-dam")}
    >
      {chu}
    </a>
  ) : (
    <div className={lop}>{chu}</div>
  );
}

export function DanhSachNhapXuatKho({ dong, now, lienKet, hrefMa }: Props) {
  return (
    <div data-danh-sach-nhap-xuat>
      <div className={cn("hidden border-b border-[#ebebeb] px-4 py-2 text-xs font-medium text-tq-chu-phu", LUOI)}>
        <span>Giờ</span>
        <span>Sản phẩm</span>
        <span>Việc</span>
        <span className="text-right">Vào / ra</span>
        <span className="text-right whitespace-nowrap">
          Còn bán được
          <DauHoiThuatNgu nhan="Còn bán được" noiDung={CAU_CON_BAN_DUOC} />
        </span>
      </div>
      {gomTheoNgay(dong).map((n) => (
        <section key={n.ngay} aria-labelledby={`ngay-${n.ngay}`} data-ngay={n.ngay}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 bg-[#f7f7f7] px-3 py-1.5 md:px-4">
            <h2 id={`ngay-${n.ngay}`} className="font-sans text-[13px] font-semibold tracking-normal text-tq-chu-dam">
              {tenNgay(n.ngay, now)}
            </h2>
            <p className="text-xs text-[#555]" data-tong-ngay>
              vào <b className={cn("font-semibold", mauSo(n.vao))}>{formatSoDem(n.vao)}</b> · ra <b className={cn("font-semibold", mauSo(-n.ra))}>{formatSoDem(n.ra)}</b>
            </p>
          </div>
          <ul>
            {n.dong.map((d) => (
              <li
                key={d.ma}
                data-dong-nhap-xuat={d.ma}
                className={cn("grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-2 gap-y-0.5 border-b border-[#ebebeb] px-3 py-2 md:gap-y-0 md:px-4", LUOI)}
              >
                <SanPham d={d} href={d.maBienThe ? hrefMa(d.maBienThe) : null} lienKet={lienKet} />
                <span className={cn("self-end text-right text-base font-bold whitespace-nowrap md:col-start-4 md:row-start-1 md:self-center md:text-sm", mauSo(d.soLuong))}>
                  {soCoDau(d.soLuong)}
                </span>
                <span className="flex items-center justify-end gap-1 self-start text-xs whitespace-nowrap text-tq-chu-phu md:col-start-5 md:row-start-1 md:self-center md:text-[13px]">
                  {d.conBanDuoc === null ? (
                    "—"
                  ) : (
                    <>
                      <span className="sr-only">Còn bán được từ</span>
                      {soTon(d.conBanDuoc - d.soLuong)}
                      <ArrowRight className="size-3" aria-hidden />
                      <span className="sr-only">thành</span>
                      <b className="font-semibold text-tq-chu-dam">{soTon(d.conBanDuoc)}</b>
                    </>
                  )}
                </span>
                <time dateTime={d.luc} className="self-center text-xs text-tq-chu-phu md:col-start-1 md:row-start-1 md:text-[13px]">
                  {formatNgayVn(new Date(d.luc), "HH:mm")}
                </time>
                <div className="col-span-2 min-w-0 self-center md:col-span-1 md:col-start-3 md:row-start-1">
                  <Viec d={d} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
