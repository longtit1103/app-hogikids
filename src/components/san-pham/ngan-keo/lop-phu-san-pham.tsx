"use client";
/** Cắm vào chỗ `children` của `TrangDanhSachSanPham`: ngăn kéo chi tiết + màn "Điền nhanh" (chỉ khi có danh sách mã). */
import type { ApiTrangSanPham } from "@/components/san-pham/danh-sach/trang-danh-sach-san-pham";
import { ManDienNhanhSanPham } from "@/components/san-pham/ngan-keo/man-dien-nhanh-san-pham";
import type { LuuNganKeo, TaiChiTietNganKeo, TaiDanhSachDienNhanh } from "@/components/san-pham/ngan-keo/kieu-ngan-keo-san-pham";
import { NganKeoSanPham } from "@/components/san-pham/ngan-keo/ngan-keo-san-pham";
import type { DuLieuTrangSanPhamTheoQuyen } from "@/lib/san-pham/kieu-du-lieu-san-pham";

type Props = {
  api: ApiTrangSanPham;
  duLieu: DuLieuTrangSanPhamTheoQuyen;
  luu: LuuNganKeo;
  taiChiTiet: TaiChiTietNganKeo;
  taiDanhSachDienNhanh?: TaiDanhSachDienNhanh;
  onDaLuu?: () => void;
};

export function LopPhuSanPham({ api, duLieu, luu, taiChiTiet, taiDanhSachDienNhanh, onDaLuu }: Props) {
  return (
    <>
      <NganKeoSanPham api={api} duLieu={duLieu} luu={luu} taiChiTiet={taiChiTiet} onDaLuu={onDaLuu} />
      {taiDanhSachDienNhanh ? <ManDienNhanhSanPham api={api} duLieu={duLieu} luu={luu} taiDanhSach={taiDanhSachDienNhanh} onDaLuu={onDaLuu} /> : null}
    </>
  );
}
