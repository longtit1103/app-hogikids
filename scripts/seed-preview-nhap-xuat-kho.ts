/**
 * DỮ LIỆU XEM THỬ trang Nhập – xuất kho: sinh lịch sử kho HƯ CẤU 60 ngày cho các mã đang có trong DB local, ghi vào kho
 * thô `RawPancakeInventoryHistory` của shop kho. Đủ mọi loại, tồn nối tiếp và kết thúc đúng bằng tồn hiện tại của mã;
 * một phần sự kiện có hai phiên bản như kho thô thật; các lần cuối rơi vào hôm nay và hôm qua.
 *
 * KHÔNG BAO GIỜ chạy trên DB thật: rào `kiemDbXemThu` (tên DB `*_test`/`*_dev_local`, máy local) chạy TRƯỚC mọi lời gọi
 * Prisma. Xoá lịch sử kho cũ của DB đích rồi ghi lại.
 *
 * Chạy SAU `seed-preview-san-pham.ts`:
 *   DATABASE_URL="<…/hogikids_dev_local?schema=app>" npx tsx scripts/seed-preview-nhap-xuat-kho.ts
 */
import path from "node:path";
import { pathToFileURL } from "node:url";

import type { Prisma } from "../src/generated/prisma/client";
import { taoPrismaClient } from "../src/lib/tao-prisma-client";

import { dongKhoThoGia, MOT_NGAY, type SuKienKhoGia } from "./seed-preview-nhap-xuat-kho/dong-kho-tho-gia";
import { kiemDbXemThu } from "./seed-preview-tai-chinh/kiem-db-xem-thu";

const MAU = [
  { noteType: 6, moTa: "Thêm sản phẩm vào đơn hàng", soLuong: -1, tien: "DH" },
  { noteType: 6, moTa: "Thêm sản phẩm vào đơn hàng", soLuong: -2, tien: "DH" },
  { noteType: 10, moTa: "Nhập kho", soLuong: 1, tien: "DH" },
  { noteType: 5, moTa: "Nhập kho từ phiếu nhập", soLuong: 30, tien: "PN" },
  { noteType: 6, moTa: "Add product to order", soLuong: -1, tien: "DH" },
  { noteType: 15, moTa: "Cập nhật phiếu nhập", soLuong: -3, tien: "PN" },
  { noteType: 2, moTa: "Điều chỉnh từ phiếu kiểm hàng", soLuong: -2, tien: "KH" },
  { noteType: 14, moTa: "Xuất kho", soLuong: -5, tien: "XK" },
  { noteType: 1, moTa: "Điều chỉnh số lượng", soLuong: 2, tien: null },
  { noteType: 99, moTa: "Loại mới Pancake chưa ghi tài liệu", soLuong: 1, tien: null },
] as const;

async function chay(): Promise<void> {
  const url = process.env.DATABASE_URL;
  const tenDb = kiemDbXemThu(url);
  const db = taoPrismaClient(url);
  try {
    const kho = (await db.setting.findUnique({ where: { key: "pancakeShopIdKho" } }))?.value;
    if (!kho) throw new Error("DB chưa có mã shop kho — chạy scripts/seed-preview-san-pham.ts trước.");
    const ma = await db.variant.findMany({ include: { product: { select: { name: true } } }, orderBy: { sku: "asc" } });
    const now = Date.now();
    const dong: Prisma.RawPancakeInventoryHistoryCreateManyInput[] = [];
    let stt = BigInt("460000000000000001");
    ma.forEach((v, i) => {
      const chuoi = Array.from({ length: 14 }, (_, k) => MAU[(i * 3 + k * 7) % MAU.length]);
      let ton = v.stock - chuoi.reduce((s, m) => s + m.soLuong, 0);
      chuoi.forEach((m, k) => {
        ton += m.soLuong;
        const luc = new Date(now - ((chuoi.length - 1 - k) * 4 * MOT_NGAY + (15 + ((i * 37 + k * 53) % 1800)) * 60_000));
        const s: SuKienKhoGia = {
          shopId: kho, ma: String(stt++), luc, noteType: m.noteType, moTa: m.moTa,
          chungTu: m.tien ? `${m.tien}-THU-${1000 + i * 20 + k}` : null,
          bienThe: { id: v.pancakeId, sku: v.sku, ten: v.product.name },
          soLuong: m.soLuong, ton, avgPrice: 40_000 + (i % 9) * 5_000,
        };
        const denNay = (ms: number) => new Date(Math.min(ms, now));
        dong.push(dongKhoThoGia({ ...s, fetchedAt: denNay(luc.getTime() + MOT_NGAY / 2) }));
        if (k % 4 === 0) dong.push(dongKhoThoGia({ ...s, phienBan: 2, fetchedAt: denNay(luc.getTime() + 2 * MOT_NGAY) }));
      });
    });
    await db.rawPancakeInventoryHistory.deleteMany();
    for (let i = 0; i < dong.length; i += 500) await db.rawPancakeInventoryHistory.createMany({ data: dong.slice(i, i + 500) });
    console.log(`✓ ${tenDb}: ${dong.length} dòng kho thô cho ${ma.length} mã.`);
  } finally {
    await db.$disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  chay().catch((e) => {
    console.error(`❌ ${(e as Error).message}`);
    process.exit(1);
  });
}
