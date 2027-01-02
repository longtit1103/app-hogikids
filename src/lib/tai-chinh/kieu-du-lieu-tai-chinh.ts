/**
 * Hợp đồng dữ liệu giữa loader của `/tai-chinh` (server) và giao diện từng tab (client). Chỉ KIỂU — mọi kiểu
 * tham chiếu là kiểu ĐANG CÓ của lib (không định nghĩa lại số), import `type` nên không kéo Prisma vào bundle
 * client. Không `any`.
 *
 * Quy ước: khối `null` = người xem không có quyền khối đó (loader KHÔNG truy vấn); `Promise` = phần nặng
 * stream trong `<Suspense>` (biểu đồ, lịch 60 ngày, Việc cần làm).
 */
import type { YeuCauMoForm } from "@/components/tai-chinh/ghi-nhanh-ngu-canh";
import type { CanhBaoTinDungTiktokTre } from "@/lib/no-phai-tra/canh-bao-tin-dung-tiktok-tre";
import type { LaiChuaTinhHoanMotPhan } from "@/lib/reports/don-hoan-mot-phan";
import type { KhoiNoPhaiTra } from "@/lib/no-phai-tra/doc-khoi-no-phai-tra";
import type { LuaChonDongTienNo } from "@/lib/no-phai-tra/lua-chon-dong-tien-no";
import type { PhieuConNo } from "@/lib/no-phai-tra/phieu-nhap-no-queries";
import type { DuLieuNhaCungCap } from "@/lib/no-phai-tra/tach-no/kieu-nha-cung-cap";
import type { NhaCungCapGon } from "@/lib/no-phai-tra/tach-no/ten-nha-cung-cap";
import type { SauKhiTraHetNo } from "@/lib/no-phai-tra/sau-khi-tra-het-no";
import type { TheKemTrangThai } from "@/lib/no-phai-tra/the-tin-dung-queries";
import type { HoSoViAds } from "@/lib/no-phai-tra/vi-ads-queries";
import type { CashMovementRow, CashMovementRowCoBan } from "@/lib/cash-movements/cash-movement-queries";
import type { CashFlow } from "@/lib/reports/cash-flow";
import type { doiSoatTienVe } from "@/lib/reports/doi-soat-tien-ve";
import type { doiSoatTienVeShopee } from "@/lib/reports/doi-soat-tien-ve-shopee";
import type { MonthlyTrendRow } from "@/lib/reports/monthly-trend";
import type { PnlBreakdown } from "@/lib/reports/pnl";
import type { PnlLineItem } from "@/lib/reports/pnl-line-items";
import type { SoQuyThang } from "@/lib/so-quy/cong-thuc-so-quy";
import type { BanChot, DoiChieuSoDuChot, KhoanCauTruc } from "@/lib/so-quy/doi-chieu-so-du-chot";
import type { SoQuyDongChay } from "@/lib/so-quy/dong-chay-so-quy-types";
import type { DuBaoQuy, KhoaNgay } from "@/lib/so-quy/du-bao-quy-types";
import type { KhoanVayRow } from "@/lib/so-quy/khoan-vay-queries";
import type { NguCanhChot } from "@/lib/so-quy/ngu-canh-chot-no-phai-tra";
import type { SoQuyThangDayDu } from "@/lib/so-quy/so-quy-queries";
import type { MucGhiNhanh, QuyenTaiChinh } from "@/lib/tai-chinh/quyen-tai-chinh";
import type { KyLaiLo } from "@/lib/tai-chinh/tham-so-tai-chinh";
import type { TongDangGui } from "@/lib/tiet-kiem/so-tiet-kiem-so-tong";
import type { SoTietKiemRow } from "@/lib/tiet-kiem/so-tiet-kiem-queries";
import type { docViTiktokConLaiToiThieu } from "@/lib/vi-san/vi-tiktok-con-lai-toi-thieu-queries";

/** Kết quả đã `await` của một hàm async. */
type KQ<F extends (...args: never[]) => unknown> = Awaited<ReturnType<F>>;

/**
 * Một tháng của chuỗi Lãi/Lỗ = dòng `computeMonthlyTrend` nhánh CÓ quyền giá vốn (mọi khối dùng chuỗi đều
 * đòi `xemLaiLo`, tức có giá vốn). Hai trường `doanhThu`, `chiPhiVanHanh` do bước dữ liệu thêm vào chính
 * `MonthlyTrendRow` — kiểu này tự theo.
 */
