import type { OrderStatus, Prisma } from "@/generated/prisma/client";

import { KENH_BAN_TRUC_TIEP } from "@/lib/channels/kenh-ban-truc-tiep";
import { REAL_FEE_CHANNELS } from "@/lib/channels/real-fee-channels";
import { docThongTinPhuDon } from "@/lib/orders/doc-thong-tin-phu-don";
import type { ThongTinPhuDon } from "@/lib/orders/don-hang-kieu-du-lieu";
import { sumPnlPlatformFee } from "@/lib/orders/order-list-totals";
import { prisma } from "@/lib/prisma";
import { tachChiTietPhiTuRaw, type PlatformFeeComponent } from "@/lib/reports/platform-fee-breakdown";
import { idHoanMotPhanCuaDanhSach } from "@/lib/reports/don-hoan-mot-phan";
import { type DonPhiHoanGhiNham, phiHoanGhiNhamCuaDon } from "@/lib/reports/phi-hoan-ghi-nham";
import { layQuyetToanDon, type QuyetToanDon } from "@/lib/reports/tiktok-quyet-toan-don";
import { PAGE_SIZE } from "@/lib/page-size";

import type { KetQuaChe, QuyenGiaVon } from "./che-gia-von-types";

export type OrderListParams = {
  q?: string;
  channels?: string[];
  statuses?: OrderStatus[];
  from?: Date;
  to?: Date;
  page: number;
};

export type OrderListRow = {
  id: string;
  code: string;
  /** Mã đơn hàng BÊN SÀN (Shopee/TikTok) để đối chiếu — null khi đơn không có mã sàn thật. */
  maSan: string | null;
  orderedAt: Date;
  statusChangedAt: Date | null; // thời điểm đơn VÀO trạng thái hiện tại (Pancake) — null khi thiếu dữ liệu

  channelId: string;
  channelName: string;
  channelColor: string;
  /** Tên khách — CHỈ có ở đơn bán trực tiếp (`direct`); đơn sàn luôn null (chặn ở server, không tới client). */
  customerName: string | null;
  itemCount: number;
  itemsTotal: number;
  platformFeeEst: number;
  returnedFee: number;
  discount: number;
  status: OrderStatus;
  /** Đơn TikTok khách chỉ trả một phần — chỉ đổi NHÃN trạng thái. */
  hoanMotPhan: boolean;
};

/**
 * Tổng tiền của TOÀN BỘ đơn khớp bộ lọc (KHÔNG phải chỉ trang đang xem) — để đối chiếu
 * với các dòng tương ứng ở bảng P&L. Nhãn hiển thị: itemsTotal = "Doanh thu gộp",
 * platformFee = "Phí sàn", discount = "Voucher".
 *
 * `platformFee` = phí sàn THỰC vào P&L (`sumPnlPlatformFee`) — đơn hoàn/hủy
 * dùng `returnedFee`, đơn hợp lệ dùng `platformFeeEst`. Đặt tên KHÁC field
 * Prisma `platformFeeEst` cố ý: đây là tổng đã trộn 2 nguồn, không phải Σ
 * thẳng 1 field (review PR #37 — trước đó dùng nhầm Σ platformFeeEst thô nên
 * dải tổng lệch cột từng dòng trên view drill đơn hoàn/hủy).
 */
export type OrderListTotals = {
  itemsTotal: number;
  platformFee: number;
  discount: number;
};

/** Dòng hàng KHÔNG nhạy cảm — danh sách được phép (pick); nhánh che chỉ có ngần này. */
export type OrderDetailItemChe = {
  sku: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  lineDiscount: number;
};

export type OrderDetailItem = OrderDetailItemChe & {
  /** Giá vốn HIỆN HÀNH của biến thể; null = dòng không khớp biến thể nào. */
  costPrice: number | null;
};

