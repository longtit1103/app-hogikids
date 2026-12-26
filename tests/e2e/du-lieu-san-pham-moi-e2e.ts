import type { PrismaClient } from "../../src/generated/prisma/client";

/**
 * Dữ liệu e2e của trang Sản phẩm mới. KHÁC trang Kênh (tháng quá khứ cố định): các tín hiệu "còn bán được", "sắp hết",
 * "tồn đọng", "không bán 30/60 ngày" của trang tính theo 30/60 ngày gần nhất TÍNH TỪ HÔM NAY, nên đơn ở đây đặt theo
 * SỐ NGÀY TRƯỚC HÔM NAY (giờ VN, 10:00) chứ không theo ngày dương lịch cố định.
 *
 * Mọi bản ghi mang dấu `E2E-SPM` (tên sản phẩm, SKU, mã đơn) để dọn trước + sau và để spec lọc `?q=E2E-SPM` ra đúng
 * tập của mình — DB e2e còn dữ liệu của spec khác nên số toàn trang (thẻ số, số đỏ thanh bên) KHÔNG dùng làm đáp án
 * tuyệt đối. Các số lẻ của giá vốn (…011, …017) cố ý không trùng giá bán/doanh thu để phép "không lộ giá vốn" không
 * xanh oan vì trùng số được phép hiện.
 *
 * Kỳ xem của spec = 19 ngày liền trước hôm nay (`KY`): đơn trong kỳ nằm ở 2–18 ngày trước; đơn của "Nơ" ở 45 ngày
 * trước (ngoài kỳ, ngoài 30 ngày, trong 60 ngày) để có nhãn "Không bán 30 ngày".
 */

export const DAU = "E2E-SPM";
export const TIEN_TO_TEN = `${DAU} `;

export type KenhBan = "shopee" | "tiktok" | "direct" | "facebook" | "website";
export const CAC_KENH: readonly KenhBan[] = ["shopee", "tiktok", "direct", "facebook", "website"];
const KENH_E2E = [
  { id: "shopee", name: "Shopee", color: "#cc785c", platformFeePct: 10, paymentFeePct: 2.5, sortOrder: 1 },
  { id: "tiktok", name: "TikTok Shop", color: "#141413", platformFeePct: 6, paymentFeePct: 2, sortOrder: 2 },
  { id: "facebook", name: "Facebook/Instagram", color: "#5db8a6", platformFeePct: 0, paymentFeePct: 0, sortOrder: 3 },
  { id: "website", name: "Website/Khác", color: "#e8a55a", platformFeePct: 0, paymentFeePct: 0, sortOrder: 4 },
  { id: "direct", name: "Bán trực tiếp", color: "#6a8fd8", platformFeePct: 0, paymentFeePct: 0, sortOrder: 5 },
];

type MaSeed = { khoa: string; sku: string; nhan: string; giaBan: number; giaVon: number; ton: number };
type SanPhamSeed = { khoa: string; ten: string; danhMuc: string; ma: MaSeed[] };
type DonSeed = { ma: string; kenh: KenhBan; truocNgay: number; khoaMa: string; soLuong: number; giamDong?: number };

