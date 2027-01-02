/**
 * HỢP ĐỒNG DỮ LIỆU của trang Kênh mới (`/kenh` so các kênh A1–A5, `/kenh/:id` một kênh B1–B7) — MỘT nơi
 * định nghĩa mọi kiểu dữ liệu đi từ loader xuống giao diện. Loader (`docDuLieuSoKenh`/`docDuLieuMotKenh`) và
 * giao diện CHỈ import từ đây, không tự khai kiểu song song.
 *
 * Nguồn nghĩa từng trường: spec `docs/design-spec/kenh-redesign-261216/spec-kenh-moi.md` §3. Ký hiệu trong
 * chú thích: `b` = kết quả lõi Lãi/Lỗ lăng kính KÊNH (cùng số `calcPnl(range, { channelId })`), `t` = lõi cả
 * shop (`calcPnl(range)`), cả hai chạy trên MỘT lần đọc dữ liệu của kỳ. Tiền = VND số nguyên.
 *
 * Quyền: người thiếu `gia-von-loi-nhuan:xem` nhận kiểu `*Che` — kiểu RIÊNG (không phải trường tuỳ chọn trên
 * kiểu chủ shop), mang nhãn `DaChe` nên chỉ giá trị dựng qua `che-du-lieu-kenh.ts` mới vào được. Kiểu `*CheTruong`
 * (không nhãn) là DANH SÁCH TRƯỜNG ĐƯỢC PHÉP — hàm che pick đúng ngần ấy trường.
 *
 * Thuần kiểu: chỉ `import type`, dùng được cả server lẫn client.
 */
import type { OrderStatus } from "@/generated/prisma/client";
import type { DateRange } from "@/lib/date-range";
import type { ExpenseRow } from "@/lib/expenses/expense-queries";
import type { QuyenGiaVon } from "@/lib/queries/che-gia-von-types";
import type { OrderListRow } from "@/lib/queries/orders";
import type { DaChe } from "@/lib/reports/pnl-che";

// ─── Khối stream ─────────────────────────────────────────────────────────────────────────────────────────

/**
 * Kết quả một khối nặng đọc qua `<Suspense>` + `use()`. Promise bọc bằng `boLoiChoSuspense` với dự phòng
 * `{ ok: false, loi }` nên KHÔNG BAO GIỜ reject — một khối lỗi chỉ hiện hộp lỗi của khối đó, trang vẫn 200.
 */
export type KetQuaKhoi<T> = { ok: true; duLieu: T } | { ok: false; loi: string };

// ─── Kỳ, tham số URL, kênh ───────────────────────────────────────────────────────────────────────────────

/** Tham số kỳ được GIỮ khi đi link trong trang: đủ cặp `tu`+`den` (Tùy chọn) HOẶC `range` (preset), không cả hai. */
export type ThamSoKy = { tu?: string; den?: string; range?: string };

/** Thứ tự ban đầu bảng Xếp hạng (`?xep=`, spec §1). Bản che không có `loi-nhuan`. */
export type ThuTuXep = "loi-nhuan" | "doanh-thu" | "so-don";
export type ThuTuXepChe = Exclude<ThuTuXep, "loi-nhuan">;

/** Tab khối B7 — đúng giá trị `?tab=` đang dùng ở `/kenh/:id` hôm nay. */
export type TabKenh = "don-hang" | "quang-cao";

export type ThamSoSoKenh = { xep: ThuTuXep; ky: ThamSoKy };
export type ThamSoSoKenhChe = { xep: ThuTuXepChe; ky: ThamSoKy };

/** Tham số `/kenh/:id` (giữ tên + giá trị link cũ): `tab`, `q`, `trang`, `trang_thai` (slug, phẩy). */
export type ThamSoMotKenh = {
  tab: TabKenh;
  /** Từ khoá tìm mã đơn / tên khách (chuỗi thô như hôm nay, `""` khi vắng). */
  q: string;
  /** Trang đơn hàng (≥ 1, `docSoTrang`). */
  trang: number;
  /** Trạng thái lọc (`slugToStatus`); rỗng = tất cả. */
  trangThai: OrderStatus[];
  ky: ThamSoKy;
};

