/**
 * Dòng tiền HƯ CẤU không gắn hồ sơ nào: tiền sàn về (TikTok về bank, Shopee rút ví), góp/rút vốn, dòng
 * điều chỉnh khi bật theo dõi nợ, và số dư mở sổ — số dư mở sổ là ẩn CÂN BẰNG để quỹ cuối tháng trước
 * đúng `DICH.quyDauThang12` (mọi tháng cũ cộng dồn ra sao cũng được, tháng hiện tại phải đúng từng đồng).
 */
import type { PrismaClient } from "../../src/generated/prisma/client";
import { tinhQuyTuTong } from "../../src/lib/so-quy/cong-thuc-so-quy";
import { docTongNguon } from "../../src/lib/so-quy/so-quy-queries";
import { docNguCanhLoc } from "../../src/lib/no-phai-tra/doc-ngu-canh-loc";

import { DICH, MOC_M, NGAY_MO_SO, TIEN_SAN_T12 } from "./bo-so-xem-thu";
import { lamTronNghin, ngayVn, soNgayTrongThang, thangLech } from "./ngay-xem-thu";

const TI_LE_TIKTOK = 0.55;
const TI_LE_VE = 0.8;

export async function ghiTienSan(
  db: PrismaClient,
  now: Date,
  ids: { shopTiktok: string; shopShopee: string },
  itemsTheoThang: ReadonlyMap<number, number>,
): Promise<void> {
  let stt = 0;
  const tiktok = async (ngay: Date, tien: number) => {
    stt++;
    await db.tiktokPayment.create({
      data: { paymentId: `XT-TT-${stt}`, shopId: ids.shopTiktok, status: "PAID", paidTime: ngay, settlementValue: tien, amountValue: tien, bankAccount: "···8899" },
    });
  };
  const shopee = async (ngay: Date, tien: number) => {
    stt++;
    await db.shopeeSettlement.create({
      data: { externalId: `XT-SP-${stt}`, shopId: ids.shopShopee, txnTime: ngay, type: "WITHDRAWAL", amount: -tien, status: "COMPLETED", runningBalance: 0 },
    });
  };

  for (let L = NGAY_MO_SO.lech; L <= -1; L++) {
    const items = itemsTheoThang.get(L) ?? 0;
    for (const n of [1, 8, 15, 22]) await tiktok(ngayVn(now, { lech: L, ngay: n }, 10), lamTronNghin((TI_LE_VE * TI_LE_TIKTOK * items) / 4));
    for (const n of [1, 12, 23]) await shopee(ngayVn(now, { lech: L, ngay: n }, 11), lamTronNghin((TI_LE_VE * (1 - TI_LE_TIKTOK) * items) / 3));
  }
  for (const t of TIEN_SAN_T12.tiktok) await tiktok(ngayVn(now, { lech: 0, ngay: t.ngay }, 10), t.tien);
  for (const s of TIEN_SAN_T12.shopee) await shopee(ngayVn(now, { lech: 0, ngay: s.ngay }, 11), s.tien);
}

/** Rút lợi nhuận hằng tháng (tháng cũ), góp vốn tháng hiện tại (§11.4 dòng 14), điều chỉnh mốc M. */
export async function ghiGopRutVon(db: PrismaClient, now: Date): Promise<void> {
  for (let L = NGAY_MO_SO.lech; L <= -1; L++) {
    await db.cashMovement.create({
      data: { date: ngayVn(now, { lech: L, ngay: 28 }), kind: "CAPITAL_OUT", amount: 20_000_000, description: "Rút lợi nhuận tháng" },
    });
  }
  await db.cashMovement.create({
    data: { date: ngayVn(now, { lech: 0, ngay: 11 }), kind: "CAPITAL_IN", amount: 10_000_000, description: "Chủ shop bổ sung quỹ" },
  });
  await db.cashMovement.create({
    data: { date: ngayVn(now, MOC_M), kind: "CUTOVER_ADJ_IN", amount: DICH.dieuChinhMoSo, description: "Điều chỉnh khi bật theo dõi nợ — khớp số dư ngân hàng" },
  });
}

/**
 * Ghi số dư mở sổ (ngày D0) sao cho quỹ cuối tháng trước = `DICH.quyDauThang12`. Gọi SAU khi mọi dòng
 * khác + mốc M đã ghi (bộ lọc quỹ đọc M).
 */
export async function ghiSoDuMoSoCanBang(db: PrismaClient, now: Date): Promise<number> {
  const moSo = await db.cashMovement.create({
    data: { date: ngayVn(now, NGAY_MO_SO), kind: "CAPITAL_IN", amount: 1, description: "Số dư tài khoản khi mở sổ quỹ" },
  });
  const { nam, thang } = thangLech(now, -1);
  const cuoiThangTruoc = ngayVn(now, { lech: -1, ngay: soNgayTrongThang(nam, thang) }, 23, 59);
  const ctx = await docNguCanhLoc(db);
  const quy = tinhQuyTuTong(await docTongNguon(ngayVn(now, NGAY_MO_SO), cuoiThangTruoc, ctx, db));
  const soDu = 1 + DICH.quyDauThang12 - quy;
  if (soDu < 10_000_000) {
    throw new Error(`Số dư mở sổ cân bằng ra ${soDu} — bộ số tháng cũ chi quá tay, chỉnh lại tỉ lệ tiền sàn/rút vốn`);
  }
  await db.cashMovement.update({ where: { id: moSo.id }, data: { amount: soDu } });
  return soDu;
}
