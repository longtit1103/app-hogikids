/**
 * Sinh đơn hàng HƯ CẤU cho bản xem thử — mỗi "đoạn" (một tháng hoặc nửa tháng) khớp ĐÚNG TỪNG ĐỒNG các
 * tổng P&L đọc từ đơn: Σ itemsTotal, Σ voucher (`discount`), Σ phí sàn (`platformFeeEst`), Σ giá vốn
 * (qty × `Variant.costPrice`), Σ giảm giá dòng shop chịu, Σ voucher sàn tài trợ (qua `raw.items`) và
 * Σ phí sàn đơn hoàn/hủy (`returnedFee`). Tất định — chạy lại ra y hệt.
 */
import type { Prisma, PrismaClient } from "../../src/generated/prisma/client";

import { chiaTheoTrongSo, ngayVn } from "./ngay-xem-thu";

export type DoanDon = {
  ma: string;
  lech: number;
  tuNgay: number;
  denNgay: number;
  itemsTotal: number;
  voucher: number;
  giamGiaSp: number;
  sanTroGia: number;
  phiSan: number;
  giaVon: number;
  phiHoanHuy: number;
  soDon: number;
  banTaiShop?: readonly { ma: string; ngay: number; tien: number }[];
};

/** Danh mục sản phẩm hư cấu (giá vốn cố định — COGS là giá vốn HIỆN HÀNH). */
const DANH_MUC_SP = [
  { ma: "XT-V01", ten: "Bộ cotton bé trai Gấu nâu", nhan: "100/Nâu", giaBan: 189_000, giaVon: 72_000 },
  { ma: "XT-V02", ten: "Váy hoa nhí bé gái", nhan: "110/Vàng", giaBan: 219_000, giaVon: 88_000 },
  { ma: "XT-V03", ten: "Áo khoác gió 2 lớp", nhan: "120/Xanh", giaBan: 289_000, giaVon: 121_000 },
  { ma: "XT-V04", ten: "Set đồ ngủ dài tay", nhan: "90/Hồng", giaBan: 169_000, giaVon: 61_000 },
  { ma: "XT-V05", ten: "Quần jean co giãn", nhan: "110/Xanh đậm", giaBan: 199_000, giaVon: 83_000 },
  { ma: "XT-V06", ten: "Áo thun cổ tròn basic", nhan: "100/Trắng", giaBan: 99_000, giaVon: 38_000 },
  { ma: "XT-V07", ten: "Đầm công chúa ren", nhan: "120/Trắng", giaBan: 329_000, giaVon: 142_000 },
  { ma: "XT-V08", ten: "Bộ thể thao bé trai", nhan: "130/Đen", giaBan: 249_000, giaVon: 104_000 },
  { ma: "XT-V09", ten: "Mũ len tai gấu", nhan: "Freesize/Be", giaBan: 79_000, giaVon: 27_000 },
  { ma: "XT-V10", ten: "Áo len cardigan", nhan: "110/Kem", giaBan: 259_000, giaVon: 109_000 },
] as const;

type DongDon = { maBienThe: string; sku: string; tenSp: string; soLuong: number; donGia: number; giamDong: number; giamMoiSpTho: number };

export type DonSinh = {
  pancakeId: string;
  code: string;
  channelId: string;
  status: "COMPLETED" | "SHIPPING" | "RETURNED";
  orderedAt: Date;
  itemsTotal: number;
  discount: number;
  platformFeeEst: number;
  returnedFee: number;
  paidAtShop: number;
  customerName: string | null;
  phiChiTiet: Record<string, number>;
  dong: DongDon[];
};

export type BienTheCanBang = { ma: string; giaVon: number; ten: string };

/** Phí sàn một đơn tách khoản theo whitelist `KHOAN_PHI` (Σ khoản = phí đơn). */
function tachPhi(phi: number): Record<string, number> {
  const hoaHong = Math.round(phi * 0.6);
  const giaoDich = Math.round(phi * 0.2);
  const dichVu = Math.round(phi * 0.12);
  return { platform_commission: hoaHong, payment_fee: giaoDich, service_fee: dichVu, tax: phi - hoaHong - giaoDich - dichVu };
}

const hai = (n: number) => String(n).padStart(2, "0");