export const SAN_PHAM: SanPhamSeed[] = [
  {
    khoa: "ao", ten: `${TIEN_TO_TEN}Áo bán chạy`, danhMuc: `${TIEN_TO_TEN}Áo`,
    ma: [
      { khoa: "A1", sku: `${DAU}-A1`, nhan: "Cỡ S", giaBan: 200_000, giaVon: 80_011, ton: 120 },
      { khoa: "A2", sku: `${DAU}-A2`, nhan: "Cỡ M", giaBan: 220_000, giaVon: 90_017, ton: 80 },
    ],
  },
  { khoa: "quan", ten: `${TIEN_TO_TEN}Quần sắp hết`, danhMuc: `${TIEN_TO_TEN}Quần`, ma: [{ khoa: "B1", sku: `${DAU}-B1`, nhan: "Mặc định", giaBan: 150_000, giaVon: 60_013, ton: 3 }] },
  { khoa: "vay", ten: `${TIEN_TO_TEN}Váy đã hết hàng`, danhMuc: `${TIEN_TO_TEN}Váy`, ma: [{ khoa: "D1", sku: `${DAU}-D1`, nhan: "Mặc định", giaBan: 300_000, giaVon: 120_019, ton: 0 }] },
  { khoa: "mu", ten: `${TIEN_TO_TEN}Mũ hết tồn không bán`, danhMuc: `${TIEN_TO_TEN}Phụ kiện`, ma: [{ khoa: "E1", sku: `${DAU}-E1`, nhan: "Mặc định", giaBan: 80_000, giaVon: 20_023, ton: 0 }] },
  { khoa: "tat", ten: `${TIEN_TO_TEN}Tất tồn đọng`, danhMuc: `${TIEN_TO_TEN}Phụ kiện`, ma: [{ khoa: "F1", sku: `${DAU}-F1`, nhan: "Mặc định", giaBan: 30_000, giaVon: 10_029, ton: 50 }] },
  {
    khoa: "khan", ten: `${TIEN_TO_TEN}Khăn chưa có giá vốn`, danhMuc: `${TIEN_TO_TEN}Phụ kiện`,
    ma: [
      { khoa: "C1", sku: `${DAU}-C1`, nhan: "Đỏ", giaBan: 90_000, giaVon: 0, ton: 20 },
      { khoa: "C2", sku: `${DAU}-C2`, nhan: "Xanh", giaBan: 90_000, giaVon: 0, ton: 0 },
    ],
  },
  { khoa: "gang", ten: `${TIEN_TO_TEN}Găng bán lỗ`, danhMuc: `${TIEN_TO_TEN}Phụ kiện`, ma: [{ khoa: "G1", sku: `${DAU}-G1`, nhan: "Mặc định", giaBan: 50_000, giaVon: 70_031, ton: 8 }] },
  { khoa: "no", ten: `${TIEN_TO_TEN}Nơ chưa bán trong kỳ`, danhMuc: `${TIEN_TO_TEN}Phụ kiện`, ma: [{ khoa: "H1", sku: `${DAU}-H1`, nhan: "Mặc định", giaBan: 40_000, giaVon: 15_037, ton: 10 }] },
];

/** `truocNgay` = số ngày trước hôm nay (giờ VN). Kỳ xem = ngày −19 … −1; riêng đơn "Nơ" ở −45. */
const DON: DonSeed[] = [
  // Áo: 25 cái ở 5 kênh (đủ shopee, tiktok, direct, facebook, website — ca "Σ kênh = tất cả").
  { ma: "AO1", kenh: "shopee", truocNgay: 2, khoaMa: "A1", soLuong: 4, giamDong: 10_000 },
  { ma: "AO2", kenh: "shopee", truocNgay: 9, khoaMa: "A1", soLuong: 6 },
  { ma: "AO3", kenh: "shopee", truocNgay: 5, khoaMa: "A2", soLuong: 2 },
  { ma: "AO4", kenh: "tiktok", truocNgay: 4, khoaMa: "A1", soLuong: 3 },
  { ma: "AO5", kenh: "tiktok", truocNgay: 11, khoaMa: "A1", soLuong: 4 },
  { ma: "AO6", kenh: "direct", truocNgay: 6, khoaMa: "A2", soLuong: 3 },
  { ma: "AO7", kenh: "facebook", truocNgay: 8, khoaMa: "A1", soLuong: 2 },
  { ma: "AO8", kenh: "website", truocNgay: 14, khoaMa: "A2", soLuong: 1 },
  // Quần: 30 cái, tồn 3 ⇒ ≈ 3 ngày (sắp hết).
  { ma: "QU1", kenh: "shopee", truocNgay: 3, khoaMa: "B1", soLuong: 10 },
  { ma: "QU2", kenh: "shopee", truocNgay: 10, khoaMa: "B1", soLuong: 10 },
  { ma: "QU3", kenh: "tiktok", truocNgay: 7, khoaMa: "B1", soLuong: 10 },
  // Váy: đã hết hàng nhưng còn bán trong kỳ.
  { ma: "VA1", kenh: "shopee", truocNgay: 15, khoaMa: "D1", soLuong: 5 },
  // Khăn: hai mã đều chưa có giá vốn; C1 bán trong 7 ngày gần nhất, C2 chỉ bán ở 12 ngày trước.
  { ma: "KH1", kenh: "shopee", truocNgay: 3, khoaMa: "C1", soLuong: 4 },
  { ma: "KH2", kenh: "tiktok", truocNgay: 12, khoaMa: "C2", soLuong: 2 },
  // Găng: giá bán thấp hơn giá vốn.
  { ma: "GA1", kenh: "direct", truocNgay: 5, khoaMa: "G1", soLuong: 4 },
  // Nơ: chỉ bán ở 45 ngày trước (ngoài kỳ, ngoài 30 ngày) ⇒ "Không bán 30 ngày", không phải tồn đọng.
  { ma: "NO1", kenh: "shopee", truocNgay: 45, khoaMa: "H1", soLuong: 1 },
];

