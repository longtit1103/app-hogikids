/** Dòng kho thô lịch sử kho HƯ CẤU, dùng chung cho dữ liệu xem thử, test tích hợp và e2e. Module thuần, không chạy gì khi import. */
import { createHash } from "node:crypto";

import type { Prisma } from "../../src/generated/prisma/client";

export const MOT_NGAY = 86_400_000;

export type SuKienKhoGia = {
  shopId: string;
  /** Chuỗi số, có thể vượt 2^53 như mã thật. */
  ma: string;
  luc: Date;
  noteType: number | null;
  moTa: string;
  chungTu?: string | null;
  bienThe: { id: string; sku: string; ten: string };
  soLuong: number;
  ton: number;
  avgPrice?: number;
  /** Lúc land; mặc định = đêm kế sau sự kiện. */
  fetchedAt?: Date;
  /** Đổi giá trị này để sinh phiên bản khác của cùng sự kiện. */
  phienBan?: number;
};

/** Một dòng kho thô đúng hình dạng payload Pancake (chỉ các trường app đọc + vài trường hay gặp). */
export function dongKhoThoGia(s: SuKienKhoGia): Prisma.RawPancakeInventoryHistoryCreateManyInput {
  const payload = {
    inserted_at: s.luc.toISOString().slice(0, 23) + "123", // UTC không múi giờ, micro giây như Pancake
    note_type: s.noteType,
    type: s.moTa,
    ref_display_id: s.chungTu ?? null,
    quantity: s.soLuong,
    remain_quantity: s.ton,
    avg_price: s.avgPrice ?? 0,
    variation: { name: s.bienThe.ten },
    variation_now: { id: s.bienThe.id, display_id: s.bienThe.sku, updated_at: `v${s.phienBan ?? 1}` },
  };
  return {
    shopId: s.shopId,
    externalId: s.ma,
    payloadHash: createHash("md5").update(JSON.stringify([s.ma, payload])).digest("hex"),
    payload,
    fetchedAt: s.fetchedAt ?? new Date(s.luc.getTime() + MOT_NGAY / 2),
  };
}
