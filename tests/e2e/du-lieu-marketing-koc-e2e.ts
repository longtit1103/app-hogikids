import type { PrismaClient } from "../../src/generated/prisma/client";
import { SEED_SHOP_ID, SHOP_TIKTOK_SHOP } from "../helpers/shop-ids-fixture";

/**
 * Dữ liệu e2e của đơn TikTok, đặt trong THÁNG 05/2026 (so với 04/2026) — sau mốc dữ liệu KOC ghép đủ (01/04/2026), không
 * spec nào khác ghi vào hai tháng này. Tháng 06/2026 chỉ nạp khi cần nhiều KOC để sang trang. Mọi bản ghi mang dấu riêng
 * để dọn trước + sau.
 *
 * Giá vốn 58.271 / 41.389 và các phí hoàn là số lẻ cố ý: lãi, giá vốn, tiền mất vì hoàn không trùng doanh thu, hoa hồng
 * hay quảng cáo, nên phép "payload của người bị che không chứa số đó" không xanh/đỏ vì trùng số được phép hiện.
 */
export const TU = "2026-05-01";
export const DEN = "2026-05-31";
export const KY = `tu=${TU}&den=${DEN}`;
export const NHAN_KY = "01/05 – 31/05/2026";

/** Kỳ riêng có nhiều KOC hơn một trang; không đụng số của kỳ 05/2026. */
export const KY_NHIEU_KOC = "tu=2026-06-01&den=2026-06-30";
export const SO_KOC_NHIEU = 22;

export const KOC_CHINH = "a&b 100% 🎀";
export const KOC_LO = "koc_lo_e2e";
export const KOC_HOAN = "koc_hoan_e2e";
export const KOC_IT = "koc_it_e2e";

const DAU = "E2E-KOC";
const TIEN_TO_DON = "58900000000";
export const maDon = (so: number) => `${TIEN_TO_DON}${String(so).padStart(7, "0")}`;

const GIA_VON = { A: 58_271, B: 41_389, C: 0 } as const;
export const TEN_SP = { A: `${DAU} Váy A`, B: `${DAU} Áo B`, C: `${DAU} Quần C` } as const;

type Don = {
  so: number;
  ngay: string;
  sp: keyof typeof GIA_VON;
  sl?: number;
  tien: number;
  phi?: number;
  phiHoan?: number;
  kq?: "hoan" | "huy";
  hoaHong?: number;
  /** `undefined` = đơn không qua KOC (không có dòng affiliate). */
  koc?: string;
  loai?: "VIDEO" | "LIVE" | "SHOP";
};

const k = (koc: string, loai: Don["loai"]) => ({ koc, loai });