/** Chi tiết đơn không mang giá vốn (người thiếu `gia-von-loi-nhuan:xem`). */
export type OrderDetailChe = {
  id: string;
  pancakeId: string;
  /** Mã đơn hàng BÊN SÀN để đối chiếu — null khi đơn không có mã sàn thật (xem `maDonBenSan`). */
  maSan: string | null;
  code: string;
  status: OrderStatus;
  orderedAt: Date;
  statusChangedAt: Date | null;
  channelId: string;
  channelName: string;
  channelColor: string;
  customerName: string | null;
  itemsTotal: number;
  discount: number;
  platformFeeEst: number;
  returnedFee: number;
  shipFeeCustomer: number;
  syncedAt: Date;
  items: OrderDetailItemChe[];
  /** Chi tiết phí sàn của đơn này (tách từ `raw`) — dòng con "Phí sàn" ở drawer. Rỗng → dòng không bung. */
  feeComponents: PlatformFeeComponent[];
  /** Voucher SÀN tài trợ đã kẹp — hiện dạng dòng ghi chú, KHÔNG trừ vào doanh thu (bất biến #1). */
  marketplaceFunded: number;
  /** Số SÀN quyết toán cho đơn này (đối chiếu, đọc Bronze TikTok) — null = chưa quyết toán/không phải TikTok. */
  quyetToan: QuyetToanDon | null;
  /** Đơn TikTok khách chỉ trả một phần: đổi nhãn + thêm câu giải thích, KHÔNG đổi số nào. */
  hoanMotPhan: boolean;
  /** Phí hoàn Pancake ghi nhầm (TikTok) — chỉ để cảnh báo cạnh dòng phí; null = bình thường. */
  phiHoanGhiNham: Pick<DonPhiHoanGhiNham, "phiThat" | "truThua"> | null;
  /**
   * Dòng thời gian trạng thái, chắt ở SERVER từ `raw.status_history` (`docThongTinPhuDon`) — chỉ mang
   * trạng thái + thời điểm, không trường nào khác của `raw`. Rỗng ⇒ drawer ẩn khối.
   */
  thongTinPhu: ThongTinPhuDon;
};

/** Chi tiết đơn đầy đủ — dòng hàng kèm giá vốn hiện hành. */
export type OrderDetail = Omit<OrderDetailChe, "items"> & { items: OrderDetailItem[] };

/** Kết quả `getOrderDetail` theo quyền — drawer narrow bằng `order.coQuyenGiaVon`. */
export type OrderDetailTheoQuyen = KetQuaChe<OrderDetail, OrderDetailChe>;


/** Mới nhất trước; `id` cùng chiều làm khoá phân xử cuối để phân trang bằng `OFFSET` ổn định. */
export const ORDER_LIST_ORDER_BY: Prisma.OrderOrderByWithRelationInput[] = [{ orderedAt: "desc" }, { id: "desc" }];

/**
 * Mã đơn hàng BÊN SÀN — chính là `Order.pancakeId`: với đơn marketplace, Pancake dùng luôn
 * mã đơn của sàn làm `id` (Shopee dạng "MAU-DON-0001", TikTok 18 chữ số), khác `code`
 * (`system_id` — mã ngắn Pancake hiển thị). Trả null khi pancakeId KHÔNG phải mã sàn thật:
 *  - đơn bù từ bản sao kho (`backfilledFromMirror`): pancakeId là id mirror "AF…";
 *  - kênh ngoài sàn (facebook/website): pancakeId là id nội bộ Pancake.
 */
export function maDonBenSan(o: { pancakeId: string; backfilledFromMirror: boolean; channelId: string }): string | null {
  if (o.backfilledFromMirror) return null;
  return REAL_FEE_CHANNELS.has(o.channelId) ? o.pancakeId : null;
}

