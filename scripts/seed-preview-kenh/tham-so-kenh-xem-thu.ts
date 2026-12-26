/**
 * THAM SỐ HƯ CẤU cho bản xem thử trang Kênh — độ lớn + tỉ lệ bám bộ số bản mẫu đã duyệt
 * (`docs/design-spec/kenh-redesign-261216/du-lieu-ban-mau-kenh.js`). KHÔNG phải số thật của shop.
 *
 * Số đơn viết cho kỳ 16 ngày (1–16 của tháng, như bản mẫu); seed co giãn theo số ngày đã qua của tháng.
 * Tỉ lệ được chọn để bốn luật "Đáng chú ý" cùng hiện (mỗi luật ĐÚNG một câu — luật thứ năm sẽ đẩy câu
 * "giữ lại cao nhất" ra khỏi bốn câu):
 *  1. TikTok doanh thu tăng ≥ 5% mà lợi nhuận giảm ≥ 5% — quảng cáo tăng ~4 điểm (khoản tăng nhiều nhất, như
 *     bản mẫu), giảm giá dòng + voucher tăng nhẹ;
 *  2. TikTok hoàn/huỷ ≥ 10% (Shopee, Bán trực tiếp, kênh đã tắt đều dưới 10%);
 *  3. Shopee phí sàn tăng 1 điểm (phí dịch vụ + thuế tăng); TikTok, kênh đã tắt giữ nguyên tỉ lệ;
 *  4. Bán trực tiếp giữ lại nhiều nhất trên mỗi 100 đ.
 */

/** Sản phẩm hư cấu — mỗi sản phẩm hai cỡ, cùng giá vốn (COGS là giá vốn HIỆN HÀNH). Giá vốn 0 = chưa nhập. */
export const SAN_PHAM_XEM_THU = [
  { ma: "BCT-01", ten: "Bộ cotton dài tay bé trai", giaBan: 159_000, giaVon: 66_000 },
  { ma: "VCC-02", ten: "Váy công chúa tay bồng", giaBan: 199_000, giaVon: 84_000 },
  { ma: "AKG-03", ten: "Áo khoác gió 2 lớp", giaBan: 249_000, giaVon: 112_000 },
  { ma: "ATK-04", ten: "Áo thun in hình khủng long", giaBan: 75_000, giaVon: 36_000 },
  { ma: "SQC-05", ten: "Set 3 quần chục bé gái", giaBan: 62_000, giaVon: 34_000 },
  { ma: "BPL-06", ten: "Bộ pijama lụa", giaBan: 189_000, giaVon: 82_000 },
  { ma: "QJL-07", ten: "Quần jean lưng thun", giaBan: 169_000, giaVon: 70_000 },
  { ma: "BNB-08", ten: "Bộ nỉ bông thu đông", giaBan: 209_000, giaVon: 95_000 },
  { ma: "YBG-09", ten: "Yếm bò bé gái", giaBan: 179_000, giaVon: 74_000 },
  { ma: "MLT-10", ten: "Mũ len tai gấu", giaBan: 79_000, giaVon: 0 },
] as const;

export type MaSanPham = (typeof SAN_PHAM_XEM_THU)[number]["ma"];

export const CO_SAN_PHAM = ["100", "110"] as const;

/** Khoá phí sàn theo whitelist `KHOAN_PHI` của `platform-fee-breakdown.ts`. */
export type KhoaPhiSan = "platform_commission" | "affiliate_commission" | "payment_fee" | "service_fee" | "tax";

/** Tham số một kênh trong một kỳ (kỳ này = "nay", cùng kỳ tháng trước = "truoc"). */
export type ThamSoKenhKy = {
  /** Đơn hợp lệ / hoàn / huỷ cho kỳ 16 ngày. */
  soDon: number;
  soHoan: number;
  soHuy: number;
  /** Trọng số chọn sản phẩm (mã → trọng số). */
  tronSp: Partial<Record<MaSanPham, number>>;
  /** Xác suất đơn có 2 dòng hàng; xác suất số lượng 2 và 3 của một dòng. */
  haiDong: number;
  sl2: number;
  sl3: number;
  /** Giảm giá dòng SHOP chịu mỗi chiếc (đồng) — mặc định + riêng từng sản phẩm. */
  giamMoiSp: number;
  giamRieng?: Partial<Record<MaSanPham, number>>;
  /** Voucher sàn hỗ trợ mỗi chiếc: sản phẩm giá ≥ 150k / còn lại. */
  sanHoTro: { cao: number; thap: number };
  /** Voucher shop chịu (cấp đơn) ≈ tỉ lệ này của tiền hàng; `coVoucher` = xác suất đơn có voucher. */
  tiLeVoucher: number;
  coVoucher: number;
  /** Phí sàn từng khoản theo tỉ lệ doanh thu đơn (kênh phí thật). Rỗng ⇒ kênh không mất phí sàn. */
  phi: Partial<Record<KhoaPhiSan, number>>;
  /** Kênh không có phí thật: phí ước tính % (`platformFeePct + paymentFeePct`). */
  phiUocTinh?: number;
  /** Phí sàn vẫn giữ trên mỗi đơn hoàn / huỷ. */
  phiHoan: number;
  phiHuy: number;
  /** Quảng cáo SÀN BÁO theo tỉ lệ doanh thu (trước tín dụng TikTok tặng). */
  tiLeQuangCao: number;
  /** Chi phí khác gắn kênh theo tỉ lệ doanh thu, theo danh mục. */
  chiPhiKhac: Partial<Record<"shipping" | "packaging" | "return_bom", number>>;
  /** Số đơn bù (`backfilledFromMirror`) + số đơn đã giao xong mà Pancake chưa trả chi tiết phí. */
  donBu: number;
};