const DON: Don[] = [
  // KOC chính: 9 đơn (5 hợp lệ, 3 hoàn, 1 hủy) — đang lãi, hoàn nhiều.
  { so: 1, ngay: "05-04", sp: "A", sl: 2, tien: 312_000, phi: 43_117, hoaHong: 12_340, ...k(KOC_CHINH, "VIDEO") },
  { so: 2, ngay: "05-05", sp: "A", tien: 178_000, phi: 24_611, hoaHong: 7_120, ...k(KOC_CHINH, "VIDEO") },
  { so: 3, ngay: "05-06", sp: "A", tien: 181_000, phi: 25_013, ...k(KOC_CHINH, "VIDEO") },
  { so: 4, ngay: "05-07", sp: "B", tien: 139_000, phi: 19_211, ...k(KOC_CHINH, "VIDEO") },
  { so: 5, ngay: "05-08", sp: "A", tien: 176_000, phi: 24_019, ...k(KOC_CHINH, "VIDEO") },
  { so: 6, ngay: "05-11", sp: "A", tien: 171_000, phiHoan: 21_517, kq: "hoan", ...k(KOC_CHINH, "VIDEO") },
  { so: 7, ngay: "05-12", sp: "B", tien: 137_000, phiHoan: 13_729, kq: "hoan", ...k(KOC_CHINH, "VIDEO") },
  { so: 8, ngay: "05-13", sp: "A", tien: 169_000, kq: "hoan", ...k(KOC_CHINH, "VIDEO") },
  { so: 9, ngay: "05-14", sp: "A", tien: 150_000, kq: "huy", ...k(KOC_CHINH, "VIDEO") },
  // KOC đang lỗ: 6 đơn, chỉ 2 hoàn — người bị che KHÔNG được thấy người này ở "cần xem lại".
  ...[61_000, 62_000, 63_000, 64_000].map((tien, i): Don => ({ so: 11 + i, ngay: `05-0${4 + i}`, sp: "A", tien, phi: 9_113, ...k(KOC_LO, "LIVE") })),
  { so: 15, ngay: "05-15", sp: "A", tien: 66_000, phiHoan: 4_517, kq: "hoan", ...k(KOC_LO, "LIVE") },
  { so: 16, ngay: "05-16", sp: "A", tien: 67_000, phiHoan: 4_613, kq: "hoan", ...k(KOC_LO, "LIVE") },
  // KOC hoàn nhiều hơn KOC chính nhưng mất ít tiền hơn — thứ tự "cần xem lại" khác nhau giữa hai quyền.
  ...[21, 22].map((so, i): Don => ({ so, ngay: `05-1${7 + i}`, sp: "B", tien: 120_000, phi: 15_211, ...k(KOC_HOAN, "SHOP") })),
  ...[3_011, 3_023, 3_037, 3_041].map((phiHoan, i): Don => ({ so: 23 + i, ngay: `05-2${i}`, sp: "B", tien: 118_000, phiHoan, kq: "hoan", ...k(KOC_HOAN, "SHOP") })),
  // KOC ít đơn, một đơn thiếu giá vốn.
  { so: 31, ngay: "05-09", sp: "C", tien: 90_000, phi: 11_311, ...k(KOC_IT, "VIDEO") },
  { so: 32, ngay: "05-10", sp: "B", tien: 95_000, phi: 12_417, ...k(KOC_IT, "VIDEO") },
  // Không qua KOC.
  { so: 41, ngay: "05-05", sp: "A", tien: 210_000, phi: 27_013 },
  { so: 42, ngay: "05-06", sp: "B", tien: 130_000, phi: 17_019 },
  { so: 43, ngay: "05-21", sp: "A", tien: 199_000, phi: 26_023 },
  { so: 44, ngay: "05-22", sp: "B", tien: 125_000, phiHoan: 9_719, kq: "hoan" },
  // Có hoa hồng Pancake mà không có dòng affiliate ⇒ "KOC khác", không tên.
  { so: 45, ngay: "05-23", sp: "B", tien: 115_000, phi: 16_021, hoaHong: 5_017 },
  // Kỳ so sánh 04/2026.
  { so: 51, ngay: "04-06", sp: "A", tien: 160_000, phi: 20_000, ...k(KOC_CHINH, "VIDEO") },
  { so: 52, ngay: "04-07", sp: "A", tien: 160_000, phi: 20_000, ...k(KOC_CHINH, "VIDEO") },
  { so: 53, ngay: "04-08", sp: "A", tien: 66_000, phi: 9_000, ...k(KOC_LO, "LIVE") },
  { so: 54, ngay: "04-09", sp: "B", tien: 130_000, phi: 17_000 },
  { so: 55, ngay: "04-10", sp: "B", tien: 130_000, phi: 17_000 },
];

/** Quyết toán TikTok của hai đơn hoàn (khoản trừ là số âm). Đơn hoàn thứ ba cố ý chưa quyết toán. */
const QUYET_TOAN = [
  // Hoàn hết mà vẫn bị trừ hoa hồng.
  { so: 6, doanhThu: 0, phi: -6_113, hoaHong: -6_113, ship: 0 },
  // Đơn hoàn mà TikTok vẫn trả: 137.000 − 18.211 − 3.119 = 115.670.
  { so: 7, doanhThu: 137_000, phi: -18_211, hoaHong: -6_577, ship: -3_119 },
];

const luc = (ngay: string) => new Date(`2026-${ngay}T10:00:00+07:00`);

/**
 * Số đúng của kỳ 05/2026, tính tay từ bảng trên: lãi = tiền hàng − phí sàn − giá vốn − phí giữ lại ở đơn hoàn/hủy.
 * Spec còn đối chiếu tổng với `calcPnl`.
 */
export const SO_DUNG = {
  don: 28,
  hoan: 10,
  doanhThu: 2_315_000,
  lai: 1_046_829,
  quangCao: 210_000,
  koc: { [KOC_CHINH]: 482_039, [KOC_IT]: 119_883, [KOC_HOAN]: 114_688, "": 57_590, [KOC_LO]: -28_666 },
  nhom: {
    "koc-video": { don: 11, doanhThu: 1_171_000, lai: 601_922 },
    "koc-live": { don: 6, doanhThu: 250_000, lai: -28_666 },
    "koc-gian-hang": { don: 6, doanhThu: 240_000, lai: 114_688 },
    "koc-khac": { don: 1, doanhThu: 115_000, lai: 57_590 },
    "khong-koc": { don: 4, doanhThu: 539_000, lai: 301_295 },
  },
} as const;

