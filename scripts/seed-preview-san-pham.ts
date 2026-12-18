/**
 * DỮ LIỆU XEM THỬ trang Sản phẩm (`/san-pham`) — 26 sản phẩm HƯ CẤU bám đúng bộ số bản mẫu đã duyệt
 * (`docs/design-spec/san-pham-redesign-261218/`), 60 ngày bán gần nhất tính từ hôm nay (ngày 59 = hôm nay), đủ 15 ca
 * của bản mẫu (bán chạy · sắp hết · đã hết nhưng 30 ngày có bán · tồn đọng · bán chậm · thiếu giá vốn một số mã · chưa có
 * giá vốn và chưa bán · giá vốn ≠ Pancake · bán lỗ · một mã · tám mã · sản phẩm mới · tên rất dài · một kênh · kỳ này giảm
 * mạnh) và đủ 5 kênh (Shopee, TikTok, Bán trực tiếp có đơn; Facebook, Website không có đơn).
 *
 * Số bán sinh bằng CÙNG thuật toán + hạt giống với bản mẫu (`seed-preview-san-pham/sinh-ban-san-pham-xem-thu.ts`) rồi
 * ghi thành đơn thật: mỗi (mã, kênh, ngày) có bán là MỘT đơn COMPLETED một dòng hàng, `unitPrice` = giá bán,
 * `lineDiscount` = giảm giá dòng shop chịu, `itemsTotal` = doanh thu. Giá vốn Pancake của các mã lệch/để trống ghi vào kho
 * thô `RawPancakeProduct` của shop kho (đúng nguồn màn "lệch Pancake" đọc). Tồn, ngưỡng, giá vốn ghi vào `Variant`.
 *
 * Để chạy lại ra ĐÚNG bộ số bản mẫu ở kỳ "Tháng này" thì chạy vào ngày bản mẫu giả định (18/12/2026), hoặc chọn kỳ
 * tuỳ chọn 1–18/12 — vào ngày khác các ngày lùi theo hôm nay nên số kỳ lệch ngày dương lịch nhưng vẫn đủ ca.
 *
 * KHÔNG BAO GIỜ chạy trên DB thật: rào tên DB `*_test` / `*_dev_local` (dùng chung rào của seed Tài chính) chạy TRƯỚC mọi
 * lời gọi Prisma. Seed XOÁ đơn + sản phẩm + kho thô sản phẩm của DB đích rồi ghi lại từ đầu (chạy lại ra y hệt — RNG tất
 * định); không đụng chi phí, dòng tiền, tài khoản chủ shop.
 *
 * Chạy (DB local, sau `npx prisma db seed` để có kênh/danh mục/tài khoản chủ shop):
 *   DATABASE_URL="<…/hogikids_dev_local?schema=app>" npx tsx scripts/seed-preview-san-pham.ts
 * Tuỳ chọn tạo hai tài khoản nhân viên xem thử (cả hai đặt cùng lúc tên + mật khẩu):
 *   XEM_THU_EMAIL_DAY_DU / XEM_THU_MAT_KHAU_DAY_DU      — có quyền giá vốn & lợi nhuận
 *   XEM_THU_EMAIL_THIEU_GIA_VON / XEM_THU_MAT_KHAU_THIEU_GIA_VON — thiếu quyền giá vốn (xem bản che)
 */
import { createHash } from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";

import type { Prisma, PrismaClient } from "../src/generated/prisma/client";
import { hashPassword } from "../src/lib/password";
import { chuanHoaQuyen, type Quyen } from "../src/lib/quyen/danh-muc-quyen";
import { taoPrismaClient } from "../src/lib/tao-prisma-client";

import { kiemDbXemThu } from "./seed-preview-tai-chinh";
import { sinhSanPhamXemThu, type MaXemThu, type SanPhamXemThu } from "./seed-preview-san-pham/sinh-ban-san-pham-xem-thu";
import { KENH_BAN, N_NGAY, TI_LE_PHI_SAN, type KenhBan } from "./seed-preview-san-pham/tham-so-san-pham-xem-thu";

