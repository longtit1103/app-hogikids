"use client";
/**
 * Khung ráp của `/san-pham`: nối danh sách (phase danh-sách) với ngăn kéo + màn Điền nhanh (phase ngăn-kéo) bằng các hàm
 * thật: lưu qua Server Action `luuGiaVonVaNguongSanPham` (server kiểm quyền hai lớp), chi tiết/danh sách Điền nhanh qua
 * route GET (server kiểm quyền), lưu xong thì `router.refresh()` để số trên bảng + thẻ việc đọc lại.
 *
 * Màn Điền nhanh chỉ được nối khi người xem có cả quyền giá vốn lẫn quyền sửa — bản che không có nút lẫn màn; route cũng
 * từ chối ở server nên đây chỉ là lớp giao diện, không phải cổng.
 */
import { useRouter } from "next/navigation";
import { useMemo } from "react";

import { TrangDanhSachSanPham } from "@/components/san-pham/danh-sach/trang-danh-sach-san-pham";
import { LopPhuSanPham } from "@/components/san-pham/ngan-keo/lop-phu-san-pham";
import { taiChiTietQuaFetch } from "@/components/san-pham/ngan-keo/tai-chi-tiet-qua-fetch";
import { taiDienNhanhQuaFetch } from "@/components/san-pham/rap-trang/tai-dien-nhanh-qua-fetch";
import { luuGiaVonVaNguongSanPham } from "@/lib/actions/luu-gia-von-nguong-san-pham";
import type { DuLieuTrangSanPhamTheoQuyen } from "@/lib/san-pham/kieu-du-lieu-san-pham";

export function TrangSanPhamRap({ duLieu }: { duLieu: DuLieuTrangSanPhamTheoQuyen }) {
  const router = useRouter();
  const taiChiTiet = useMemo(() => taiChiTietQuaFetch(), []);
  const taiDienNhanh = useMemo(() => taiDienNhanhQuaFetch(), []);
  const duocDienNhanh = duLieu.coQuyenGiaVon && duLieu.quyenThaoTac.coQuyenSua;

  return (
    <TrangDanhSachSanPham duLieu={duLieu} onDienNhanh={duocDienNhanh ? (api) => api.dat({ dien: true }) : undefined}>
      {(api) => (
        <LopPhuSanPham
          api={api}
          duLieu={duLieu}
          luu={luuGiaVonVaNguongSanPham}
          taiChiTiet={taiChiTiet}
          taiDanhSachDienNhanh={duocDienNhanh ? taiDienNhanh : undefined}
          onDaLuu={() => router.refresh()}
        />
      )}
    </TrangDanhSachSanPham>
  );
}