/** Kỳ đang xem + kỳ so sánh (đã giải ở server). Ngày dạng `yyyy-MM-dd` giờ VN (`serializeDateRange`). */
export type ThongTinKy = {
  /** Kỳ TÍNH = `clampRangeEndToNow(rangeGoc)`. */
  kyTinh: { tu: string; den: string };
  /** `kySoSanh(rangeGoc, now)`. */
  kySoSanh: { tu: string; den: string };
  /** `nhanKySoSanh(rangeGoc, now)` — "cùng kỳ tháng trước" · "hôm qua" · "7 ngày trước đó"… */
  nhanKySoSanh: string;
  /** Kỳ gốc 1 ngày ⇒ biểu đồ A2/B6 là 7 ngày kết thúc ở ngày đó (`rangeBieuDo`). */
  motNgay: boolean;
  /** Giá trị thuộc tính `data-khoang-server` (`khoangServerThuocTinh(kyTinh)`) — e2e dựa vào. */
  khoangServer: string;
  /** Tham số kỳ giữ khi đi link. */
  thamSo: ThamSoKy;
  /** Tên preset đang chọn ("Tháng này", "7 ngày"…) làm tiền tố dòng kỳ máy tính; vắng/`null` khi "Tùy chọn". */
  nhanKy?: string | null;
};

/** Thông tin cấu hình một kênh (bảng `Channel`). */
export type ThongTinKenh = {
  id: string;
  /** `Channel.name`. */
  ten: string;
  /** `Channel.color` — màu đường/chấm của kênh. */
  mau: string;
  /** `Channel.isActive`; `false` ⇒ nhãn "đã tắt". */
  dangBat: boolean;
  /** `Channel.sortOrder` — thứ tự hiển thị, phân xử hoà khi xếp hạng. */
  thuTu: number;
  /** % phí ước tính (`platformFeePct + paymentFeePct`) cho kênh KHÔNG có phí sàn thật; `null` khi phí thật (Shopee/TikTok). */
  phiUocTinhPct: number | null;
};

// ─── Một kênh, một kỳ ────────────────────────────────────────────────────────────────────────────────────

/** Trường của một kênh một kỳ mà bản che ĐƯỢC thấy (spec §2 "Có"). */
export type DongKenhCheTruong = {
  id: string;
  ten: string;
  mau: string;
  /** `!Channel.isActive` — kênh đã tắt mà vẫn phát sinh trong kỳ. */
  daTat: boolean;
  /** `Channel.sortOrder`. */
  thuTu: number;
  /** DOANH THU = `b.revenue − b.voucher` (KHÔNG kẹp; âm là dữ liệu dị). Mẫu số mọi "%" và "mỗi 100 đ". */
  doanhThu: number;
  /** Voucher shop chịu = `b.voucher` (đã trừ trước doanh thu). Giá bán trước voucher = doanhThu + voucher. */
  voucher: number;
  /** Voucher sàn hỗ trợ = `computeVoucherBreakdown(range, { channelId }).marketplaceFunded` — sàn trả thay, KHÔNG trừ doanh thu. */
  voucherSan: number;
  /** Phí sàn = `b.platformFee` (đơn hợp lệ, số thật Pancake). */
  phiSan: number;
  /** Quảng cáo = `b.ads` (ĐÃ trừ tín dụng TikTok tặng). */
  quangCao: number;
  /** Quảng cáo sàn báo = `b.ads + b.adsTinDungTang` (chưa trừ tín dụng). */
  quangCaoSanBao: number;
  /** Tín dụng TikTok tặng = `b.adsTinDungTang`. */
  tinDungTang: number;
  /** Số đơn hợp lệ = `b.orderCount`. */
  soDon: number;
  /** Số đơn hoàn + huỷ (gồm "chưa rõ") = `b.returnBomOrderCount`. Tổng đơn đặt = soDon + soDonHoanHuy. */
  soDonHoanHuy: number;
};

/** Một dòng tên chi phí + số tiền (chi tiết chi phí khác B3). */
export type DongTienTheoNhan = { nhan: string; soTien: number };