export function buildWhere(p: Pick<OrderListParams, "q" | "channels" | "statuses" | "from" | "to">): Prisma.OrderWhereInput {
  const where: Prisma.OrderWhereInput = {};
  if (p.q && p.q.trim()) {
    const q = p.q.trim();
    where.OR = [
      { code: { contains: q, mode: "insensitive" } },
      // pancakeId = mã đơn bên sàn (đơn marketplace) — chủ shop dán mã từ Shopee/TikTok vào để đối chiếu.
      { pancakeId: { contains: q, mode: "insensitive" } },
      // Tên khách chỉ so với đơn bán tại shop — cùng phạm vi với chỗ trả tên ra client (`getOrderListPage`).
      // Kênh sàn mà vẫn khớp theo tên thì gõ một cái tên là lọc ra được đơn sàn của người đó dù màn đã ẩn tên.
      { channelId: KENH_BAN_TRUC_TIEP, customerName: { contains: q, mode: "insensitive" } },
    ];
  }
  if (p.channels && p.channels.length > 0) where.channelId = { in: p.channels };
  if (p.statuses && p.statuses.length > 0) where.status = { in: p.statuses };
  if (p.from && p.to) where.orderedAt = { gte: p.from, lte: p.to };
  return where;
}

/**
 * Trang danh sách đơn (mới nhất trước) — itemCount = Σ quantity trong đơn.
 *
 * `totals` cố ý aggregate trên CÙNG `where` với findMany/count nhưng KHÔNG dính
 * skip/take: tổng phải theo BỘ LỌC, không theo trang, nếu không thì số hiển thị
 * sai âm thầm và mất luôn mục đích đối chiếu với P&L.
 */
export async function getOrderListPage(
  p: OrderListParams,
): Promise<{ rows: OrderListRow[]; total: number; totals: OrderListTotals }> {
  const where = buildWhere(p);
  const [orders, total, sumsByStatus] = await Promise.all([
    prisma.order.findMany({
      where,
      // `id` phân xử các đơn trùng giờ đặt (import lô) — thiếu nó `OFFSET` lặp/sót dòng giữa hai trang.
      orderBy: ORDER_LIST_ORDER_BY,
      skip: Math.max(0, (p.page - 1) * PAGE_SIZE),
      take: PAGE_SIZE,
      select: {
        id: true,
        code: true,
        pancakeId: true,
        backfilledFromMirror: true,
        orderedAt: true,
        statusChangedAt: true,
        customerName: true,
        itemsTotal: true,
        platformFeeEst: true,
        returnedFee: true,
        discount: true,
        status: true,
        channel: { select: { id: true, name: true, color: true } },
        items: { select: { quantity: true } },
      },
    }),
    prisma.order.count({ where }),
    // groupBy theo status (thay vì aggregate 1 tổng) để tách được platformFeeEst
    // (đơn hợp lệ) vs returnedFee (đơn hoàn/hủy) — `sumPnlPlatformFee` cần biết
    // status của từng nhóm mới trộn đúng công thức phí sàn THỰC vào P&L.
    prisma.order.groupBy({
      by: ["status"],
      where,
      _sum: { itemsTotal: true, platformFeeEst: true, discount: true, returnedFee: true },
    }),
  ]);
  const motPhan = await idHoanMotPhanCuaDanhSach(orders.map((o) => ({ id: o.id, status: o.status, channelId: o.channel.id })));

  return {
    total,
    totals: {
      // _sum trả null khi nhóm rỗng → sumPnlPlatformFee/?? 0 tự ép về 0.
      itemsTotal: sumsByStatus.reduce((s, g) => s + (g._sum.itemsTotal ?? 0), 0),
      platformFee: sumPnlPlatformFee(sumsByStatus),
      discount: sumsByStatus.reduce((s, g) => s + (g._sum.discount ?? 0), 0),
    },
    rows: orders.map((o) => ({
      id: o.id,
      code: o.code,
      maSan: maDonBenSan({ pancakeId: o.pancakeId, backfilledFromMirror: o.backfilledFromMirror, channelId: o.channel.id }),
      orderedAt: o.orderedAt,
      statusChangedAt: o.statusChangedAt,
      channelId: o.channel.id,
      channelName: o.channel.name,
      channelColor: o.channel.color,
      customerName: o.channel.id === KENH_BAN_TRUC_TIEP ? o.customerName : null,
      itemCount: o.items.reduce((s, it) => s + it.quantity, 0),
      itemsTotal: o.itemsTotal,
      platformFeeEst: o.platformFeeEst,
      returnedFee: o.returnedFee,
      discount: o.discount,
      status: o.status,
      hoanMotPhan: motPhan.has(o.id),
    })),
  };
}

