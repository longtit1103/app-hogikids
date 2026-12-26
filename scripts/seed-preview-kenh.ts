/**
 * DỮ LIỆU XEM THỬ trang Kênh (`/kenh`, `/kenh/:id`) — bộ số HƯ CẤU bám độ lớn + tỉ lệ bản mẫu đã duyệt
 * (`docs/design-spec/kenh-redesign-261216/`), ngày tương đối theo `now`: "tháng này đến hôm nay" và cùng kỳ
 * tháng trước đều có số (tháng trước có đủ cả tháng). Tái hiện: 4 luật "Đáng chú ý", câu kết luận đóng góp,
 * voucher shop + voucher sàn hỗ trợ, đơn hoàn/huỷ có phí sàn giữ lại, phí sàn từng khoản + đơn bù + đơn chưa có
 * chi tiết, tín dụng TikTok tặng, kênh đã tắt còn đơn, Website không đơn, Facebook chỉ có quảng cáo, chi phí
 * chung (mặt bằng, lãi vay, không gắn kênh, nhập hàng), thu nhập tài chính, sản phẩm lỗ ở TikTok mà lãi tốt ở
 * Shopee, sản phẩm chưa có giá vốn, đơn đủ 5 trạng thái.
 *
 * KHÔNG BAO GIỜ chạy trên DB thật: rào tên DB `*_test` / `*_dev_local` (dùng chung rào của seed Tài chính)
 * chạy TRƯỚC mọi lời gọi Prisma. Seed XOÁ sạch dữ liệu nghiệp vụ của DB đích rồi ghi lại từ đầu (chạy lại ra
 * y hệt — RNG tất định). Kênh hệ thống chỉ được bật lại; thêm MỘT kênh đã tắt (`lazada`).
 *
 * Chạy (DB local, sau `npx prisma db seed` để có kênh/danh mục/tài khoản chủ shop):
 *   DATABASE_URL="<…/hogikids_dev_local?schema=app>" npx tsx scripts/seed-preview-kenh.ts
 * Số đơn viết cho 16 ngày đầu tháng (như bản mẫu); chạy lại seed vào ngày xem để kỳ "tháng này" đủ số.
 */
import path from "node:path";
import { pathToFileURL } from "node:url";

import type { Prisma, PrismaClient } from "../src/generated/prisma/client";
import { KEY_NO_PHAI_TRA_TU_NGAY } from "../src/lib/no-phai-tra/cong-bat-no-phai-tra";
import { taoPrismaClient } from "../src/lib/tao-prisma-client";

import { kiemDbXemThu } from "./seed-preview-tai-chinh";
import { soNgayTrongThang, thangLech } from "./seed-preview-tai-chinh/ngay-xem-thu";
import { chiPhiChung, chiPhiKenhTrongDoan, quangCaoFacebook, thuNhapTaiChinh, tinDungTiktok } from "./seed-preview-kenh/sinh-chi-phi-kenh-xem-thu";
import { banGhiDon, idBienThe, ngayHomNayVn, sinhDonKenh, type DoanNgay, type DonKenhSinh } from "./seed-preview-kenh/sinh-don-kenh-xem-thu";
import { CO_SAN_PHAM, KENH_DA_TAT, KENH_XEM_THU, QUANG_CAO_FACEBOOK_MOI_NGAY, SAN_PHAM_XEM_THU } from "./seed-preview-kenh/tham-so-kenh-xem-thu";

const KENH_HE_THONG = ["shopee", "tiktok", "facebook", "website", "direct"] as const;
const LO = 500;

/** Xoá dữ liệu nghiệp vụ (con → cha theo khoá ngoại). Không đụng danh mục, tài khoản. */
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
  await db.phieuNhapNoDong.deleteMany();
  await db.phieuNhapNo.deleteMany();
  await db.nhaCungCap.deleteMany();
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

/** Đoạn ngày cần sinh: tháng này 1…hôm nay; cùng kỳ tháng trước; phần còn lại của tháng trước. */
export function cacDoanNgay(now: Date): { nay: DoanNgay; truoc: DoanNgay; truocSau: DoanNgay | null } {
  const homNay = ngayHomNayVn(now);
  // Kỳ ngắn (đầu tháng) vẫn đủ đơn để tỉ lệ ổn định: tối thiểu nửa bộ số 16 ngày.
  const heSo = Math.max(homNay, 8) / 16;
  const { nam, thang } = thangLech(now, -1);
  const cuoiThangTruoc = soNgayTrongThang(nam, thang);
  const denTruoc = Math.min(homNay, cuoiThangTruoc);
  return {
    nay: { ma: "nay", lech: 0, tuNgay: 1, denNgay: homNay, heSo },
    truoc: { ma: "truoc", lech: -1, tuNgay: 1, denNgay: denTruoc, heSo },
    truocSau:
      cuoiThangTruoc > denTruoc
        ? { ma: "truoc-sau", lech: -1, tuNgay: denTruoc + 1, denNgay: cuoiThangTruoc, heSo: (cuoiThangTruoc - denTruoc) / 16 }
        : null,
  };
}

async function ghiTheoLo<T>(ds: readonly T[], ghi: (lo: T[]) => Promise<unknown>): Promise<void> {
  for (let i = 0; i < ds.length; i += LO) await ghi(ds.slice(i, i + LO));
}