/** Sinh đơn của một đoạn. Ném nếu bộ số không dựng được (giá vốn âm…). */
export function sinhDonCuaDoan(now: Date, d: DoanDon): { don: DonSinh[]; canBang: BienTheCanBang } {
  const span = d.denNgay - d.tuNgay + 1;
  const don: DonSinh[] = [];
  let giaVonDaCo = 0;

  // 1) Đơn bán tại shop (kênh direct): không voucher, không phí, khách trả tại shop.
  const dacBiet = d.banTaiShop ?? [];
  for (const [i, s] of dacBiet.entries()) {
    const sp = DANH_MUC_SP[(i * 4 + 2) % DANH_MUC_SP.length];
    giaVonDaCo += 2 * sp.giaVon;
    don.push({
      pancakeId: `XT-${d.ma}-TS${i}`,
      code: s.ma,
      channelId: "direct",
      status: "COMPLETED",
      orderedAt: ngayVn(now, { lech: d.lech, ngay: s.ngay }, 10, 15),
      itemsTotal: s.tien,
      discount: 0,
      platformFeeEst: 0,
      returnedFee: 0,
      paidAtShop: s.tien,
      customerName: "Khách lẻ",
      phiChiTiet: {},
      dong: [{ maBienThe: sp.ma, sku: sp.ma, tenSp: sp.ten, soLuong: 2, donGia: Math.round(s.tien / 2), giamDong: 0, giamMoiSpTho: 0 }],
    });
  }

  // 2) Đơn sàn thường — chia các tổng còn lại theo CÙNG trọng số (tỉ lệ giữa các đơn nhất quán).
  const n = d.soDon;
  const conItems = d.itemsTotal - dacBiet.reduce((s, x) => s + x.tien, 0);
  const items = chiaTheoTrongSo(conItems, n);
  const voucher = chiaTheoTrongSo(d.voucher, n);
  const phi = chiaTheoTrongSo(d.phiSan, n);
  const vonDich = chiaTheoTrongSo(d.giaVon - giaVonDaCo, n);
  const giamDich = chiaTheoTrongSo(d.giamGiaSp, n);
  const sanDich = chiaTheoTrongSo(d.sanTroGia, n);

  // Số lượng: sàn theo giá vốn đích, rồi rót thêm từng chiếc tới khi phần dư < giá vốn rẻ nhất.
  const sp = Array.from({ length: n }, (_, i) => DANH_MUC_SP[(i * 3) % DANH_MUC_SP.length]);
  const sl = sp.map((s, i) => Math.max(1, Math.floor(vonDich[i] / s.giaVon)));
  let du = d.giaVon - giaVonDaCo - sl.reduce((s, q, i) => s + q * sp[i].giaVon, 0);
  for (let vong = 0; du > 0 && vong < 50; vong++) {
    let them = false;
    for (let i = 0; i < n; i++) {
      if (du >= sp[i].giaVon) {
        sl[i] += 1;
        du -= sp[i].giaVon;
        them = true;
      }
    }
    if (!them) break;
  }
  if (du === 0) {
    // Biến thể cân bằng cần giá vốn > 0 (0 = "thiếu giá vốn" — báo động giả): bớt một chiếc ở đơn đầu có ≥2.
    const j = sl.findIndex((q) => q >= 2);
    if (j < 0) throw new Error(`Đoạn ${d.ma}: không cân được giá vốn`);
    sl[j] -= 1;
    du = sp[j].giaVon;
  }
  if (du < 0) throw new Error(`Đoạn ${d.ma}: giá vốn đích ${d.giaVon} nhỏ hơn giá vốn tối thiểu của đơn`);

  let duGiam = 0;
  let duSan = 0;
  for (let i = 0; i < n; i++) {
    const q = sl[i];
    const giam = q * Math.floor(giamDich[i] / q);
    const san = q * Math.floor(sanDich[i] / q);
    duGiam += giamDich[i] - giam;
    duSan += sanDich[i] - san;
    const ngay = d.tuNgay + ((i * 7) % span);
    const kenh = i % 20 < 11 ? "tiktok" : "shopee";
    const orderedAt = ngayVn(now, { lech: d.lech, ngay }, 8 + ((i * 5) % 8), (i * 13) % 60);
    const ma = `${kenh === "tiktok" ? "57" : "26"}${String(orderedAt.getTime()).slice(-9, -4)}${hai(i % 100)}`;
    don.push({
      pancakeId: `XT-${d.ma}-${i}`,
      code: ma,
      channelId: kenh,
      status: now.getTime() - orderedAt.getTime() < 3 * 86_400_000 ? "SHIPPING" : "COMPLETED",
      orderedAt,
      itemsTotal: items[i],
      discount: voucher[i],
      platformFeeEst: phi[i],
      returnedFee: 0,
      paidAtShop: 0,
      customerName: null,
      phiChiTiet: tachPhi(phi[i]),
      dong: [
        {
          maBienThe: sp[i].ma,
          sku: sp[i].ma,
          tenSp: sp[i].ten,
          soLuong: q,
          donGia: Math.round((items[i] + giam) / q),
          giamDong: giam,
          giamMoiSpTho: (giam + san) / q,
        },
      ],
    });
  }

  // Dòng cân bằng (qty 1) ở đơn sàn cuối: nhận phần giá vốn dư + phần giảm giá/voucher sàn lẻ đồng.
  const canBang: BienTheCanBang = { ma: `XT-BU-${d.ma}`, giaVon: du, ten: "Phụ kiện tặng kèm theo lô" };
  don[don.length - 1].dong.push({
    maBienThe: canBang.ma,
    sku: canBang.ma,
    tenSp: canBang.ten,
    soLuong: 1,
    donGia: duGiam + 15_000,
    giamDong: duGiam,
    giamMoiSpTho: duGiam + duSan,
  });

  // 3) Đơn hoàn/hủy mang phí sàn thật sàn giữ (không vào doanh thu).
  const phiHoan = chiaTheoTrongSo(d.phiHoanHuy, 2);
  for (let i = 0; i < 2; i++) {
    const s0 = DANH_MUC_SP[(i * 5 + 1) % DANH_MUC_SP.length];
    don.push({
      pancakeId: `XT-${d.ma}-H${i}`,
      code: `57${hai(d.tuNgay + i)}${hai(Math.abs(d.lech))}00${i}`,
      channelId: i === 0 ? "tiktok" : "shopee",
      status: "RETURNED",
      orderedAt: ngayVn(now, { lech: d.lech, ngay: d.tuNgay + Math.min(span - 1, 2 + i * 5) }, 11, 0),
      itemsTotal: s0.giaBan * 2,
      discount: 0,
      platformFeeEst: 0,
      returnedFee: phiHoan[i],
      paidAtShop: 0,
      customerName: null,
      phiChiTiet: {},
      dong: [{ maBienThe: s0.ma, sku: s0.ma, tenSp: s0.ten, soLuong: 2, donGia: s0.giaBan, giamDong: 0, giamMoiSpTho: 0 }],
    });
  }
  return { don, canBang };
}