/** Một kênh trong MỘT kỳ — bản chủ shop. */
export type DongKenh = DongKenhCheTruong & {
  /** Giá vốn = `b.cogs`. */
  giaVon: number;
  /** Chi phí khác gắn kênh = `b.shipping + b.packaging + b.returnBom + b.other`. */
  chiPhiKhac: number;
  /** Phí sàn đơn hoàn/huỷ = `b.returnedOrderFee`. */
  phiDonHoan: number;
  /**
   * Lợi nhuận kênh = `b.netProfit` (nguồn chuẩn). Bằng đúng doanhThu − phiSan − giaVon − quangCao − chiPhiKhac
   * − phiDonHoan (lăng kính kênh không có thu nhập tài chính, mặt bằng, lãi vay).
   */
  loiNhuan: number;
  /** Chi phí khác theo danh mục (tên `ExpenseCategory`), Σ = chiPhiKhac. Rỗng khi không có. */
  chiPhiKhacChiTiet: DongTienTheoNhan[];
};

export type DongKenhChe = DongKenhCheTruong & DaChe;

/** Một khoản phí sàn B4 (nhãn thật của app, GỒM dòng dư "Đơn bù — phí ước tính"/"Pancake chưa trả chi tiết"). */
export type DongPhiSanChiTiet = {
  /** Khoá ổn định để ghép kỳ này với kỳ so sánh (`PlatformFeeComponent.key` hoặc `don-bu`/`chua-co-chi-tiet`). */
  khoa: string;
  nhan: string;
  nay: number;
  truoc: number;
  /** Ghi chú/gợi ý của dòng (note/hint `buildPlatformFeeChildren`); `null` khi không có. */
  chuThich: string | null;
  /** Dữ liệu lạ (dòng dư âm, đơn bù bị kẹp) — hiện cảnh báo. */
  canhBao: boolean;
};

/** Một nhóm đơn hoàn/huỷ: số đơn + giá trị hàng. */
export type NhomHoanHuy = { soDon: number; tien: number };

/** Tách hoàn/huỷ của kỳ tính (`hoanHuyTach(range, { channelId })`); Σ ba nhóm soDon = soDonHoanHuy. */
export type HoanHuyKenh = { hoan: NhomHoanHuy; huy: NhomHoanHuy; khongRo: NhomHoanHuy };

// ─── Chuỗi theo ngày (A2, B6) ────────────────────────────────────────────────────────────────────────────

/** Trường điểm ngày mà bản che được thấy. */
export type DiemNgayKenhCheTruong = {
  /** Ngày `yyyy-MM-dd` giờ VN. */
  ngay: string;
  /** Doanh thu ngày = revenue − voucher (không kẹp) — cùng nghĩa thẻ số. */
  doanhThu: number;
  /** Quảng cáo ngày ĐÃ trừ tín dụng. Đường quảng cáo B6 vẽ SÀN BÁO = quangCao + tinDungTang. */
  quangCao: number;
  /** Tín dụng TikTok tặng của ngày. */
  tinDungTang: number;
  soDon: number;
};

/** Một điểm ngày của một kênh — Σ các ngày = số cả kỳ của kênh (mọi trường). */
export type DiemNgayKenh = DiemNgayKenhCheTruong & { /** `netProfit` của ngày, lăng kính kênh. */ loiNhuan: number };
export type DiemNgayKenhChe = DiemNgayKenhCheTruong & DaChe;

/** Chuỗi ngày của một kênh (A2 vẽ mỗi kênh một đường). Mang tên/màu vì kỳ biểu đồ có thể khác kỳ tính. */
export type ChuoiNgayKenh = { kenhId: string; ten: string; mau: string; diem: DiemNgayKenh[] };
export type ChuoiNgayKenhChe = { kenhId: string; ten: string; mau: string; diem: DiemNgayKenhChe[] };

// ─── Cầu nối A5 phải (chỉ chủ shop) ──────────────────────────────────────────────────────────────────────

export type KhoaChiPhiChung = "co-dinh" | "lai-vay" | "khong-gan-kenh" | "dieu-chinh-tin-dung";

/** Một dòng con của "Chi phí chung chưa chia về kênh". */
export type DongChiPhiChung = {
  khoa: KhoaChiPhiChung;
  /** "Mặt bằng - cố định" · "Lãi vay" · "Chi phí không gắn kênh nào" · "Điều chỉnh tín dụng TikTok". */
  nhan: string;
  soTien: number;
  /** Chỉ `khong-gan-kenh`: theo danh mục (Expense `channelId` NULL, danh mục ∉ {purchase, fixed, interest}). */
  con: DongTienTheoNhan[];
};

