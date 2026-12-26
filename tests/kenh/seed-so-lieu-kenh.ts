/**
 * Bộ dữ liệu tích hợp cho trang Kênh (DB test `hogikids_test`). Một kỳ chính (tháng 6/2026) + kỳ so sánh (tháng
 * 5/2026), neo giờ VN. Phủ đủ ca biên tiền của spec §3/§4/§8:
 *  - kênh đã tắt CÓ đơn (website, phí ước tính %), Facebook CHỈ có chi phí, Bán trực tiếp có đơn KHÔNG dòng hàng và
 *    đơn trọng số dòng = 0;
 *  - đơn 3 dòng số lẻ với `itemsTotal` ≠ Σ dòng, đơn hoàn có `returnedFee`, đơn huỷ có `returnedFee`, đơn bù
 *    (`backfilledFromMirror`), đơn trống chi tiết phí, voucher sàn (raw `discount_each_product` > phần shop chịu);
 *  - dòng hàng không khớp biến thể (`variantId` null) và biến thể giá vốn 0;
 *  - ads gắn kênh / KHÔNG gắn kênh (cả TikTok), lãi vay (gắn và không gắn kênh), cố định (gắn và không gắn kênh),
 *    nhập hàng (không vào), danh mục tự tạo, thu nhập tài chính, tín dụng TikTok tặng gồm một ngày KHÔNG có chi
 *    tiêu TikTok và một ngày vượt chi tiêu TikTok của riêng kênh (⇒ dòng "Điều chỉnh tín dụng").
 * Số tiền lẻ, khác nhau ⇒ dò rò rỉ số nhạy cảm không vấp trùng hợp.
 */
