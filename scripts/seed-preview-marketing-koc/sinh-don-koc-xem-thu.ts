/**
 * Sinh đơn TikTok HƯ CẤU — đi đúng các trường mà tab KOC đọc:
 * `itemsTotal`, `discount`, `platformFeeEst`, `returnedFee`, `raw.status`, `raw.advanced_platform_fee`, giá vốn biến thể.
 * Tất định: RNG gieo theo chuỗi khoá, ngày tính lùi từ hôm nay.
 */
import type { OrderStatus, Prisma } from "../../src/generated/prisma/client";
import { taoRng } from "../seed-preview-kenh/sinh-don-kenh-xem-thu";

import { CO, KOC, lucVn, ngayLui, SAN_PHAM, TIEN_TO, TONG_DON, type KocXemThu, type SanPham } from "./tham-so-koc-xem-thu";

export type KieuHoan = "co-phi" | "chua-chot" | "tiktok-van-tra" | "mat-hoa-hong";
/** Xoay vòng để mỗi KOC hoàn nhiều có đủ các kiểu. */
const KIEU_HOAN: KieuHoan[] = ["co-phi", "mat-hoa-hong", "co-phi", "tiktok-van-tra", "co-phi", "chua-chot"];

type KetCuc = "hop-le" | "hoan" | "huy";
type Dong = { sp: SanPham; co: string; soLuong: number };
/** Một dòng đơn KOC TikTok: `dong` = chỉ số dòng hàng của đơn. */
type GanKoc = { koc: string; loai: string; dong: number[] };
export type DonXemThu = {
  maDon: string;
  lui: number;
  orderedAt: Date;
  status: OrderStatus;
  ketCuc: KetCuc;
  kieuHoan: KieuHoan | null;
  dong: Dong[];
  discount: number;
  itemsTotal: number;
  phi: Record<"platform_commission" | "affiliate_commission" | "payment_fee" | "tax", number>;
  returnedFee: number;
  khach: { id: string; order_count: number };
  gan: GanKoc[];
};

const spTheoMa = (ma: string) => SAN_PHAM.find((s) => s.ma === ma) as SanPham;
/** Sản phẩm cho đơn không qua KOC — hàng thanh lý chỉ bán lẻ tẻ. */
const SP_THUONG = ["VAY", "VAY", "ATC", "ATC", "BNL", "BNL", "QJG", "AKG", "DCC", "CVX", "TCC", "MLT", "SAK", "VAY", "ATC", "CVX"];

function chon<T>(rng: () => number, ds: readonly T[]): T {
  return ds[Math.floor(rng() * ds.length)];
}

function chonLoai(rng: () => number, loai: [string, number][]): string {
  let r = rng() * loai.reduce((s, [, w]) => s + w, 0);
  return (loai.find(([, w]) => (r -= w) < 0) ?? loai[0])[0];
}

/** `so` phần tử rải đều trong `ds`. */
function raiDeu<T>(ds: readonly T[], so: number): T[] {
  return Array.from({ length: Math.min(so, ds.length) }, (_, i) => ds[Math.floor(((i + 0.5) * ds.length) / Math.min(so, ds.length))]);
}

type KhungDon = { lui: number; ketCuc: KetCuc; kieuHoan: KieuHoan | null };

/** `so` đơn rải đều trên [tu, tu+dai) ngày lùi; đơn hoàn/hủy chỉ rơi vào đơn đã đi được vài ngày. */
function khung(rng: () => number, so: number, tu: number, dai: number, hoan: number, huy: number): KhungDon[] {
  const ds: KhungDon[] = Array.from({ length: so }, (_, i) => ({
    lui: tu + Math.min(dai - 1, Math.floor(((i + rng()) * dai) / so)),
    ketCuc: "hop-le",
    kieuHoan: null,
  }));
  const du = () => ds.filter((d) => d.lui >= 3 && d.ketCuc === "hop-le");
  raiDeu(du(), hoan).forEach((d, i) => Object.assign(d, { ketCuc: "hoan", kieuHoan: KIEU_HOAN[i % KIEU_HOAN.length] }));
  raiDeu(du(), huy).forEach((d) => Object.assign(d, { ketCuc: "huy" }));
  return ds;
}