/** Từ lợi nhuận các kênh đến lợi nhuận ròng của shop — khớp TỪNG ĐỒNG trên cùng một lần đọc (spec §3). */
export type CauNoiLoiNhuanRong = {
  /** Mỗi kênh có phát sinh (kể cả đã tắt) một dòng: `b_k.netProfit`. */
  kenh: { id: string; ten: string; mau: string; daTat: boolean; loiNhuan: number }[];
  /** Σ_k b_k.netProfit. */
  tongLoiNhuanCacKenh: number;
  /** C = Σ_k b_k.netProfit + t.financialIncome − t.netProfit (số dương = bị trừ). */
  chiPhiChung: number;
  /** Dòng con của C theo thứ tự hiển thị; "Điều chỉnh tín dụng TikTok" chỉ có khi ≠ 0. */
  dongChiPhiChung: DongChiPhiChung[];
  /** C − Σ dòng con. PHẢI = 0; ≠ 0 ⇒ dòng ĐỎ "Chênh lệch chưa giải thích" (không giấu). */
  chenhLechChuaGiaiThich: number;
  /** t.financialIncome. */
  thuNhapTaiChinh: number;
  /** t.netProfit — cùng số dòng cuối bảng Lãi/Lỗ. */
  loiNhuanRong: number;
  /** t0.netProfit (kỳ so sánh) — cho huy hiệu. */
  loiNhuanRongTruoc: number;
};

// ─── Sản phẩm trên kênh (B5) ─────────────────────────────────────────────────────────────────────────────

export type DongSanPhamKenhCheTruong = {
  productId: string;
  /** Tên sản phẩm. */
  ten: string;
  /** SKU đại diện (12px dưới tên); `null` khi không có. */
  sku: string | null;
  /** Σ số lượng bán trên kênh (đơn hợp lệ). */
  soLuong: number;
  /** Doanh thu sản phẩm trên kênh = phần `itemsTotal − discount` của đơn chia về dòng (Σ = doanh thu kênh). */
  doanhThu: number;
};

/** Sản phẩm này trên MỘT kênh khác (chip "Ở kênh khác"). */
export type SanPhamOKenhKhac = {
  kenhId: string;
  soLuong: number;
  /** Lãi trước quảng cáo / doanh thu × 100 trên kênh đó; `null` khi không bán, doanh thu ≤ 0 hoặc chưa có giá vốn. */
  tiLeLai: number | null;
};

export type DongSanPhamKenh = DongSanPhamKenhCheTruong & {
  /** Lãi trước quảng cáo = doanh thu − phí sàn chia về dòng − Σ quantity × costPrice. */
  lai: number;
  /** `costPrice` null/0 ở ít nhất một mẫu ⇒ lãi không tin được: không vào chip "Lãi nhiều nhất"/"Lỗ hoặc lãi mỏng". */
  chuaCoGiaVon: boolean;
  /** Mỗi kênh khác trong `BangSanPhamKenh.kenhKhac`, cùng thứ tự. */
  oKenhKhac: SanPhamOKenhKhac[];
};

export type DongSanPhamKenhChe = DongSanPhamKenhCheTruong & DaChe;

export type ChipSanPham = "lai" | "mong" | "chay";

export type BangSanPhamKenh = {
  /** Hợp các top `GIOI_HAN_SAN_PHAM_KENH` của từng chip (UI lọc/sắp/cắt bằng `sanPhamTheoChip`). */
  dong: DongSanPhamKenh[];
  /** Số sản phẩm của từng chip trên TOÀN BỘ danh sách (trước khi cắt). */
  demChip: Record<ChipSanPham, number>;
  /** Kênh khác cho cột "Ở kênh khác" (kênh đang bật trừ kênh đang xem, `sortOrder`). */
  kenhKhac: Pick<ThongTinKenh, "id" | "ten" | "mau">[];
  /** `/san-pham?kenh=…&tu=…&den=…` ("Xem tất cả ở Sản phẩm ›"); `null` khi người xem không vào được trang đó. */
  hrefXemTatCa: string | null;
};

export type BangSanPhamKenhChe = {
  /** Top `GIOI_HAN_SAN_PHAM_KENH` theo số lượng (chỉ chip "Bán chạy"). */
  dong: DongSanPhamKenhChe[];
  demChip: { chay: number };
  hrefXemTatCa: string | null;
};

// ─── Tab Đơn hàng / Chi phí quảng cáo (B7) ───────────────────────────────────────────────────────────────

