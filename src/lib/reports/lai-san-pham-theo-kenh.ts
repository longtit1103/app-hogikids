import { endOfDay } from "date-fns";

import { type DateRange } from "@/lib/date-range";
import { prisma } from "@/lib/prisma";
import type { KetQuaChe, QuyenGiaVon } from "@/lib/queries/che-gia-von-types";
import { laDonHopLe } from "@/lib/reports/pnl";
import { UNMATCHED_PRODUCT_ID } from "@/lib/reports/product-report";

/**
 * LÃI TRƯỚC QUẢNG CÁO theo SẢN PHẨM trên từng kênh (trang Kênh B5) — diễn giải số kênh của Lãi/Lỗ xuống từng sản
 * phẩm, KHÔNG phải nguồn số thứ hai: mỗi đơn hợp lệ chia ĐÚNG số của đơn đó trong `calcPnlCore` về các dòng hàng.
 *
 *  - doanh thu đơn = `itemsTotal − discount` (cùng "doanh thu" = revenue − voucher của trang Kênh, không kẹp);
 *  - phí sàn đơn   = `platformFeeEst`;
 *  - giá vốn dòng  = `quantity × costPrice` hiện hành (null/0 ⇒ 0, cờ `chuaCoGiaVon` — y luật COGS của Lãi/Lỗ).
 * Hai số đầu chia theo trọng số dòng `unitPrice × quantity − lineDiscount` (giá trị hàng shop thu), phần dư lớn
 * nhất ⇒ Σ các dòng = số của đơn TỪNG ĐỒNG; vì vậy Σ sản phẩm của kênh = `revenue − voucher`, `platformFee`, `cogs`
 * của `calcPnl(range, { channelId })`. Trọng số không dùng được (Σ ≤ 0 hoặc có dòng âm) ⇒ theo số lượng; số lượng
 * cũng không dùng được ⇒ chia đều. Đơn không có dòng hàng nào ⇒ gom vào một dòng riêng (không bỏ tiền).
 * Đơn hoàn/huỷ bị loại (cùng `laDonHopLe`).
 *
 * Thiếu `gia-von-loi-nhuan:xem`: KHÔNG select `Variant.costPrice`, không tính phí sàn/giá vốn/lãi.
 */

/** Dòng gom cho đơn không có dòng hàng (dữ liệu dị) — để Σ doanh thu sản phẩm vẫn = doanh thu kênh. */
export const DON_KHONG_DONG_HANG_ID = "don-khong-dong-hang";

export type DongLaiSanPhamChe = {
  productId: string;
  ten: string;
  /** SKU bán nhiều nhất của sản phẩm trên kênh; `null` với nhóm không khớp / đơn không dòng hàng. */
  sku: string | null;
  soLuong: number;
  doanhThu: number;
};

export type DongLaiSanPham = DongLaiSanPhamChe & {
  phiSan: number;
  giaVon: number;
  /** doanhThu − phiSan − giaVon. */
  lai: number;
  chuaCoGiaVon: boolean;
};

export type LaiSanPhamTheoKenh = KetQuaChe<
  { theoKenh: Map<string, DongLaiSanPham[]> },
  { theoKenh: Map<string, DongLaiSanPhamChe[]> }
>;

/**
 * Chia số nguyên `tong` theo trọng số nguyên ≥ 0 (Σ > 0) bằng phần dư lớn nhất: Σ kết quả = `tong` đúng từng
 * đồng; hoà phần dư ⇒ dòng đứng trước nhận trước. Âm ⇒ chia |tong| rồi đổi dấu. BigInt để tích không tràn 2^53.
 */
export function chiaTheoTrongSo(tong: number, trongSo: readonly number[]): number[] {
  const W = trongSo.reduce((s, w) => s + w, 0);
  if (!Number.isInteger(tong) || trongSo.some((w) => !Number.isInteger(w) || w < 0) || W <= 0) {
    throw new Error("chiaTheoTrongSo: cần tổng nguyên và trọng số nguyên ≥ 0 có Σ > 0");
  }
  const dau = tong < 0 ? -1 : 1;
  const T = BigInt(Math.abs(tong));
  const Wb = BigInt(W);
  const phan = trongSo.map((w, i) => ({ i, nguyen: (T * BigInt(w)) / Wb, du: (T * BigInt(w)) % Wb }));
  let conLai = T - phan.reduce((s, p) => s + p.nguyen, BigInt(0));
  const theoDu = [...phan].sort((a, b) => (a.du === b.du ? a.i - b.i : a.du > b.du ? -1 : 1));
  for (const p of theoDu) {
    if (conLai === BigInt(0)) break;
    p.nguyen += BigInt(1);
    conLai -= BigInt(1);
  }
  return phan.map((p) => (p.nguyen === BigInt(0) ? 0 : dau * Number(p.nguyen)));
}

type DongHang = { quantity: number; unitPrice: number; lineDiscount: number };