const NGAY_KY_TU = 19;
const NGAY_KY_DEN = 1;

/** Ngày dương lịch giờ VN, cách hôm nay `n` ngày về trước (yyyy-MM-dd). Không phụ thuộc múi giờ của tiến trình. */
export function ngayVnTruoc(n: number): string {
  const homNay = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });
  const [y, m, d] = homNay.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d - n)).toISOString().slice(0, 10);
}

export const kyXem = () => ({ tu: ngayVnTruoc(NGAY_KY_TU), den: ngayVnTruoc(NGAY_KY_DEN) });
/** Chuỗi query kỳ của spec: `tu=…&den=…`. Hàm (không hằng) vì phụ thuộc ngày chạy. */
export const kyQuery = () => {
  const k = kyXem();
  return `tu=${k.tu}&den=${k.den}`;
};

const gioVn = (iso: string) => new Date(`${iso}T10:00:00+07:00`);

export async function donDuLieuSanPhamMoi(db: PrismaClient): Promise<void> {
  await db.order.deleteMany({ where: { pancakeId: { startsWith: `${DAU}-DON-` } } });
  await db.variant.deleteMany({ where: { pancakeId: { startsWith: `${DAU}-BT-` } } });
  await db.product.deleteMany({ where: { pancakeId: { startsWith: `${DAU}-SP-` } } });
}

export type KetQuaSeedSanPhamMoi = { idSanPham: Record<string, string>; idMa: Record<string, string> };

/** Ghi bộ dữ liệu (idempotent: dọn trước). Trả id sản phẩm / mã theo khoá ngắn (`ao`, `A1`…). */
export async function seedSanPhamMoi(db: PrismaClient): Promise<KetQuaSeedSanPhamMoi> {
  await donDuLieuSanPhamMoi(db);
  // Đủ 5 kênh để đơn gắn được (khoá ngoại); không đụng kênh đã có (update rỗng) — DB e2e dùng chung với spec khác.
  for (const k of KENH_E2E) await db.channel.upsert({ where: { id: k.id }, create: k, update: {} });
  const bayGio = new Date();
  const idSanPham: Record<string, string> = {};
  const idMa: Record<string, string> = {};
  const giaMa: Record<string, MaSeed & { ten: string }> = {};
  for (const sp of SAN_PHAM) {
    const p = await db.product.create({
      data: { pancakeId: `${DAU}-SP-${sp.khoa}`, name: sp.ten, categoryName: sp.danhMuc, syncedAt: bayGio },
      select: { id: true },
    });
    idSanPham[sp.khoa] = p.id;
    for (const m of sp.ma) {
      const v = await db.variant.create({
        data: { pancakeId: `${DAU}-BT-${m.khoa}`, productId: p.id, sku: m.sku, label: m.nhan, sellPrice: m.giaBan, stock: m.ton, costPrice: m.giaVon, syncedAt: bayGio },
        select: { id: true },
      });
      idMa[m.khoa] = v.id;
      giaMa[m.khoa] = { ...m, ten: sp.ten };
    }
  }
  for (const d of DON) {
    const m = giaMa[d.khoaMa];
    const giam = d.giamDong ?? 0;
    await db.order.create({
      data: {
        pancakeId: `${DAU}-DON-${d.ma}`,
        code: `${DAU}-${d.ma}`,
        channelId: d.kenh,
        status: "COMPLETED",
        orderedAt: gioVn(ngayVnTruoc(d.truocNgay)),
        itemsTotal: d.soLuong * m.giaBan - giam,
        syncedAt: bayGio,
        items: { create: { variantId: idMa[d.khoaMa], sku: m.sku, productName: m.ten, quantity: d.soLuong, unitPrice: m.giaBan, lineDiscount: giam } },
      },
    });
  }
  return { idSanPham, idMa };
}