export type KenhXemThu = {
  id: "shopee" | "tiktok" | "direct" | "lazada";
  nay: ThamSoKenhKy;
  truoc: ThamSoKenhKy;
};

const SHOPEE_CHUNG = {
  tronSp: { "BCT-01": 20, "VCC-02": 12, "AKG-03": 9, "ATK-04": 15, "SQC-05": 16, "BPL-06": 7, "QJL-07": 7, "BNB-08": 5, "YBG-09": 2, "MLT-10": 2 },
  haiDong: 0.3,
  sl2: 0.22,
  sl3: 0.04,
  giamMoiSp: 0,
  giamRieng: { "BCT-01": 5_000, "VCC-02": 5_000 },
  coVoucher: 0.7,
  phiHoan: 25_000,
  phiHuy: 7_000,
  tiLeQuangCao: 0.07,
  chiPhiKhac: { packaging: 0.0125, shipping: 0.0075 },
} as const;

const TIKTOK_CHUNG = {
  tronSp: { "VCC-02": 20, "BCT-01": 14, "ATK-04": 22, "SQC-05": 14, "AKG-03": 6, "BPL-06": 6, "QJL-07": 5, "BNB-08": 2, "YBG-09": 1, "MLT-10": 3 },
  haiDong: 0.18,
  sl2: 0.2,
  sl3: 0.03,
  coVoucher: 0.85,
  phi: { platform_commission: 0.05, affiliate_commission: 0.04, payment_fee: 0.03, tax: 0.01 },
  chiPhiKhac: { packaging: 0.013, shipping: 0.005, return_bom: 0.002 },
} as const;

const TRUC_TIEP_CHUNG = {
  soHoan: 0,
  tronSp: { "BCT-01": 10, "VCC-02": 9, "AKG-03": 6, "ATK-04": 8, "BPL-06": 5, "QJL-07": 8, "BNB-08": 7, "YBG-09": 11, "MLT-10": 2 },
  haiDong: 0.45,
  sl2: 0.35,
  sl3: 0.08,
  giamMoiSp: 0,
  sanHoTro: { cao: 0, thap: 0 },
  tiLeVoucher: 0.05,
  coVoucher: 0.4,
  phi: {},
  phiHoan: 0,
  phiHuy: 0,
  tiLeQuangCao: 0,
  chiPhiKhac: { packaging: 0.01 },
  donBu: 0,
} as const;

/** Kênh ĐÃ TẮT (`isActive = false`) nhưng vẫn còn vài đơn trong kỳ — không phí thật, phí ước tính 5%. */
export const KENH_DA_TAT = {
  id: "lazada",
  name: "Lazada (đã ngừng bán)",
  color: "#7b61ff",
  sortOrder: 6,
  platformFeePct: 4,
  paymentFeePct: 1,
} as const;

const DA_TAT_CHUNG = {
  soHoan: 0,
  soHuy: 0,
  tronSp: { "BCT-01": 5, "VCC-02": 4, "ATK-04": 3, "QJL-07": 2 },
  haiDong: 0.2,
  sl2: 0.2,
  sl3: 0,
  giamMoiSp: 25_000,
  sanHoTro: { cao: 0, thap: 0 },
  tiLeVoucher: 0.03,
  coVoucher: 0.5,
  phi: {},
  phiUocTinh: 0.05,
  phiHoan: 0,
  phiHuy: 0,
  tiLeQuangCao: 0,
  chiPhiKhac: { packaging: 0.01 },
  donBu: 0,
} as const;

