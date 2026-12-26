/**
 * Bảng ánh xạ 8 khối nguồn của `analytics_products` — tên trường đúng của từng khối. Chỉ có hằng và kiểu.
 *
 * Khối `total` dùng `gmv`/`orders` chứ KHÔNG phải `attributed_gmv`/`attributed_orders` (đo 20/20 record, fixture chứng minh).
 * Ba khối `affiliate_video`/`affiliate_live`/`shop_tab` dùng bộ tên riêng và không có khái niệm "đơn".
 *
 * KHÔNG cộng 8 khối thành "tổng": chúng CHỒNG nhau (affiliate_total = affiliate_video + affiliate_live; total gộp mọi
 * thứ), hai dòng gộp mang cờ `gopChong`. Mọi số đọc qua bảng này là TikTok tự nhận công, không vào `pnl.ts`.
 */
export type KhoiNguon =
  | "total"
  | "seller_video"
  | "seller_live"
  | "seller_product_card"
  | "affiliate_total"
  | "affiliate_video"
  | "affiliate_live"
  | "shop_tab";

type DinhNghiaKhoi = {
  nhan: string;
  /** Khoá khối trong record sản phẩm. */
  khoa: string;
  /** Tên trường TIỀN trong khối (khác nhau theo khối — đây là chỗ dễ sai nhất). */
  truongGmv: string;
  /** Tên trường ĐẾM ĐƠN, hoặc null khi khối không có khái niệm "đơn". */
  truongDon: string | null;
  truongHienThi: string;
  truongClick: string;
  /** Dòng gộp, CHỒNG với các dòng khác ⇒ không vẽ chung cột biểu đồ. */
  gopChong: boolean;
};

export const KHOI_NGUON: Record<KhoiNguon, DinhNghiaKhoi> = {
  total: {
    nhan: "Tổng (sàn)",
    khoa: "total_performance",
    truongGmv: "gmv",
    truongDon: "orders",
    truongHienThi: "product_impressions",
    truongClick: "product_clicks",
    gopChong: true,
  },
  seller_video: {
    nhan: "Video shop",
    khoa: "seller_video_performance",
    truongGmv: "attributed_gmv",
    truongDon: "attributed_orders",
    truongHienThi: "product_impressions",
    truongClick: "product_clicks",
    gopChong: false,
  },
  seller_live: {
    nhan: "Live shop",
    khoa: "seller_live_performance",
    truongGmv: "attributed_gmv",
    truongDon: "attributed_orders",
    truongHienThi: "product_impressions",
    truongClick: "product_clicks",
    gopChong: false,
  },
  seller_product_card: {
    nhan: "Thẻ sản phẩm",
    khoa: "seller_product_card_performance",
    truongGmv: "attributed_gmv",
    truongDon: "attributed_orders",
    truongHienThi: "product_impressions",
    truongClick: "product_clicks",
    gopChong: false,
  },
  affiliate_total: {
    nhan: "Affiliate (tổng)",
    khoa: "affiliate_total_performance",
    truongGmv: "attributed_gmv",
    truongDon: "attributed_orders",
    truongHienThi: "product_impressions",
    truongClick: "product_clicks",
    gopChong: true,
  },
  affiliate_video: {
    nhan: "Affiliate video",
    khoa: "affiliate_video_performance",
    // Tên RIÊNG, không phải attributed_gmv. Và khối này KHÔNG có đơn.
    truongGmv: "attributed_video_gmv",
    truongDon: null,
    truongHienThi: "product_impressions",
    truongClick: "product_clicks",
    gopChong: false,
  },
  affiliate_live: {
    nhan: "Affiliate live",
    khoa: "affiliate_live_performance",
    truongGmv: "live_attributed_gmv",
    truongDon: null,
    truongHienThi: "product_impressions",
    truongClick: "product_clicks",
    gopChong: false,
  },
  shop_tab: {
    nhan: "Tab shop",
    khoa: "shop_tab_performance",
    // Bộ tên hoàn toàn riêng. `shop_tab_sold_items` là số MÓN, KHÔNG phải đơn ⇒ truongDon = null.
    truongGmv: "shop_tab_gmv",
    truongDon: null,
    truongHienThi: "shop_tab_product_impressions",
    truongClick: "shop_tab_product_clicks",
    gopChong: false,
  },
};