// ───────────────────────── Đáp án tính độc lập từ chính dữ liệu seed ─────────────────────────

export type SoSanPham = {
  khoa: string;
  ten: string;
  daBan: number;
  doanhThu: number;
  giaVonKy: number;
  /** null = sản phẩm chưa bán trong kỳ (lãi "—"). */
  lai: number | null;
  /** Có mã đã bán trong kỳ mà giá vốn 0 ⇒ lãi đang tính dư. */
  laiChuaDu: boolean;
  bien: number | null;
  ton: number;
  /** Số cái bán 30 ngày gần nhất (mọi kênh) ⇒ tốc độ = ÷30. */
  ban30: number;
};

/** Chỉ tính đơn trong kỳ xem (−19…−1 ngày) cho `kenh` (không truyền = mọi kênh); tồn/ban30 luôn mọi kênh. */
export function soSanPham(kenh?: KenhBan): SoSanPham[] {
  const mapMa = new Map(SAN_PHAM.flatMap((sp) => sp.ma.map((m) => [m.khoa, { m, sp }] as const)));
  return SAN_PHAM.map((sp) => {
    const dong = DON.filter((d) => mapMa.get(d.khoaMa)!.sp.khoa === sp.khoa);
    const trongKy = dong.filter((d) => d.truocNgay >= NGAY_KY_DEN && d.truocNgay <= NGAY_KY_TU && (!kenh || d.kenh === kenh));
    const daBan = trongKy.reduce((s, d) => s + d.soLuong, 0);
    const doanhThu = trongKy.reduce((s, d) => s + d.soLuong * mapMa.get(d.khoaMa)!.m.giaBan - (d.giamDong ?? 0), 0);
    const giaVonKy = trongKy.reduce((s, d) => s + d.soLuong * mapMa.get(d.khoaMa)!.m.giaVon, 0);
    const laiChuaDu = trongKy.some((d) => mapMa.get(d.khoaMa)!.m.giaVon === 0);
    return {
      khoa: sp.khoa,
      ten: sp.ten,
      daBan,
      doanhThu,
      giaVonKy,
      lai: daBan > 0 ? doanhThu - giaVonKy : null,
      laiChuaDu,
      bien: daBan > 0 && doanhThu > 0 ? (doanhThu - giaVonKy) / doanhThu : null,
      ton: sp.ma.reduce((s, m) => s + m.ton, 0),
      ban30: dong.filter((d) => d.truocNgay >= 0 && d.truocNgay <= 29).reduce((s, d) => s + d.soLuong, 0),
    };
  });
}

/** Số ngày còn bán được theo luật spec §3.11: tồn ÷ (ban30 ÷ 30), làm tròn xuống; hết tồn mà không bán = null ("—"). */
export function soNgayConBan(s: SoSanPham): number | null | "vo-han" {
  if (s.ban30 === 0) return s.ton <= 0 ? null : "vo-han";
  return Math.floor((s.ton * 30) / s.ban30);
}