const KENH_HE_THONG = ["shopee", "tiktok", "facebook", "website", "direct"] as const;
const MOT_NGAY = 86_400_000;
const LO = 500;
/** Mã shop HƯ CẤU — chỉ ghi khi DB chưa khai; không đè mã shop đã có (kể cả bộ số xem thử khác). */
const SHOP_HU_CAU: Record<string, string> = {
  pancakeShopIdKho: "900000001",
  pancakeShopIdShopee: "900000002",
  pancakeShopIdTiktok: "900000003",
  tiktokShopShopId: "900000004",
};
const TIEN_TO_MA_DON: Record<KenhBan, string> = { shopee: "SPE", tiktok: "TTK", direct: "BTT" };
const QUYEN_THIEU_GIA_VON: Quyen[] = ["tong-quan:xem", "san-pham:xem", "san-pham:sua", "ton-kho:xem", "xuat-du-lieu"];
const QUYEN_DAY_DU: Quyen[] = [...QUYEN_THIEU_GIA_VON, "gia-von-loi-nhuan:xem"];

const idBienThe = (sku: string) => `xs-v-${sku}`;
const hai = (n: number) => String(n).padStart(2, "0");

/** Thời điểm đơn của chỉ số ngày `d` (0..59, 59 = hôm nay giờ VN): 10:00, riêng hôm nay kẹp về trước `now`. */
export function thoiDiemDon(now: Date, d: number): Date {
  const homNayVn = new Date(now.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
  const muoiGio = Date.parse(`${homNayVn}T10:00:00+07:00`) - (N_NGAY - 1 - d) * MOT_NGAY;
  return new Date(d === N_NGAY - 1 ? Math.min(muoiGio, now.getTime() - 60_000) : muoiGio);
}

/** Xoá dữ liệu mà bộ số này sở hữu (con → cha theo khoá ngoại). Không đụng chi phí, dòng tiền, tài khoản. */
async function xoaDuLieuSanPham(db: PrismaClient): Promise<void> {
  await db.orderItem.deleteMany();
  await db.order.deleteMany();
  await db.variant.deleteMany();
  await db.product.deleteMany();
  await db.rawPancakeProduct.deleteMany({ where: { externalId: { startsWith: "xs-" } } });
}

async function ghiTheoLo<T>(ds: readonly T[], ghi: (lo: T[]) => Promise<unknown>): Promise<void> {
  for (let i = 0; i < ds.length; i += LO) await ghi(ds.slice(i, i + LO));
}

/** Đảm bảo mã shop Pancake trong `Setting` (để màn lệch Pancake đọc được kho thô); trả mã shop kho. */
async function damBaoMaShop(db: PrismaClient): Promise<string> {
  for (const [key, value] of Object.entries(SHOP_HU_CAU)) {
    await db.setting.upsert({ where: { key }, create: { key, value }, update: {} });
  }
  const kho = await db.setting.findUniqueOrThrow({ where: { key: "pancakeShopIdKho" } });
  return kho.value;
}

function banGhiSanPham(sp: SanPhamXemThu, now: Date): { sanPham: Prisma.ProductCreateManyInput; bienThe: Prisma.VariantCreateManyInput[] } {
  return {
    sanPham: { id: `xs-p-${sp.khoa}`, pancakeId: `XS-P-${sp.khoa}`, name: sp.ten, code: sp.khoa.toUpperCase(), categoryName: sp.danhMuc, syncedAt: now },
    bienThe: sp.ma.map((m) => ({
      id: idBienThe(m.sku),
      pancakeId: `XS-V-${m.sku}`,
      productId: `xs-p-${sp.khoa}`,
      sku: m.sku,
      label: m.nhan,
      sellPrice: m.giaBan,
      stock: m.ton,
      costPrice: m.giaVon,
      lowStockThreshold: m.nguong,
      syncedAt: now,
    })),
  };
}

/** Một bản ghi kho thô cho mỗi sản phẩm: giá nhập trung bình Pancake từng mã (0 = Pancake chưa khai). */
function banGhiKhoTho(sp: SanPhamXemThu, shopKho: string, now: Date): Prisma.RawPancakeProductCreateManyInput {
  const payload = {
    id: `XS-P-${sp.khoa}`,
    name: sp.ten,
    variations: sp.ma.map((m) => ({ id: `XS-V-${m.sku}`, display_id: m.sku, average_imported_price: m.giaVonPancake ?? 0, last_imported_price: 0 })),
  };
  return {
    shopId: shopKho,
    externalId: `xs-${sp.khoa}`,
    payloadHash: createHash("md5").update(JSON.stringify(payload)).digest("hex"),
    payload,
    fetchedAt: now,
  };
}

/** Đơn + dòng hàng của MỘT mã: mỗi (kênh, ngày) có bán là một đơn COMPLETED một dòng hàng. */
function donCuaMa(sp: SanPhamXemThu, m: MaXemThu, now: Date): { don: Prisma.OrderCreateManyInput[]; dong: Prisma.OrderItemCreateManyInput[] } {
  const don: Prisma.OrderCreateManyInput[] = [];
  const dong: Prisma.OrderItemCreateManyInput[] = [];
  for (const kenh of KENH_BAN) {
    m.banTheoNgay[kenh].forEach((x, d) => {
      if (x.soLuong <= 0) return;
      const luc = thoiDiemDon(now, d);
      const vn = new Date(luc.getTime() + 7 * 3600_000);
      const ngayMa = `${String(vn.getUTCFullYear()).slice(2)}${hai(vn.getUTCMonth() + 1)}${hai(vn.getUTCDate())}`;
      const id = `xs-o-${m.sku}-${kenh}-${d}`;
      don.push({
        id,
        pancakeId: `XS-${m.sku}-${kenh}-${d}`,
        code: `${TIEN_TO_MA_DON[kenh]}${ngayMa}-${m.sku}`,
        channelId: kenh,
        status: "COMPLETED",
        orderedAt: luc,
        statusChangedAt: luc,
        customerName: null,
        itemsTotal: x.doanhThu,
        discount: 0,
        platformFeeEst: Math.round(x.doanhThu * TI_LE_PHI_SAN[kenh]),
        returnedFee: 0,
        paidAtShop: kenh === "direct" ? x.doanhThu : 0,
        backfilledFromMirror: false,
        syncedAt: now,
        raw: { xemThu: true },
      });
      dong.push({
        id: `${id}-0`,
        orderId: id,
        variantId: idBienThe(m.sku),
        sku: m.sku,
        productName: `${sp.ten} · ${m.nhan}`,
        quantity: x.soLuong,
        unitPrice: m.giaBan,
        lineDiscount: Math.max(0, x.soLuong * m.giaBan - x.doanhThu),
      });
    });
  }
  return { don, dong };
}

/** Ghi toàn bộ bộ số xem thử vào `prisma` (DB đã có kênh hệ thống). */
export async function seedPreviewSanPham(prisma: PrismaClient, now: Date): Promise<void> {
  const soKenh = await prisma.channel.count({ where: { id: { in: [...KENH_HE_THONG] } } });
  if (soKenh < KENH_HE_THONG.length) throw new Error("Thiếu kênh hệ thống — chạy `npx prisma db seed` trước.");

  await xoaDuLieuSanPham(prisma);
  // Đủ 5 kênh đều bật: Facebook/Website không đơn ⇒ chọn kênh đó thấy trạng thái trống, không báo lỗi.
  await prisma.channel.updateMany({ where: { id: { in: [...KENH_HE_THONG] } }, data: { isActive: true } });
  const shopKho = await damBaoMaShop(prisma);

  const sanPham = sinhSanPhamXemThu();
  const dsSanPham: Prisma.ProductCreateManyInput[] = [];
  const dsBienThe: Prisma.VariantCreateManyInput[] = [];
  const dsKhoTho: Prisma.RawPancakeProductCreateManyInput[] = [];
  const dsDon: Prisma.OrderCreateManyInput[] = [];
  const dsDong: Prisma.OrderItemCreateManyInput[] = [];
  for (const sp of sanPham) {
    const bg = banGhiSanPham(sp, now);
    dsSanPham.push(bg.sanPham);
    dsBienThe.push(...bg.bienThe);
    dsKhoTho.push(banGhiKhoTho(sp, shopKho, now));
    for (const m of sp.ma) {
      const d = donCuaMa(sp, m, now);
      dsDon.push(...d.don);
      dsDong.push(...d.dong);
    }
  }
  await prisma.product.createMany({ data: dsSanPham });
  await prisma.variant.createMany({ data: dsBienThe });
  await prisma.rawPancakeProduct.createMany({ data: dsKhoTho });
  await ghiTheoLo(dsDon, (lo) => prisma.order.createMany({ data: lo }));
  await ghiTheoLo(dsDong, (lo) => prisma.orderItem.createMany({ data: lo }));
}

/** Đuôi email duy nhất được phép cho tài khoản xem thử — địa chỉ ví dụ, không bao giờ là hộp thư thật của ai. */
export const DUOI_EMAIL_XEM_THU = "@example.com";

/** Chuẩn hoá + kiểm email xem thử (đuôi `@example.com`); ném khi không đạt. Gọi sớm ở `main` để dừng TRƯỚC khi seed xoá gì. */
export function kiemEmailXemThu(email: string): string {
  const e = email.trim().toLowerCase();
  if (!e.endsWith(DUOI_EMAIL_XEM_THU) || e.length === DUOI_EMAIL_XEM_THU.length) {
    throw new Error(`Email tài khoản xem thử phải có đuôi ${DUOI_EMAIL_XEM_THU} (nhận "${e}") — từ chối để không đụng tài khoản thật.`);
  }
  return e;
}

/**
 * Tạo (hoặc tạo lại) một tài khoản nhân viên xem thử — bộ quyền đi qua `chuanHoaQuyen` y như form quản trị.
 * Chỉ nhận email đuôi `@example.com` và KHÔNG BAO GIỜ đụng tài khoản chủ shop: đặt nhầm biến môi trường thành email chủ
 * shop thì dừng có báo lỗi chứ không xoá/hạ vai tài khoản đó (xoá chỉ áp cho dòng vai nhân viên, kiểm trong cùng giao dịch).
 */
export async function taoNhanVien(prisma: PrismaClient, email: string, matKhau: string, quyen: Quyen[], tenHienThi: string): Promise<void> {
  const chuan = chuanHoaQuyen(quyen);
  if (!chuan.ok) throw new Error(`Bộ quyền xem thử không hợp lệ — ${chuan.error}`);
  const e = kiemEmailXemThu(email);
  const passwordHash = await hashPassword(matKhau);
  await prisma.$transaction(async (tx) => {
    const cu = await tx.user.findUnique({ where: { email: e }, select: { role: true } });
    if (cu && cu.role !== "STAFF") throw new Error(`Email "${e}" đang là tài khoản ${cu.role} — từ chối ghi đè bằng tài khoản nhân viên xem thử.`);
    await tx.user.deleteMany({ where: { email: e, role: "STAFF" } });
    await tx.user.create({ data: { email: e, passwordHash, role: "STAFF", quyen: chuan.quyen, tenHienThi } });
  });
}

/** Rào → kết nối → seed → đóng. `taoClient` tiêm được để kiểm rào chạy TRƯỚC mọi lời gọi Prisma. */
export async function chaySeedXemThuSanPham(
  url: string | undefined,
  taoClient: (url: string) => PrismaClient = taoPrismaClient,
  now: Date = new Date(),
): Promise<PrismaClient> {
  kiemDbXemThu(url);
  const prisma = taoClient(url as string);
  await seedPreviewSanPham(prisma, now);
  return prisma;
}

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  try {
    kiemDbXemThu(url);
  } catch (e) {
    console.error(`❌ ${(e as Error).message}`);
    process.exit(1);
  }
  try {
    // Kiểm email TRƯỚC khi seed xoá đơn/sản phẩm: sai email thì dừng, DB còn nguyên.
    for (const email of [process.env.XEM_THU_EMAIL_DAY_DU, process.env.XEM_THU_EMAIL_THIEU_GIA_VON]) if (email) kiemEmailXemThu(email);
  } catch (e) {
    console.error(`❌ ${(e as Error).message}`);
    process.exit(1);
  }
  const prisma = await chaySeedXemThuSanPham(url);
  try {
    const cap: [string | undefined, string | undefined, Quyen[], string][] = [
      [process.env.XEM_THU_EMAIL_DAY_DU, process.env.XEM_THU_MAT_KHAU_DAY_DU, QUYEN_DAY_DU, "Nhân viên đủ quyền giá vốn (xem thử)"],
      [process.env.XEM_THU_EMAIL_THIEU_GIA_VON, process.env.XEM_THU_MAT_KHAU_THIEU_GIA_VON, QUYEN_THIEU_GIA_VON, "Nhân viên thiếu quyền giá vốn (xem thử)"],
    ];
    for (const [email, matKhau, quyen, ten] of cap) if (email && matKhau) await taoNhanVien(prisma, email, matKhau, quyen, ten);
    const [sp, bienThe, don, dong] = await Promise.all([prisma.product.count(), prisma.variant.count(), prisma.order.count(), prisma.orderItem.count()]);
    console.log(`✅ Đã seed dữ liệu xem thử trang Sản phẩm: ${sp} sản phẩm · ${bienThe} mã · ${don} đơn · ${dong} dòng hàng.`);
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
