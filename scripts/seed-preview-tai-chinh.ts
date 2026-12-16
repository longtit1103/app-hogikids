/**
 * DỮ LIỆU XEM THỬ trang Tài chính — bộ số HƯ CẤU của bản mẫu đã duyệt (Lãi/Lỗ tháng hiện tại, 19 dòng Sổ
 * quỹ, thẻ, khoản vay, phiếu nhập nợ, sổ tiết kiệm…), ngày tương đối theo `now`. KHÔNG BAO GIỜ chạy trên
 * DB thật: rào tên DB phải kết thúc `_test` (DB test) hoặc `_dev_local` (cụm Postgres dev trên máy) và
 * rào chạy TRƯỚC mọi lời gọi Prisma. Seed XOÁ sạch dữ liệu nghiệp vụ của DB đích rồi ghi lại từ đầu.
 *
 * Chạy (DB local, sau `npx prisma db seed` để có kênh/danh mục/tài khoản chủ shop):
 *   DATABASE_URL="<…/hogikids_dev_local?schema=app>" npx tsx scripts/seed-preview-tai-chinh.ts
 * Tuỳ chọn: XEM_THU_EMAIL_NHAN_VIEN + XEM_THU_MAT_KHAU_NHAN_VIEN ⇒ tạo thêm tài khoản nhân viên chỉ có
 * quyền Sổ chi phí (xem + sửa).
 */
import path from "node:path";
import { pathToFileURL } from "node:url";

import type { PrismaClient } from "../src/generated/prisma/client";
import { KEY_NO_PHAI_TRA_TU_NGAY } from "../src/lib/no-phai-tra/cong-bat-no-phai-tra";
import { KEY_QUY_TOI_THIEU } from "../src/lib/so-quy/du-bao-quy-queries";
import { taoPrismaClient } from "../src/lib/tao-prisma-client";

import { MOC_M } from "./seed-preview-tai-chinh/bo-so-xem-thu";
import { isoNgay } from "./seed-preview-tai-chinh/ngay-xem-thu";
import { dungBoSo, ghiChiPhi } from "./seed-preview-tai-chinh/sinh-chi-phi-xem-thu";
import { ghiDonHang } from "./seed-preview-tai-chinh/sinh-don-hang-xem-thu";
import { ghiGopRutVon, ghiSoDuMoSoCanBang, ghiTienSan } from "./seed-preview-tai-chinh/sinh-dong-tien-xem-thu";
import {
  ghiKhoanVay,
  ghiKySaoKeMb,
  ghiPhieuNhapNo,
  ghiSoTietKiem,
  ghiTheTinDung,
} from "./seed-preview-tai-chinh/sinh-vay-the-tiet-kiem-xem-thu";

