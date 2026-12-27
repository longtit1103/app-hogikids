/**
 * Câu SQL đọc của trang Sản phẩm: MỘT lượt gộp dòng hàng đơn hợp lệ theo (biến thể × kênh) cho cả bốn cửa sổ ngày
 * (kỳ tính, kỳ so sánh, 30 ngày, 60 ngày), cộng hai câu phụ cho nét 30 ngày và chuỗi 60 ngày × kênh của ngăn kéo.
 *
 * Bất biến:
 *  - Điều kiện đơn và công thức doanh thu dòng ĐÚNG như `computeProductReport`: `status ∉ {RETURNED, CANCELLED}`,
 *    `unitPrice × quantity − lineDiscount`, không trừ voucher cả đơn, không trừ phí sàn.
 *  - Biên ngày giờ VN: mốc đầu/cuối mỗi kỳ tính ở TS (`gte from`, `lte endOfDay(to)`, process chạy `TZ=Asia/Ho_Chi_Minh`)
 *    rồi gửi vào SQL dạng ISO + `::timestamptz AT TIME ZONE 'UTC'`, vì `Order.orderedAt` là timestamp KHÔNG múi giờ lưu
 *    giờ UTC. Ngày VN của một đơn = `(orderedAt AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Ho_Chi_Minh'`. Cấm lọc cột
 *    naive bằng `'+07'`.
 *  - Thuần ĐỌC: không ghi gì, tham số hoá hết (không nối chuỗi từ đầu vào).
 */
import { endOfDay, startOfDay } from "date-fns";

import { Prisma } from "@/generated/prisma/client";
import type { DateRange } from "@/lib/date-range";
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import { prisma } from "@/lib/prisma";
import { TAT_CA_KENH, type DiemNgaySanPham, type DongKhongKhopSku, type DongMaGop, type SoBan } from "@/lib/san-pham/kieu-du-lieu-san-pham";

const NGAY_MS = 86_400_000;

/** Khoảng thời gian đóng hai đầu (`tu ≤ orderedAt ≤ den`), mốc tuyệt đối. */
export type KhoangThoiGian = { tu: Date; den: Date };

/** Bốn cửa sổ của dòng gộp. */
export type CuaSoDoc = { nay: KhoangThoiGian; truoc: KhoangThoiGian; ngay30: KhoangThoiGian; ngay60: KhoangThoiGian };

/** Khoảng của một kỳ: `gte range.from`, `lte endOfDay(range.to)` — đúng như `computeProductReport`. */
export const khoangRange = (r: DateRange): KhoangThoiGian => ({ tu: r.from, den: endOfDay(r.to) });

/** `soNgay` ngày VN gần nhất kết thúc hôm nay (hôm nay tính là ngày thứ nhất). */
const khoangGanNhat = (now: Date, soNgay: number): KhoangThoiGian => ({
  tu: startOfDay(new Date(now.getTime() - (soNgay - 1) * NGAY_MS)),
  den: endOfDay(now),
});

export function dungCuaSoDoc(kyTinh: DateRange, kySoSanh: DateRange, now: Date): CuaSoDoc {
  return { nay: khoangRange(kyTinh), truoc: khoangRange(kySoSanh), ngay30: khoangGanNhat(now, 30), ngay60: khoangGanNhat(now, 60) };
}

/** Mốc vào cột timestamp không múi giờ: gửi ISO rồi quy về UTC — đúng bất kể `TimeZone` của phiên DB. */
function thoiDiemUtc(d: Date): Prisma.Sql {
  return Prisma.sql`(${d.toISOString()}::timestamptz AT TIME ZONE 'UTC')`;
}

const NGAY_VN = Prisma.sql`to_char((o."orderedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD')`;
/** Điều kiện đơn hợp lệ — MỘT nguồn cho mọi câu trong `doc/` (kể cả `docMaDaBanThieuGiaVon`). */
export const DON_HOP_LE = Prisma.sql`o.status NOT IN ('RETURNED', 'CANCELLED')`;
/** Doanh thu một dòng hàng — cùng công thức `computeProductReport`. */
export const DOANH_THU_DONG = Prisma.sql`oi."unitPrice"::bigint * oi.quantity - oi."lineDiscount"`;

/** `tu ≤ orderedAt ≤ den` trên cột naive UTC — biên đầu/cuối mọi câu đọc đi qua đây. */
export const trongKhoang = (k: KhoangThoiGian): Prisma.Sql =>
  Prisma.sql`o."orderedAt" >= ${thoiDiemUtc(k.tu)} AND o."orderedAt" <= ${thoiDiemUtc(k.den)}`;

const so = (x: bigint | number | null | undefined): number => (x == null ? 0 : Number(x));

/** Khoảng bao nhỏ nhất phủ mọi cửa sổ — để planner đi theo chỉ mục `orderedAt`. */
function khoangBao(ks: readonly KhoangThoiGian[]): KhoangThoiGian {
  return {
    tu: new Date(Math.min(...ks.map((k) => k.tu.getTime()))),
    den: new Date(Math.max(...ks.map((k) => k.den.getTime()))),
  };
}

