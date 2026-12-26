import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { docNguonDonTiktok } from "@/lib/reports/marketing/nguon-don/doc-nguon-don";

import { landFixture, landJson } from "../helpers/land-fixture";

/** Sáu nguồn đơn TikTok: ba nguồn shop + cả khối KOC phải cộng đúng bằng tổng, và không bao giờ hiện số âm. */
const KY = (tu: string, den = tu) => ({ from: new Date(`${tu}T00:00:00+07:00`), to: new Date(`${den}T00:00:00+07:00`) });
const vnd = (n: number) => ({ amount: `${n}.00`, currency: "VND" });
const khoiDon = (tien: number, don: number) => ({ attributed_gmv: vnd(tien), attributed_orders: don, product_impressions: 100, product_clicks: 10 });

type Doi = Record<string, unknown>;
const sanPham = (id: string, doi: Doi = {}) => ({
  id,
  total_performance: { gmv: vnd(1000), orders: 10, product_impressions: 600, product_clicks: 60 },
  seller_video_performance: khoiDon(100, 1),
  seller_live_performance: khoiDon(400, 4),
  seller_product_card_performance: khoiDon(50, 1),
  affiliate_total_performance: khoiDon(450, 4),
  affiliate_video_performance: { attributed_video_gmv: vnd(300), product_impressions: 50, product_clicks: 5 },
  affiliate_live_performance: { live_attributed_gmv: vnd(90), product_impressions: 20, product_clicks: 2 },
  shop_tab_performance: { shop_tab_gmv: vnd(210), shop_tab_product_impressions: 80, shop_tab_product_clicks: 8 },
  ...doi,
});
const ghi = (ngay: string, ...products: Doi[]) => landJson("tiktok/analytics_products", { code: 0, data: { products } }, ngay);

beforeEach(async () => {
  await prisma.rawTiktokShopAnalyticsProduct.deleteMany();
});
afterAll(async () => {
  await prisma.rawTiktokShopAnalyticsProduct.deleteMany();
  await prisma.$disconnect();
});

describe("docNguonDonTiktok", () => {
  it("cộng nhiều sản phẩm, nhiều ngày; bốn nguồn cộng đúng bằng tổng", async () => {
    await ghi("2026-12-01", sanPham("1"), sanPham("2"));
    await ghi("2026-12-02", sanPham("1"));
    const d = await docNguonDonTiktok(KY("2026-12-01", "2026-12-02"));
    expect(d.tong).toEqual({ doanhSo: 3000, don: 30, hienThi: 1800, click: 180 });
    expect(d.nguon["shop-video"]).toEqual({ doanhSo: 300, don: 3, hienThi: 300, click: 30 });
    expect(d.nguon["shop-live"]).toMatchObject({ doanhSo: 1200, don: 12 });
    expect(d.nguon["shop-the"]).toMatchObject({ doanhSo: 150, don: 3 });
    expect(d.koc).toMatchObject({ doanhSo: 1350, don: 12 });
    // TikTok không báo số đơn cho từng nguồn của KOC: null, không phải 0.
    expect(d.nguon["koc-video"]).toMatchObject({ doanhSo: 900, don: null });
    expect(d.nguon["koc-live"]).toMatchObject({ doanhSo: 270, don: null });
    expect(d.nguon["koc-khac"]).toEqual({ doanhSo: 180, don: null, hienThi: null, click: null });
    expect(d).toMatchObject({ chuaRo: 0, chongNhau: false, tabCuaHang: 630, soNgayThieu: 0, soNgayChuaSanSang: 0 });
    expect(Object.values(d.nguon).reduce((s, x) => s + x.doanhSo!, 0) + d.chuaRo!).toBe(d.tong.doanhSo);
  });

  it("phần tổng không thuộc nguồn nào ra chuaRo", async () => {
    await ghi("2026-12-01", sanPham("1", { seller_live_performance: khoiDon(330, 3) }));
    expect(await docNguonDonTiktok(KY("2026-12-01"))).toMatchObject({ chuaRo: 70, chongNhau: false });
  });

  it("các khối chồng nhau: báo chongNhau, không trả số âm", async () => {
    await ghi("2026-12-01", sanPham("1", { seller_live_performance: khoiDon(900, 4) }));
    expect(await docNguonDonTiktok(KY("2026-12-01"))).toMatchObject({ chuaRo: null, chongNhau: true });
    await prisma.rawTiktokShopAnalyticsProduct.deleteMany();
    await ghi("2026-12-01", sanPham("1", { affiliate_video_performance: { attributed_video_gmv: vnd(449), product_impressions: 1, product_clicks: 0 } }));
    const d = await docNguonDonTiktok(KY("2026-12-01"));
    expect(d.chongNhau).toBe(true);
    expect(d.nguon["koc-khac"].doanhSo).toBeNull();
  });

  it("lệch một đồng do làm tròn không phải chồng nhau, cũng không phải chưa rõ nguồn", async () => {
    await ghi("2026-12-01", sanPham("1", { seller_live_performance: khoiDon(401, 4) }));
    expect(await docNguonDonTiktok(KY("2026-12-01"))).toMatchObject({ chuaRo: 0, chongNhau: false });
  });

  it("vắng khối là 0 thật; số sai khuôn là null", async () => {
    await ghi("2026-12-01", sanPham("1", { seller_live_performance: undefined, seller_product_card_performance: { ...khoiDon(50, 1), attributed_gmv: { amount: "x", currency: "VND" } } }));
    const d = await docNguonDonTiktok(KY("2026-12-01"));
    expect(d.nguon["shop-live"]).toMatchObject({ doanhSo: 0, don: 0 });
    expect(d.nguon["shop-the"].doanhSo).toBeNull();
    expect(d.chuaRo).toBeNull();
  });

  it("hụt một ngày ở giữa ⇒ mọi tổng null; ngày sau mốc TikTok chỉ đếm là chưa có số", async () => {
    await ghi("2026-12-01", sanPham("1"));
    await ghi("2026-12-03", sanPham("1"));
    const hut = await docNguonDonTiktok(KY("2026-12-01", "2026-12-03"));
    expect(hut).toMatchObject({ soNgayThieu: 1, chuaRo: null, tabCuaHang: null, chongNhau: false });
    expect(hut.tong.doanhSo).toBeNull();
    expect(await docNguonDonTiktok(KY("2026-12-03", "2026-12-05"))).toMatchObject({ soNgayThieu: 0, soNgayChuaSanSang: 2, chuaRo: 0 });
  });

  it("chưa từng có số liệu ⇒ null, không phải 0", async () => {
    const d = await docNguonDonTiktok(KY("2026-12-01"));
    expect(d.mocSanSang).toBeNull();
    expect(d.nguon["shop-live"].doanhSo).toBeNull();
  });

  it("fixture thật 19/08: đọc đúng tên trường của từng khối", async () => {
    await landFixture("tiktok/analytics_products", "shop-products.json", "2026-08-19");
    const d = await docNguonDonTiktok(KY("2026-08-19"));
    expect(d.tong).toEqual({ doanhSo: 330_000, don: 1, hienThi: 5_217, click: 375 });
    expect(d.nguon["shop-video"]).toEqual({ doanhSo: 330_000, don: 1, hienThi: 2_361, click: 186 });
    expect(d).toMatchObject({ chuaRo: 0, chongNhau: false });
  });
});