export type DiemChuoiLaiLo = MonthlyTrendRow;

export type ViecCanLam = {
  /** Khoá ổn định (trùng khoá dòng dải vàng tương ứng để ẩn từng dòng). */
  khoa: string;
  muc: "do" | "cam";
  cauChinh: string;
  dongPhu: string | null;
  hanhDong:
    | null
    | { kieu: "link"; nhan: string; href: string }
    | { kieu: "form"; nhan: string; yeuCau: YeuCauMoForm };
};

export type KhoanTietKiemDaoHan = { ngay: KhoaNgay; soTien: number; moTa: string; savingsId: string };

export type LichTien60Ngay =
  | { trangThai: "CHUA_MO_SO" }
  /** Dự báo ném (vd hai lượt đọc lệch nhau) — khối hiện hộp lỗi, tab vẫn trả 200. */
  | { trangThai: "LOI" }
  | (Extract<DuBaoQuy, { trangThai: "CO_SO" }> & { tietKiemDaoHan: KhoanTietKiemDaoHan[] });

export type DuLieuTongQuan = {
  /**
   * Khối nào ĐỌC LỖI (khác `null` = không quyền): tab hiện hộp lỗi đúng khối đó thay vì sập cả trang — Tổng quan là
   * tab mặc định, Việc cần làm và khối còn lại vẫn phải thấy được.
   */
  khoiLoi: readonly ("lai-lo" | "quy")[];
  laiLo: null | { b: PnlBreakdown; bSoSanh: PnlBreakdown; ky: KyLaiLo; chuoi6: Promise<DiemChuoiLaiLo[]> };
  quy: null | {
    soQuy: SoQuyThang;
    /** null = chưa bật theo dõi nợ phải trả; "LOI" = đọc khối nợ lỗi (thẻ hiện lỗi, KHÔNG hiện như không nợ). */
    sauTraNo: SauKhiTraHetNo | null | "LOI";
    lich: Promise<LichTien60Ngay>;
  };
  viec: Promise<ViecCanLam[]>;
};

export type DuLieuLaiLo = {
  ky: KyLaiLo;
  b: PnlBreakdown;
  bSoSanh: PnlBreakdown;
  items: PnlLineItem[];
  itemsSoSanh: PnlLineItem[];
  gmv: number;
  canhBaoTinDung: CanhBaoTinDungTiktokTre | null;
  /** Phần lãi đơn TikTok hoàn một phần mà bảng CHƯA gồm (ước tính) — chỉ để hiện một câu; lỗi đọc ⇒ null.
   * `href` = khối đối soát từng đơn; người xem không có quyền Dòng tiền ⇒ null. */
  hoanMotPhan: (LaiChuaTinhHoanMotPhan & { href: string | null }) | null;
  /** Phí đơn hoàn Pancake ghi nhầm mà bảng đang trừ thừa — chỉ để hiện một câu; lỗi đọc ⇒ null. `href` như trên. */
  phiHoanGhiNham: { soDon: number; soTien: number; href: string | null } | null;
  /** Route xuất Excel cũ (`hrefXuatPnl`); thiếu `xuat-du-lieu` ⇒ null. */
  hrefXuat: string | null;
  /** Nút "Đồng bộ ngay" ở tháng rỗng (`cai-dat:sua`). */
  dongBo: boolean;
  chuoi12: Promise<DiemChuoiLaiLo[]>;
};

export type DuLieuTienQuy = {
  laThangHienTai: boolean;
  quy: null | {
    soQuy: SoQuyThangDayDu;
    so: SoQuyDongChay;
    soKhoanVayCoKyCho: number;
    tongDangGui: TongDangGui;
    duNoThauChi: number;
    /** Lịch 60 ngày từ HÔM NAY — không theo kỳ đang xem; Promise không reject (lỗi ⇒ `trangThai: "LOI"`). */
    lich: Promise<LichTien60Ngay>;
  };
  /** Thiếu `so-quy:xem` ⇒ dòng cơ bản (không tên khoản vay/sổ/thẻ, không `cardId`) — y bảng ghi tay cũ. */
  ghiTay: CashMovementRow[] | CashMovementRowCoBan[] | null;
  chot: { doiChieu: DoiChieuSoDuChot; nguCanhChot: NguCanhChot } | null;
  dongTien: null | {
    /** Thiếu `so-quy:xem` ⇒ đã qua `dongTienKhongLaiTietKiem`. */
    cashFlow: CashFlow;
    coNhapHang: boolean;
    tiktok: KQ<typeof doiSoatTienVe>;
    shopee: KQ<typeof doiSoatTienVeShopee>;
    /** Lỗi đọc ⇒ null (ẩn chip, không sập tab). */
    viTiktok: KQ<typeof docViTiktokConLaiToiThieu>;
  };
  quyen: QuyenTaiChinh;
};