type HangGop = {
  variant_id: string | null;
  channel_id: string;
  sl_nay: bigint;
  dt_nay: bigint;
  dong_nay: bigint;
  sl_truoc: bigint;
  dt_truoc: bigint;
  sl_30: bigint;
  dt_30: bigint;
  sl_60: bigint;
  dt_60: bigint;
  ngay_dau: string | null;
};

export type KetQuaGopBan = {
  /** Dòng gộp của biến thể có khớp SKU. */
  dongGop: DongMaGop[];
  /** Mọi kênh có ≥ 1 dòng hàng đơn hợp lệ trong cửa sổ đọc (kể cả dòng không khớp SKU). */
  kenhCoDon: Set<string>;
  /** Dòng hàng không khớp biến thể trong KỲ TÍNH, theo từng kênh; chỉ có khoá cho kênh có dòng như vậy. */
  khongKhopTheoKenh: Map<string, DongKhongKhopSku>;
};

const soBan = (sl: bigint, dt: bigint): SoBan => ({ soLuong: so(sl), doanhThu: so(dt) });

/**
 * MỘT câu gộp theo (biến thể × kênh). `productId` (tuỳ chọn) chỉ giữ biến thể của sản phẩm đó (ngăn kéo chi tiết).
 * Hàng không rơi vào cửa sổ nào bị loại ở `HAVING`, nên một biến thể không bán trong cả bốn cửa sổ không có dòng.
 */
export async function docGopBanSanPham(cuaSo: CuaSoDoc, productId?: string): Promise<KetQuaGopBan> {
  const bao = khoangBao([cuaSo.nay, cuaSo.truoc, cuaSo.ngay30, cuaSo.ngay60]);
  const loc = (k: KhoangThoiGian) => Prisma.sql`FILTER (WHERE ${trongKhoang(k)})`;
  const loSanPham = productId
    ? Prisma.sql`AND oi."variantId" IN (SELECT v.id FROM "Variant" v WHERE v."productId" = ${productId})`
    : Prisma.empty;

  const hang = await prisma.$queryRaw<HangGop[]>(Prisma.sql`
    SELECT
      oi."variantId" AS variant_id,
      o."channelId" AS channel_id,
      COALESCE(SUM(oi.quantity) ${loc(cuaSo.nay)}, 0)::bigint AS sl_nay,
      COALESCE(SUM(${DOANH_THU_DONG}) ${loc(cuaSo.nay)}, 0)::bigint AS dt_nay,
      (COUNT(*) ${loc(cuaSo.nay)})::bigint AS dong_nay,
      COALESCE(SUM(oi.quantity) ${loc(cuaSo.truoc)}, 0)::bigint AS sl_truoc,
      COALESCE(SUM(${DOANH_THU_DONG}) ${loc(cuaSo.truoc)}, 0)::bigint AS dt_truoc,
      COALESCE(SUM(oi.quantity) ${loc(cuaSo.ngay30)}, 0)::bigint AS sl_30,
      COALESCE(SUM(${DOANH_THU_DONG}) ${loc(cuaSo.ngay30)}, 0)::bigint AS dt_30,
      COALESCE(SUM(oi.quantity) ${loc(cuaSo.ngay60)}, 0)::bigint AS sl_60,
      COALESCE(SUM(${DOANH_THU_DONG}) ${loc(cuaSo.ngay60)}, 0)::bigint AS dt_60,
      MIN(${NGAY_VN}) ${loc(cuaSo.ngay60)} AS ngay_dau
    FROM "Order" o
    JOIN "OrderItem" oi ON oi."orderId" = o.id
    WHERE ${DON_HOP_LE}
      AND ${trongKhoang(bao)}
      ${loSanPham}
    GROUP BY oi."variantId", o."channelId"
    HAVING (COUNT(*) ${loc(cuaSo.nay)}) + (COUNT(*) ${loc(cuaSo.truoc)}) + (COUNT(*) ${loc(cuaSo.ngay30)}) + (COUNT(*) ${loc(cuaSo.ngay60)}) > 0
  `);

  const dongGop: DongMaGop[] = [];
  const kenhCoDon = new Set<string>();
  const khongKhopTheoKenh = new Map<string, DongKhongKhopSku>();
  for (const h of hang) {
    kenhCoDon.add(h.channel_id);
    if (h.variant_id === null) {
      if (so(h.dong_nay) > 0) {
        khongKhopTheoKenh.set(h.channel_id, { soDong: so(h.dong_nay), soCai: so(h.sl_nay), doanhThu: so(h.dt_nay) });
      }
      continue;
    }
    dongGop.push({
      variantId: h.variant_id,
      kenhId: h.channel_id,
      nay: soBan(h.sl_nay, h.dt_nay),
      truoc: soBan(h.sl_truoc, h.dt_truoc),
      ngay30: soBan(h.sl_30, h.dt_30),
      ngay60: soBan(h.sl_60, h.dt_60),
      ngayBanDau: h.ngay_dau,
    });
  }
  return { dongGop, kenhCoDon, khongKhopTheoKenh };
}