/** Đếm đơn theo trạng thái (chip lọc), cùng kỳ + kênh + `q` của `getOrderListPage`, KHÔNG theo `trang_thai`. */
export type DemTrangThaiDon = { tatCa: number; theoTrangThai: Record<OrderStatus, number> };

/** Hàng tab Đơn hàng — bản chủ shop có thêm lãi của riêng đơn. */
export type DongDonKenh = OrderListRow & {
  /** `calcPnlCore([đơn], []).netProfit`: đơn hợp lệ = doanh thu − phí sàn − giá vốn; đơn hoàn/huỷ = − phí sàn vẫn giữ. */
  laiTruocQuangCao: number;
};

type TabDonHangChung = {
  /** Tổng đơn khớp bộ lọc (phân trang). */
  tong: number;
  /** Trang đang xem (sau `veTrangCuoiNeuVuot`). */
  trang: number;
  demTrangThai: DemTrangThaiDon;
};
export type TabDonHangKenh = TabDonHangChung & { dong: DongDonKenh[] };
export type TabDonHangKenhChe = TabDonHangChung & { dong: OrderListRow[] };

/** Tab Chi phí quảng cáo — toàn bộ dòng ads của kênh trong kỳ (y hôm nay) + dữ liệu form ghi/sửa. */
export type TabChiPhiQuangCao = {
  dong: ExpenseRow[];
  danhMuc: { id: string; name: string }[];
  kenhDangBat: { id: string; name: string; color: string }[];
  /** Mốc bật theo dõi nợ (`yyyy-MM-dd`) cho form chi phí; null = chưa bật, hoặc người xem không sửa được chi phí. */
  mocKhoaSo: string | null;
  /** Đã bật theo dõi nợ và có hồ sơ Ví Shopee Ads — xem `ExpenseFormModalProps.coHoSoViShopeeAds`. */
  coHoSoViShopeeAds: boolean;
};

// ─── Trang so các kênh (A) ───────────────────────────────────────────────────────────────────────────────

/** Quyền thao tác (không phải quyền giá vốn). */
export type QuyenThaoTacKenh = {
  /** `chi-phi:sua` — nút "+ Ghi chi phí quảng cáo", sửa/xoá dòng ads. */
  suaChiPhi: boolean;
  /** `cai-dat:xem` — link "Sửa kênh trong Cài đặt" / "Chưa có kênh nào đang bật". */
  xemCaiDat: boolean;
  /** `san-pham:xem` — link từ khối "Sản phẩm trên kênh này" sang trang Sản phẩm. */
  xemSanPham: boolean;
};

export type DuLieuSoKenh = {
  coQuyenGiaVon: true;
  ky: ThongTinKy;
  thamSo: ThamSoSoKenh;
  quyenThaoTac: QuyenThaoTacKenh;
  /** Có ít nhất một kênh `isActive`; `false` ⇒ "Chưa có kênh nào đang bật" + link Cài đặt. */
  coKenhDangBat: boolean;
  /** Kênh CÓ PHÁT SINH kỳ tính (đơn mọi trạng thái hoặc chi phí phân bổ kênh), kể cả đã tắt — `sortOrder`. */
  kenhNay: DongKenh[];
  /** Kênh có phát sinh kỳ so sánh (tập có thể khác `kenhNay`; thiếu ⇒ coi như 0 — `timDongTruoc`). */
  kenhTruoc: DongKenh[];
  /** Kênh đang bật mà KHÔNG phát sinh kỳ tính ⇒ dòng mờ "<tên> — chưa có đơn trong kỳ" cuối A3. */
  kenhChuaPhatSinh: ThongTinKenh[];
  /** Chuỗi ngày mọi kênh có phát sinh trong kỳ biểu đồ (A2). */
  chuoiNgay: Promise<KetQuaKhoi<ChuoiNgayKenh[]>>;
  /** Cầu nối A5 phải. */
  cauNoi: Promise<KetQuaKhoi<CauNoiLoiNhuanRong>>;
};

export type DuLieuSoKenhChe = {
  coQuyenGiaVon: false;
  ky: ThongTinKy;
  thamSo: ThamSoSoKenhChe;
  quyenThaoTac: QuyenThaoTacKenh;
  coKenhDangBat: boolean;
  kenhNay: DongKenhChe[];
  kenhTruoc: DongKenhChe[];
  kenhChuaPhatSinh: ThongTinKenh[];
  chuoiNgay: Promise<KetQuaKhoi<ChuoiNgayKenhChe[]>>;
} & DaChe;

