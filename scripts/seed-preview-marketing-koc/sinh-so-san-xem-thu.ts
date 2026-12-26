/**
 * Số sàn HƯ CẤU cho hai tab còn lại: phễu shop, sản phẩm, video, phiên live (TikTok Shop Analytics) và GMV Max
 * (chi tiêu trong Sổ chi phí + báo cáo chiến dịch + cấp sản phẩm). Có số tới HẾT HÔM QUA như sàn thật; đơn và doanh số
 * mỗi ngày suy từ chính bộ đơn hư cấu để hai cột "sàn báo" và Pancake không lệch quá xa.
 */
import type { Prisma } from "../../src/generated/prisma/client";
import { taoRng } from "../seed-preview-kenh/sinh-don-kenh-xem-thu";

import type { DonXemThu } from "./sinh-don-koc-xem-thu";
import { dongKho } from "./sinh-kho-tho-koc-xem-thu";
import { CHIEN_DICH, KOC, lucVn, NHA_QUANG_CAO, ngayLui, SAN_PHAM, TIEN_TO } from "./tham-so-koc-xem-thu";

export const SO_NGAY_SO_SAN = 60;
const SO_VIDEO = 24;
const tien = (n: number) => ({ amount: `${Math.round(n)}.00`, currency: "VND" });
const tiLe = (tu: number, mau: number) => (mau > 0 ? tu / mau : 0).toFixed(4);

type BanNgay = Map<string, { don: number; gmv: number }>;

function banTheoSanPham(ds: readonly DonXemThu[], lui: number): BanNgay {
  const ra: BanNgay = new Map();
  for (const o of ds) {
    if (o.lui !== lui || o.ketCuc === "huy") continue;
    for (const d of o.dong) {
      const g = ra.get(d.sp.ma) ?? { don: 0, gmv: 0 };
      ra.set(d.sp.ma, { don: g.don + 1, gmv: g.gmv + d.sp.giaBan * d.soLuong });
    }
  }
  return ra;
}

/** Một khối nguồn của sản phẩm: chiếm `phan` doanh số ngày, kèm hiển thị/click tương ứng. */
function khoiNguon(ban: { don: number; gmv: number }, phan: number, hienThi: number) {
  const don = Math.round(ban.don * phan);
  const click = Math.round(hienThi * 0.045);
  return {
    attributed_gmv: tien(ban.gmv * phan),
    attributed_orders: don,
    product_impressions: hienThi,
    product_clicks: click,
    add_cart_count: Math.round(click * 0.18),
  };
}

