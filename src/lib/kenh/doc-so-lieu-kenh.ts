/**
 * MỘT LẦN ĐỌC số liệu Lãi/Lỗ của một kỳ cho trang Kênh (spec §8, plan "điểm review 1").
 *
 * Đọc đúng bốn nguồn mà `calcPnl` đọc — đơn (mọi kênh, `pnlOrderSelect`), chi phí, thu nhập tài chính, tín dụng
 * TikTok tặng — trong MỘT `Promise.all`, rồi chạy CÙNG lõi `calcPnlCore` trên CÙNG mảng cho:
 *  - `t`: cả shop (= `calcPnl(range)`);
 *  - `theoKenh`: từng kênh có phát sinh (= `calcPnl(range, { channelId })`);
 *  - `chuoiNgay`: từng ngày × kênh (bucket như `computeDailySeries`, tín dụng bucket theo ngày).
 * Vì mọi số cùng một ảnh chụp dữ liệu, cầu nối lợi nhuận ròng cộng khớp TỪNG ĐỒNG (đơn về giữa chừng không làm
 * `t` lệch Σ kênh). Không viết công thức tiền nào ở đây — chỉ bucket và gom nhóm.
 *
 * "Kênh có phát sinh" = luật `computeChannelPnl`: có đơn (MỌI trạng thái) hoặc có chi phí gắn kênh thuộc danh mục
 * được phân bổ kênh (`DANH_MUC_KHONG_PHAN_BO_KENH` bị loại) — kể cả kênh đã tắt.
 *
 * Ngày theo khoá VN `khoaNgayPnl` (cùng khoá `calcPnl` dùng kẹp tín dụng) ⇒ Σ các ngày = cả kỳ, mọi trường.
 */
import { eachDayOfInterval, endOfDay, startOfDay } from "date-fns";

import { REAL_FEE_CHANNELS } from "@/lib/channels/real-fee-channels";
import type { DateRange } from "@/lib/date-range";
import type { DiemNgayKenh, DongTienTheoNhan, ThongTinKenh } from "@/lib/kenh/kieu-du-lieu-kenh";
import { prisma } from "@/lib/prisma";
import {
  calcPnlCore,
  DANH_MUC_KHONG_PHAN_BO_KENH,
  docTinDungTang,
  khoaNgayPnl,
  pnlOrderSelect,
  toPnlOrderInput,
  type PnlBreakdown,
  type PnlExpenseInput,
  type PnlIncomeInput,
  type PnlOrderInput,
  type PnlTinDungInput,
} from "@/lib/reports/pnl";

export type ChuoiNgaySoLieu = {
  /** Mọi ngày của kỳ (`yyyy-MM-dd` giờ VN), kể cả ngày trống. */
  ngay: string[];
  /** Kênh có phát sinh ⇒ một điểm mỗi ngày (cùng thứ tự `ngay`). */
  theoKenh: Map<string, DiemNgayKenh[]>;
};

export type SoLieuKenh = {
  /** Cả shop — cùng số `calcPnl(range)`. */
  t: PnlBreakdown;
  /** Kênh có phát sinh trong kỳ (kể cả đã tắt), thứ tự `Channel.sortOrder`. */
  kenhPhatSinh: ThongTinKenh[];
  /** Lăng kính từng kênh có phát sinh — cùng số `calcPnl(range, { channelId })`. */
  theoKenh: Map<string, PnlBreakdown>;
  /** Chi phí khác gắn kênh theo danh mục — Σ = shipping + packaging + returnBom + other của kênh. */
  chiPhiKhacTheoKenh: Map<string, DongTienTheoNhan[]>;
  /** Chi phí KHÔNG gắn kênh (channelId trống, danh mục ∉ purchase/fixed/interest) theo danh mục, gồm cả ads. */
  chiPhiKhongGanKenh: DongTienTheoNhan[];
  chuoiNgay: ChuoiNgaySoLieu;
  /** Mọi kênh trong Cài đặt (thứ tự `sortOrder`) — bộ chuyển kênh, dòng "chưa có đơn". */
  moiKenh: ThongTinKenh[];
};

type ChiPhiDoc = PnlExpenseInput & { ngay: string; tenDanhMuc: string };

/** Danh mục KHÔNG thuộc "chi phí khác" của kênh: ngoài lăng kính kênh hẳn, hoặc là quảng cáo (dòng riêng). */
const laChiPhiKhacKenh = (c: ChiPhiDoc): boolean =>
  c.categoryId !== "ads" && !DANH_MUC_KHONG_PHAN_BO_KENH.includes(c.categoryId);

/** Gom tiền theo tên danh mục; bỏ nhóm Σ = 0; sắp số tiền giảm dần rồi theo tên (ổn định). */
function gomTheoDanhMuc(ds: readonly ChiPhiDoc[]): DongTienTheoNhan[] {
  const g = new Map<string, number>();
  for (const c of ds) g.set(c.tenDanhMuc, (g.get(c.tenDanhMuc) ?? 0) + c.amount);
  return [...g]
    .filter(([, soTien]) => soTien !== 0)
    .map(([nhan, soTien]) => ({ nhan, soTien }))
    .sort((a, b) => b.soTien - a.soTien || a.nhan.localeCompare(b.nhan, "vi"));
}

function nhomTheoNgay<T>(ds: readonly T[], khoa: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of ds) {
    const k = khoa(x);
    const bucket = m.get(k);
    if (bucket) bucket.push(x);
    else m.set(k, [x]);
  }
  return m;
}