export type DuLieuSoKenhTheoQuyen = DuLieuSoKenh | DuLieuSoKenhChe;

// ─── Trang một kênh (B) ──────────────────────────────────────────────────────────────────────────────────

type DuLieuMotKenhChung = {
  ky: ThongTinKy;
  thamSo: ThamSoMotKenh;
  quyenThaoTac: QuyenThaoTacKenh;
  /** Kênh đang xem (kể cả đã tắt). */
  kenh: ThongTinKenh;
  /** Bộ chuyển kênh B1: kênh đang bật + kênh đang xem, `sortOrder`. */
  boChuyenKenh: ThongTinKenh[];
  /** Hoàn/huỷ kỳ tính (B4 phải). */
  hoanHuy: HoanHuyKenh;
  /** Phí sàn từng khoản B4 trái — Σ `nay` = `nay.phiSan`, Σ `truoc` = `truoc.phiSan` từng đồng. Rỗng khi kênh không mất phí. */
  phiSanTungKhoan: Promise<KetQuaKhoi<DongPhiSanChiTiet[]>>;
  chiPhiQuangCao: TabChiPhiQuangCao;
};

export type DuLieuMotKenh = DuLieuMotKenhChung & {
  coQuyenGiaVon: true;
  /** Kênh kỳ tính (B2, B3); không phát sinh ⇒ dòng 0 (`dongKenhRong`). */
  nay: DongKenh;
  /** Kênh kỳ so sánh; không phát sinh ⇒ dòng 0. */
  truoc: DongKenh;
  /** B6 — kỳ biểu đồ. */
  chuoiNgay: Promise<KetQuaKhoi<DiemNgayKenh[]>>;
  sanPham: Promise<KetQuaKhoi<BangSanPhamKenh>>;
  donHang: TabDonHangKenh;
};

export type DuLieuMotKenhChe = DuLieuMotKenhChung & {
  coQuyenGiaVon: false;
  nay: DongKenhChe;
  truoc: DongKenhChe;
  chuoiNgay: Promise<KetQuaKhoi<DiemNgayKenhChe[]>>;
  sanPham: Promise<KetQuaKhoi<BangSanPhamKenhChe>>;
  donHang: TabDonHangKenhChe;
} & DaChe;

export type DuLieuMotKenhTheoQuyen = DuLieuMotKenh | DuLieuMotKenhChe;

// ─── Chữ ký loader (cài ở `doc-du-lieu-so-kenh.ts` / `doc-du-lieu-mot-kenh.ts`) ──────────────────────────

/** Đầu vào chung: page giải kỳ gốc (`resolveRangeFromParams` + cookie #254) rồi truyền xuống. */
export type DauVaoDocKenh = {
  /** Kỳ GỐC chưa kẹp (hàm tự kẹp + tự tính kỳ so sánh). */
  rangeGoc: DateRange;
  now: Date;
  quyen: QuyenGiaVon;
  quyenThaoTac: QuyenThaoTacKenh;
  /** Tên preset đang chọn (`nhanKyDangChon`) — chép vào `ThongTinKy.nhanKy`. */
  nhanKy?: string | null;
};

/**
 * `/kenh`. GHI DB (`ensureRecurringExpensesForMonths` cho tháng của cả hai kỳ) — cấm chạy nối DB thật khi dev.
 * Thiếu quyền giá vốn ⇒ dựng bản che, KHÔNG tính cầu nối.
 */
export type DocDuLieuSoKenh = (
  dauVao: DauVaoDocKenh & { thamSo: ThamSoSoKenh }
) => Promise<DuLieuSoKenhTheoQuyen>;

/**
 * `/kenh/:id`. Kênh không tồn tại ⇒ `redirect("/kenh?loi=khong_tim_thay")`; `trang` vượt ⇒ `veTrangCuoiNeuVuot`.
 * Thiếu quyền giá vốn ⇒ không gọi lãi đơn, không select giá vốn sản phẩm.
 */
export type DocDuLieuMotKenh = (
  dauVao: DauVaoDocKenh & { kenhId: string; thamSo: ThamSoMotKenh }
) => Promise<DuLieuMotKenhTheoQuyen>;