export function soAnalytics(ds: readonly DonXemThu[], now: Date, shopId: string, fetchedAt: Date) {
  const shop = [];
  const sanPham = [];
  const video = [];
  for (let lui = SO_NGAY_SO_SAN; lui >= 1; lui--) {
    const ngay = ngayLui(now, lui);
    const rng = taoRng(`so-san|${lui}`);
    const ban = banTheoSanPham(ds, lui);
    const don = ds.filter((o) => o.lui === lui && o.ketCuc !== "huy");
    const gmv = don.reduce((s, o) => s + o.itemsTotal, 0);
    const khach = 700 + Math.floor(rng() * 500);

    shop.push(
      dongKho(`shop-${lui}`, shopId, ngay, {
        start_date: ngay,
        end_date: ngayLui(now, lui - 1),
        sales: {
          gmv: {
            overall: tien(gmv),
            breakdowns: [
              { type: "LIVE", gmv: tien(gmv * 0.45) },
              { type: "VIDEO", gmv: tien(gmv * 0.45) },
              { type: "PRODUCT_CARD", gmv: tien(gmv * 0.1) },
            ],
          },
          ...(don.length > 0
            ? { gross_revenue: { overall: tien(gmv), breakdowns: [{ type: "GMV_MAX", percentage: (0.7 + rng() * 0.15).toFixed(4) }] } }
            : {}),
          orders_count: don.length,
        },
        traffic: { avg_visitors: khach, avg_page_views: Math.round(khach * 1.4), avg_conversation_rate: tiLe(don.length, khach) },
      }, fetchedAt),
    );

    for (const s of SAN_PHAM) {
      const b = ban.get(s.ma) ?? { don: 0, gmv: 0 };
      const hienThi = 200 + b.don * 90 + Math.floor(rng() * 400);
      const tong = khoiNguon(b, 1, hienThi);
      const affVideo = khoiNguon(b, 0.36, Math.round(hienThi * 0.36));
      const affLive = khoiNguon(b, 0.05, Math.round(hienThi * 0.05));
      // Như sàn thật: ba khối của shop + cả khối KOC cộng ĐÚNG bằng tổng, khối KOC nhận phần dư của phép làm tròn.
      const cuaShop = [khoiNguon(b, 0.09, Math.round(hienThi * 0.1)), khoiNguon(b, 0.4, Math.round(hienThi * 0.15)), khoiNguon(b, 0.03, Math.round(hienThi * 0.3))];
      const kocTong = {
        ...khoiNguon(b, 0.48, Math.round(hienThi * 0.45)),
        attributed_gmv: tien(b.gmv - cuaShop.reduce((t, k) => t + Number(k.attributed_gmv.amount), 0)),
        attributed_orders: Math.max(0, b.don - cuaShop.reduce((t, k) => t + k.attributed_orders, 0)),
      };
      sanPham.push(
        dongKho(`sp-${lui}-${s.ma}`, shopId, `${ngay}:${s.code}`, {
          id: s.code,
          _ngay: ngay,
          total_performance: { ...tong, gmv: tien(b.gmv), orders: b.don },
          seller_video_performance: cuaShop[0],
          seller_live_performance: cuaShop[1],
          seller_product_card_performance: cuaShop[2],
          affiliate_total_performance: kocTong,
          affiliate_video_performance: { ...affVideo, attributed_video_gmv: affVideo.attributed_gmv },
          affiliate_live_performance: { ...affLive, live_attributed_gmv: affLive.attributed_gmv },
          shop_tab_performance: {
            shop_tab_gmv: tien(b.gmv * 0.2),
            shop_tab_product_impressions: Math.round(hienThi * 0.1),
            shop_tab_product_clicks: Math.round(hienThi * 0.004),
          },
        }, fetchedAt),
      );
    }

    for (let v = 0; v < SO_VIDEO; v++) {
      if ((v + lui) % 3 !== 0) continue;
      const s = SAN_PHAM[v % SAN_PHAM.length];
      const cuaShop = v % 6 === 0;
      const taiKhoan = cuaShop ? "hogikids.xemthu" : KOC[v % 9].ten;
      const luotXem = Math.round((400 + rng() * 9000) * (v % 7 === 0 ? 4 : 1));
      const soDon = Math.floor(rng() * (v % 7 === 0 ? 6 : 3));
      const id = `75999000000000000${String(v + 1).padStart(2, "0")}`;
      video.push(
        dongKho(`video-${lui}-${v}`, shopId, `${ngay}:${id}`, {
          id,
          _ngay: ngay,
          title: `Video xem thử ${v + 1} — ${s.ten}`,
          username: taiKhoan,
          creator: { author_type: cuaShop ? "OFFICIAL_ACCOUNTS" : v % 11 === 0 ? "MARKETING_ACCOUNTS" : "AFFILIATE_ACCOUNTS", user_name: taiKhoan },
          video_post_time: `${ngayLui(now, SO_NGAY_SO_SAN - v)} 09:15:00`,
          views: luotXem,
          click_through_rate: (0.02 + rng() * 0.1).toFixed(4),
          sku_orders: soDon,
          gmv: tien(soDon * s.giaBan),
          products: [{ id: s.code, name: s.ten }],
        }, fetchedAt),
      );
    }
  }

  const live = Array.from({ length: 30 }, (_, i) => {
    const rng = taoRng(`live|${i}`);
    const batDau = Math.floor(lucVn(ngayLui(now, 1 + i * 2), 20, (i % 4) * 10).getTime() / 1000);
    const soDon = Math.floor(rng() * 14);
    const id = `76999000000000000${String(i + 1).padStart(2, "0")}`;
    return dongKho(`live-${i}`, shopId, id, {
      id,
      title: `Phiên live xem thử ${i + 1}`,
      // Cứ ba phiên thì một phiên của tài khoản shop (trùng tên tài khoản đăng video shop ở trên).
      username: i % 3 === 0 ? "hogikids.xemthu" : KOC[i % 3 === 1 ? 1 : 7].ten,
      start_time: String(batDau),
      end_time: String(batDau + 3600 + Math.floor(rng() * 5400)),
      sales_performance: {
        sku_orders: soDon,
        gmv: tien(soDon * 145_000),
        customers: Math.max(0, soDon - 1),
        click_to_order_rate: `${(rng() * 4).toFixed(2)}%`,
        products_added: 4 + Math.floor(rng() * 8),
      },
    }, fetchedAt);
  });

  return { shop, sanPham, video, live };
}

