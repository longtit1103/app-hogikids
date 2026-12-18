"use client";
/** Bảng cỡ/màu của ngăn kéo: tiêu đề cột (từ 768px) + các hàng `HangMaNganKeo`. */
import { HoiSanPham, Tien } from "@/components/san-pham/danh-sach/dinh-dang-san-pham";
import { HangMaNganKeo, type DongNhap } from "@/components/san-pham/ngan-keo/hang-ma-ngan-keo";
import type { ChiTietSanPhamTheoQuyen } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { cn } from "@/lib/utils";

type Props = {
  chiTiet: ChiTietSanPhamTheoQuyen;
  coQuyenSua: boolean;
  nguongMacDinh: number;
  nhap: Record<string, DongNhap>;
  giaPancake: Record<string, number | null>;
  datChu: (variantId: string, truong: "von" | "nguong", chu: string | undefined) => void;
};

export function BangMaNganKeo({ chiTiet, coQuyenSua, nguongMacDinh, nhap, giaPancake, datChu }: Props) {
  const day = chiTiet.coQuyenGiaVon;
  const gia = [...new Set(chiTiet.ma.map((m) => m.giaBan))];
  const chungGia = gia.length === 1;
  let nhieuNhat: string | null = null;
  let max = 0;
  for (const m of chiTiet.ma) {
    if (m.daBan > max) {
      max = m.daBan;
      nhieuNhat = m.variantId;
    }
  }
  const cot = day ? "md:grid-cols-[minmax(0,1fr)_44px_70px_84px_112px_104px]" : "md:grid-cols-[minmax(0,1fr)_44px_70px_84px_104px]";
  return (
    <div>
      {chungGia ? (
        <p className="mb-2 text-[13px] text-tq-chu">
          Giá bán <b><Tien v={gia[0]} /></b>
          {chiTiet.ma.length > 1 ? " (mọi mã)" : ""}
        </p>
      ) : null}
      <div className="overflow-hidden rounded-[10px] border border-[#ebebeb]">
        <div className={cn("hidden gap-x-2 border-b border-[#ebebeb] bg-[#f7f7f7] px-3 py-2.5 text-[11.5px] font-medium text-tq-chu-phu md:grid", cot)}>
          <div>Cỡ / màu</div>
          <div className="text-right">Tồn</div>
          <div className="text-right">Đã bán (kỳ)</div>
          <div className="text-right">Còn bán được</div>
          {day ? <div className="text-right">Giá vốn</div> : null}
          <div className="text-right">
            Ngưỡng<HoiSanPham khoa="nguong" nhan="Ngưỡng" />
          </div>
        </div>
        {chiTiet.ma.map((m) => (
          <HangMaNganKeo
            key={m.variantId}
            m={m}
            coQuyenSua={coQuyenSua}
            nguongMacDinh={nguongMacDinh}
            nhap={nhap[m.variantId]}
            giaPancake={giaPancake[m.variantId] ?? null}
            hienGiaBan={!chungGia}
            banNhieuNhat={m.variantId === nhieuNhat}
            datChu={(t, c) => datChu(m.variantId, t, c)}
          />
        ))}
      </div>
    </div>
  );
}