export type DuLieuVayNo = {
  loans: KhoanVayRow[];
  khoi: KhoiNoPhaiTra;
  sos: SoTietKiemRow[];
  tongDangGui: TongDangGui;
  laiNhanTrongKy: number;
  sauTraNo: SauKhiTraHetNo | null;
  /** Chỉ chủ shop (như hôm nay). */
  viAds: HoSoViAds[] | null;
  /** Khối "Nhà cung cấp": nợ chia theo từng nơi, phiếu mới chờ ghi, các lần trả. */
  nhaCungCap: DuLieuNhaCungCap;
};

/** Một danh mục chi phí cho F1 — cùng hình `ExpenseFormModalProps["categories"]`. */
export type LuaChonDanhMuc = { id: string; name: string };
/** Một kênh cho F1 — cùng hình `ExpenseFormModalProps["channels"]`. */
export type LuaChonKenh = { id: string; name: string; color: string };

/**
 * Đích của F4 "Chốt số dư cuối tháng" trong "+ Ghi": đủ props `SoDuChotThangFormModal` cho ĐÚNG tháng cần
 * chốt (tháng liền trước khi còn chưa chốt, không thì tháng đang chạy) + số cuối kỳ sổ để F4 so tại chỗ.
 */
export type ChotThangTruoc = {
  /** `thangChot(...).toISOString()` — y `so-du-chot-thang-card.tsx`. */
  thangIso: string;
  /** "MM/yyyy" do server format (giờ VN). */
  thangNhan: string;
  /**
   * Tháng LIỀN TRƯỚC đã tới lúc chốt mà chưa có bản chốt ⇒ dòng phụ "Tháng M chưa chốt". `false` = đích là tháng
   * đang chạy: "đã chốt — sửa số" khi `chot` có, "chốt khi hết tháng" khi `chot` null.
   */
  chuaChot: boolean;
  /** Bản chốt đang có (mở F4 ở chế độ sửa); null = chưa chốt. */
  chot: (BanChot & { note: string }) | null;
  cauTruc: KhoanCauTruc;
  nguCanhChot: NguCanhChot;
  /** Cuối kỳ sổ quỹ của tháng đó (`tinhSoQuyThang`) — F4 so tại chỗ khi gõ. */
  cuoiKySo: number;
};

/** Dữ liệu form của "+ Ghi". Trường `null` = người xem không có quyền GHI form dùng nó (`quyenTruongGhiNhanh`). */
export type DuLieuGhiNhanh = {
  muc: MucGhiNhanh[];
  categories: LuaChonDanhMuc[] | null;
  channels: LuaChonKenh[] | null;
  theTruThe: TheKemTrangThai[] | null;
  loans: KhoanVayRow[] | null;
  soTietKiem: SoTietKiemRow[] | null;
  d0: Date | null;
  noPhaiTra: LuaChonDongTienNo | null;
  phieu: PhieuConNo[] | null;
  /** Danh bạ nơi nợ cho hộp thoại "Trả tiền"; nạp cùng điều kiện với `phieu`. */
  noiNo: NhaCungCapGon[] | null;
  vanTay: string | null;
  mocM: string | null;
  /** Cùng ngày với `mocM` nhưng đi theo quyền ghi CHI PHÍ: F1 dùng để không mời chọn danh mục Nhập hàng đã khoá. */
  mocKhoaSoChiPhi: string | null;
  /** Đã bật theo dõi nợ và có hồ sơ Ví Shopee Ads: F1 không mời chọn thẻ cho Shopee Ads. Không có quyền ghi chi phí ⇒ false. */
  coHoSoViShopeeAds: boolean;
  chotThangTruoc: ChotThangTruoc | null;
};