export async function docSoLieuKenh(range: DateRange): Promise<SoLieuKenh> {
  const to = endOfDay(range.to);
  const [donTho, chiPhiTho, thuNhapTho, tinDungTho, kenhTho] = await Promise.all([
    prisma.order.findMany({
      where: { orderedAt: { gte: range.from, lte: to } },
      select: { orderedAt: true, ...pnlOrderSelect },
    }),
    prisma.expense.findMany({
      where: { date: { gte: range.from, lte: to } },
      select: {
        categoryId: true,
        adsSource: true,
        channelId: true,
        amount: true,
        date: true,
        category: { select: { name: true } },
      },
    }),
    prisma.thuNhap.findMany({ where: { date: { gte: range.from, lte: to } }, select: { date: true, amount: true } }),
    docTinDungTang(range.from, to),
    prisma.channel.findMany({
      orderBy: { sortOrder: "asc" },
      select: { id: true, name: true, color: true, isActive: true, sortOrder: true, platformFeePct: true, paymentFeePct: true },
    }),
  ]);

  const don = donTho.map((o) => ({ ngay: khoaNgayPnl(o.orderedAt), dong: toPnlOrderInput(o) }));
  const donVao: PnlOrderInput[] = don.map((d) => d.dong);
  // `ngay` như `calcPnl` ⇒ tín dụng TikTok kẹp THEO NGÀY, cùng hàm thuần chuỗi ngày dùng.
  const chiPhi: ChiPhiDoc[] = chiPhiTho.map((e) => ({
    categoryId: e.categoryId,
    adsSource: e.adsSource,
    channelId: e.channelId,
    amount: e.amount,
    ngay: khoaNgayPnl(e.date),
    tenDanhMuc: e.category.name,
  }));
  const thuNhap = thuNhapTho.map((x) => ({ ngay: khoaNgayPnl(x.date), amount: x.amount }));
  const incomes: PnlIncomeInput[] = thuNhap.map((x) => ({ amount: x.amount }));
  const tinDung: PnlTinDungInput[] = tinDungTho.map((x) => ({ channelId: x.channelId, amount: x.amount, ngay: x.ngay }));

  const moiKenh: ThongTinKenh[] = kenhTho.map((c) => ({
    id: c.id,
    ten: c.name,
    mau: c.color,
    dangBat: c.isActive,
    thuTu: c.sortOrder,
    phiUocTinhPct: REAL_FEE_CHANNELS.has(c.id) ? null : c.platformFeePct + c.paymentFeePct,
  }));

  const coPhatSinh = new Set<string>(donVao.map((o) => o.channelId));
  for (const c of chiPhi) if (c.channelId && !DANH_MUC_KHONG_PHAN_BO_KENH.includes(c.categoryId)) coPhatSinh.add(c.channelId);
  const kenhPhatSinh = moiKenh.filter((k) => coPhatSinh.has(k.id));

  const t = calcPnlCore(donVao, chiPhi, { incomes, tinDungTang: tinDung });
  const theoKenh = new Map<string, PnlBreakdown>();
  const chiPhiKhacTheoKenh = new Map<string, DongTienTheoNhan[]>();
  for (const k of kenhPhatSinh) {
    theoKenh.set(k.id, calcPnlCore(donVao, chiPhi, { channelId: k.id, incomes, tinDungTang: tinDung }));
    chiPhiKhacTheoKenh.set(k.id, gomTheoDanhMuc(chiPhi.filter((c) => c.channelId === k.id && laChiPhiKhacKenh(c))));
  }
  const chiPhiKhongGanKenh = gomTheoDanhMuc(
    chiPhi.filter((c) => c.channelId === null && !DANH_MUC_KHONG_PHAN_BO_KENH.includes(c.categoryId))
  );

  // Chuỗi ngày: mỗi bucket là MỘT ngày ⇒ `calcPnlCore` kẹp tín dụng trên đúng ngày đó, Σ ngày = cả kỳ.
  const ngay = eachDayOfInterval({ start: startOfDay(range.from), end: to }).map(khoaNgayPnl);
  const donNgay = nhomTheoNgay(don, (d) => d.ngay);
  const chiPhiNgay = nhomTheoNgay(chiPhi, (c) => c.ngay);
  const tinDungNgay = nhomTheoNgay(tinDung, (x) => x.ngay as string);
  const chuoiTheoKenh = new Map<string, DiemNgayKenh[]>();
  for (const k of kenhPhatSinh) {
    chuoiTheoKenh.set(
      k.id,
      ngay.map((n): DiemNgayKenh => {
        const b = calcPnlCore((donNgay.get(n) ?? []).map((d) => d.dong), chiPhiNgay.get(n) ?? [], {
          channelId: k.id,
          tinDungTang: tinDungNgay.get(n) ?? [],
        });
        return {
          ngay: n,
          doanhThu: b.revenue - b.voucher,
          quangCao: b.ads,
          tinDungTang: b.adsTinDungTang,
          soDon: b.orderCount,
          loiNhuan: b.netProfit,
        };
      })
    );
  }

  return {
    t,
    kenhPhatSinh,
    theoKenh,
    chiPhiKhacTheoKenh,
    chiPhiKhongGanKenh,
    chuoiNgay: { ngay, theoKenh: chuoiTheoKenh },
    moiKenh,
  };
}

/** Chuỗi 0 cho kênh không phát sinh trong kỳ (trang một kênh luôn có đủ ngày). */
export function chuoiNgayRong(ngay: readonly string[]): DiemNgayKenh[] {
  return ngay.map((n) => ({ ngay: n, doanhThu: 0, quangCao: 0, tinDungTang: 0, soDon: 0, loiNhuan: 0 }));
}