/** Ghi chú "hàng bán chưa có mã" của kênh đang chọn (hoặc cộng mọi kênh); `null` khi không có dòng nào. */
export function tongKhongKhop(theoKenh: ReadonlyMap<string, DongKhongKhopSku>, kenh: string): DongKhongKhopSku | null {
  const tong: DongKhongKhopSku = { soDong: 0, soCai: 0, doanhThu: 0 };
  for (const [k, d] of theoKenh) {
    if (kenh !== TAT_CA_KENH && k !== kenh) continue;
    tong.soDong += d.soDong;
    tong.soCai += d.soCai;
    tong.doanhThu += d.doanhThu;
  }
  return tong.soDong > 0 ? tong : null;
}

/** `homNay` lùi dần: danh sách `soNgay` chuỗi `yyyy-MM-dd` giờ VN, cũ nhất trước. */
export function chuoiNgayVnGanNhat(now: Date, soNgay: number): string[] {
  return Array.from({ length: soNgay }, (_, i) => formatNgayVn(now.getTime() - (soNgay - 1 - i) * NGAY_MS, "yyyy-MM-dd"));
}

type HangNgay = { product_id: string; channel_id: string; ngay: string; sl: bigint };

/**
 * Nét 30 ngày của từng sản phẩm × kênh: một câu gộp theo (sản phẩm, ngày VN, kênh) trên 30 ngày gần nhất, cùng điều
 * kiện đơn và biên ngày với câu gộp chính. Trả `sản phẩm → kênh → mảng 30 số` (ngày không bán = 0), cũ nhất trước;
 * chỉ có khoá cho sản phẩm bán ≥ 1 cái trong 30 ngày.
 */
export async function docNet30NgaySanPham(cuaSo: CuaSoDoc, now: Date): Promise<Map<string, Map<string, number[]>>> {
  const hang = await prisma.$queryRaw<HangNgay[]>(Prisma.sql`
    SELECT v."productId" AS product_id, o."channelId" AS channel_id, ${NGAY_VN} AS ngay, SUM(oi.quantity)::bigint AS sl
    FROM "Order" o
    JOIN "OrderItem" oi ON oi."orderId" = o.id
    JOIN "Variant" v ON v.id = oi."variantId"
    WHERE ${DON_HOP_LE} AND ${trongKhoang(cuaSo.ngay30)}
    GROUP BY v."productId", o."channelId", ${NGAY_VN}
  `);
  const viTri = new Map(chuoiNgayVnGanNhat(now, 30).map((n, i) => [n, i]));
  const ra = new Map<string, Map<string, number[]>>();
  for (const h of hang) {
    const i = viTri.get(h.ngay);
    if (i === undefined) continue;
    let theoKenh = ra.get(h.product_id);
    if (!theoKenh) ra.set(h.product_id, (theoKenh = new Map()));
    let mang = theoKenh.get(h.channel_id);
    if (!mang) theoKenh.set(h.channel_id, (mang = new Array<number>(30).fill(0)));
    mang[i] += so(h.sl);
  }
  return ra;
}

type HangChuoi = { channel_id: string; ngay: string; sl: bigint; dt: bigint };

/**
 * Chuỗi 60 ngày × kênh của MỘT sản phẩm (biểu đồ ngăn kéo): mọi ngày đủ mọi kênh có bán (ngày/kênh không bán = 0).
 */
export async function docChuoi60NgaySanPham(productId: string, cuaSo: CuaSoDoc, now: Date): Promise<DiemNgaySanPham[]> {
  const hang = await prisma.$queryRaw<HangChuoi[]>(Prisma.sql`
    SELECT o."channelId" AS channel_id, ${NGAY_VN} AS ngay, SUM(oi.quantity)::bigint AS sl, SUM(${DOANH_THU_DONG})::bigint AS dt
    FROM "Order" o
    JOIN "OrderItem" oi ON oi."orderId" = o.id
    JOIN "Variant" v ON v.id = oi."variantId"
    WHERE ${DON_HOP_LE} AND ${trongKhoang(cuaSo.ngay60)} AND v."productId" = ${productId}
    GROUP BY o."channelId", ${NGAY_VN}
  `);
  const kenh = [...new Set(hang.map((h) => h.channel_id))].sort();
  const theoNgay = new Map(chuoiNgayVnGanNhat(now, 60).map((n) => [n, Object.fromEntries(kenh.map((k) => [k, { soLuong: 0, doanhThu: 0 }])) as Record<string, SoBan>]));
  for (const h of hang) {
    const o = theoNgay.get(h.ngay)?.[h.channel_id];
    if (o) {
      o.soLuong += so(h.sl);
      o.doanhThu += so(h.dt);
    }
  }
  return [...theoNgay].map(([ngay, k]) => ({ ngay, kenh: k }));
}