/**
 * Voucher SÀN tài trợ THỰC SỰ đã áp cho đơn — suy bằng CHÊNH LỆCH giữa giảm giá
 * dòng THÔ của Pancake và phần shop chịu đã lưu ở Silver.
 *
 * Vì sao không gọi thẳng `voucherSanApDung(marketplace_voucher, Σ lineDiscount)`:
 * `OrderItem.lineDiscount` là phần SHOP CHỊU — mapping đã trừ voucher sàn ra khỏi
 * nó rồi (`giamGiaShopTheoDong`). Kẹp voucher bằng chính con số đã trừ nó đi là
 * kẹp nhầm: đơn có giảm giá dòng thô 40.000 và voucher sàn 35.000 sẽ ra 5.000 —
 * đúng bằng phần shop chịu, tức mất hẳn 30.000 tiền sàn tài trợ trên màn.
 *
 * Cách này còn tự động gồm cả phần `suyVoucherSanTuCod` bù thêm lúc ingest (đơn
 * Pancake quên khai `marketplace_voucher`), thứ mà đọc thẳng field gốc sẽ bỏ sót.
 *
 * Đẳng thức dựa vào: `lineDiscount[i] = thô[i] − voucherSànPhânBổ[i]`, và
 * `phanBoVoucherSanTheoDong` bảo đảm Σ phần phân bổ = đúng voucher đã áp dụng ⇒
 * `Σ thô − Σ lineDiscount = voucher sàn đã áp dụng`.
 */
function suyVoucherSanDaApDung(raw: unknown, items: { quantity: number; lineDiscount: number }[]): number {
  const rawItems = (raw as { items?: { quantity?: unknown; discount_each_product?: unknown }[] } | null)?.items;
  if (!Array.isArray(rawItems)) return 0;

  // Lặp lại ĐÚNG phép tính của `pancake-mapping.ts`: clamp ≥ 0, làm tròn, rồi nhân
  // số lượng (`discount_each_product` là giảm giá MỖI ĐƠN VỊ — bất biến #1).
  const tongTho = rawItems.reduce((s, it) => {
    const moiDonVi = Math.max(0, Math.round(Number(it.discount_each_product ?? 0)));
    const sl = Number(it.quantity ?? 0);
    return s + (Number.isFinite(moiDonVi) && Number.isFinite(sl) ? moiDonVi * sl : 0);
  }, 0);

  const shopChiu = items.reduce((s, it) => s + it.lineDiscount, 0);
  return Math.max(0, tongTho - shopChiu);
}

/**
 * Chi tiết đơn cho drawer — costPrice = giá vốn HIỆN HÀNH (không snapshot, quyết định grill).
 *
 * `raw` được SELECT để chắt ra `feeComponents`/`marketplaceFunded` nhưng KHÔNG bao giờ trả
 * nguyên cục ra client — payload nặng và có dữ liệu khách hàng (bất biến #1, #8 ranh giới dữ liệu).
 *
 * Thiếu `gia-von-loi-nhuan:xem`: KHÔNG đọc giá vốn — câu chính không join `Variant.costPrice`, chỉ
 * nhánh đủ quyền mới chạy thêm một câu lấy giá vốn theo `variantId`.
 */