/** Trọng số chia cho các dòng của MỘT đơn (xem chú thích đầu file). */
export function trongSoDong(dong: readonly DongHang[]): number[] {
  const giaTri = dong.map((d) => d.unitPrice * d.quantity - d.lineDiscount);
  if (giaTri.every((w) => w >= 0) && giaTri.some((w) => w > 0)) return giaTri;
  const soLuong = dong.map((d) => d.quantity);
  if (soLuong.every((q) => q >= 0) && soLuong.some((q) => q > 0)) return soLuong;
  return dong.map(() => 1);
}

type Gom = Omit<DongLaiSanPham, "sku" | "lai"> & { skuSoLuong: Map<string, number> };

export async function laiSanPhamTheoKenh(
  range: DateRange,
  channelIds: readonly string[],
  quyen: QuyenGiaVon
): Promise<LaiSanPhamTheoKenh> {
  const don = await prisma.order.findMany({
    where: {
      orderedAt: { gte: range.from, lte: endOfDay(range.to) },
      status: { notIn: ["RETURNED", "CANCELLED"] },
      channelId: { in: [...channelIds] },
    },
    orderBy: { id: "asc" },
    select: {
      status: true,
      channelId: true,
      itemsTotal: true,
      discount: true,
      platformFeeEst: true,
      items: {
        orderBy: { id: "asc" },
        select: {
          quantity: true,
          unitPrice: true,
          lineDiscount: true,
          variant: {
            select: {
              sku: true,
              // Nhánh thiếu quyền: `false` ⇒ Prisma KHÔNG đưa cột vào câu SELECT.
              costPrice: quyen.coQuyenGiaVon,
              product: { select: { id: true, name: true } },
            },
          },
        },
      },
    },
  });

  const theoKenh = new Map<string, Map<string, Gom>>(channelIds.map((id) => [id, new Map()]));
  const lay = (kenh: string, id: string, ten: string): Gom => {
    const m = theoKenh.get(kenh) as Map<string, Gom>;
    let g = m.get(id);
    if (!g) {
      g = { productId: id, ten, soLuong: 0, doanhThu: 0, phiSan: 0, giaVon: 0, chuaCoGiaVon: false, skuSoLuong: new Map() };
      m.set(id, g);
    }
    return g;
  };

  for (const o of don) {
    if (!laDonHopLe(o.status)) continue;
    const doanhThuDon = o.itemsTotal - o.discount;
    if (o.items.length === 0) {
      const g = lay(o.channelId, DON_KHONG_DONG_HANG_ID, "Đơn không có dòng hàng");
      g.doanhThu += doanhThuDon;
      g.phiSan += o.platformFeeEst;
      g.chuaCoGiaVon = true;
      continue;
    }
    const w = trongSoDong(o.items);
    const doanhThuDong = chiaTheoTrongSo(doanhThuDon, w);
    const phiDong = chiaTheoTrongSo(o.platformFeeEst, w);
    o.items.forEach((it, i) => {
      const v = it.variant;
      const g = v ? lay(o.channelId, v.product.id, v.product.name) : lay(o.channelId, UNMATCHED_PRODUCT_ID, "SKU không khớp");
      g.soLuong += it.quantity;
      g.doanhThu += doanhThuDong[i];
      g.phiSan += phiDong[i];
      // `select` động (`costPrice: boolean`) ⇒ Prisma khai cột là tuỳ chọn; nhánh che không có cột này.
      const giaVon = quyen.coQuyenGiaVon && v ? (v as { costPrice?: number }).costPrice : undefined;
      if (giaVon) g.giaVon += it.quantity * giaVon;
      else g.chuaCoGiaVon = true;
      if (v) g.skuSoLuong.set(v.sku, (g.skuSoLuong.get(v.sku) ?? 0) + it.quantity);
    });
  }

  // Pick tường minh từng trường — nhánh che không mang phí sàn/giá vốn/lãi ra ngoài.
  const dongChe = (g: Gom): DongLaiSanPhamChe => ({
    productId: g.productId,
    ten: g.ten,
    sku: [...g.skuSoLuong].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? null,
    soLuong: g.soLuong,
    doanhThu: g.doanhThu,
  });
  const dongDay = (g: Gom): DongLaiSanPham => ({
    ...dongChe(g),
    phiSan: g.phiSan,
    giaVon: g.giaVon,
    lai: g.doanhThu - g.phiSan - g.giaVon,
    chuaCoGiaVon: g.chuaCoGiaVon,
  });
  function dung<T extends DongLaiSanPhamChe>(doi: (g: Gom) => T): Map<string, T[]> {
    const ra = new Map<string, T[]>();
    for (const [kenh, m] of theoKenh) {
      ra.set(kenh, [...m.values()].map(doi).sort((a, b) => b.doanhThu - a.doanhThu || a.productId.localeCompare(b.productId)));
    }
    return ra;
  }

  return quyen.coQuyenGiaVon
    ? { coQuyenGiaVon: true, theoKenh: dung(dongDay) }
    : { coQuyenGiaVon: false, theoKenh: dung(dongChe) };
}
