/**
 * Dữ liệu tích hợp cho bộ đọc KOC (DB test). Ghi thẳng Prisma vì đối tượng kiểm là câu đọc, không phải mapping.
 *
 * `fetchedAt` luôn khai tường minh: hai bản cùng mili-giây chốt bằng `id` ngẫu nhiên, để mặc định là test chập chờn.
 * Số tiền từng đơn khác nhau ⇒ rơi mất một vế nào của công thức lãi thì tổng cũng lệch.
 */
import type { OrderStatus, Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

import { SHOP_TIKTOK_SHOP } from "../../helpers/shop-ids-fixture";
import { truncateBusinessTables } from "../../helpers/test-db";

export const luc = (s: string) => new Date(`${s}+07:00`);
export const NOW = luc("2026-12-24T10:00:00");
export const RANGE = { from: luc("2026-12-01T00:00:00"), to: luc("2026-12-24T00:00:00") };
export const TEN_KHACH = "Khach Hang Bi Mat";

export async function donSachKoc(): Promise<void> {
  await truncateBusinessTables();
  await prisma.rawTiktokShopAffiliateOrder.deleteMany();
  await prisma.rawTiktokShopTransaction.deleteMany();
  await prisma.syncLog.deleteMany({ where: { kind: "TIKTOK_SHOP_ANALYTICS" } });
}

export type BienThe = { vay: string; ao: string; quan: string };

/** `quan` CỐ Ý chưa nhập giá vốn. */
export async function taoBienThe(): Promise<BienThe> {
  const tao = async (sku: string, costPrice: number) => {
    const p = await prisma.product.create({
      data: {
        pancakeId: `P-${sku}`,
        name: sku,
        syncedAt: NOW,
        variants: { create: { pancakeId: `V-${sku}`, sku, label: sku, costPrice, syncedAt: NOW } },
      },
      include: { variants: true },
    });
    return p.variants[0].id;
  };
  return { vay: await tao("VAY", 30_000), ao: await tao("AO", 20_000), quan: await tao("QUAN", 0) };
}

export type DongHang = { variantId: string | null; sku: string; ten: string; soLuong: number };

export async function taoDonKoc(o: {
  ma: string;
  luc: string;
  tien: number;
  status?: OrderStatus;
  giam?: number;
  phi?: number;
  phiHoan?: number;
  kenh?: string;
  raw?: Record<string, unknown>;
  hang?: DongHang[];
}): Promise<void> {
  await prisma.order.create({
    data: {
      pancakeId: o.ma,
      code: `code-${o.ma}`,
      channelId: o.kenh ?? "tiktok",
      status: o.status ?? "COMPLETED",
      orderedAt: luc(o.luc),
      customerName: TEN_KHACH,
      itemsTotal: o.tien,
      discount: o.giam ?? 0,
      platformFeeEst: o.phi ?? 0,
      returnedFee: o.phiHoan ?? 0,
      syncedAt: NOW,
      raw: (o.raw ?? {}) as Prisma.InputJsonValue,
      items: {
        create: (o.hang ?? []).map((h) => ({
          variantId: h.variantId,
          sku: h.sku,
          productName: h.ten,
          quantity: h.soLuong,
          unitPrice: 0,
        })),
      },
    },
  });
}

let dem = 0;
/** Một bản kho thô của một dòng đơn KOC. Cùng `don` + `sku` khác `fetchedAt` = hai phiên bản của cùng một dòng. */
export async function taoDongKoc(o: {
  don: string;
  koc?: unknown;
  loai?: string | null;
  gia?: string;
  soLuong?: number;
  sku?: string;
  shopId?: string;
  fetchedAt?: string;
}): Promise<void> {
  dem += 1;
  const sku = o.sku ?? "s1";
  await prisma.rawTiktokShopAffiliateOrder.create({
    data: {
      shopId: o.shopId ?? SHOP_TIKTOK_SHOP,
      externalId: `${o.don}:${sku}`,
      payloadHash: `h-${dem}`,
      fetchedAt: luc(o.fetchedAt ?? "2026-12-24T02:30:00"),
      payload: {
        _don_id: o.don,
        sku_id: sku,
        creator_username: o.koc ?? null,
        content_type: o.loai === undefined ? "VIDEO" : o.loai,
        price: o.gia === undefined ? {} : { amount: o.gia, currency: "VND" },
        quantity: o.soLuong ?? 1,
      } as Prisma.InputJsonValue,
    },
  });
}

export async function taoGiaoDich(o: { id: string; fetchedAt?: string; payload: Record<string, unknown> }): Promise<void> {
  dem += 1;
  await prisma.rawTiktokShopTransaction.create({
    data: {
      shopId: SHOP_TIKTOK_SHOP,
      externalId: o.id,
      payloadHash: `h-${dem}`,
      fetchedAt: luc(o.fetchedAt ?? "2026-12-24T02:00:00"),
      payload: o.payload as Prisma.InputJsonValue,
    },
  });
}

export async function taoLuotDongBo(xong: string, o: { status?: "OK" | "ERROR"; stream?: string } = {}): Promise<void> {
  await prisma.syncLog.create({
    data: {
      kind: "TIKTOK_SHOP_ANALYTICS",
      status: o.status ?? "OK",
      startedAt: luc(xong),
      finishedAt: luc(xong),
      stats: { stream: o.stream ?? "tiktok/affiliate_orders" },
    },
  });
}

/** Bộ chung: đủ mọi kết cục đơn, thiếu giá vốn cả hai kiểu, nhiều KOC, đơn hôm nay và đơn kênh khác. */
export async function seedBoChung(): Promise<BienThe> {
  const v = await taoBienThe();
  const vay = (n: number): DongHang => ({ variantId: v.vay, sku: "VAY", ten: "Váy hoa", soLuong: n });
  const ao = (n: number): DongHang => ({ variantId: v.ao, sku: "AO", ten: "Áo nỉ", soLuong: n });
  const quan: DongHang = { variantId: v.quan, sku: "QUAN", ten: "Quần jogger", soLuong: 1 };
  const hoaHong = (n: number) => ({ advanced_platform_fee: { affiliate_commission: n } });

  await taoLuotDongBo("2026-12-24T02:30:00");
  await taoDonKoc({ ma: "HL-VIDEO", luc: "2026-12-10T09:00:00", tien: 300_000, giam: 15_000, phi: 40_000, raw: hoaHong(12_000), hang: [vay(2), ao(1)] });
  await taoDongKoc({ don: "HL-VIDEO", koc: "koc_a", gia: "300000" });
  await taoDonKoc({ ma: "HL-KHONG", luc: "2026-12-11T09:00:00", tien: 120_000, phi: 15_000, hang: [ao(1)] });
  await taoDonKoc({
    ma: "HOAN-CO-PHI", luc: "2026-12-12T09:00:00", tien: 200_000, giam: 10_000, phi: 25_000, phiHoan: 21_500, status: "RETURNED",
    raw: { status: 4, ...hoaHong(5_000) }, hang: [vay(1), vay(1)],
  });
  await taoDongKoc({ don: "HOAN-CO-PHI", koc: "koc_a", gia: "200000" });
  await taoDonKoc({ ma: "HOAN-CHUA-CHOT", luc: "2026-12-13T09:00:00", tien: 110_000, phi: 11_000, status: "RETURNED", raw: { status: "5" }, hang: [ao(1)] });
  await taoDongKoc({ don: "HOAN-CHUA-CHOT", koc: "koc_a", loai: "LIVE", gia: "110000" });
  await taoDonKoc({ ma: "HUY", luc: "2026-12-14T09:00:00", tien: 70_000, phi: 7_000, phiHoan: 3_000, status: "CANCELLED", raw: { status: 6 }, hang: [vay(1)] });
  await taoDonKoc({ ma: "HUY-LA", luc: "2026-12-14T10:00:00", tien: 60_000, status: "CANCELLED", raw: { status: 99 }, hang: [vay(1)] });
  await taoDonKoc({ ma: "THIEU-GIA-VON", luc: "2026-12-15T09:00:00", tien: 150_000, phi: 10_000, hang: [quan] });
  await taoDongKoc({ don: "THIEU-GIA-VON", koc: "koc_b", loai: "SHOP", gia: "150000" });
  await taoDonKoc({ ma: "KHONG-BIEN-THE", luc: "2026-12-16T09:00:00", tien: 90_000, phi: 9_000, hang: [{ variantId: null, sku: "LA", ten: "Hàng lạ", soLuong: 1 }] });
  await taoDongKoc({ don: "KHONG-BIEN-THE", koc: "koc_b", loai: null, gia: "90000" });
  await taoDonKoc({ ma: "HAI-KOC", luc: "2026-12-17T09:00:00", tien: 250_000, phi: 30_000, hang: [vay(1), ao(1)] });
  await taoDongKoc({ don: "HAI-KOC", sku: "s1", koc: "koc_c", gia: "150000" });
  await taoDongKoc({ don: "HAI-KOC", sku: "s2", koc: "koc_a", gia: "100000", soLuong: 2 });
  await taoDonKoc({ ma: "HOM-NAY", luc: "2026-12-24T09:00:00", tien: 100_000, phi: 8_000, hang: [ao(1)] });
  await taoDonKoc({ ma: "SHOPEE", kenh: "shopee", luc: "2026-12-12T09:00:00", tien: 999_000, phi: 1, hang: [vay(3)] });
  await taoDonKoc({ ma: "NGOAI-KY", luc: "2026-11-30T23:59:59", tien: 777_000, phi: 1, hang: [vay(3)] });
  return v;
}
