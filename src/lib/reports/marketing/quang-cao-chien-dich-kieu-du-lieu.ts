/**
 * Kiểu dữ liệu của bảng hiệu quả quảng cáo theo chiến dịch — kiểu công khai trả cho lớp hiển thị
 * (`ChienDichQuangCao`, `QuangCaoTheoChienDich`) và kiểu HÀNG THÔ của ba truy vấn SQL
 * (`HangChi`, `HangChiSo`, `HangDonTiktok`). Chỉ khai kiểu, không có logic.
 *
 * Luật nghiệp vụ (tiền lấy từ sổ chi phí, không ROAS cấp chiến dịch, số sàn báo cách ly P&L) nằm ở
 * docblock của `quang-cao-chien-dich.ts`.
 */

export type ChienDichQuangCao = {
  campaignId: string;
  ten: string;
  /** true khi dòng này là cụm chi phí ads KHÔNG tra được chiến dịch (refId trống). */
  khongRoChienDich: boolean;
  /** Số dòng chi phí gộp vào — chỉ có nghĩa với dòng "không rõ chiến dịch". */
  soDongGop: number;
  /** "META" | "TIKTOK_ADS" — đúng giá trị `Expense.adsSource`. */
  nguon: string;
  /** Chi tiêu ĐÃ GỒM VAT, lấy thẳng từ sổ chi phí (khớp P&L). */
  chiTieu: number;
  /** null khi nguồn không cung cấp chỉ số (TikTok hiện chưa có). */
  hienThi: number | null;
  click: number | null;
  /** clicks/impressions × 100. null khi thiếu dữ liệu hoặc impressions = 0. */
  ctr: number | null;
  /** chiTieu/impressions × 1000 — tính trên tiền ĐÃ GỒM VAT. */
  cpm: number | null;
  /** chiTieu/clicks — tính trên tiền ĐÃ GỒM VAT. */
  cpc: number | null;
  /**
   * Số đơn sàn TỰ NHẬN CÔNG cho chiến dịch (TikTok GMV Max `orders`) — THAM KHẢO,
   * không phải đơn Pancake, không vào P&L. null = không có dữ liệu (Meta không có
   * metric này; TikTok: kỳ có ngày sổ ghi tiền GMV Max mà app chưa có số đơn hợp lệ
   * từ sàn — chưa backfill / land hụt / payload dị).
   */
  donSan: number | null;
  /**
   * Chi tiêu GMV Max (GỒM VAT) / donSan. Tử số CỐ Ý hẹp hơn `chiTieu` (tổng gộp cả
   * auction nếu có) — đơn chỉ đo được ở GMV Max nên tử/mẫu phải cùng phạm vi.
   */
  cpo: number | null;
  /** GMV sàn TỰ NHẬN CÔNG (`metrics.gross_revenue`, Σ theo ngày) — THAM KHẢO, không vào P&L. */
  gmvSan: number | null;
  /**
   * Phần chi GMV Max (GỒM VAT, từ sổ) của dòng này — mẫu số của `cpo`, và là gốc để bảng con
   * item-level tính dòng "Chưa phân bổ". null khi dòng không phải TikTok GMV Max.
   * Trả ra ngoài thay vì để người gọi tự query lại: chép cái regex refId ra nơi thứ hai là bảo đảm
   * hai nơi sẽ trôi khác nhau.
   */
  chiGmvMax: number | null;
  /** = gmvSan ÷ Σ `metrics.cost` (CHƯA VAT) — đúng cách TikTok tính `roi`. */
  roiSan: number | null;
};

export type QuangCaoTheoChienDich = {
  chienDich: ChienDichQuangCao[];
  tongChiTieu: number;
  /** Nguồn có mặt trong kỳ — để lớp hiển thị biết có cần chú thích "chưa có chỉ số" không. */
  nguonCoChiSo: string[];
  nguonThieuChiSo: string[];
};

export type HangChi = {
  campaign_id: string | null;
  ten: string;
  nguon: string;
  chi_tieu: bigint;
  so_dong: number;
};
export type HangChiSo = { campaign_id: string; hien_thi: bigint; click: bigint };
export type HangDonTiktok = {
  campaign_id: string;
  don: bigint;
  so_ngay_thieu: number;
  chi_gmv: bigint;
  gmv_san: bigint;
  chi_chua_vat_san: bigint;
  so_ngay_thieu_gmv: number;
};