/** Ghi danh mục sản phẩm + mọi đơn của các đoạn. */
export async function ghiDonHang(db: PrismaClient, now: Date, doan: readonly DoanDon[]): Promise<void> {
  const sp = await db.product.create({
    data: { pancakeId: "XT-P-QUAN-AO", name: "Quần áo trẻ em (xem thử)", categoryName: "Xem thử", syncedAt: now },
    select: { id: true },
  });
  const idBienThe = new Map<string, string>();
  for (const v of DANH_MUC_SP) {
    const r = await db.variant.create({
      data: { pancakeId: v.ma, productId: sp.id, sku: v.ma, label: `${v.ten} · ${v.nhan}`, sellPrice: v.giaBan, stock: 40, costPrice: v.giaVon, syncedAt: now },
      select: { id: true },
    });
    idBienThe.set(v.ma, r.id);
  }

  for (const d of doan) {
    const { don, canBang } = sinhDonCuaDoan(now, d);
    const r = await db.variant.create({
      data: { pancakeId: canBang.ma, productId: sp.id, sku: canBang.ma, label: canBang.ten, sellPrice: 15_000, stock: 0, costPrice: canBang.giaVon, syncedAt: now },
      select: { id: true },
    });
    idBienThe.set(canBang.ma, r.id);

    for (const o of don) {
      const raw: Prisma.InputJsonValue = {
        items: o.dong.map((x) => ({ quantity: x.soLuong, discount_each_product: x.giamMoiSpTho })),
        advanced_platform_fee: { ...o.phiChiTiet, returned_fee: o.returnedFee },
      };
      await db.order.create({
        data: {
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
          syncedAt: now,
          raw,
          items: {
            create: o.dong.map((x) => ({
              variantId: idBienThe.get(x.maBienThe) ?? null,
              sku: x.sku,
              productName: x.tenSp,
              quantity: x.soLuong,
              unitPrice: x.donGia,
              lineDiscount: x.giamDong,
            })),
          },
        },
      });
    }
  }
}