export const KENH_XEM_THU: readonly KenhXemThu[] = [
  {
    id: "shopee",
    nay: {
      ...SHOPEE_CHUNG,
      soDon: 412,
      soHoan: 14,
      soHuy: 19,
      sanHoTro: { cao: 6_000, thap: 3_000 },
      tiLeVoucher: 0.07,
      phi: { platform_commission: 0.08, payment_fee: 0.049, service_fee: 0.02, tax: 0.006 },
      donBu: 2,
    },
    truoc: {
      ...SHOPEE_CHUNG,
      soDon: 389,
      soHoan: 12,
      soHuy: 17,
      sanHoTro: { cao: 5_000, thap: 2_000 },
      tiLeVoucher: 0.068,
      phi: { platform_commission: 0.08, payment_fee: 0.049, service_fee: 0.012, tax: 0.004 },
      donBu: 1,
    },
  },
  {
    id: "tiktok",
    nay: {
      ...TIKTOK_CHUNG,
      soDon: 468,
      soHoan: 24,
      soHuy: 33,
      giamMoiSp: 10_000,
      giamRieng: { "SQC-05": 20_000, "ATK-04": 24_000 },
      sanHoTro: { cao: 10_000, thap: 5_000 },
      tiLeVoucher: 0.13,
      phiHoan: 20_000,
      phiHuy: 8_000,
      tiLeQuangCao: 0.197,
      donBu: 1,
    },
    truoc: {
      ...TIKTOK_CHUNG,
      soDon: 398,
      soHoan: 15,
      soHuy: 24,
      giamMoiSp: 8_000,
      giamRieng: { "SQC-05": 15_000, "ATK-04": 15_000 },
      sanHoTro: { cao: 8_000, thap: 4_000 },
      tiLeVoucher: 0.12,
      phiHoan: 20_000,
      phiHuy: 8_000,
      tiLeQuangCao: 0.14,
      donBu: 0,
    },
  },
  { id: "direct", nay: { ...TRUC_TIEP_CHUNG, soDon: 38, soHuy: 1 }, truoc: { ...TRUC_TIEP_CHUNG, soDon: 31, soHuy: 0 } },
  { id: "lazada", nay: { ...DA_TAT_CHUNG, soDon: 6 }, truoc: { ...DA_TAT_CHUNG, soDon: 9 } },
];

/** Trọng số theo ngày của bản mẫu (ngày 12 là ngày sale) — lặp lại sau 16 ngày. */
export const TRONG_SO_NGAY = [5.2, 5.6, 5.0, 5.4, 6.6, 7.4, 6.0, 5.3, 5.5, 5.1, 5.8, 10.5, 7.9, 6.2, 5.9, 6.6] as const;

/** Quảng cáo Facebook (Meta) gắn kênh `facebook` — kênh chỉ có chi phí, không có đơn. Đồng / ngày. */
export const QUANG_CAO_FACEBOOK_MOI_NGAY = { nay: 150_000, truoc: 110_000 } as const;

/** Tín dụng TikTok tặng (gồm VAT) của kỳ này — rải các ngày dưới đây, mỗi ngày ≤ chi tiêu TikTok ngày đó. */
export const TIN_DUNG_TIKTOK = { tong: 1_300_000, ngay: [3, 6, 9, 12] } as const;

/** Chi phí chung của cả shop (bản mẫu `SHOP`). Ngày ghi = min(ngày, số ngày đã qua của tháng). */
export const CHI_PHI_CHUNG = {
  matBang: { ngay: 1, tien: 12_000_000, moTa: "Tiền thuê mặt bằng + điện nước" },
  laiVay: { ngay: 5, nay: 1_085_000, truoc: 1_120_000, moTa: "Lãi vay ngân hàng kỳ tháng" },
  thuNhapTaiChinh: { ngay: 10, nay: 650_000, moTa: "Lãi sổ tiết kiệm tất toán (xem thử)" },
  /** Chi phí KHÔNG gắn kênh nào (gồm quảng cáo chung) — Σ kỳ này 3,4 tr, cùng kỳ 2,35 tr như bản mẫu. */
  khongGanKenh: {
    nay: [
      { ngay: 4, danhMuc: "ads", moTa: "Thuê KOL livestream chung các kênh", tien: 1_500_000 },
      { ngay: 2, danhMuc: "other", moTa: "Văn phòng phẩm", tien: 600_000 },
      { ngay: 7, danhMuc: "shipping", moTa: "Gửi mẫu cho KOL", tien: 300_000 },
      { ngay: 8, danhMuc: "packaging", moTa: "Băng keo, thùng carton dùng chung", tien: 1_000_000 },
    ],
    truoc: [
      { ngay: 4, danhMuc: "ads", moTa: "Thuê KOL livestream chung các kênh", tien: 1_000_000 },
      { ngay: 2, danhMuc: "other", moTa: "Văn phòng phẩm", tien: 600_000 },
      { ngay: 8, danhMuc: "packaging", moTa: "Băng keo, thùng carton dùng chung", tien: 750_000 },
    ],
  },
  /** Nhập hàng — dòng tiền, KHÔNG BAO GIỜ vào Lãi/Lỗ (để thấy trang Kênh không đếm nó). */
  nhapHang: { ngay: 3, tien: 25_000_000, moTa: "Nhập hàng NCC Minh Anh (xem thử)" },
} as const;
