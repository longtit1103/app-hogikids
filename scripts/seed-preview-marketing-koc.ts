/**
 * DỮ LIỆU XEM THỬ trang Marketing (`/marketing`) — bộ số HƯ CẤU, ngày tương đối theo hôm nay: khoảng 600 đơn TikTok
 * trong 30 ngày gần nhất và 450 đơn 30 ngày trước đó. Tái hiện cho tab KOC: một KOC chiếm ~35% đơn KOC, vài KOC hoàn
 * nhiều (một người vượt xa mức chung vì một mẫu), một KOC đang lỗ, nhiều KOC ít đơn, tên có khoảng trắng/`&`/`%`, KOC
 * không báo tên, đơn hai KOC, đủ loại nội dung, đơn không qua KOC, đơn hôm nay "Chưa rõ nguồn", đủ kiểu hoàn/hủy, sản
 * phẩm chưa có giá vốn, giao dịch quyết toán. Kèm số sàn cho hai tab Nội dung & sản phẩm và Quảng cáo.
 *
 * KHÔNG BAO GIỜ chạy trên DB thật: chỉ nhận DB `*_test` / `*_dev_local` ở `127.0.0.1` hoặc `localhost`, rào chạy TRƯỚC
 * mọi lời gọi Prisma. Chạy lại được: chỉ xoá dòng do CHÍNH script tạo (`id` bắt đầu bằng `xkoc-`), dữ liệu khác giữ
 * nguyên — DB đã có đơn TikTok khác thì số trên trang gồm cả đơn đó.
 *
 * Chạy (DB local, sau `npx prisma db seed` để có kênh/danh mục/tài khoản đăng nhập):
 *   DATABASE_URL="<…/hogikids_dev_local?schema=app>" npx tsx scripts/seed-preview-marketing-koc.ts
 */
import path from "node:path";
import { pathToFileURL } from "node:url";

import type { PrismaClient } from "../src/generated/prisma/client";
import { taoPrismaClient } from "../src/lib/tao-prisma-client";

import { kiemDbXemThu } from "./seed-preview-tai-chinh/kiem-db-xem-thu";
import { banGhiDon, idBienThe, sinhDon } from "./seed-preview-marketing-koc/sinh-don-koc-xem-thu";
import { dongAffiliate, giaoDichQuyetToan } from "./seed-preview-marketing-koc/sinh-kho-tho-koc-xem-thu";
import { soAnalytics, soQuangCao } from "./seed-preview-marketing-koc/sinh-so-san-xem-thu";
import { CO, lucVn, ngayLui, SAN_PHAM, SHOP_HU_CAU, TIEN_TO } from "./seed-preview-marketing-koc/tham-so-koc-xem-thu";

const LO = 500;
const HOST_DUOC_PHEP = ["127.0.0.1", "localhost"];
/** Các luồng `SyncLog` OK mà trang dùng để biết dữ liệu tươi tới đâu. */
const LUONG = ["affiliate_orders", "analytics_shop", "analytics_products", "analytics_videos", "analytics_lives"];

/** Rào chung của mọi script xem thử, siết thêm: máy đích phải ghi đúng `127.0.0.1` hoặc `localhost`. */
export function kiemDbKocXemThu(url: string | undefined): string {
  const ten = kiemDbXemThu(url);
  const u = new URL(url as string);
  const cacHost = [u.hostname, ...["host", "hostaddr"].flatMap((k) => u.searchParams.getAll(k))].flatMap((h) => decodeURIComponent(h).split(","));
  const laLa = cacHost.find((h) => !HOST_DUOC_PHEP.includes(h));
  if (laLa !== undefined) throw new Error(`Máy đích "${laLa}" không phải 127.0.0.1 / localhost — từ chối seed dữ liệu xem thử.`);
  return ten;
}

/** Chỉ xoá dòng mang tiền tố của script (con trước, cha sau). */
export async function xoaDuLieuKocXemThu(db: PrismaClient): Promise<void> {
  const where = { id: { startsWith: TIEN_TO } };
  await db.orderItem.deleteMany({ where: { orderId: { startsWith: TIEN_TO } } });
  await db.order.deleteMany({ where });
  await db.variant.deleteMany({ where });
  await db.product.deleteMany({ where });
  await db.expense.deleteMany({ where });
  await db.syncLog.deleteMany({ where });
  await db.rawTiktokShopAffiliateOrder.deleteMany({ where });
  await db.rawTiktokShopTransaction.deleteMany({ where });
  await db.rawTiktokShopAnalyticsShop.deleteMany({ where });
  await db.rawTiktokShopAnalyticsProduct.deleteMany({ where });
  await db.rawTiktokShopAnalyticsVideo.deleteMany({ where });
  await db.rawTiktokShopAnalyticsLive.deleteMany({ where });
  await db.rawTiktokBusinessReport.deleteMany({ where });
  await db.rawTiktokBusinessGmvMaxItem.deleteMany({ where });
}

async function ghiTheoLo<T>(ds: readonly T[], ghi: (lo: T[]) => Promise<unknown>): Promise<void> {
  for (let i = 0; i < ds.length; i += LO) await ghi(ds.slice(i, i + LO));
}

/** Mã shop mà bộ đọc tra: giữ cấu hình đang có, chỉ điền chỗ còn thiếu. Trả mã shop TikTok Shop. */
async function damBaoMaShop(db: PrismaClient): Promise<string> {
  for (const [key, value] of SHOP_HU_CAU) await db.setting.upsert({ where: { key }, create: { key, value }, update: {} });
  return (await db.setting.findUniqueOrThrow({ where: { key: "tiktokShopShopId" } })).value;
}