export async function donDuLieuMarketingKoc(db: PrismaClient): Promise<void> {
  await db.order.deleteMany({ where: { pancakeId: { startsWith: TIEN_TO_DON } } });
  await db.variant.deleteMany({ where: { pancakeId: { startsWith: `${DAU}-BT-` } } });
  await db.product.deleteMany({ where: { pancakeId: { startsWith: `${DAU}-SP-` } } });
  await db.expense.deleteMany({ where: { description: { startsWith: DAU } } });
  await db.rawTiktokShopAffiliateOrder.deleteMany({ where: { externalId: { startsWith: TIEN_TO_DON } } });
  await db.rawTiktokShopTransaction.deleteMany({ where: { externalId: { startsWith: DAU } } });
  await db.syncLog.deleteMany({ where: { kind: "TIKTOK_SHOP_ANALYTICS", stats: { path: ["e2e"], equals: DAU } } });
}

/** Ghi bộ dữ liệu (idempotent: dọn trước). */
export async function seedMarketingKoc(db: PrismaClient): Promise<void> {
  await donDuLieuMarketingKoc(db);
  const bayGio = new Date();
  // Bộ đọc KOC lọc dòng affiliate theo shop TikTok Shop trong `Setting`; thiếu là trang lỗi.
  for (const [key, value] of SEED_SHOP_ID) await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } });

  const bienThe = {} as Record<keyof typeof GIA_VON, string>;
  for (const ma of ["A", "B", "C"] as const) {
    const sp = await db.product.create({ data: { pancakeId: `${DAU}-SP-${ma}`, name: TEN_SP[ma], syncedAt: bayGio } });
    const bt = await db.variant.create({
      data: { pancakeId: `${DAU}-BT-${ma}`, productId: sp.id, sku: `${DAU}-${ma}`, label: ma, stock: 5, costPrice: GIA_VON[ma], syncedAt: bayGio },
    });
    bienThe[ma] = bt.id;
  }

  for (const d of DON) {
    const ma = maDon(d.so);
    await db.order.create({
      data: {
        pancakeId: ma,
        code: ma,
        channelId: "tiktok",
        status: d.kq === "hoan" ? "RETURNED" : d.kq === "huy" ? "CANCELLED" : "COMPLETED",
        orderedAt: luc(d.ngay),
        itemsTotal: d.tien,
        platformFeeEst: d.phi ?? 0,
        returnedFee: d.phiHoan ?? 0,
        syncedAt: bayGio,
        raw: {
          ...(d.kq ? { status: d.kq === "hoan" ? 5 : 6 } : {}),
          advanced_platform_fee: { affiliate_commission: d.hoaHong ?? 0 },
        },
        items: { create: { variantId: bienThe[d.sp], sku: `${DAU}-${d.sp}`, productName: TEN_SP[d.sp], quantity: d.sl ?? 1, unitPrice: d.tien } },
      },
    });
    if (d.koc === undefined) continue;
    await db.rawTiktokShopAffiliateOrder.create({
      data: {
        shopId: SHOP_TIKTOK_SHOP,
        externalId: `${ma}:s1`,
        payloadHash: `${DAU}-${d.so}`,
        fetchedAt: bayGio,
        payload: {
          _don_id: ma,
          sku_id: "s1",
          creator_username: d.koc,
          content_type: d.loai,
          price: { amount: String(d.tien), currency: "VND" },
          quantity: 1,
        },
      },
    });
  }

  for (const q of QUYET_TOAN) {
    await db.rawTiktokShopTransaction.create({
      data: {
        shopId: SHOP_TIKTOK_SHOP,
        externalId: `${DAU}-GD-${q.so}`,
        payloadHash: `${DAU}-GD-${q.so}`,
        fetchedAt: bayGio,
        payload: {
          type: "ORDER",
          order_id: maDon(q.so),
          revenue_amount: String(q.doanhThu),
          fee_tax_amount: String(q.phi),
          shipping_cost_amount: String(q.ship),
          adjustment_amount: "0",
          affiliate_commission_amount: String(q.hoaHong),
        },
      },
    });
  }

  await db.expense.createMany({
    data: [
      { date: luc("05-10"), categoryId: "ads", amount: SO_DUNG.quangCao, channelId: "tiktok", adsSource: "TIKTOK_ADS", description: `${DAU} quảng cáo` },
      { date: luc("04-10"), categoryId: "ads", amount: 80_000, channelId: "tiktok", adsSource: "TIKTOK_ADS", description: `${DAU} quảng cáo` },
    ],
  });
  // Lượt đồng bộ vừa xong ⇒ dữ liệu KOC phủ tới hết hôm qua, trọn kỳ 05/2026.
  await db.syncLog.create({
    data: { kind: "TIKTOK_SHOP_ANALYTICS", status: "OK", startedAt: bayGio, finishedAt: bayGio, stats: { stream: "tiktok/affiliate_orders", e2e: DAU } },
  });
}