export async function getOrderDetail(id: string, quyen: QuyenGiaVon): Promise<OrderDetailTheoQuyen | null> {
  const order = await prisma.order.findUnique({
    where: { id },
    select: {
      id: true,
      pancakeId: true,
      backfilledFromMirror: true,
      code: true,
      status: true,
      orderedAt: true,
      statusChangedAt: true,
      customerName: true,
      itemsTotal: true,
      discount: true,
      platformFeeEst: true,
      returnedFee: true,
      shipFeeCustomer: true,
      syncedAt: true,
      raw: true,
      channel: { select: { id: true, name: true, color: true } },
      items: {
        select: {
          sku: true,
          productName: true,
          quantity: true,
          unitPrice: true,
          lineDiscount: true,
          variantId: true,
        },
      },
    },
  });
  if (!order) return null;

  const items: OrderDetailItemChe[] = order.items.map((it) => ({
    sku: it.sku,
    productName: it.productName,
    quantity: it.quantity,
    unitPrice: it.unitPrice,
    lineDiscount: it.lineDiscount,
  }));

  const marketplaceFunded = suyVoucherSanDaApDung(order.raw, items);

  // CHỈ đơn TikTok mới tra quyết toán: `RawTiktokShopTransaction` là dữ liệu TikTok thuần — đơn kênh
  // khác quét bảng đó vừa tốn một lượt seq-scan mỗi lần mở drawer (bảng append-only, ~72ms ở 10,5k
  // dòng và phình dần), vừa có thể NHẬN NHẦM khối "Sàn quyết toán" nếu mã đơn hai sàn trùng nhau.
  const [quyetToan, motPhan, phiHoanGhiNham] = await Promise.all([
    order.channel.id === "tiktok" ? layQuyetToanDon(order.pancakeId) : null,
    idHoanMotPhanCuaDanhSach([{ id: order.id, status: order.status, channelId: order.channel.id }]),
    phiHoanGhiNhamCuaDon({ id: order.id, status: order.status, channelId: order.channel.id }),
  ]);

  const chung: Omit<OrderDetailChe, "items"> = {
    id: order.id,
    pancakeId: order.pancakeId,
    maSan: maDonBenSan({
      pancakeId: order.pancakeId,
      backfilledFromMirror: order.backfilledFromMirror,
      channelId: order.channel.id,
    }),
    code: order.code,
    status: order.status,
    orderedAt: order.orderedAt,
    statusChangedAt: order.statusChangedAt,
    channelId: order.channel.id,
    channelName: order.channel.name,
    channelColor: order.channel.color,
    // Tên khách CHỈ cho đơn bán tại shop (cùng luật cột `ten_khach` của danh sách): tên người nhận đơn sàn
    // là PII màn Đơn hàng không cần, và drawer là component client — gửi xuống là lộ trong payload.
    customerName: order.channel.id === KENH_BAN_TRUC_TIEP ? order.customerName : null,
    itemsTotal: order.itemsTotal,
    discount: order.discount,
    platformFeeEst: order.platformFeeEst,
    returnedFee: order.returnedFee,
    shipFeeCustomer: order.shipFeeCustomer,
    syncedAt: order.syncedAt,
    feeComponents: tachChiTietPhiTuRaw(order.raw),
    marketplaceFunded,
    quyetToan,
    hoanMotPhan: motPhan.has(order.id),
    phiHoanGhiNham: phiHoanGhiNham && { phiThat: phiHoanGhiNham.phiThat, truThua: phiHoanGhiNham.truThua },
    thongTinPhu: docThongTinPhuDon(order.raw, order.status),
  };

  if (!quyen.coQuyenGiaVon) return { coQuyenGiaVon: false, ...chung, items };

  const variantIds = [...new Set(order.items.flatMap((it) => (it.variantId ? [it.variantId] : [])))];
  const giaVon = variantIds.length
    ? await prisma.variant.findMany({ where: { id: { in: variantIds } }, select: { id: true, costPrice: true } })
    : [];
  const giaVonTheoId = new Map(giaVon.map((v) => [v.id, v.costPrice]));
  return {
    coQuyenGiaVon: true,
    ...chung,
    items: order.items.map((it, i) => ({
      ...items[i],
      costPrice: it.variantId ? (giaVonTheoId.get(it.variantId) ?? null) : null,
    })),
  };
}

/** SyncLog PANCAKE OK gần nhất — banner "Đồng bộ lúc…" trên /don-hang. */
export async function getLastPancakeSyncAt(): Promise<Date | null> {
  const log = await prisma.syncLog.findFirst({
    where: { kind: "PANCAKE", status: "OK" },
    orderBy: { finishedAt: "desc" },
    select: { finishedAt: true },
  });
  return log?.finishedAt ?? null;
}

/** Số dòng mỗi trang danh sách đơn — trang `/don-hang` cần để kẹp `?trang=` vượt cuối. */
export { PAGE_SIZE as ORDER_PAGE_SIZE };
