"use client";
/**
 * Trang danh sách Sản phẩm (phía trình duyệt): thẻ số → việc cần làm → nhận xét → thanh công cụ → bảng.
 *
 * Dữ liệu đã nạp đủ từ server; lọc, sắp xếp, tìm, phân trang chạy TẠI ĐÂY bằng hàm thuần phase 01 (`locSanPham` →
 * `xepSanPham` → `phanTrang`) nên không gọi lại server. Chỉ đổi kênh (số bán theo kênh) mới về server, qua
 * `use-trang-thai-san-pham-url.ts`. `children` là chỗ cắm ngăn kéo chi tiết (nhận trạng thái + hàm đóng).
 */
import { useEffect, useMemo, type ReactNode } from "react";

import { BangSanPham } from "@/components/san-pham/danh-sach/bang-san-pham";
import { laViecDay, type DongHienThi } from "@/components/san-pham/danh-sach/kieu-xem-san-pham";
import { nhomViecDangLoc } from "@/components/san-pham/danh-sach/loc-theo-viec-san-pham";
import { NhanXetSanPham } from "@/components/san-pham/danh-sach/nhan-xet-san-pham";
import { dungChipTinhTrang, ThanhCongCuSanPham } from "@/components/san-pham/danh-sach/thanh-cong-cu-san-pham";
import { TheSoSanPham } from "@/components/san-pham/danh-sach/the-so-san-pham";
import { tinhTongLoc } from "@/components/san-pham/danh-sach/tong-loc-san-pham";
import { CAU_KHONG_KHOP, CAU_TRONG_VIEC } from "@/components/san-pham/danh-sach/trang-trong-san-pham";
import { useLechPancakeDaDoc } from "@/components/san-pham/danh-sach/use-lech-pancake-da-doc";
import { useTrangThaiSanPhamUrl, type DatTrangThaiSanPham } from "@/components/san-pham/danh-sach/use-trang-thai-san-pham-url";
import { ViecCanLamSanPham } from "@/components/san-pham/danh-sach/viec-can-lam-san-pham";
import { TAT_CA_KENH, type DuLieuTrangSanPhamTheoQuyen, type KhoaViec, type LocLienQuan, type TrangThaiUrlSanPham } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { khoaXepChoPhep, locSanPham, phanTrang, xepSanPham } from "@/lib/san-pham/xep-loc-san-pham";

/** Những gì ngăn kéo / màn điền nhanh (nối ở bước sau) cần từ trang. */
export type ApiTrangSanPham = {
  tt: TrangThaiUrlSanPham;
  dat: DatTrangThaiSanPham;
  dongSanPham: () => void;
  /** Lớp phủ (ngăn kéo / Điền nhanh) báo "đang có nháp chưa lưu" để nút Lùi không rời hẳn trang. Gọi lại nhiều lần vẫn an toàn. */
  baoDangSua: () => void;
  /** Tập đang lọc theo đúng thứ tự bảng (để chuyển sản phẩm trước/sau). */
  dongLoc: readonly DongHienThi[];
};

type Props = {
  duLieu: DuLieuTrangSanPhamTheoQuyen;
  /** Mở màn Điền nhanh; nhận `api` của trang để người nối tự ghi `?dien=1` lên URL. Vắng ⇒ không có nút. */
  onDienNhanh?: (api: ApiTrangSanPham) => void;
  children?: (api: ApiTrangSanPham) => ReactNode;
};

