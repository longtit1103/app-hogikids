/**
 * Sinh đơn hàng HƯ CẤU cho bản xem thử trang Kênh — đi ĐÚNG các trường mà Lãi/Lỗ và trang Kênh đọc:
 *  - `itemsTotal` = Σ (unitPrice × quantity − lineDiscount) (giảm giá dòng shop chịu);
 *  - `discount` = voucher shop chịu cấp đơn; `platformFeeEst` = Σ khoản `raw.advanced_platform_fee`
 *    (đơn đã giao xong) hoặc phí tổng không chi tiết (đơn chờ/đang giao, đơn bù `backfilledFromMirror`),
 *    kênh không phí thật ⇒ ước tính % trên `itemsTotal`;
 *  - voucher sàn hỗ trợ = `raw.items[].discount_each_product` × quantity − `lineDiscount`;
 *  - đơn hoàn/huỷ: `returnedFee` + `raw.status` ("5" hoàn, "6" huỷ — cùng mã `hoanHuyTach` đọc).
 * Tất định: RNG gieo theo chuỗi khoá ⇒ chạy lại ra y hệt.
 */
import type { OrderStatus, Prisma } from "../../src/generated/prisma/client";
import { lamTronNghin, ngayVn } from "../seed-preview-tai-chinh/ngay-xem-thu";

import { CO_SAN_PHAM, SAN_PHAM_XEM_THU, TRONG_SO_NGAY, type MaSanPham, type ThamSoKenhKy } from "./tham-so-kenh-xem-thu";

/** Một đoạn ngày cần sinh đơn: tháng lệch `lech`, ngày [tuNgay, denNgay], hệ số co giãn số đơn. */
export type DoanNgay = { ma: string; lech: number; tuNgay: number; denNgay: number; heSo: number };

export type DongSinh = { variantId: string; sku: string; tenSp: string; soLuong: number; donGia: number; giam: number; san: number };

export type DonKenhSinh = {
  id: string;
  pancakeId: string;
  code: string;
  channelId: string;
  status: OrderStatus;
  orderedAt: Date;
  customerName: string | null;
  itemsTotal: number;
  discount: number;
  platformFeeEst: number;
  returnedFee: number;
  paidAtShop: number;
  backfilledFromMirror: boolean;
  phiChiTiet: Record<string, number>;
  dong: DongSinh[];
};