function taoDong(rng: () => number, ds: readonly string[], maCo?: string): Dong[] {
  // Mã đầu danh sách bán gần một nửa, phần còn lại chia đều.
  const chinh = spTheoMa(maCo ?? (rng() < 0.45 ? ds[0] : chon(rng, ds)));
  const dong: Dong[] = [{ sp: chinh, co: chon(rng, CO), soLuong: rng() < 0.1 ? 2 : 1 }];
  if (!maCo && ds.length > 1 && rng() < 0.15) {
    const them = spTheoMa(chon(rng, ds));
    if (them.ma !== chinh.ma) dong.push({ sp: them, co: chon(rng, CO), soLuong: 1 });
  }
  return dong;
}

function dungDon(rng: () => number, now: Date, stt: number, k: KhungDon, dong: Dong[], gan: GanKoc[], tiLeHoaHong: number): DonXemThu {
  const ngay = ngayLui(now, k.lui);
  let orderedAt = lucVn(ngay, 8 + Math.floor(rng() * 14), Math.floor(rng() * 60));
  // Đơn hôm nay không được nằm ở tương lai; chạy lúc rạng sáng thì dồn về đầu ngày.
  if (orderedAt.getTime() > now.getTime()) {
    orderedAt = new Date(Math.max(lucVn(ngay, 0).getTime(), now.getTime() - (1 + (stt % 50)) * 60_000));
  }
  const itemsTotal = dong.reduce((s, d) => s + d.sp.giaBan * d.soLuong, 0);
  const coVoucher = rng() < 0.3 && !dong.some((d) => d.sp.ma === "SAK");
  const discount = coVoucher ? (5 + Math.floor(rng() * 4) * 5) * 1000 : 0;
  const thu = itemsTotal - discount;
  const phi = {
    platform_commission: Math.round(thu * 0.06),
    affiliate_commission: gan.length > 0 ? Math.round(thu * tiLeHoaHong) : 0,
    payment_fee: Math.round(thu * 0.04),
    tax: Math.round(thu * 0.015),
  };
  let returnedFee = 0;
  if (k.ketCuc === "huy") returnedFee = rng() < 0.25 ? 5_000 : 0;
  if (k.ketCuc === "hoan" && k.kieuHoan !== "chua-chot") {
    returnedFee = (8 + Math.floor(rng() * 15)) * 1000 + (k.kieuHoan === "mat-hoa-hong" ? phi.affiliate_commission : 0);
  }
  const khachStt = Math.floor(rng() * 800);
  return {
    maDon: `579990${String(stt).padStart(12, "0")}`,
    lui: k.lui,
    orderedAt,
    status:
      k.ketCuc === "hoan" ? "RETURNED" : k.ketCuc === "huy" ? "CANCELLED" : k.lui === 0 ? "PENDING" : k.lui <= 3 ? "SHIPPING" : "COMPLETED",
    ketCuc: k.ketCuc,
    kieuHoan: k.kieuHoan,
    dong,
    discount,
    itemsTotal,
    phi,
    returnedFee,
    khach: { id: `${TIEN_TO}c-${khachStt}`, order_count: khachStt % 7 === 0 ? 3 : khachStt % 4 === 0 ? 2 : 1 },
    gan,
  };
}

