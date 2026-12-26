/**
 * Kiểu dữ liệu tab KOC của trang Marketing — hợp đồng chung giữa lớp đọc, hàm thuần và giao diện. Chỉ có kiểu.
 *
 * Quy ước chung:
 *  - Nhãn KOC của đơn lấy từ TikTok; MỌI số tiền của đơn lấy từ Pancake. Hai nguồn không cộng, không so tổng với nhau.
 *  - Tiền là số nguyên VND. Ngày là "YYYY-MM-DD" theo giờ Việt Nam.
 *  - `koc: ""` = qua KOC nhưng TikTok không báo tên; `koc: null` = không có KOC.
 *  - `tien: null` = người xem không có quyền xem giá vốn, lợi nhuận. Không dùng 0 thay cho `null`.
 *  - Lãi ở đây luôn là lãi TRƯỚC quảng cáo.
 */

export type NhomNguon = "koc-video" | "koc-live" | "koc-gian-hang" | "koc-link" | "koc-khac" | "khong-koc" | "chua-ro";
export type KetCucDon = "hop-le" | "hoan" | "huy" | "khong-ro";

/** Một dòng đơn KOC TikTok báo. `giaTri` = giá × số lượng của dòng, `null` khi TikTok không báo đủ. */
export type DongAffiliate = { donId: string; koc: string; loaiNoiDung: string | null; giaTri: number | null };

/** Khoảng ngày đã có đủ dữ liệu KOC, tính cả hai đầu. `den: null` = chưa từng đồng bộ được. */
export type KhoangPhuKoc = { tu: string; den: string | null; dongBoLuc: string | null; dongBoHong: boolean };

/** `lai` = doanh thu − `phiSan` − `giaVon` − `matViHoan`. `chuaChotPhi`: đơn hoàn mà sàn chưa chốt phí giữ lại. */
export type TienDon = { lai: number; phiSan: number; giaVon: number; matViHoan: number; chuaChotPhi: boolean; thieuGiaVon: boolean };

/**
 * `maDon` = mã đơn bên sàn, cùng mã với `DongAffiliate.donId`. `hoaHong` là số Pancake ghi, ở mọi kết cục đơn.
 * `doanhThu` = tiền hàng − voucher shop của đơn HỢP LỆ, đơn khác là 0. `giaTriDon` cùng phép tính nhưng ở MỌI kết cục,
 * chỉ để hiện giá trị của đơn hoàn; không bao giờ cộng vào doanh thu.
 */
export type DonNguon = {
  id: string;
  maDon: string;
  ngay: string;
  ketCuc: KetCucDon;
  nhom: NhomNguon;
  koc: string | null;
  nhieuKoc: boolean;
  doanhThu: number;
  giaTriDon: number;
  hoaHong: number;
  sanPham: { ten: string; soLuong: number }[];
  tien: TienDon | null;
};

/**
 * Số cộng dồn của một tập đơn. `don` gồm cả hoàn và hủy; `huy` GỒM `khongRo` (đếm riêng chỉ để chú thích);
 * `hoaHong` chỉ cộng đơn hợp lệ và đã nằm trong `phiSan`, không trừ lần nữa.
 */
export type SoKoc = {
  don: number;
  donHopLe: number;
  doanhThu: number;
  hoaHong: number;
  hoan: number;
  huy: number;
  khongRo: number;
  tien: {
    lai: number;
    phiSan: number;
    giaVon: number;
    matViHoan: number;
    donChuaChotPhi: number;
    donThieuGiaVon: number;
  } | null;
};

export type DongNhom = SoKoc & { nhom: NhomNguon };
/** `kenhChinh` = nhóm nhiều đơn nhất của KOC; `mauHayHoan` = sản phẩm có nhiều đơn hoàn nhất. */
export type DongKoc = SoKoc & { koc: string; kenhChinh: NhomNguon; mauHayHoan: string | null };
export type TongHopKoc = { tong: SoKoc; nhom: DongNhom[]; koc: DongKoc[]; donNhieuKoc: number };

