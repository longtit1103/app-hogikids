/**
 * Kho thô HƯ CẤU của đơn KOC: dòng đơn affiliate (một dòng mỗi SKU) và giao dịch quyết toán TikTok của bộ đơn đã sinh.
 * `dongKho` dùng chung cho mọi bảng kho thô của bản xem thử.
 */
import { createHash } from "node:crypto";

import type { Prisma } from "../../src/generated/prisma/client";

import type { DonXemThu } from "./sinh-don-koc-xem-thu";
import { TIEN_TO } from "./tham-so-koc-xem-thu";

/** Đơn cũ hơn số ngày này mới có giao dịch quyết toán. */
const NGAY_QUYET_TOAN = 8;
const tienSan = (n: number) => ({ amount: String(n), currency: "VND" });
const bam = (payload: unknown) => createHash("sha256").update(JSON.stringify(payload)).digest("hex");

/** Dòng kho thô: `id` mang tiền tố của script, `fetchedAt` khai tường minh. */
export function dongKho(id: string, shopId: string, externalId: string, payload: Prisma.InputJsonObject, fetchedAt: Date) {
  return { id: `${TIEN_TO}${id}`, shopId, externalId, payload, payloadHash: bam(payload), fetchedAt };
}

/** Dòng đơn KOC như workflow land: một dòng mỗi SKU, đã làm phẳng. */
export function dongAffiliate(ds: readonly DonXemThu[], shopId: string, fetchedAt: Date) {
  return ds.flatMap((o) =>
    o.gan.flatMap((g) =>
      g.dong.map((j) => {
        const d = o.dong[j];
        const skuId = `${d.sp.code}${d.co.padStart(3, "0")}`;
        const hoaHong = o.gan.length > 1 ? Math.round(o.phi.affiliate_commission / o.gan.length) : o.phi.affiliate_commission;
        const daChot = o.lui >= NGAY_QUYET_TOAN;
        const payload = {
          _don_id: o.maDon,
          sku_id: skuId,
          creator_username: g.koc,
          content_type: g.loai,
          content_id: `78999${o.maDon.slice(-10)}`,
          price: tienSan(d.sp.giaBan),
          quantity: d.soLuong,
          _ngay: new Date(o.orderedAt.getTime() + 7 * 3600_000).toISOString().slice(0, 10),
          _create_time: Math.floor(o.orderedAt.getTime() / 1000),
          estimated_paid_commission: tienSan(j === g.dong[0] ? hoaHong : 0),
          actual_paid_commission: daChot && o.ketCuc === "hop-le" ? tienSan(j === g.dong[0] ? hoaHong : 0) : {},
          settlement_status: o.ketCuc !== "hop-le" ? "INELIGIBLE" : daChot ? "SETTLED" : "AWAITING PAYMENT",
          fully_return: o.ketCuc === "hoan" ? "Yes" : "No",
        };
        return dongKho(`aff-${o.maDon}-${j}`, shopId, `${o.maDon}:${skuId}`, payload, fetchedAt);
      }),
    ),
  );
}

/** Giao dịch quyết toán của đơn đã đủ tuổi; đơn hoàn chưa chốt phí và đơn hủy chưa có. */
export function giaoDichQuyetToan(ds: readonly DonXemThu[], shopId: string, fetchedAt: Date) {
  return ds
    .filter((o) => o.lui >= NGAY_QUYET_TOAN && o.ketCuc !== "huy" && o.kieuHoan !== "chua-chot")
    .map((o) => {
      const thu = o.itemsTotal - o.discount;
      const conDoanhThu = o.ketCuc === "hop-le" || o.kieuHoan === "tiktok-van-tra";
      const conHoaHong = o.ketCuc === "hop-le" || o.kieuHoan === "mat-hoa-hong" || o.kieuHoan === "tiktok-van-tra";
      const phi = o.ketCuc === "hop-le" ? Object.values(o.phi).reduce((s, x) => s + x, 0) : o.returnedFee;
      const doanhThu = conDoanhThu ? thu : 0;
      const payload = {
        id: `99${o.maDon.slice(-14)}`,
        order_id: o.maDon,
        type: "ORDER",
        currency: "VND",
        revenue_amount: String(doanhThu),
        fee_tax_amount: String(-phi),
        shipping_cost_amount: "0",
        adjustment_amount: "0",
        settlement_amount: String(doanhThu - phi),
        fee_tax_breakdown: { affiliate_commission_amount: String(conHoaHong ? -o.phi.affiliate_commission : 0) },
      };
      return dongKho(`tx-${o.maDon}`, shopId, payload.id, payload, fetchedAt);
    });
}
