/**
 * Dữ liệu HƯ CẤU cho khối "Nhà cung cấp" (tab Vay & nợ): bốn nơi, phiếu #243 đã chia theo nơi và đã trả một lần, ba
 * phiếu Pancake mới (#246–#248, kho thô) chờ ghi nợ kèm ghi chú tách khoản — một khớp, một lệch làm tròn, một thiếu.
 * Các phiếu chưa chia là phiếu cũ do `ghiPhieuNhapNo` ghi.
 */
import type { PrismaClient } from "../../src/generated/prisma/client";
import { chuanHoaTen } from "../../src/lib/no-phai-tra/tach-no/ten-nha-cung-cap";

import { ngayVn } from "./ngay-xem-thu";

const NOI = [
  { ten: "An Bình", moTa: "Vải" },
  { ten: "Thảo", moTa: "Gia công" },
  { ten: "Sáu Cò", moTa: "Vải" },
  { ten: "Phụ liệu", moTa: "Cúc, chun, khoá" },
] as const;

const PHIEU_MOI = [
  { so: 246, soLuong: 200, gia: 140_000, ghiChu: "Vải An Bình 14.000.000 | Phụ liệu 2.000.000 | May Thảo 12.000.000" },
  { so: 247, soLuong: 433, gia: 61_000, ghiChu: "Vải An Bình 15.500.000 | Phụ liệu 900.000 | May Thảo 10.000.000" },
  { so: 248, soLuong: 100, gia: 95_000, ghiChu: "Vải Mai Vy 3.500.000 | May Thảo 4.000.000" },
] as const;

export async function ghiTachNoNhaCungCap(db: PrismaClient, now: Date, shopKho: string): Promise<void> {
  const id: Record<string, string> = {};
  for (const n of NOI) {
    const r = await db.nhaCungCap.create({ data: { ...n, tenChuan: chuanHoaTen(n.ten) } });
    id[n.ten] = r.id;
  }

  // Tiền trả đặt ở THÁNG TRƯỚC: quỹ đầu tháng được cân lại sau cùng nên số quỹ hôm nay của bộ xem thử không đổi.
  const p = await db.phieuNhapNo.create({
    data: {
      refId: "PANCAKE_PURCHASE:xem-thu-243",
      shopId: shopKho,
      maPhieu: "#243",
      ngayPhieu: ngayVn(now, { lech: -1, ngay: 22 }),
      tongTien: 20_000_000,
      dongTach: {
        create: [
          { nhaCungCapId: id["An Bình"], soTien: 9_000_000 },
          { nhaCungCapId: id["Sáu Cò"], soTien: 3_500_000 },
          { nhaCungCapId: id["Phụ liệu"], soTien: 1_500_000 },
          { nhaCungCapId: id["Thảo"], soTien: 6_000_000 },
        ],
      },
    },
  });
  await db.cashMovement.create({
    data: {
      date: ngayVn(now, { lech: -1, ngay: 23 }),
      kind: "SUPPLIER_PAY",
      amount: 2_000_000,
      phieuNhapId: p.id,
      nhaCungCapId: id["Thảo"],
      description: "Thảo (phiếu #243)",
    },
  });

  // Phiếu mới mang ngày hôm nay (0h giờ VN).
  const homNay = new Date(`${now.toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" })}T00:00:00+07:00`);
  for (const m of PHIEU_MOI) {
    const uuid = `xem-thu-${m.so}`;
    await db.rawPancakePurchase.create({
      data: {
        shopId: shopKho,
        externalId: uuid,
        payloadHash: uuid,
        payload: {
          id: uuid,
          display_id: m.so,
          created_type: "actual_purchase",
          status: 1,
          inserted_at: homNay.toISOString(),
          total_price: m.soLuong * m.gia,
          total_quantity: m.soLuong,
          note: m.ghiChu,
          items: [{ quantity: m.soLuong, imported_price: m.gia }],
        },
      },
    });
  }
}
