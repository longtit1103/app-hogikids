import type { PrismaClient } from "../../src/generated/prisma/client";

/**
 * Dữ liệu e2e của trang Kênh mới, đặt trong MỘT THÁNG QUÁ KHỨ RIÊNG (03/2025, so cùng kỳ 02/2025) — không spec nào
 * khác ghi vào khoảng này, nên số trên trang chỉ đến từ dữ liệu dưới đây + chi phí định kỳ loader tự sinh (đọc lại
 * bằng `calcPnl` SAU khi trang tải, cùng DB). Mọi bản ghi mang dấu `E2E-KM` / `DAU` để dọn trước + sau.
 *
 * Các số lẻ (giá vốn 61.379 / 47.113, chi phí vận chuyển 43.183…) cố ý không trùng doanh thu/phí sàn/quảng cáo — để
 * phép "bản che không chứa số giá vốn/lợi nhuận/chi phí khác" không xanh/đỏ oan vì trùng số được phép hiện.
 */

export const DAU = "E2E-KM";
export const TU = "2025-03-01";
export const DEN = "2025-03-31";
export const KY = `tu=${TU}&den=${DEN}`;

const GIA_VON_A = 61_379;
const GIA_VON_B = 47_113;
export const CHI_PHI_VAN_CHUYEN = 43_183;

type DonSeed = {
  ma: string;
  kenh: string;
  ngay: string; // yyyy-MM-dd (giờ VN 10:00)
  trangThai: "COMPLETED" | "RETURNED" | "CANCELLED" | "SHIPPING" | "PENDING";
  bienThe: "A" | "B";
  soLuong: number;
  donGia: number;
  /** Giảm giá mỗi đơn vị Pancake báo (gồm cả phần sàn tài trợ). */
  giamMoiSp?: number;
  /** Phần shop chịu trên dòng (≤ soLuong × giamMoiSp) — phần dư là voucher sàn hỗ trợ. */
  giamShopDong?: number;
  voucherShop?: number;
  phiSan?: number;
  phiDonHoan?: number;
};

const DON: DonSeed[] = [
  // Shopee: có voucher shop + voucher sàn hỗ trợ (giảm 10.000/sp, shop chịu 5.000/dòng ⇒ sàn hỗ trợ 15.000/đơn).
  ...[3, 7, 12, 19].map((d, i) => ({
    ma: `S${i}`, kenh: "shopee", ngay: `2025-03-${String(d).padStart(2, "0")}`, trangThai: "COMPLETED" as const,
    bienThe: "A" as const, soLuong: 2, donGia: 150_000, giamMoiSp: 10_000, giamShopDong: 5_000, voucherShop: 7_000, phiSan: 31_000,
  })),
  { ma: "S-HOAN", kenh: "shopee", ngay: "2025-03-14", trangThai: "RETURNED", bienThe: "A", soLuong: 1, donGia: 150_000, phiSan: 15_000, phiDonHoan: 9_000 },
  { ma: "S-HUY", kenh: "shopee", ngay: "2025-03-15", trangThai: "CANCELLED", bienThe: "A", soLuong: 1, donGia: 150_000 },
  { ma: "S-GIAO", kenh: "shopee", ngay: "2025-03-28", trangThai: "SHIPPING", bienThe: "A", soLuong: 1, donGia: 150_000, phiSan: 15_500 },
  // TikTok: lãi mỏng, có quảng cáo lớn.
  ...[4, 9, 21].map((d, i) => ({
    ma: `T${i}`, kenh: "tiktok", ngay: `2025-03-${String(d).padStart(2, "0")}`, trangThai: "COMPLETED" as const,
    bienThe: "B" as const, soLuong: 1, donGia: 200_000, phiSan: 26_000,
  })),
  { ma: "T-HUY", kenh: "tiktok", ngay: "2025-03-22", trangThai: "CANCELLED", bienThe: "B", soLuong: 1, donGia: 200_000 },
  // Bán trực tiếp: không phí sàn.
  ...[5, 25].map((d, i) => ({
    ma: `D${i}`, kenh: "direct", ngay: `2025-03-${String(d).padStart(2, "0")}`, trangThai: "COMPLETED" as const,
    bienThe: "A" as const, soLuong: 1, donGia: 180_000,
  })),
  // Kỳ so sánh 02/2025.
  ...[3, 10].map((d, i) => ({
    ma: `S-TRUOC${i}`, kenh: "shopee", ngay: `2025-02-${String(d).padStart(2, "0")}`, trangThai: "COMPLETED" as const,
    bienThe: "A" as const, soLuong: 2, donGia: 150_000, phiSan: 29_000,
  })),
  { ma: "T-TRUOC", kenh: "tiktok", ngay: "2025-02-08", trangThai: "COMPLETED", bienThe: "B", soLuong: 1, donGia: 200_000, phiSan: 25_000 },
];

