/**
 * Bộ dữ liệu HƯ CẤU cho test tích hợp lớp đọc trang Sản phẩm (DB test). Mọi tên, SKU, giá đều là giả; số lẻ, khác nhau
 * để một số đặt nhầm cửa sổ không trùng hợp.
 *
 * "Bây giờ" = 18/12/2026 12:00 giờ VN ⇒ kỳ tính = 01/12–18/12, kỳ so sánh = 01/11–18/11, 30 ngày = 19/11–18/12,
 * 60 ngày = 20/10–18/12. Có đơn SÁT ngay hai mép của cả bốn cửa sổ (23:59:59 và 00:00:00–00:30 giờ VN, cả 23:59:59,999)
 * — chỗ duy nhất mà SQL gộp có thể lệch `computeProductReport` về biên ngày.
 *
 * Phủ: cả 5 kênh gốc, đơn RETURNED/CANCELLED nằm trong cửa sổ, dòng hàng không khớp biến thể, biến thể giá vốn 0,
 * biến thể hết tồn, sản phẩm không bán, đơn bù (`backfilledFromMirror`, vào doanh thu như đơn thường), và một kênh
 * chỉ có đơn không hợp lệ (không được có nút).
 */
import type { OrderStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export const NOW = new Date("2026-12-18T12:00:00+07:00");
export const KY_TINH = { from: new Date(2026, 11, 1), to: new Date(2026, 11, 18) };
export const KY_SO_SANH = { from: new Date(2026, 10, 1), to: new Date(2026, 10, 18) };

/** Kênh thêm ngoài 5 kênh gốc: chỉ có đơn HUỶ ⇒ không có nút kênh. */
export const KENH_CHI_DON_HUY = "zalo-test";

export type IdBienThe = Record<"v1" | "v2" | "v3" | "v4" | "v5" | "v6", string>;
export type IdSanPham = Record<"p1" | "p2" | "p3" | "p4" | "p5", string>;

/** Các giá vốn bất kỳ, lẻ — dò rò rỉ số nhạy cảm trong test bản che. */
export const GIA_VON = { v1: 30_017, v2: 0, v3: 12_349, v4: 8_123, v5: 25_001, v6: 0 } as const;

/**
 * Thay mã cuid trong chuỗi JSON bằng "<ma>" trước khi dò "có lộ số giá vốn không". Mã sinh ngẫu nhiên có thể tình cờ
 * chứa đúng dãy số đang dò ("cmxzw18350000ga2v…" chứa 35000) ⇒ test đỏ dù không lộ gì. Chỉ bỏ chuỗi có TRỌN dạng cuid
 * trong dấu nháy: giá lộ ở bất kỳ ô số hay ô chữ nào khác vẫn còn nguyên để bắt.
 */
export const boMaNgauNhien = (json: string): string => json.replace(/"c[a-z0-9]{24}"/g, '"<ma>"');

type Khoa = keyof IdBienThe | null;
type Dong = [khoa: Khoa, soLuong: number, donGia: number, giamDong?: number];
type Don = { id: string; kenh: string; status: OrderStatus; luc: string; bu?: boolean; dong: Dong[] };

// Giờ VN; đuôi `.999` ở mép cuối ngày.
const L = (ngay: string, gio: string) => `${ngay}T${gio}+07:00`;

/**
 * Cột `luc` là thời điểm tuyệt đối. Nhóm theo mép để người đọc thấy ngay đơn nào kỳ vọng ở cửa sổ nào:
 *   nay = 01/12 00:00:00 → 18/12 23:59:59,999 · truoc = 01/11 → 18/11 · 30 ngày = 19/11 → 18/12 · 60 ngày = 20/10 → 18/12.
 */
const DON: Don[] = [
  // ── mép kỳ tính (nay) ──
  { id: "SP-N1", kenh: "shopee", status: "COMPLETED", luc: L("2026-12-01", "00:00:00"), dong: [["v1", 2, 33_333, 1_000], ["v3", 1, 20_001]] },
  { id: "SP-N2", kenh: "tiktok", status: "COMPLETED", luc: L("2026-12-01", "00:29:59"), dong: [["v1", 1, 33_333]] },
  { id: "SP-N3", kenh: "shopee", status: "COMPLETED", luc: L("2026-11-30", "23:59:59"), dong: [["v1", 5, 33_333], ["v2", 3, 22_222]] }, // ngay trước mép đầu: KHÔNG thuộc nay, thuộc 30 ngày
  { id: "SP-N4", kenh: "direct", status: "COMPLETED", luc: L("2026-11-30", "23:30:00"), dong: [["v3", 4, 20_001]] },
  { id: "SP-N5", kenh: "website", status: "COMPLETED", luc: L("2026-12-18", "23:59:59.999"), dong: [["v1", 3, 33_333, 7], ["v6", 2, 15_017]] }, // mép cuối kỳ tính (sau `now`) vẫn thuộc nay
  { id: "SP-N6", kenh: "facebook", status: "COMPLETED", luc: L("2026-12-19", "00:00:00"), dong: [["v1", 9, 33_333]] }, // sau mép cuối: ngoài mọi cửa sổ
  { id: "SP-N7", kenh: "shopee", status: "COMPLETED", luc: L("2026-12-10", "10:15:00"), dong: [["v2", 2, 22_222, 3], ["v4", 6, 9_999], [null, 1, 40_000, 2_000]] },
  { id: "SP-N8", kenh: "tiktok", status: "COMPLETED", luc: L("2026-12-17", "20:45:00"), bu: true, dong: [["v4", 2, 9_999], ["v3", 2, 20_001]] },
  { id: "SP-N9", kenh: "direct", status: "SHIPPING", luc: L("2026-12-18", "09:00:00"), dong: [["v2", 1, 22_222], [null, 2, 18_000]] },
  // ── mép kỳ so sánh (truoc) ──
  { id: "SP-T1", kenh: "shopee", status: "COMPLETED", luc: L("2026-11-01", "00:00:00"), dong: [["v1", 4, 33_333], ["v4", 1, 9_999]] },
  { id: "SP-T2", kenh: "tiktok", status: "COMPLETED", luc: L("2026-10-31", "23:59:59"), dong: [["v1", 7, 33_333]] }, // ngay trước mép đầu: ngoài truoc, trong 60 ngày
  { id: "SP-T3", kenh: "direct", status: "COMPLETED", luc: L("2026-11-18", "23:59:59"), dong: [["v3", 3, 20_001, 11]] }, // mép cuối truoc: trong truoc, NGOÀI 30 ngày
  { id: "SP-T4", kenh: "shopee", status: "COMPLETED", luc: L("2026-11-19", "00:00:00"), dong: [["v1", 6, 33_333]] }, // ngay sau mép cuối truoc: ngoài truoc, mép đầu 30 ngày
  { id: "SP-T5", kenh: "website", status: "COMPLETED", luc: L("2026-11-19", "00:20:00"), dong: [["v6", 5, 15_017]] },
  { id: "SP-T6", kenh: "facebook", status: "COMPLETED", luc: L("2026-11-10", "13:00:00"), dong: [["v1", 2, 33_333], ["v2", 1, 22_222]] },
  // ── mép 60 ngày ──
  { id: "SP-S1", kenh: "shopee", status: "COMPLETED", luc: L("2026-10-20", "00:00:00"), dong: [["v1", 8, 33_333]] }, // mép đầu 60 ngày
  { id: "SP-S2", kenh: "tiktok", status: "COMPLETED", luc: L("2026-10-19", "23:59:59"), dong: [["v1", 11, 33_333], ["v6", 4, 15_017]] }, // ngay trước: ngoài MỌI cửa sổ
  { id: "SP-S3", kenh: "direct", status: "COMPLETED", luc: L("2026-10-20", "00:30:00"), dong: [["v2", 3, 22_222]] },
  // ── đơn không hợp lệ nằm trong cửa sổ: không được lọt vào đâu ──
  { id: "SP-X1", kenh: "shopee", status: "RETURNED", luc: L("2026-12-05", "11:00:00"), dong: [["v1", 20, 33_333], ["v4", 10, 9_999]] },
  { id: "SP-X2", kenh: "tiktok", status: "CANCELLED", luc: L("2026-11-10", "09:00:00"), dong: [["v3", 15, 20_001]] },
  { id: "SP-X3", kenh: KENH_CHI_DON_HUY, status: "CANCELLED", luc: L("2026-12-07", "09:00:00"), dong: [["v3", 1, 20_001]] },
  { id: "SP-X4", kenh: "direct", status: "RETURNED", luc: L("2026-12-01", "00:00:00"), dong: [["v6", 30, 15_017]] },
];

export async function seedSoLieuSanPham(): Promise<{ bienThe: IdBienThe; sanPham: IdSanPham }> {
  await prisma.channel.upsert({
    where: { id: KENH_CHI_DON_HUY },
    create: { id: KENH_CHI_DON_HUY, name: "Kênh thử chỉ đơn huỷ", color: "#abcdef", sortOrder: 9 },
    update: {},
  });
  const luc0 = new Date("2026-10-01T00:00:00+07:00");
  // Ngưỡng tồn mặc định là một dòng `Setting` dùng chung cả DB test (test khác có thể để lại số khác) ⇒ bộ dữ liệu tự chốt.
  await prisma.setting.upsert({
    where: { key: "defaultLowStockThreshold" },
    create: { key: "defaultLowStockThreshold", value: "5" },
    update: { value: "5" },
  });
  const sp = async (pancakeId: string, name: string, categoryName: string | null, bt: { sku: string; costPrice: number; stock: number; sellPrice: number; lowStockThreshold?: number }[]) =>
    prisma.product.create({
      data: {
        pancakeId,
        name,
        categoryName,
        syncedAt: luc0,
        variants: { create: bt.map((v, i) => ({ pancakeId: `${pancakeId}-V${i}`, label: `Cỡ ${i + 1}`, syncedAt: luc0, ...v })) },
      },
      include: { variants: { orderBy: { sku: "asc" } } },
    });
  const p1 = await sp("SP-P1", "Áo thun giả A", "Áo", [
    { sku: "GA-1", costPrice: GIA_VON.v1, stock: 12, sellPrice: 33_333 },
    { sku: "GA-2", costPrice: GIA_VON.v2, stock: 40, sellPrice: 22_222 },
  ]);
  const p2 = await sp("SP-P2", "Quần giả B", "Quần", [{ sku: "GB-1", costPrice: GIA_VON.v3, stock: 3, sellPrice: 20_001, lowStockThreshold: 4 }]);
  const p3 = await sp("SP-P3", "Mũ giả C", null, [{ sku: "GC-1", costPrice: GIA_VON.v4, stock: 0, sellPrice: 9_999 }]);
  const p4 = await sp("SP-P4", "Váy giả D", "Váy", [{ sku: "GD-1", costPrice: GIA_VON.v5, stock: 30, sellPrice: 45_000 }]);
  const p5 = await sp("SP-P5", "Tất giả E", "Phụ kiện", [{ sku: "GE-1", costPrice: GIA_VON.v6, stock: 50, sellPrice: 15_017 }]);
  const v = (p: typeof p1) => p.variants.map((x) => x.id);
  const bienThe: IdBienThe = { v1: v(p1)[0], v2: v(p1)[1], v3: v(p2)[0], v4: v(p3)[0], v5: v(p4)[0], v6: v(p5)[0] };

  for (const d of DON) {
    const dong = d.dong;
    const tong = dong.reduce((a, [, q, gia, giam = 0]) => a + q * gia - giam, 0);
    const luc = new Date(d.luc);
    await prisma.order.create({
      data: {
        pancakeId: d.id,
        code: d.id,
        channelId: d.kenh,
        status: d.status,
        orderedAt: luc,
        syncedAt: luc,
        itemsTotal: tong,
        backfilledFromMirror: d.bu ?? false,
        items: {
          create: dong.map(([khoa, soLuong, donGia, giam = 0]) => ({
            variantId: khoa ? bienThe[khoa] : null,
            sku: khoa ? `${khoa}-sku` : "LA-1",
            productName: khoa ? `Hàng giả ${khoa}` : "Hàng lạ",
            quantity: soLuong,
            unitPrice: donGia,
            lineDiscount: giam,
          })),
        },
      },
    });
  }
  return { bienThe, sanPham: { p1: p1.id, p2: p2.id, p3: p3.id, p4: p4.id, p5: p5.id } };
}

export async function donSoLieuSanPham(): Promise<void> {
  await prisma.channel.deleteMany({ where: { id: KENH_CHI_DON_HUY } });
}