async function ghiSanPham(db: PrismaClient, now: Date): Promise<void> {
  for (const sp of SAN_PHAM_XEM_THU) {
    await db.product.create({
      data: {
        id: `xk-p-${sp.ma}`,
        pancakeId: `XK-P-${sp.ma}`,
        name: sp.ten,
        code: sp.ma,
        categoryName: "Quần áo trẻ em (xem thử)",
        syncedAt: now,
        variants: {
          create: CO_SAN_PHAM.map((co) => ({
            id: idBienThe(sp.ma, co),
            pancakeId: `XK-V-${sp.ma}-${co}`,
            sku: `${sp.ma}-${co}`,
            label: `Size ${co}`,
            sellPrice: sp.giaBan,
            stock: 30,
            costPrice: sp.giaVon,
            syncedAt: now,
          })),
        },
      },
    });
  }
}

/** Ghi toàn bộ bộ số xem thử vào `prisma` (DB đã có kênh + danh mục hệ thống). */
export async function seedPreviewKenh(prisma: PrismaClient, now: Date): Promise<void> {
  const [kenh, danhMuc] = await Promise.all([
    prisma.channel.count({ where: { id: { in: [...KENH_HE_THONG] } } }),
    prisma.expenseCategory.count({ where: { id: { in: ["ads", "shipping", "packaging", "return_bom", "fixed", "interest", "other", "purchase"] } } }),
  ]);
  if (kenh < KENH_HE_THONG.length || danhMuc < 8) throw new Error("Thiếu kênh/danh mục hệ thống — chạy `npx prisma db seed` trước.");

  await xoaDuLieuNghiepVu(prisma);
  // Kênh hệ thống đều bật (Website bật mà không đơn ⇒ dòng mờ); kênh đã tắt còn đơn trong kỳ.
  await prisma.channel.updateMany({ where: { id: { in: [...KENH_HE_THONG] } }, data: { isActive: true } });
  const { id: idDaTat, ...cauHinhDaTat } = KENH_DA_TAT;
  await prisma.channel.upsert({
    where: { id: idDaTat },
    create: { id: idDaTat, ...cauHinhDaTat, isActive: false },
    update: { ...cauHinhDaTat, isActive: false },
  });
  await ghiSanPham(prisma, now);

  const homNay = ngayHomNayVn(now);
  const doan = cacDoanNgay(now);
  const don: DonKenhSinh[] = [];
  const chiPhi: Prisma.ExpenseCreateManyInput[] = [];
  let adsTiktokNay = new Map<number, number>();

  for (const k of KENH_XEM_THU) {
    const cacDoan: [DoanNgay, "nay" | "truoc"][] = [[doan.nay, "nay"], [doan.truoc, "truoc"]];
    if (doan.truocSau) cacDoan.push([doan.truocSau, "truoc"]);
    for (const [d, ky] of cacDoan) {
      const ds = sinhDonKenh(now, k.id, d, k[ky]);
      don.push(...ds);
      const cp = chiPhiKenhTrongDoan(now, k.id, d, k[ky], ds);
      chiPhi.push(...cp.chiPhi);
      if (k.id === "tiktok" && d.ma === "nay") adsTiktokNay = cp.adsTiktokTheoNgay;
    }
  }
  chiPhi.push(
    ...quangCaoFacebook(now, doan.nay, QUANG_CAO_FACEBOOK_MOI_NGAY.nay),
    ...quangCaoFacebook(now, doan.truoc, QUANG_CAO_FACEBOOK_MOI_NGAY.truoc),
    ...(doan.truocSau ? quangCaoFacebook(now, doan.truocSau, QUANG_CAO_FACEBOOK_MOI_NGAY.truoc) : []),
    ...chiPhiChung(now, 0, homNay),
    ...chiPhiChung(now, -1, doan.truoc.denNgay),
  );

  const bg = banGhiDon(don, now);
  await ghiTheoLo(bg.don, (lo) => prisma.order.createMany({ data: lo }));
  await ghiTheoLo(bg.dong, (lo) => prisma.orderItem.createMany({ data: lo }));
  await ghiTheoLo(chiPhi, (lo) => prisma.expense.createMany({ data: lo }));
  await prisma.tiktokAdsTinDung.createMany({ data: tinDungTiktok(now, homNay, adsTiktokNay) });
  await prisma.thuNhap.create({ data: thuNhapTaiChinh(now, homNay) });
}

/** Rào → kết nối → seed → đóng. `taoClient` tiêm được để kiểm rào chạy TRƯỚC mọi lời gọi Prisma. */
export async function chaySeedXemThuKenh(
  url: string | undefined,
  taoClient: (url: string) => PrismaClient = taoPrismaClient,
  now: Date = new Date(),
): Promise<PrismaClient> {
  kiemDbXemThu(url);
  const prisma = taoClient(url as string);
  await seedPreviewKenh(prisma, now);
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
  const prisma = await chaySeedXemThuKenh(url);
  try {
    const [don, dong, chiPhi, tinDung] = await Promise.all([
      prisma.order.count(),
      prisma.orderItem.count(),
      prisma.expense.count(),
      prisma.tiktokAdsTinDung.count(),
    ]);
    console.log(`✅ Đã seed dữ liệu xem thử trang Kênh: ${don} đơn · ${dong} dòng hàng · ${chiPhi} dòng chi phí · ${tinDung} ngày tín dụng TikTok.`);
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