/**
 * `mucHoan` = tỉ lệ hoàn của KOC so với mức chung của mọi đơn TikTok cùng kỳ. `tiktokVanTra` = số đơn hoàn mà TikTok quyết
 * toán vẫn trả tiền và tổng tiền ròng đó — KHÔNG có trong lãi, nên phải nêu cạnh kết luận "đang lỗ"; `null` = không có đơn
 * nào như vậy, hoặc người xem không có quyền giá vốn.
 */
export type DongCanXemLai = DongKoc & {
  lyDo: ("lo" | "hoan-nhieu")[];
  mucHoan: "cao" | "ngang" | "thap";
  tiktokVanTra: { don: number; tien: number } | null;
};

/** Số TikTok quyết toán cho một đơn, giữ dấu của TikTok (khoản trừ là số âm). `hoaHong` đã nằm trong `phi`. */
export type QuyetToanDonHoan = { doanhThu: number; phi: number; hoaHong: number; ship: number; rong: number };
export type DonCuaKoc = DonNguon & { quyetToan: QuyetToanDonHoan | null };

/** `sanPham`: `daBan` = số cái trong đơn hợp lệ; `biHoan` = số đơn hoàn có sản phẩm đó. */
export type ChiTietKoc = {
  koc: string;
  nay: DongKoc;
  /** Cùng số ngày với phần kỳ này đã có dữ liệu KOC (`DuLieuTabKoc.truocCungSoNgay`); `null` = không so được. */
  truoc: SoKoc | null;
  sanPham: { ten: string; daBan: number; biHoan: number }[];
  don: DonCuaKoc[];
};

/** `soNgay` ngày đầu của kỳ trước được đem so, vì `thieuTu`..`thieuDen` của kỳ này chưa có dữ liệu KOC. */
export type RutKySoSanh = { soNgay: number; thieuTu: string; thieuDen: string; chiHomNay: boolean };

export type DuLieuTabKoc = {
  nay: TongHopKoc;
  truoc: TongHopKoc;
  nhanKySoSanh: string;
  /** `false` khi kỳ so sánh chạm vào trước ngày bắt đầu có dữ liệu KOC: chỉ so được tổng, không so từng nhóm. */
  soSanhNhomDuoc: boolean;
  /**
   * Kỳ trước để so TỪNG NHÓM và TỪNG KOC: chỉ gồm số ngày đầu bằng số ngày kỳ này đã có dữ liệu KOC. `null` = không so được
   * (`soSanhNhomDuoc: false`, hoặc kỳ này chưa ngày nào có dữ liệu). So tổng thì dùng `truoc`, luôn trọn kỳ.
   */
  truocCungSoNgay: TongHopKoc | null;
  /** Khác `null` khi `truocCungSoNgay` ngắn hơn `truoc`: phải nói ra trên màn hình. */
  rutKySoSanh: RutKySoSanh | null;
  khoangPhu: KhoangPhuKoc;
  /** Quảng cáo kênh TikTok của kỳ, ĐÃ trừ `tinDungTang`. */
  chiQuangCao: number;
  /** Phần quảng cáo TikTok trả bằng tín dụng TikTok tặng. Chỉ để chú thích, không trừ lần nữa. */
  tinDungTang: number;
  /** Đơn hoàn / mọi đơn TikTok, dạng 0..1; kỳ không có đơn ⇒ `null`. */
  tiLeHoanChung: number | null;
  canXemLai: DongCanXemLai[];
  phuThuoc: { koc: string; don: number; tongDon: number } | null;
};

export type XepKoc = "lai" | "doanh-thu" | "so-don" | "mat-vi-hoan";
export type TabMarketing = "tong-quan" | "koc" | "video-shop" | "live-shop" | "the-san-pham" | "quang-cao";
/** Ba cách xem của tab KOC. */
export type XemKoc = "nguoi" | "video" | "live";