export function TrangDanhSachSanPham({ duLieu, onDienNhanh, children }: Props) {
  const day = duLieu.coQuyenGiaVon;
  const dong: readonly DongHienThi[] = duLieu.dong;
  const idKenh = useMemo(() => duLieu.kenhLoc.map((k) => k.id), [duLieu.kenhLoc]);
  const { tt, dat, moSanPham, dongSanPham, baoDangSua, dangDoiKenh } = useTrangThaiSanPhamUrl({ thamSo: duLieu.thamSo, coQuyenGiaVon: day, idKenh });
  const lech = useLechPancakeDaDoc(duLieu.coQuyenGiaVon ? duLieu.lechPancake : undefined);

  const danhMuc = useMemo(() => [...new Set(dong.map((d) => d.danhMuc))].sort((a, b) => a.localeCompare(b, "vi")), [dong]);
  const chip = useMemo(() => dungChipTinhTrang(dong, day), [dong, day]);
  const nhom = nhomViecDangLoc(duLieu.viec, tt.viec, lech);

  const dongLoc = useMemo(
    () => xepSanPham(locSanPham(dong, { idTrongViec: nhom.tinh === "ok" ? nhom.ids : null, nhan: tt.nhan, dm: tt.dm, q: tt.q }), tt.xep, tt.chieu),
    [dong, nhom, tt.nhan, tt.dm, tt.q, tt.xep, tt.chieu],
  );
  const tong = useMemo(() => tinhTongLoc(dongLoc), [dongLoc]);
  const trang = phanTrang(dongLoc, tt.trang);
  // Số trang trên URL vượt số trang thật (link cũ, lọc làm ít dòng đi): bảng đã kẹp, URL cũng về đúng trang đã kẹp.
  // `dat` ghi bằng replaceState nên không sinh thêm mục lịch sử.
  useEffect(() => {
    if (trang.trang !== tt.trang) dat({ trang: trang.trang });
  }, [trang.trang, tt.trang, dat]);

  const dangLoc = tt.viec !== null || tt.nhan !== null || tt.dm !== null || tt.q.trim() !== "";
  const xoaLoc = () => dat({ viec: null, nhan: null, dm: null, q: "" });
  let cauTrong: string | undefined;
  let choXoaLoc: (() => void) | undefined;
  if (dong.length === 0) cauTrong = "Chưa có sản phẩm nào.";
  else if (nhom.tinh === "cho") cauTrong = "Đang đọc giá vốn từ Pancake…";
  else if (nhom.tinh === "loi") {
    cauTrong = "Không đọc được giá vốn Pancake lúc này. Tải lại trang để thử lại.";
    choXoaLoc = xoaLoc;
  } else if (dongLoc.length === 0) {
    const chiViec = tt.viec !== null && tt.nhan === null && tt.dm === null && tt.q.trim() === "";
    cauTrong = chiViec && nhom.tinh === "ok" && nhom.soLuong === 0 ? CAU_TRONG_VIEC[tt.viec as KhoaViec] : CAU_KHONG_KHOP;
    choXoaLoc = dangLoc ? xoaLoc : undefined;
  }

  const apLoc = (l: LocLienQuan) => {
    // Câu nhận xét chỉ chọn một trong "nhóm việc" / "nhãn tình trạng" (hai thứ loại trừ nhau trên URL).
    dat({
      ...(l.viec && (day || (l.viec !== "daBanThieuGiaVon" && l.viec !== "lechPancake")) ? { viec: l.viec } : l.tinhTrang ? { nhan: l.tinhTrang } : {}),
      ...(l.xep && khoaXepChoPhep(l.xep, day) ? { xep: l.xep, chieu: "giam" as const } : {}),
      ...(l.kenh ? { kenh: l.kenh } : {}),
    });
  };
  const chonViec = (k: KhoaViec) => dat({ viec: tt.viec === k ? null : k });
  const api: ApiTrangSanPham = { tt, dat, dongSanPham, baoDangSua, dongLoc };

  return (
    <div className="flex min-w-0 flex-col gap-3.5">
      <TheSoSanPham theSo={duLieu.theSo} />
      <ViecCanLamSanPham
        viec={duLieu.viec}
        dang={tt.viec}
        onChon={chonViec}
        dangLocKenh={tt.kenh !== TAT_CA_KENH}
        lechPancake={duLieu.coQuyenGiaVon ? duLieu.lechPancake : undefined}
        onDienNhanh={onDienNhanh && laViecDay(duLieu.viec) ? () => onDienNhanh(api) : undefined}
      />
      <NhanXetSanPham nhanXet={duLieu.nhanXet} dangLocKenh={tt.kenh !== TAT_CA_KENH} onXem={apLoc} />
      <ThanhCongCuSanPham tt={tt} dat={dat} kenhLoc={duLieu.kenhLoc} danhMuc={danhMuc} chip={chip} coQuyenGiaVon={day} />
      <BangSanPham
        tt={tt}
        dat={dat}
        day={day}
        dongTrang={trang.dong}
        tong={tong}
        trang={trang.trang}
        tongTrang={trang.tongTrang}
        danhMuc={danhMuc}
        cauTrong={cauTrong}
        onXoaLoc={choXoaLoc}
        dongKhongKhopSku={duLieu.dongKhongKhopSku}
        chuaBanKyNay={duLieu.theSo.soSanPhamCoBan === 0}
        dangChoServer={dangDoiKenh}
        onMo={moSanPham}
      />
      {children?.(api)}
    </div>
  );
}