/** Đơn của một KOC trong một kỳ. Hôm nay không có dòng KOC (lượt đêm chưa kéo tới) nên đơn KOC lùi từ 1 ngày. */
function donCuaKoc(now: Date, koc: KocXemThu, stt: () => number, kyso: 0 | 1): DonXemThu[] {
  const rng = taoRng(`koc|${koc.ten}|${kyso}`);
  const { don, hoan, huy } = koc.ky[kyso];
  if (don === 0) return [];
  let hoanDonVao = koc.hoanDonVao?.so ?? 0;
  return khung(rng, don, kyso === 0 ? 1 : 30, kyso === 0 ? 29 : 30, hoan, huy).map((k) => {
    const ep = k.ketCuc === "hoan" && hoanDonVao-- > 0 ? koc.hoanDonVao?.ma : undefined;
    const dong = taoDong(rng, koc.sanPham, ep);
    const gan = [{ koc: koc.ten, loai: chonLoai(rng, koc.loai), dong: dong.map((_, i) => i) }];
    return dungDon(rng, now, stt(), k, dong, gan, koc.tiLeHoaHong);
  });
}

export function sinhDon(now: Date): DonXemThu[] {
  let so = 0;
  const stt = () => ++so;
  const ra: DonXemThu[] = [];
  for (const kyso of [0, 1] as const) {
    const cuaKoc = KOC.flatMap((k) => donCuaKoc(now, k, stt, kyso));
    // Một đơn hai KOC ở kỳ gần nhất: cả đơn phải về người có giá trị dòng lớn hơn.
    if (kyso === 0) {
      const dong: Dong[] = [
        { sp: spTheoMa("DCC"), co: "110", soLuong: 1 },
        { sp: spTheoMa("TCC"), co: "110", soLuong: 1 },
      ];
      const gan = [
        { koc: KOC[0].ten, loai: "VIDEO", dong: [0] },
        { koc: KOC[6].ten, loai: "VIDEO", dong: [1] },
      ];
      cuaKoc.push(dungDon(taoRng("hai-koc"), now, stt(), { lui: 4, ketCuc: "hop-le", kieuHoan: null }, dong, gan, 0.1));
    }
    const rng = taoRng(`thuong|${kyso}`);
    const soThuong = TONG_DON[kyso] - cuaKoc.length;
    const thuong = khung(rng, soThuong, kyso === 0 ? 0 : 30, 30, Math.round(soThuong * 0.07), Math.round(soThuong * 0.05)).map((k) =>
      dungDon(rng, now, stt(), k, taoDong(rng, SP_THUONG, chon(rng, SP_THUONG)), [], 0),
    );
    ra.push(...cuaKoc, ...thuong);
  }
  return ra;
}

export const idBienThe = (ma: string, co: string) => `${TIEN_TO}v-${ma}-${co}`;
export function banGhiDon(ds: readonly DonXemThu[], now: Date) {
  const don: Prisma.OrderCreateManyInput[] = [];
  const dong: Prisma.OrderItemCreateManyInput[] = [];
  for (const o of ds) {
    const id = `${TIEN_TO}o-${o.maDon}`;
    const raw: Record<string, Prisma.InputJsonValue> = {
      advanced_platform_fee: { ...o.phi, returned_fee: o.returnedFee },
      customer: o.khach,
    };
    if (o.ketCuc === "hoan") Object.assign(raw, { status: "5", status_name: "returned" });
    if (o.ketCuc === "huy") Object.assign(raw, { status: "6", status_name: "canceled" });
    don.push({
      id,
      pancakeId: o.maDon,
      code: o.maDon,
      channelId: "tiktok",
      status: o.status,
      orderedAt: o.orderedAt,
      statusChangedAt: o.orderedAt,
      itemsTotal: o.itemsTotal,
      discount: o.discount,
      platformFeeEst: o.ketCuc === "huy" ? 0 : Object.values(o.phi).reduce((s, x) => s + x, 0),
      returnedFee: o.returnedFee,
      syncedAt: now,
      raw,
    });
    o.dong.forEach((d, j) =>
      dong.push({
        id: `${id}-${j}`,
        orderId: id,
        variantId: idBienThe(d.sp.ma, d.co),
        sku: `XKOC-${d.sp.ma}-${d.co}`,
        productName: d.sp.ten,
        quantity: d.soLuong,
        unitPrice: d.sp.giaBan,
      }),
    );
  }
  return { don, dong };
}