/** GMV Max: dòng Sổ chi phí (gồm VAT 10%) + báo cáo chiến dịch + cấp sản phẩm (hụt ~1% như sàn thật). */
export function soQuangCao(now: Date, fetchedAt: Date) {
  const chiPhi: Prisma.ExpenseCreateManyInput[] = [];
  const baoCao = [];
  const theoSanPham: ReturnType<typeof dongKho>[] = [];
  for (const cd of CHIEN_DICH) {
    for (let lui = SO_NGAY_SO_SAN; lui >= 1; lui--) {
      const ngay = ngayLui(now, lui);
      const rng = taoRng(`ads|${cd.id}|${lui}`);
      const chi = Math.round(cd.chiNgay * (lui > 30 ? 0.85 : 1) * (0.7 + 0.6 * rng()));
      const don = Math.max(1, Math.round(chi / (28_000 + rng() * 20_000)));
      const gmv = don * (150_000 + Math.floor(rng() * 40) * 1000);
      chiPhi.push({
        id: `${TIEN_TO}ads-${cd.id}-${lui}`,
        date: lucVn(ngay, 0),
        categoryId: "ads",
        adsSource: "TIKTOK_ADS",
        channelId: "tiktok",
        description: cd.ten,
        amount: Math.round(chi * 1.1),
        source: "ADS_API",
        refId: `TIKTOK_ADS:${ngay}:${cd.id}`,
      });
      const chiSo = (cost: number, orders: number, doanhSo: number) => ({
        cost: String(cost),
        orders: String(orders),
        gross_revenue: String(doanhSo),
        roi: (doanhSo / Math.max(1, cost)).toFixed(2),
        cost_per_order: String(orders > 0 ? Math.round(cost / orders) : 0),
        currency: "VND",
      });
      const dimensions = { campaign_id: cd.id, stat_time_day: `${ngay} 00:00:00` };
      baoCao.push(dongKho(`bc-${cd.id}-${lui}`, NHA_QUANG_CAO, `${cd.id}:${ngay}`, { dimensions, metrics: chiSo(chi, don, gmv) }, fetchedAt));

      const phan = cd.sanPham.map((_, i) => cd.sanPham.length - i);
      const mau = phan.reduce((s, x) => s + x, 0);
      cd.sanPham.forEach((ma, i) => {
        const item = SAN_PHAM.find((s) => s.ma === ma)!.code;
        const w = phan[i] / mau;
        theoSanPham.push(
          dongKho(`item-${cd.id}-${lui}-${ma}`, NHA_QUANG_CAO, `${cd.id}:${item}:${ngay}`, {
            dimensions: { ...dimensions, item_group_id: item },
            metrics: chiSo(Math.floor(chi * w * 0.99), Math.round(don * w), Math.round(gmv * w)),
          }, fetchedAt),
        );
      });
    }
  }
  return { chiPhi, baoCao, theoSanPham };
}