import type { OrderStatus, Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export const RANGE = { from: new Date(2026, 5, 1), to: new Date(2026, 5, 30) };
export const KY_TRUOC = { from: new Date(2026, 4, 1), to: new Date(2026, 4, 31) };
/** "Bây giờ" của loader: kỳ gốc = trọn tháng 6 đã qua ⇒ kỳ so sánh = trọn tháng 5. */
export const NOW = new Date("2026-07-15T10:00:00+07:00");

export const DANH_MUC_TU_TAO = "kenh-test-qua-tang";

const luc = (thang: number, ngay: number, gio = 10, phut = 0) =>
  new Date(`2026-${String(thang).padStart(2, "0")}-${String(ngay).padStart(2, "0")}T${String(gio).padStart(2, "0")}:${String(phut).padStart(2, "0")}:00+07:00`);
const ngayVn = (thang: number, ngay: number) => luc(thang, ngay, 0);

type Dong = { variantId: string | null; sku: string; productName?: string; quantity: number; unitPrice: number; lineDiscount?: number; giamMoiDonVi?: number };

async function don(p: {
  id: string;
  kenh: string;
  status: OrderStatus;
  luc: Date;
  itemsTotal: number;
  discount?: number;
  phi?: number;
  returnedFee?: number;
  bu?: boolean;
  apf?: Record<string, number> | null | undefined;
  /** `raw.status` mã Pancake (hoàn 4/5, huỷ 6/7) — vắng ⇒ `hoanHuyTach` xếp "chưa rõ". */
  maTrangThai?: string;
  dong?: Dong[];
}) {
  const dong = p.dong ?? [];
  const raw: Prisma.InputJsonValue = {
    ...(p.apf === undefined ? {} : { advanced_platform_fee: p.apf }),
    ...(p.maTrangThai ? { status: p.maTrangThai } : {}),
    items: dong.map((d) => ({ quantity: d.quantity, discount_each_product: d.giamMoiDonVi ?? 0 })),
  } as Prisma.InputJsonValue;
  await prisma.order.create({
    data: {
      pancakeId: p.id,
      code: p.id,
      channelId: p.kenh,
      status: p.status,
      orderedAt: p.luc,
      syncedAt: p.luc,
      itemsTotal: p.itemsTotal,
      discount: p.discount ?? 0,
      platformFeeEst: p.phi ?? 0,
      returnedFee: p.returnedFee ?? 0,
      backfilledFromMirror: p.bu ?? false,
      raw,
      items: {
        create: dong.map((d) => ({
          variantId: d.variantId,
          sku: d.sku,
          productName: d.productName ?? d.sku,
          quantity: d.quantity,
          unitPrice: d.unitPrice,
          lineDiscount: d.lineDiscount ?? 0,
        })),
      },
    },
  });
}

export type IdBienThe = { v1: string; v2: string; v3: string; v4: string };

export async function seedSoLieuKenh(): Promise<IdBienThe> {
  await prisma.channel.update({ where: { id: "website" }, data: { isActive: false } });
  await prisma.expenseCategory.upsert({
    where: { id: DANH_MUC_TU_TAO },
    create: { id: DANH_MUC_TU_TAO, name: "Quà tặng khách (test kênh)" },
    update: {},
  });

  const sp = async (pancakeId: string, name: string, bienThe: { pancakeId: string; sku: string; costPrice: number }[]) =>
    prisma.product.create({
      data: {
        pancakeId,
        name,
        syncedAt: RANGE.from,
        variants: { create: bienThe.map((v) => ({ ...v, label: v.sku, syncedAt: RANGE.from })) },
      },
      include: { variants: true },
    });
  const p1 = await sp("KT-P1", "Áo thun bé", [
    { pancakeId: "KT-V1", sku: "AO-1", costPrice: 30_017 },
    { pancakeId: "KT-V2", sku: "AO-2", costPrice: 0 },
  ]);
  const p2 = await sp("KT-P2", "Quần short", [{ pancakeId: "KT-V3", sku: "QS-1", costPrice: 12_349 }]);
  const p3 = await sp("KT-P3", "Mũ vải", [{ pancakeId: "KT-V4", sku: "MU-1", costPrice: 8_123 }]);
  const v = (p: typeof p1, sku: string) => p.variants.find((x) => x.sku === sku)!.id;
  const id: IdBienThe = { v1: v(p1, "AO-1"), v2: v(p1, "AO-2"), v3: v(p2, "QS-1"), v4: v(p3, "MU-1") };

  // ── Tháng 6 ──
  await don({
    id: "KT-S1", kenh: "shopee", status: "COMPLETED", luc: luc(6, 3), itemsTotal: 101_107, discount: 3_333, phi: 12_347,
    apf: { platform_commission: 8_000, payment_fee: 2_000, service_fee: 2_347 },
    dong: [
      { variantId: id.v1, sku: "AO-1", quantity: 1, unitPrice: 33_333 },
      { variantId: id.v2, sku: "AO-2", quantity: 2, unitPrice: 22_222, lineDiscount: 1, giamMoiDonVi: 5 },
      { variantId: id.v3, sku: "QS-1", quantity: 3, unitPrice: 7_777, lineDiscount: 2 },
    ],
  });
  await don({
    id: "KT-S2", kenh: "shopee", status: "RETURNED", luc: luc(6, 5), itemsTotal: 50_000, phi: 6_000, returnedFee: 8_011, maTrangThai: "4",
    apf: { service_fee: 8_011 }, dong: [{ variantId: id.v1, sku: "AO-1", quantity: 1, unitPrice: 50_000 }],
  });
  await don({
    id: "KT-S3", kenh: "shopee", status: "COMPLETED", luc: luc(6, 20, 23, 30), itemsTotal: 60_000, phi: 7_000,
    apf: { platform_commission: 7_000 }, dong: [{ variantId: id.v3, sku: "QS-1", quantity: 2, unitPrice: 30_000 }],
  });
  await don({
    id: "KT-T1", kenh: "tiktok", status: "COMPLETED", luc: luc(6, 10), itemsTotal: 90_000, discount: 1_000, phi: 9_100,
    apf: { platform_commission: 5_000, affiliate_commission: 2_000, tax: 1_000 },
    dong: [
      { variantId: null, sku: "LA-1", productName: "Hàng lạ", quantity: 1, unitPrice: 40_000, giamMoiDonVi: 3_000 },
      { variantId: id.v4, sku: "MU-1", quantity: 2, unitPrice: 25_000 },
    ],
  });
  await don({
    id: "KT-T2", kenh: "tiktok", status: "SHIPPING", luc: luc(6, 11), itemsTotal: 30_000, phi: 2_500, bu: true, apf: {},
    dong: [{ variantId: id.v4, sku: "MU-1", quantity: 1, unitPrice: 30_000 }],
  });
  await don({
    id: "KT-T3", kenh: "tiktok", status: "CANCELLED", luc: luc(6, 12), itemsTotal: 20_000, returnedFee: 3_007,
    dong: [{ variantId: id.v4, sku: "MU-1", quantity: 1, unitPrice: 20_000 }],
  });
  await don({
    id: "KT-T4", kenh: "tiktok", status: "COMPLETED", luc: luc(6, 13), itemsTotal: 44_000, phi: 4_400, apf: null,
    dong: [{ variantId: id.v3, sku: "QS-1", quantity: 1, unitPrice: 44_000 }],
  });
  await don({
    id: "KT-T5", kenh: "tiktok", status: "PENDING", luc: luc(6, 14), itemsTotal: 15_000,
    dong: [{ variantId: id.v1, sku: "AO-1", quantity: 1, unitPrice: 15_000 }],
  });
  await don({
    id: "KT-W1", kenh: "website", status: "COMPLETED", luc: luc(6, 15), itemsTotal: 80_000, phi: 4_000,
    dong: [{ variantId: id.v1, sku: "AO-1", quantity: 2, unitPrice: 40_000 }],
  });
  await don({ id: "KT-D1", kenh: "direct", status: "COMPLETED", luc: luc(6, 16), itemsTotal: 25_000 });
  await don({
    id: "KT-D2", kenh: "direct", status: "COMPLETED", luc: luc(6, 17), itemsTotal: 9_999,
    dong: [
      { variantId: id.v3, sku: "QS-1", quantity: 1, unitPrice: 0 },
      { variantId: id.v4, sku: "MU-1", quantity: 2, unitPrice: 0 },
    ],
  });
  // Ngoài kỳ (đầu tháng 7) — không được lọt.
  await don({ id: "KT-NGOAI", kenh: "shopee", status: "COMPLETED", luc: luc(7, 1, 0, 0), itemsTotal: 999_991, phi: 1 });

  // ── Tháng 5 (kỳ so sánh) ──
  await don({
    id: "KT-M1", kenh: "shopee", status: "COMPLETED", luc: luc(5, 10), itemsTotal: 70_000, phi: 8_000,
    apf: { platform_commission: 6_000, service_fee: 1_500 }, dong: [{ variantId: id.v1, sku: "AO-1", quantity: 1, unitPrice: 70_000 }],
  });
  await don({
    id: "KT-M2", kenh: "tiktok", status: "COMPLETED", luc: luc(5, 11), itemsTotal: 55_000, phi: 5_500,
    apf: { platform_commission: 5_500 }, dong: [{ variantId: id.v4, sku: "MU-1", quantity: 2, unitPrice: 27_500 }],
  });

  const chi = (thang: number, ngay: number, categoryId: string, channelId: string | null, amount: number, adsSource: string | null = null) => ({
    date: ngayVn(thang, ngay), categoryId, channelId, amount, adsSource, description: `${categoryId} ${channelId ?? "chung"}`,
  });
  await prisma.expense.createMany({
    data: [
      chi(6, 15, "shipping", "facebook", 40_003),
      chi(6, 10, "ads", null, 100_019, "META"),
      chi(6, 10, "ads", "tiktok", 200_000, "TIKTOK_ADS"),
      chi(6, 11, "ads", "tiktok", 50_000, "TIKTOK_ADS"),
      chi(6, 10, "ads", null, 70_000, "TIKTOK_ADS"),
      chi(6, 12, "ads", "shopee", 33_001, "SHOPEE_ADS"),
      chi(6, 20, "interest", null, 300_007),
      chi(6, 20, "interest", "direct", 10_009),
      chi(6, 1, "fixed", "shopee", 200_011),
      chi(6, 1, "fixed", null, 1_000_013),
      chi(6, 2, "purchase", "shopee", 5_000_017),
      chi(6, 2, "purchase", null, 2_000_021),
      chi(6, 4, "packaging", "shopee", 10_027),
      chi(6, 12, "return_bom", "tiktok", 5_029),
      chi(6, 18, "other", null, 7_031),
      chi(6, 18, "other", "shopee", 1_237),
      chi(6, 19, DANH_MUC_TU_TAO, "shopee", 9_041),
      chi(6, 30, "packaging", "direct", 2_039),
      chi(7, 1, "packaging", "shopee", 777_777),
      chi(5, 11, "ads", "tiktok", 60_000, "TIKTOK_ADS"),
      chi(5, 1, "fixed", null, 500_003),
      chi(5, 12, "shipping", "shopee", 4_001),
    ],
  });
  await prisma.thuNhap.create({ data: { date: ngayVn(6, 15), kind: "LAI_TIET_KIEM", amount: 123_457, description: "lãi test kênh" } });
  const tinDung = (ngay: Date, grantGomVat: number) => ({
    advertiserId: "KT-ADV",
    ngay,
    bcId: "KT-BC",
    grantExVat: Math.round(grantGomVat / 1.1),
    cashExVat: 0,
    amountExVat: Math.round(grantGomVat / 1.1),
    grantGomVat,
  });
  await prisma.tiktokAdsTinDung.createMany({
    data: [tinDung(ngayVn(6, 10), 260_000), tinDung(ngayVn(6, 11), 10_000), tinDung(ngayVn(6, 12), 40_000), tinDung(ngayVn(5, 11), 20_000)],
  });
  return id;
}

/** Trả dữ liệu tham chiếu về như cũ (kênh website bật lại, xoá danh mục tự tạo) — gọi SAU `truncateBusinessTables`. */
export async function donSoLieuKenh(): Promise<void> {
  await prisma.channel.update({ where: { id: "website" }, data: { isActive: true } });
  await prisma.expenseCategory.deleteMany({ where: { id: DANH_MUC_TU_TAO } });
}
