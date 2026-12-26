import { expect } from "./fixture-cho-trang-stream-xong";

import { postRawEnvelope, resetRawTiktokShopAnalytics, SHOP_TIKTOK_SHOP } from "./ingest-raw";

/**
 * Số TikTok báo của THÁNG 05/2026 cho các tab của `/marketing` (cùng tháng với dữ liệu đơn KOC), đẩy qua đường ingest
 * thật. Ngày nào trong tháng cũng có bản ghi: hụt một ngày là app để mọi tổng thành "—".
 *
 * Số tiền cố ý không trùng doanh thu, lãi, giá vốn, tiền mất vì hoàn của dữ liệu đơn.
 */

/** Số đúng của cả tháng, tính tay từ các bản ghi bên dưới. */
export const SO_NGUON = {
  tong: 5_440_000,
  shop: 3_960_000,
  koc: 1_480_000,
  donKoc: 12,
  tabCuaHang: 640_000,
  /** (4.000.000 × 25% + 1.000.000 × 75%) ÷ 5.000.000. */
  tiTrongGmvMax: "35%",
  o: {
    "shop-video": 1_500_000,
    "shop-live": 2_150_000,
    "shop-the": 310_000,
    "koc-video": 870_000,
    "koc-live": 420_000,
    "koc-khac": 190_000,
  },
  donShop: { "shop-video": 8, "shop-live": 9, "shop-the": 3 },
  videoShop: { luotXem: 1_500, soVideo: 2 },
  liveShop: { soBuoi: 1, khach: 5 },
  theSanPham: { luotHien: 4_100, luotBam: 220 },
  /** Đủ để hai bảng của KOC sang trang 2. */
  videoKoc: 22,
  liveKoc: 22,
} as const;

/** Ngày không có buổi live nào và khối live bằng 0: tab Live shop được phép nói "chưa live". */
export const NGAY_KHONG_LIVE = "2026-05-02";

const NGAY_TRONG_THANG = Array.from({ length: 31 }, (_, i) => `2026-05-${String(i + 1).padStart(2, "0")}`);
const tien = (n: number) => ({ amount: String(n), currency: "VND" });
const vo = (ngay: string, data: object) => ({ code: 0, message: "Success", data: { latest_available_date: ngay, ...data } });

/** Một khối nguồn của `analytics_products`; tên trường tiền khác nhau theo khối. */
const khoiNguon = (truongTien: string, gmv: number, don: number | null, hien = 100, bam = 10) => ({
  [truongTien]: tien(gmv),
  ...(don === null ? {} : { attributed_orders: don }),
  product_impressions: hien,
  product_clicks: bam,
  add_cart_count: 1,
});

const tongKhoi = (gmv: number, orders: number) => ({ gmv: tien(gmv), orders, product_impressions: 100, product_clicks: 10 });

function sanPhamCuaNgay(ngay: string) {
  const goc = { id: "E2E-NG-SP" };
  if (ngay === "2026-05-10") {
    return {
      ...goc,
      total_performance: tongKhoi(5_180_000, 31),
      seller_video_performance: khoiNguon("attributed_gmv", 1_240_000, 7),
      seller_live_performance: khoiNguon("attributed_gmv", 2_150_000, 9),
      seller_product_card_performance: khoiNguon("attributed_gmv", 310_000, 3, 4_100, 220),
      affiliate_total_performance: khoiNguon("attributed_gmv", 1_480_000, 12),
      affiliate_video_performance: khoiNguon("attributed_video_gmv", 870_000, null),
      affiliate_live_performance: khoiNguon("live_attributed_gmv", 420_000, null),
      shop_tab_performance: { shop_tab_gmv: tien(640_000), shop_tab_product_impressions: 100, shop_tab_product_clicks: 10 },
    };
  }
  if (ngay === "2026-05-20") {
    return { ...goc, total_performance: tongKhoi(260_000, 1), seller_video_performance: khoiNguon("attributed_gmv", 260_000, 1) };
  }
  return { ...goc, total_performance: tongKhoi(0, 0) };
}

/** `gross_revenue` chỉ có ở ngày có doanh số, đúng như sàn trả. */
const GOP_DOANH_SO: Record<string, [tong: number, coGmvMax: string, khong: string]> = {
  "2026-05-10": [4_000_000, "0.2500", "0.7500"],
  "2026-05-20": [1_000_000, "0.7500", "0.2500"],
};

function khoangShop(ngay: string) {
  const gop = GOP_DOANH_SO[ngay];
  return {
    start_date: ngay,
    end_date: ngay,
    traffic: { avg_visitors: 10, avg_page_views: 20 },
    sales: {
      orders_count: 1,
      gmv: { overall: tien(0), breakdowns: ["LIVE", "VIDEO", "PRODUCT_CARD"].map((type) => ({ type, gmv: tien(0) })) },
      ...(gop
        ? {
            gross_revenue: {
              overall: tien(gop[0]),
              breakdowns: [
                { type: "GMV_MAX", percentage: gop[1] },
                { type: "NON_GMV_MAX", percentage: gop[2] },
              ],
            },
          }
        : {}),
    },
  };
}

