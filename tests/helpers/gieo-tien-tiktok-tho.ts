import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

/** Id TikTok Shop của bộ fixture (`shop-ids-fixture.ts`). */
export const SHOP_TIEN_TIKTOK = "7494544063361551019";

/** 02:00 giờ VN đêm thứ `dem` tính từ 01/12/2026 — mốc lượt kéo đêm. `lechMs` để dựng ca biên. */
export const luotDem = (dem: number, lechMs = 0) => new Date(Date.UTC(2026, 10, 30, 19) + dem * 86_400_000 + lechMs);

let soThuTu = 0;

/** Một dòng kho thô sao kê. `payment_status` mặc định SETTLED như mọi sao kê prod. */
export async function gieoSaoKeTho(a: {
  ma: string;
  luc: Date;
  moc: number;
  rong: number | string;
  doanhThu: number | string;
  trangThai?: string;
  shopId?: string;
  them?: Prisma.InputJsonObject;
}): Promise<void> {
  await prisma.rawTiktokShopStatement.create({
    data: {
      shopId: a.shopId ?? SHOP_TIEN_TIKTOK,
      externalId: a.ma,
      payloadHash: `h${++soThuTu}`,
      fetchedAt: a.luc,
      payload: {
        id: a.ma,
        statement_time: a.moc,
        settlement_amount: String(a.rong),
        revenue_amount: String(a.doanhThu),
        payment_status: a.trangThai ?? "SETTLED",
        ...a.them,
      },
    },
  });
}

/** Một dòng kho thô giao dịch. Bỏ `don` ⇒ giao dịch không gắn đơn (khoản quảng cáo). */
export async function gieoGiaoDichTho(a: {
  ma: string;
  luc: Date;
  don?: string;
  tao: number;
  rong: number | string;
  doanhThu: number | string;
  loai?: string;
  shopId?: string;
  them?: Prisma.InputJsonObject;
}): Promise<void> {
  await prisma.rawTiktokShopTransaction.create({
    data: {
      shopId: a.shopId ?? SHOP_TIEN_TIKTOK,
      externalId: a.ma,
      payloadHash: `h${++soThuTu}`,
      fetchedAt: a.luc,
      payload: {
        id: a.ma,
        type: a.loai ?? "ORDER",
        ...(a.don === undefined ? {} : { order_id: a.don }),
        order_create_time: a.tao,
        settlement_amount: String(a.rong),
        revenue_amount: String(a.doanhThu),
        ...a.them,
      },
    },
  });
}

/** Khoản TikTok trừ ví trả quảng cáo: không gắn đơn, doanh thu 0. */
export const gieoQuangCaoTho = (a: { ma: string; luc: Date; tao: number; rong: number }) =>
  gieoGiaoDichTho({ ...a, doanhThu: 0, loai: "GMV_PAYMENT_FOR_TIKTOK_ADS" });

/** Dọn các bảng tiền TikTok (kho thô + Silver) mà ba hàm gieo ở trên chạm tới. */
export async function donTienTiktok(): Promise<void> {
  await prisma.tiktokSettlement.deleteMany();
  await prisma.tiktokAdsSettlement.deleteMany();
  await prisma.tiktokPayment.deleteMany();
  await prisma.rawTiktokShopStatement.deleteMany();
  await prisma.rawTiktokShopTransaction.deleteMany();
  await prisma.rawTiktokShopPayment.deleteMany();
}
