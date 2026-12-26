/**
 * Mọi đơn TikTok trong kỳ, mỗi đơn một dòng: kết cục, nhóm nguồn, KOC, và lãi trước quảng cáo. SERVER-ONLY.
 *
 * Bất biến:
 *  - Cùng tập đơn, cùng biên kỳ và cùng lõi lãi với `calcPnl(range, { channelId: "tiktok" })` ⇒ Σ khớp từng đồng. Lãi mỗi
 *    đơn CHỈ từ `calcPnlCore`; không có công thức thứ hai.
 *  - Không có quyền giá vốn ⇒ câu đọc đơn không chọn giá vốn, phí sàn, phí hoàn; `tien` là `null`.
 *  - Không đọc tên khách; payload gốc của đơn chỉ được bóc hai trường ngay trong SQL.
 */
import { endOfDay } from "date-fns";

import type { Prisma } from "@/generated/prisma/client";
import type { DateRange } from "@/lib/date-range";
import { ganNhomDon } from "@/lib/marketing/koc/gan-nhom-don";
import type { DonNguon, KetCucDon, KhoangPhuKoc, TienDon } from "@/lib/marketing/koc/kieu-du-lieu-koc";
import { prisma } from "@/lib/prisma";
import type { QuyenGiaVon } from "@/lib/queries/che-gia-von-types";
import { docDongAffiliate } from "@/lib/reports/marketing/koc/doc-dong-affiliate";
import { SQL_NHOM_HOAN_HUY } from "@/lib/reports/phan-loai-hoan-huy";
import { calcPnlCore, khoaNgayPnl, laDonHopLe, pnlOrderSelect, toPnlOrderInput } from "@/lib/reports/pnl";

const KENH = "tiktok";

/** Phần ai xem trang cũng được đọc — KHÔNG thêm trường giá vốn/phí vào đây. */
const SELECT_CHUNG = {
  id: true,
  pancakeId: true,
  status: true,
  orderedAt: true,
  itemsTotal: true,
  discount: true,
  items: { select: { sku: true, productName: true, quantity: true }, orderBy: { id: "asc" } },
} satisfies Prisma.OrderSelect;

const SELECT_CO_GIA_VON = {
  ...SELECT_CHUNG,
  ...pnlOrderSelect,
  items: { ...SELECT_CHUNG.items, select: { ...SELECT_CHUNG.items.select, ...pnlOrderSelect.items.select } },
} satisfies Prisma.OrderSelect;

type DonChung = Prisma.OrderGetPayload<{ select: typeof SELECT_CHUNG }>;
type DonCoGiaVon = Prisma.OrderGetPayload<{ select: typeof SELECT_CO_GIA_VON }>;

/** Biên kỳ dùng CHUNG cho hai câu đọc đơn: lệch nhau thì đơn sát biên mất nhóm hoàn và hoa hồng mà không báo lỗi. */
type Khoang = { gte: Date; lte: Date };

async function docDon(khoang: Khoang, coQuyen: boolean): Promise<{ don: DonChung; coGiaVon: DonCoGiaVon | null }[]> {
  const where = { channelId: KENH, orderedAt: khoang } satisfies Prisma.OrderWhereInput;
  const orderBy = [{ orderedAt: "desc" }, { id: "asc" }] satisfies Prisma.OrderOrderByWithRelationInput[];
  if (coQuyen) return (await prisma.order.findMany({ where, orderBy, select: SELECT_CO_GIA_VON })).map((don) => ({ don, coGiaVon: don }));
  return (await prisma.order.findMany({ where, orderBy, select: SELECT_CHUNG })).map((don) => ({ don, coGiaVon: null }));
}

type HangGoc = { id: string; nhom: string | null; hoa_hong: string | null };

/** Nhóm hoàn/hủy và hoa hồng, bóc từ payload gốc. Hoa hồng trả về dạng CHỮ để số dị không làm văng câu SQL. */
async function docTuPayload(khoang: Khoang): Promise<Map<string, HangGoc>> {
  const hang = await prisma.$queryRaw<HangGoc[]>`
    SELECT
      o.id,
      CASE WHEN o.status::text IN ('RETURNED', 'CANCELLED') THEN ${SQL_NHOM_HOAN_HUY} END AS nhom,
      CASE WHEN jsonb_typeof(o.raw->'advanced_platform_fee'->'affiliate_commission') = 'number'
           THEN o.raw->'advanced_platform_fee'->>'affiliate_commission' END AS hoa_hong
    FROM "Order" o
    WHERE o."orderedAt" >= ${khoang.gte}
      AND o."orderedAt" <= ${khoang.lte}
      AND o."channelId" = ${KENH}
  `;
  return new Map(hang.map((h) => [h.id, h]));
}

/** Số tiền nguyên; thiếu hoặc vượt mức số nguyên an toàn ⇒ 0. */
function tienNguyen(v: string | null | undefined): number {
  const n = Math.round(Number(v ?? 0));
  return Number.isSafeInteger(n) ? n : 0;
}

function ketCucDon(status: DonChung["status"], nhom: string | null | undefined): KetCucDon {
  if (laDonHopLe(status)) return "hop-le";
  return nhom === "hoan" || nhom === "huy" ? nhom : "khong-ro";
}

function tienDon(don: DonCoGiaVon, ketCuc: KetCucDon): TienDon {
  const p = calcPnlCore([toPnlOrderInput(don)], []);
  return {
    lai: p.netProfit,
    phiSan: p.platformFee,
    giaVon: p.cogs,
    matViHoan: p.returnedOrderFee,
    chuaChotPhi: ketCuc === "hoan" && don.returnedFee === 0,
    thieuGiaVon: p.skuMissingCount > 0 || p.skuUnknownLineCount > 0,
  };
}

/** Đơn mới trước. `phu` do người gọi đọc một lần rồi dùng chung cho mọi kỳ. */
export async function docDonKoc(range: DateRange, quyen: QuyenGiaVon, phu: KhoangPhuKoc): Promise<DonNguon[]> {
  const khoang: Khoang = { gte: range.from, lte: endOfDay(range.to) };
  const [ds, tuPayload] = await Promise.all([docDon(khoang, quyen.coQuyenGiaVon), docTuPayload(khoang)]);
  const dongKoc = await docDongAffiliate(ds.map(({ don }) => don.pancakeId));

  return ds.map(({ don, coGiaVon }) => {
    const goc = tuPayload.get(don.id);
    const maDon = don.pancakeId;
    const ngay = khoaNgayPnl(don.orderedAt);
    const hoaHong = tienNguyen(goc?.hoa_hong);
    const ketCuc = ketCucDon(don.status, goc?.nhom);
    const giaTriDon = don.itemsTotal - don.discount;
    return {
      id: don.id,
      maDon,
      ngay,
      ketCuc,
      ...ganNhomDon({ maDon, ngay, hoaHong }, dongKoc.get(maDon) ?? [], phu),
      doanhThu: ketCuc === "hop-le" ? giaTriDon : 0,
      giaTriDon,
      hoaHong,
      sanPham: don.items.map((it) => ({ ten: it.productName || it.sku, soLuong: it.quantity })),
      tien: coGiaVon ? tienDon(coGiaVon, ketCuc) : null,
    };
  });
}