const video = (id: string, ten: string, taiKhoan: string, loai: string, ngay: string, luotXem: number, gmv: number) => ({
  id,
  title: ten,
  username: taiKhoan,
  creator: { author_type: loai, user_name: taiKhoan },
  video_post_time: `${ngay} 10:00:00`,
  views: luotXem,
  sku_orders: gmv > 0 ? 1 : 0,
  gmv: tien(gmv),
  click_through_rate: "0.1000",
  products: [],
});

function videoCuaNgay(ngay: string) {
  // Một video của shop có số mọi ngày ⇒ luồng video không hụt ngày nào.
  const ra = [video("E2E-NG-SHOP-1", "Video shop E2E một", "shop_hogikids", "OFFICIAL_ACCOUNTS", ngay, ngay === "2026-05-10" ? 1_000 : 0, 0)];
  if (ngay === "2026-05-10") {
    ra.push(video("E2E-NG-SHOP-2", "Video shop E2E hai", "shop_hogikids", "MARKETING_ACCOUNTS", ngay, 500, 1_240_000));
  }
  if (ngay === "2026-05-12") {
    for (let i = 1; i <= SO_NGUON.videoKoc; i++) {
      const so = String(i).padStart(2, "0");
      ra.push(video(`E2E-NG-KOC-${so}`, `Video KOC E2E ${so}`, `koc_video_e2e_${so}`, "AFFILIATE_ACCOUNTS", ngay, 100 + i, 1_000 * i));
    }
  }
  return ra;
}

function buoiLive(id: string, taiKhoan: string, ngay: string, gmv: number, khach: number) {
  const batDau = Math.floor(new Date(`${ngay}T10:00:00+07:00`).getTime() / 1000);
  return {
    id,
    title: `Buổi ${id}`,
    username: taiKhoan,
    start_time: String(batDau),
    end_time: String(batDau + 3_600),
    sales_performance: { sku_orders: 1, gmv: tien(gmv), customers: khach, click_to_order_rate: "1.00%", products_added: 1 },
  };
}

const LIVE = [
  buoiLive("E2E-NG-LIVE-SHOP", "shop_hogikids", "2026-05-11", 2_150_000, SO_NGUON.liveShop.khach),
  ...Array.from({ length: SO_NGUON.liveKoc }, (_, i) => {
    const so = String(i + 1).padStart(2, "0");
    return buoiLive(`E2E-NG-LIVE-${so}`, `koc_live_e2e_${so}`, "2026-05-12", 1_000 * (i + 1), 1);
  }),
];

async function day(stream: string, envelope: object, ngay?: string): Promise<void> {
  const res = await postRawEnvelope(stream, SHOP_TIKTOK_SHOP, envelope, ngay ? { ngay } : {});
  expect(res.ok, `${stream} ${ngay ?? ""}: ${res.text}`).toBe(true);
}

/** Thêm số TikTok báo cho MỘT ngày ngoài tháng 05/2026 (kỳ "Hôm nay" cần có số ở hôm qua để so). */
export async function seedSoTiktokMotNgay(ngay: string): Promise<void> {
  await day("tiktok/analytics_shop", vo(ngay, { performance: { intervals: [khoangShop(ngay)] } }));
  await day("tiktok/analytics_products", vo(ngay, { products: [{ ...sanPhamCuaNgay("2026-05-10"), id: "E2E-NG-SP-QUA" }] }), ngay);
  await day("tiktok/analytics_videos", vo(ngay, { videos: [video("E2E-NG-QUA-1", "Video hôm qua", "shop_hogikids", "OFFICIAL_ACCOUNTS", ngay, 900, 90_000)] }), ngay);
  await day("tiktok/analytics_lives", vo(ngay, { live_stream_sessions: [buoiLive("E2E-NG-LIVE-QUA", "shop_hogikids", ngay, 80_000, 2)] }));
}

/** Dọn rồi đẩy lại. Gọi TRƯỚC khi ghi dữ liệu đơn KOC: phép dọn xoá cả bảng dòng affiliate. */
export async function seedSoTiktok(): Promise<void> {
  await resetRawTiktokShopAnalytics();
  const cuoi = NGAY_TRONG_THANG.at(-1)!;
  await day("tiktok/analytics_shop", vo(cuoi, { performance: { intervals: NGAY_TRONG_THANG.map(khoangShop) } }));
  for (const ngay of NGAY_TRONG_THANG) {
    await day("tiktok/analytics_products", vo(cuoi, { products: [sanPhamCuaNgay(ngay)] }), ngay);
    await day("tiktok/analytics_videos", vo(cuoi, { videos: videoCuaNgay(ngay) }), ngay);
  }
  await day("tiktok/analytics_lives", vo(cuoi, { live_stream_sessions: LIVE }));
}