async function ghiSanPham(db: PrismaClient, now: Date): Promise<void> {
  for (const s of SAN_PHAM) {
    await db.product.create({
      data: {
        id: `${TIEN_TO}p-${s.ma}`,
        pancakeId: `XKOC-P-${s.ma}`,
        name: s.ten,
        code: s.code,
        categoryName: "Quần áo trẻ em (xem thử)",
        syncedAt: now,
        variants: {
          create: CO.map((co) => ({
            id: idBienThe(s.ma, co),
            pancakeId: `XKOC-V-${s.ma}-${co}`,
            sku: `XKOC-${s.ma}-${co}`,
            label: `Size ${co}`,
            sellPrice: s.giaBan,
            stock: 40,
            costPrice: s.giaVon,
            syncedAt: now,
          })),
        },
      },
    });
  }
}

/** Ghi bộ số xem thử (xoá phần của lượt trước rồi ghi lại). DB phải có sẵn kênh và danh mục hệ thống. */
export async function seedPreviewMarketingKoc(db: PrismaClient, now: Date): Promise<void> {
  const [kenh, danhMuc] = await Promise.all([db.channel.count({ where: { id: "tiktok" } }), db.expenseCategory.count({ where: { id: "ads" } })]);
  if (kenh === 0 || danhMuc === 0) throw new Error("Thiếu kênh/danh mục hệ thống — chạy `npx prisma db seed` trước.");

  await xoaDuLieuKocXemThu(db);
  const shopId = await damBaoMaShop(db);
  await ghiSanPham(db, now);

  // Lượt đêm 02:30 hôm nay; chạy script trước giờ đó thì lấy lúc đang chạy (không để mốc ở tương lai).
  const luotDem = new Date(Math.min(lucVn(ngayLui(now, 0), 2, 30).getTime(), now.getTime()));
  const don = sinhDon(now);
  const bg = banGhiDon(don, now);
  await ghiTheoLo(bg.don, (lo) => db.order.createMany({ data: lo }));
  await ghiTheoLo(bg.dong, (lo) => db.orderItem.createMany({ data: lo }));
  await ghiTheoLo(dongAffiliate(don, shopId, luotDem), (lo) => db.rawTiktokShopAffiliateOrder.createMany({ data: lo }));
  await ghiTheoLo(giaoDichQuyetToan(don, shopId, luotDem), (lo) => db.rawTiktokShopTransaction.createMany({ data: lo }));

  const so = soAnalytics(don, now, shopId, luotDem);
  await ghiTheoLo(so.shop, (lo) => db.rawTiktokShopAnalyticsShop.createMany({ data: lo }));
  await ghiTheoLo(so.sanPham, (lo) => db.rawTiktokShopAnalyticsProduct.createMany({ data: lo }));
  await ghiTheoLo(so.video, (lo) => db.rawTiktokShopAnalyticsVideo.createMany({ data: lo }));
  await ghiTheoLo(so.live, (lo) => db.rawTiktokShopAnalyticsLive.createMany({ data: lo }));

  const ads = soQuangCao(now, luotDem);
  await ghiTheoLo(ads.chiPhi, (lo) => db.expense.createMany({ data: lo }));
  await ghiTheoLo(ads.baoCao, (lo) => db.rawTiktokBusinessReport.createMany({ data: lo }));
  await ghiTheoLo(ads.theoSanPham, (lo) => db.rawTiktokBusinessGmvMaxItem.createMany({ data: lo }));

  await db.syncLog.createMany({
    data: LUONG.map((luong) => ({
      id: `${TIEN_TO}sync-${luong}`,
      kind: "TIKTOK_SHOP_ANALYTICS" as const,
      status: "OK" as const,
      startedAt: luotDem,
      finishedAt: luotDem,
      stats: { stream: `tiktok/${luong}` },
    })),
  });
}

/** Rào → kết nối → seed → đóng. `taoClient` tiêm được để test kiểm rào chạy TRƯỚC mọi lời gọi Prisma. */
export async function chaySeedXemThuMarketingKoc(
  url: string | undefined,
  taoClient: (url: string) => PrismaClient = taoPrismaClient,
  now: Date = new Date(),
): Promise<PrismaClient> {
  kiemDbKocXemThu(url);
  const prisma = taoClient(url as string);
  await seedPreviewMarketingKoc(prisma, now);
  return prisma;
}

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  try {
    const ten = kiemDbKocXemThu(url);
    console.log(`Seed vào DB "${ten}" tại ${new URL(url as string).host}.`);
  } catch (e) {
    console.error(`❌ ${(e as Error).message}`);
    process.exit(1);
  }
  const prisma = await chaySeedXemThuMarketingKoc(url);
  try {
    const where = { id: { startsWith: TIEN_TO } };
    const [don, dongKoc, giaoDich, chiPhi] = await Promise.all([
      prisma.order.count({ where }),
      prisma.rawTiktokShopAffiliateOrder.count({ where }),
      prisma.rawTiktokShopTransaction.count({ where }),
      prisma.expense.count({ where }),
    ]);
    console.log(`✅ Đã seed dữ liệu xem thử trang Marketing: ${don} đơn TikTok · ${dongKoc} dòng KOC · ${giaoDich} giao dịch quyết toán · ${chiPhi} dòng quảng cáo.`);
    console.log("Đăng nhập bằng tài khoản chủ shop do `npx prisma db seed` tạo.");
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