const ngayVn = (iso: string) => new Date(`${iso}T10:00:00+07:00`);

export async function donDuLieuKenhMoi(db: PrismaClient): Promise<void> {
  await db.order.deleteMany({ where: { pancakeId: { startsWith: `${DAU}-DON-` } } });
  await db.expense.deleteMany({ where: { description: { startsWith: DAU } } });
  await db.thuNhap.deleteMany({ where: { description: { startsWith: DAU } } });
  await db.variant.deleteMany({ where: { pancakeId: { startsWith: `${DAU}-BT-` } } });
  await db.product.deleteMany({ where: { pancakeId: `${DAU}-SP` } });
}

/** Ghi bộ dữ liệu (idempotent: dọn trước). Trả id đơn Shopee có voucher sàn hỗ trợ (mở ngăn kéo đơn). */
export async function seedKenhMoi(db: PrismaClient): Promise<{ idDonVoucherSan: string }> {
  await donDuLieuKenhMoi(db);
  const bayGio = new Date();
  const sp = await db.product.create({ data: { pancakeId: `${DAU}-SP`, name: `${DAU} Bộ đồ thử`, syncedAt: bayGio } });
  const bienThe: Record<"A" | "B", { id: string; sku: string }> = {
    A: await db.variant.create({
      data: { pancakeId: `${DAU}-BT-A`, productId: sp.id, sku: `${DAU}-A`, label: "A", sellPrice: 150_000, stock: 5, costPrice: GIA_VON_A, syncedAt: bayGio },
      select: { id: true, sku: true },
    }),
    B: await db.variant.create({
      data: { pancakeId: `${DAU}-BT-B`, productId: sp.id, sku: `${DAU}-B`, label: "B", sellPrice: 200_000, stock: 5, costPrice: GIA_VON_B, syncedAt: bayGio },
      select: { id: true, sku: true },
    }),
  };

  let idDonVoucherSan = "";
  for (const d of DON) {
    const bt = bienThe[d.bienThe];
    const giamShopDong = d.giamShopDong ?? 0;
    const don = await db.order.create({
      data: {
        pancakeId: `${DAU}-DON-${d.ma}`,
        code: `${DAU}-${d.ma}`,
        channelId: d.kenh,
        status: d.trangThai,
        orderedAt: ngayVn(d.ngay),
        itemsTotal: d.soLuong * d.donGia - giamShopDong,
        discount: d.voucherShop ?? 0,
        platformFeeEst: d.phiSan ?? 0,
        returnedFee: d.phiDonHoan ?? 0,
        syncedAt: bayGio,
        raw: { items: [{ quantity: d.soLuong, discount_each_product: d.giamMoiSp ?? 0, variation_info: { display_id: bt.sku } }] },
        items: {
          create: { variantId: bt.id, sku: bt.sku, productName: `${DAU} Bộ đồ thử`, quantity: d.soLuong, unitPrice: d.donGia, lineDiscount: giamShopDong },
        },
      },
      select: { id: true },
    });
    if (d.ma === "S0") idDonVoucherSan = don.id;
  }

  const cp = (ngay: string, categoryId: string, amount: number, channelId: string | null, adsSource: string | null = null) => ({
    date: ngayVn(ngay), categoryId, amount, channelId, adsSource, description: `${DAU} ${categoryId}`,
  });
  await db.expense.createMany({
    data: [
      cp("2025-03-06", "ads", 120_000, "shopee"),
      cp("2025-03-08", "ads", 210_000, "tiktok", "TIKTOK_ADS"),
      cp("2025-03-10", "ads", 55_000, "facebook", "META"), // kênh chỉ có chi phí (không đơn)
      cp("2025-03-11", "shipping", CHI_PHI_VAN_CHUYEN, "shopee"),
      cp("2025-03-02", "fixed", 500_000, null),
      cp("2025-03-20", "interest", 30_000, null),
      cp("2025-03-18", "other", 12_000, null), // chi phí không gắn kênh nào
      cp("2025-03-16", "purchase", 999_000, null), // nhập hàng: dòng tiền, KHÔNG vào Lãi/Lỗ
      cp("2025-02-12", "ads", 80_000, "shopee"),
    ],
  });
  await db.thuNhap.create({ data: { date: ngayVn("2025-03-26"), kind: "LAI_TIET_KIEM", amount: 17_000, description: `${DAU} lãi tiết kiệm` } });
  return { idDonVoucherSan };
}