/** Rút tên DB từ URL Postgres; ném nếu tên không phải DB test/dev local. Không mở kết nối. */
export function kiemDbXemThu(url: string | undefined): string {
  if (!url) throw new Error("Thiếu DATABASE_URL — từ chối seed dữ liệu xem thử.");
  let ten: string;
  try {
    ten = decodeURIComponent(new URL(url).pathname.replace(/^\//, ""));
  } catch {
    throw new Error("DATABASE_URL không phải URL hợp lệ — từ chối seed dữ liệu xem thử.");
  }
  if (!/(_test|_dev_local)$/.test(ten)) {
    throw new Error(`DATABASE_URL trỏ DB "${ten}" — không phải *_test / *_dev_local. Từ chối để không đụng dữ liệu thật.`);
  }
  return ten;
}

const SHOP = { kho: "714995134", shopee: "1942992175", tiktok: "100975192", tiktokShop: "7494544063361551019" } as const;

/** Xoá dữ liệu nghiệp vụ (con → cha theo khoá ngoại). Không đụng kênh, danh mục, tài khoản. */
async function xoaDuLieuNghiepVu(db: PrismaClient): Promise<void> {
  await db.orderItem.deleteMany();
  await db.order.deleteMany();
  await db.expense.deleteMany();
  await db.recurringExpense.deleteMany();
  await db.thuNhap.deleteMany();
  await db.soTietKiem.updateMany({ data: { dongNhanGocTatToanId: null } });
  await db.cashMovement.deleteMany();
  await db.soTietKiem.deleteMany();
  await db.loan.deleteMany();
  await db.dongSaoKeThe.deleteMany();
  await db.kySaoKeThe.deleteMany();
  await db.ganNenTangThe.deleteMany();
  await db.phieuNhapNo.deleteMany();
  await db.viAdsTraTruoc.deleteMany();
  await db.theTinDung.deleteMany();
  await db.yeuCauGhi.deleteMany();
  await db.banGhiDaXoa.deleteMany();
  await db.soDuChotThang.deleteMany();
  await db.variant.deleteMany();
  await db.product.deleteMany();
  await db.tiktokSettlement.deleteMany();
  await db.tiktokAdsSettlement.deleteMany();
  await db.tiktokPayment.deleteMany();
  await db.shopeeSettlement.deleteMany();
  await db.tiktokAdsHoaDon.deleteMany();
  await db.tiktokAdsTinDung.deleteMany();
  await db.setting.deleteMany({ where: { key: KEY_NO_PHAI_TRA_TU_NGAY } });
}

/** Ghi toàn bộ bộ số xem thử vào `prisma` (DB đã có kênh + danh mục hệ thống). */
export async function seedPreviewTaiChinh(prisma: PrismaClient, now: Date): Promise<void> {
  const [kenh, danhMuc] = await Promise.all([
    prisma.channel.count({ where: { id: { in: ["shopee", "tiktok", "direct"] } } }),
    prisma.expenseCategory.count({ where: { id: { in: ["ads", "shipping", "packaging", "return_bom", "fixed", "interest", "other", "purchase"] } } }),
  ]);
  if (kenh < 3 || danhMuc < 8) throw new Error("Thiếu kênh/danh mục hệ thống — chạy `npx prisma db seed` trước.");

  await xoaDuLieuNghiepVu(prisma);
  for (const [key, value] of [
    ["pancakeShopIdKho", SHOP.kho],
    ["pancakeShopIdShopee", SHOP.shopee],
    ["pancakeShopIdTiktok", SHOP.tiktok],
    ["tiktokShopShopId", SHOP.tiktokShop],
    [KEY_QUY_TOI_THIEU, "50000000"],
    // Lượt đối chiếu phiếu nhập / giá vốn với Pancake vừa chạy: 2 phiếu chờ ghi sổ nợ, giá vốn khớp.
    ["purchaseCheckedAt", now.toISOString()],
    ["purchaseUnbookedCount", "2"],
    ["purchaseFollowUpCount", "0"],
    ["costPriceCheckedAt", now.toISOString()],
    ["costPriceMismatchCount", "0"],
  ] as const) {
    await prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
  }

  const laiKy = await ghiKhoanVay(prisma, now);
  const bo = dungBoSo(now, laiKy);
  await ghiDonHang(prisma, now, bo.doan);
  await ghiChiPhi(prisma, now, bo);
  const the = await ghiTheTinDung(prisma, now);
  await ghiKySaoKeMb(prisma, now, the.mbId);
  await ghiPhieuNhapNo(prisma, now, SHOP.kho);
  await ghiSoTietKiem(prisma, now);
  await ghiTienSan(prisma, now, { shopTiktok: SHOP.tiktokShop, shopShopee: SHOP.shopee }, bo.itemsTheoThang);
  await ghiGopRutVon(prisma, now);
  // Bật Nợ phải trả như fixture test (ghi thẳng `Setting`, KHÔNG qua action bật), rồi mới cân số dư mở sổ.
  await prisma.setting.create({ data: { key: KEY_NO_PHAI_TRA_TU_NGAY, value: isoNgay(now, MOC_M) } });
  await ghiSoDuMoSoCanBang(prisma, now);
}

/** Rào → kết nối → seed → đóng. `taoClient` tiêm được để test kiểm rào chạy TRƯỚC mọi lời gọi Prisma. */
export async function chaySeedXemThu(
  url: string | undefined,
  taoClient: (url: string) => PrismaClient = taoPrismaClient,
  now: Date = new Date(),
): Promise<PrismaClient> {
  kiemDbXemThu(url);
  const prisma = taoClient(url as string);
  await seedPreviewTaiChinh(prisma, now);
  return prisma;
}

async function taoNhanVienChiPhi(prisma: PrismaClient, email: string, matKhau: string): Promise<void> {
  const { hashPassword } = await import("../src/lib/password");
  const e = email.trim().toLowerCase();
  await prisma.user.deleteMany({ where: { email: e } });
  await prisma.user.create({
    data: { email: e, passwordHash: await hashPassword(matKhau), role: "STAFF", quyen: ["chi-phi:xem", "chi-phi:sua"], tenHienThi: "Nhân viên chi phí (xem thử)" },
  });
}

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  try {
    kiemDbXemThu(url);
  } catch (e) {
    console.error(`❌ ${(e as Error).message}`);
    process.exit(1);
  }
  const prisma = await chaySeedXemThu(url);
  try {
    const email = process.env.XEM_THU_EMAIL_NHAN_VIEN;
    const mk = process.env.XEM_THU_MAT_KHAU_NHAN_VIEN;
    if (email && mk) await taoNhanVienChiPhi(prisma, email, mk);
    const [don, chiPhi, dongTien] = await Promise.all([prisma.order.count(), prisma.expense.count(), prisma.cashMovement.count()]);
    console.log(`✅ Đã seed dữ liệu xem thử: ${don} đơn · ${chiPhi} dòng chi phí · ${dongTien} dòng tiền.`);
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
