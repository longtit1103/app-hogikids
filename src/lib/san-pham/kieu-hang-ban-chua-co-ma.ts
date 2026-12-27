import type { DongKhongKhopSku } from "@/lib/san-pham/kieu-du-lieu-san-pham";

/** Một dòng hàng đã bán (đơn hợp lệ) mà không gắn được với mã sản phẩm nào. */
export type DongHangChuaCoMa = {
  /** ISO, thời điểm đặt đơn. */
  luc: string;
  kenh: { ten: string; mau: string };
  tenHang: string;
  soLuong: number;
  doanhThu: number;
  /** Mã đơn + link mở đơn (link mang id đơn). KHÔNG có trường này khi người xem thiếu `don-hang:xem`. */
  don?: { ma: string; href: string };
};

/** Một trang của danh sách; `tong` cùng điều kiện với ghi chú tổng trên trang Sản phẩm. */
export type TrangHangChuaCoMa = {
  coXemDon: boolean;
  tong: DongKhongKhopSku;
  trang: number;
  tongTrang: number;
  dong: DongHangChuaCoMa[];
};