/** Thêm mỗi KOC một đơn trong tháng 06/2026. Gọi SAU `seedMarketingKoc`; `donDuLieuMarketingKoc` dọn luôn phần này. */
export async function seedNhieuKoc(db: PrismaClient): Promise<void> {
  const bayGio = new Date();
  const bienThe = await db.variant.findUniqueOrThrow({ where: { pancakeId: `${DAU}-BT-B` } });
  for (let i = 1; i <= SO_KOC_NHIEU; i++) {
    const so = String(i).padStart(2, "0");
    const ma = maDon(100 + i);
    const tien = 100_000 + i * 1_000;
    await db.order.create({
      data: {
        pancakeId: ma,
        code: ma,
        channelId: "tiktok",
        status: "COMPLETED",
        orderedAt: luc("06-10"),
        itemsTotal: tien,
        platformFeeEst: 10_000,
        syncedAt: bayGio,
        raw: { advanced_platform_fee: { affiliate_commission: 0 } },
        items: { create: { variantId: bienThe.id, sku: `${DAU}-B`, productName: TEN_SP.B, quantity: 1, unitPrice: tien } },
      },
    });
    await db.rawTiktokShopAffiliateOrder.create({
      data: {
        shopId: SHOP_TIKTOK_SHOP,
        externalId: `${ma}:s1`,
        payloadHash: `${DAU}-nhieu-${so}`,
        fetchedAt: bayGio,
        payload: { _don_id: ma, sku_id: "s1", creator_username: `koc_nhieu_e2e_${so}`, content_type: "VIDEO", price: { amount: String(tien), currency: "VND" }, quantity: 1 },
      },
    });
  }
}

/** Ngày theo giờ VN, lùi `lui` ngày so với bây giờ, dạng "YYYY-MM-DD". */
export const ngayVnLui = (lui: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(Date.now() - lui * 24 * 3600 * 1000));

/**
 * Trạng thái thường ngày của kỳ "Hôm nay": hôm qua có đơn qua KOC và quảng cáo trong Sổ; hôm nay mới có đơn Pancake,
 * số TikTok, số KOC và quảng cáo chưa về. Hai đơn cùng tiền, cùng phí. `donDuLieuMarketingKoc` dọn luôn phần này.
 */
export async function seedHomQuaHomNay(db: PrismaClient): Promise<void> {
  const bayGio = new Date();
  const bienThe = await db.variant.findUniqueOrThrow({ where: { pancakeId: `${DAU}-BT-B` } });
  for (const [so, lui] of [[201, 1], [202, 0]] as const) {
    const ma = maDon(so);
    await db.order.create({
      data: {
        pancakeId: ma,
        code: ma,
        channelId: "tiktok",
        status: "COMPLETED",
        // Đơn hôm nay đặt lúc bây giờ để luôn nằm trong kỳ, kể cả chạy lúc rạng sáng.
        orderedAt: lui === 0 ? bayGio : new Date(`${ngayVnLui(lui)}T10:00:00+07:00`),
        itemsTotal: 140_000,
        platformFeeEst: 20_000,
        syncedAt: bayGio,
        raw: { advanced_platform_fee: { affiliate_commission: 0 } },
        items: { create: { variantId: bienThe.id, sku: `${DAU}-B`, productName: TEN_SP.B, quantity: 1, unitPrice: 140_000 } },
      },
    });
    if (lui === 0) continue;
    await db.rawTiktokShopAffiliateOrder.create({
      data: {
        shopId: SHOP_TIKTOK_SHOP,
        externalId: `${ma}:s1`,
        payloadHash: `${DAU}-hom-qua`,
        fetchedAt: bayGio,
        payload: { _don_id: ma, sku_id: "s1", creator_username: KOC_CHINH, content_type: "VIDEO", price: { amount: "140000", currency: "VND" }, quantity: 1 },
      },
    });
  }
  await db.expense.create({
    data: { date: new Date(`${ngayVnLui(1)}T10:00:00+07:00`), categoryId: "ads", amount: 70_000, channelId: "tiktok", adsSource: "TIKTOK_ADS", description: `${DAU} quảng cáo hôm qua` },
  });
}