/** RNG tất định (mulberry32) gieo từ chuỗi. */
export function taoRng(khoa: string): () => number {
  let h = 1779033703 ^ khoa.length;
  for (let i = 0; i < khoa.length; i++) {
    h = Math.imul(h ^ khoa.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function chonTheoTrongSo<T>(rng: () => number, ds: readonly { gt: T; w: number }[]): T {
  const tong = ds.reduce((s, x) => s + x.w, 0);
  let r = rng() * tong;
  for (const x of ds) {
    r -= x.w;
    if (r < 0) return x.gt;
  }
  return ds[ds.length - 1].gt;
}

export const idBienThe = (ma: string, co: string) => `xk-v-${ma}-${co}`;
const hai = (n: number) => String(n).padStart(2, "0");
/** Số đơn chờ xử lý mỗi kênh mà Pancake chưa trả chi tiết phí ⇒ dòng "Pancake chưa trả chi tiết" ở B4. */
const SO_DON_CHUA_CO_CHI_TIET_PHI = 3;
const TEN_KHACH_TAI_SHOP =["Chị Lan", "Anh Minh", "Chị Hoa", "Khách lẻ", "Chị Thảo", "Anh Tuấn", "Chị Ngọc", "Khách lẻ"];

/** Ngày VN của `now` (1–31). */
export function ngayHomNayVn(now: Date): number {
  return new Date(now.getTime() + 7 * 3600 * 1000).getUTCDate();
}

/** Mã đơn giống định dạng từng sàn (hư cấu). */
function maDon(kenh: string, orderedAt: Date, rng: () => number, stt: number): string {
  const vn = new Date(orderedAt.getTime() + 7 * 3600 * 1000);
  const yymmdd = `${String(vn.getUTCFullYear()).slice(2)}${hai(vn.getUTCMonth() + 1)}${hai(vn.getUTCDate())}`;
  if (kenh === "shopee") return `${yymmdd}${Math.floor(rng() * 36 ** 6).toString(36).toUpperCase().padStart(6, "0")}`;
  if (kenh === "tiktok") return `57${String(Math.floor(rng() * 1e8)).padStart(8, "0")}${String(Math.floor(rng() * 1e8)).padStart(8, "0")}`;
  if (kenh === "lazada") return `LZ${yymmdd}${String(stt).padStart(4, "0")}`;
  return `BTT${yymmdd}${String(stt).padStart(3, "0")}`;
}

/** Trạng thái đơn hợp lệ theo tuổi đơn: hôm nay chờ xử lý, 1–2 ngày đang giao, cũ hơn hoàn thành. */
function trangThaiHopLe(kenh: string, lech: number, ngay: number, homNay: number): OrderStatus {
  if (kenh === "direct" || lech < 0) return "COMPLETED";
  const tuoi = homNay - ngay;
  return tuoi <= 0 ? "PENDING" : tuoi <= 2 ? "SHIPPING" : "COMPLETED";
}

/** Sinh mọi đơn của một kênh trong một đoạn ngày. */
export function sinhDonKenh(now: Date, kenh: string, doan: DoanNgay, ts: ThamSoKenhKy): DonKenhSinh[] {
  const rng = taoRng(`${kenh}|${doan.ma}`);
  const homNay = ngayHomNayVn(now);
  const soNgay = doan.denNgay - doan.tuNgay + 1;
  const ngayDs = Array.from({ length: soNgay }, (_, i) => doan.tuNgay + i);
  const trongSoNgay = ngayDs.map((n) => ({ gt: n, w: TRONG_SO_NGAY[(n - 1) % TRONG_SO_NGAY.length] }));
  // Đơn hoàn/huỷ là đơn đã đi một quãng ⇒ ở tháng hiện tại bỏ 2 ngày gần nhất (nếu còn chỗ).
  const ngayHoanDs = doan.lech === 0 && soNgay > 2 ? trongSoNgay.slice(0, soNgay - 2) : trongSoNgay;
  const spDs = SAN_PHAM_XEM_THU.filter((s) => (ts.tronSp[s.ma] ?? 0) > 0).map((s) => ({ gt: s, w: ts.tronSp[s.ma] as number }));
  const so = (x: number) => Math.round(x * doan.heSo);
  const loai: OrderStatus[] = [
    ...Array<OrderStatus>(so(ts.soDon)).fill("COMPLETED"),
    ...Array<OrderStatus>(so(ts.soHoan)).fill("RETURNED"),
    ...Array<OrderStatus>(so(ts.soHuy)).fill("CANCELLED"),
  ];

  let conDonBu = Math.min(ts.donBu, so(ts.soDon));
  let conThieuChiTiet = SO_DON_CHUA_CO_CHI_TIET_PHI;
  return loai.map((nhom, i) => {
    const hopLe = nhom === "COMPLETED";
    const ngay = chonTheoTrongSo(rng, hopLe ? trongSoNgay : ngayHoanDs);
    let orderedAt = ngayVn(now, { lech: doan.lech, ngay }, 8 + Math.floor(rng() * 14), Math.floor(rng() * 60));
    if (orderedAt.getTime() > now.getTime()) {
      const dauNgay = ngayVn(now, { lech: doan.lech, ngay });
      orderedAt = new Date(Math.max(dauNgay.getTime(), now.getTime() - (1 + (i % 50)) * 60_000));
    }
    const status = hopLe ? trangThaiHopLe(kenh, doan.lech, ngay, homNay) : nhom;

    // Dòng hàng: 1–2 sản phẩm khác nhau.
    const soDong = rng() < ts.haiDong && spDs.length > 1 ? 2 : 1;
    const daChon = new Set<MaSanPham>();
    const dong: DongSinh[] = [];
    while (dong.length < soDong) {
      const sp = chonTheoTrongSo(rng, spDs);
      if (daChon.has(sp.ma)) continue;
      daChon.add(sp.ma);
      const r = rng();
      const soLuong = r < ts.sl3 ? 3 : r < ts.sl3 + ts.sl2 ? 2 : 1;
      const co = CO_SAN_PHAM[Math.floor(rng() * CO_SAN_PHAM.length)];
      const giam = ts.giamRieng?.[sp.ma] ?? ts.giamMoiSp;
      const san = sp.giaBan >= 150_000 ? ts.sanHoTro.cao : ts.sanHoTro.thap;
      if (giam + san >= sp.giaBan) throw new Error(`Giảm giá ${sp.ma} vượt giá bán`);
      dong.push({ variantId: idBienThe(sp.ma, co), sku: `${sp.ma}-${co}`, tenSp: `${sp.ten} · Size ${co}`, soLuong, donGia: sp.giaBan, giam, san });
    }
    const itemsTotal = dong.reduce((s, d) => s + (d.donGia - d.giam) * d.soLuong, 0);
    const discount = rng() < ts.coVoucher ? Math.min(itemsTotal - 1_000, lamTronNghin(itemsTotal * ts.tiLeVoucher * (0.6 + 0.8 * rng()))) : 0;
    const doanhThuDon = itemsTotal - discount;

    // Phí sàn: có khoản chi tiết, trừ đơn bù (đơn hoàn thành, phí ước tính) và vài đơn chờ xử lý mà Pancake
    // mới báo tổng phí — đủ để B4 hiện hai dòng dư mà không làm lệch tỉ lệ từng khoản so với cùng kỳ.
    let platformFeeEst = 0;
    let phiChiTiet: Record<string, number> = {};
    let backfilledFromMirror = false;
    if (hopLe) {
      const khoan = Object.entries(ts.phi).map(([k, tiLe]) => [k, Math.round(doanhThuDon * (tiLe as number))] as const);
      platformFeeEst = ts.phiUocTinh ? Math.round(itemsTotal * ts.phiUocTinh) : khoan.reduce((s, [, x]) => s + x, 0);
      if (khoan.length > 0 && status === "COMPLETED" && conDonBu > 0) {
        conDonBu--;
        backfilledFromMirror = true;
      } else if (khoan.length > 0 && status === "PENDING" && conThieuChiTiet > 0) {
        conThieuChiTiet--;
      } else {
        phiChiTiet = Object.fromEntries(khoan);
      }
    }
    const returnedFee = nhom === "RETURNED" ? ts.phiHoan : nhom === "CANCELLED" ? ts.phiHuy : 0;

    return {
      id: `xk-o-${kenh}-${doan.ma}-${i}`,
      pancakeId: `XK-${kenh}-${doan.ma}-${i}`,
      code: maDon(kenh, orderedAt, rng, i + 1),
      channelId: kenh,
      status,
      orderedAt,
      customerName: kenh === "direct" ? TEN_KHACH_TAI_SHOP[i % TEN_KHACH_TAI_SHOP.length] : null,
      itemsTotal,
      discount,
      platformFeeEst,
      returnedFee,
      paidAtShop: kenh === "direct" && status === "COMPLETED" ? doanhThuDon : 0,
      backfilledFromMirror,
      phiChiTiet,
      dong,
    };
  });
}

/** Payload `raw` tối thiểu mà các báo cáo đọc (voucher sàn, phí từng khoản, hoàn/huỷ). */
function rawCuaDon(o: DonKenhSinh): Prisma.InputJsonValue {
  const raw: Record<string, Prisma.InputJsonValue> = {
    items: o.dong.map((d) => ({ quantity: d.soLuong, discount_each_product: d.giam + d.san })),
    advanced_platform_fee: { ...o.phiChiTiet, returned_fee: o.returnedFee },
  };
  if (o.status === "RETURNED") Object.assign(raw, { status: "5", status_name: "returned" });
  if (o.status === "CANCELLED") Object.assign(raw, { status: "6", status_name: "canceled" });
  return raw;
}

/** Dòng `Order` + `OrderItem` cho `createMany`. */
export function banGhiDon(ds: readonly DonKenhSinh[], now: Date): { don: Prisma.OrderCreateManyInput[]; dong: Prisma.OrderItemCreateManyInput[] } {
  const don: Prisma.OrderCreateManyInput[] = [];
  const dong: Prisma.OrderItemCreateManyInput[] = [];
  for (const o of ds) {
    don.push({
      id: o.id,
      pancakeId: o.pancakeId,
      code: o.code,
      channelId: o.channelId,
      status: o.status,
      orderedAt: o.orderedAt,
      statusChangedAt: o.orderedAt,
      customerName: o.customerName,
      itemsTotal: o.itemsTotal,
      discount: o.discount,
      platformFeeEst: o.platformFeeEst,
      returnedFee: o.returnedFee,
      paidAtShop: o.paidAtShop,
      backfilledFromMirror: o.backfilledFromMirror,
      syncedAt: now,
      raw: rawCuaDon(o),
    });
    o.dong.forEach((d, j) =>
      dong.push({
        id: `${o.id}-${j}`,
        orderId: o.id,
        variantId: d.variantId,
        sku: d.sku,
        productName: d.tenSp,
        quantity: d.soLuong,
        unitPrice: d.donGia,
        lineDiscount: d.giam * d.soLuong,
      })
    );
  }
  return { don, dong };
}
