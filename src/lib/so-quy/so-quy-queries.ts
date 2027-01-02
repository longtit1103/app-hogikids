import { cache } from "react";

import type { Prisma } from "@/generated/prisma/client";
import { endOfDay, startOfDay, startOfMonth, subDays } from "date-fns";

import { chieuTien } from "@/lib/cash-movements/cash-movement-kinds";
import { type DateRange } from "@/lib/date-range";
import {
  DINH_KY_RONG,
  demDinhKyChuaGhi,
  khoaDaSinh,
  type DinhKyChuaGhi,
} from "@/lib/expenses/dinh-ky-chua-ghi";
import {
  dieuKienChiPhiTruQuy,
  dieuKienViTiktokCongLai,
} from "@/lib/no-phai-tra/dieu-kien-chi-phi-tru-quy";
import { docMocM } from "@/lib/no-phai-tra/cong-bat-no-phai-tra";
import { docNguCanhLoc, docNguCanhLocTrongRequest } from "@/lib/no-phai-tra/doc-ngu-canh-loc";
import type { NguCanhLoc } from "@/lib/no-phai-tra/the-cua-dong-chi";
import { prisma } from "@/lib/prisma";
import {
  ghepSoQuyThang,
  TONG_RONG,
  type SoQuyThang,
  type TongNguon,
} from "@/lib/so-quy/cong-thuc-so-quy";
import { khoaNgayVn } from "@/lib/so-quy/dong-chay-so-quy";
import { demGiaoDichShopeeChuaPhanLoai } from "@/lib/so-quy/giao-dich-shopee-chua-phan-loai";
import { tongTienBanTrucTiep } from "@/lib/so-quy/tien-ban-truc-tiep";

/**
 * Đọc số cho thẻ "Quỹ còn lại". Trục DÒNG TIỀN thuần: chỉ đọc tiền ĐÃ VÀO/RA THẬT —
 * ghi tay, TikTok về bank, Shopee rút ví, Sổ chi phí, ads TikTok sàn trừ ví, sổ thu nhập (lãi tiết
 * kiệm đã nhận), tiền khách trả tại shop (đơn bán trực tiếp).
 *
 * KHÔNG đọc tiền DỰ KIẾN (số thu theo đơn đã giao) và không đọc net sàn chốt còn nằm trong ví — cộng
 * chúng cùng tiền đã về là đếm 2 lần. Ngoại lệ DUY NHẤT chạm bảng đơn là `tien-ban-truc-tiep.ts`
 * (đúng cột tiền khách đã trả, đúng kênh bán trực tiếp). Lưới
 * `tests/unit/so-quy/khong-dung-tien-du-kien.test.ts` đọc chính mã nguồn thư mục này để canh.
 */

/** Khoảng ngày đã chuẩn hoá biên (đầu ngày → cuối ngày giờ VN); thiếu `gte` ⇒ không chặn dưới. */
export type KhoangNgayQuy = { gte?: Date; lte: Date };

/** Biên kỳ: `tu = null` ⇒ không chặn dưới (dùng cho lượt đếm toàn lịch sử). */
export function bien(tu: Date | null, den: Date): KhoangNgayQuy {
  return tu === null ? { lte: endOfDay(den) } : { gte: startOfDay(tu), lte: endOfDay(den) };
}

/**
 * Bộ lọc `where` DUY NHẤT của 6 nguồn tiền đọc từ bảng riêng (nguồn thứ 7 — đơn bán trực tiếp — có
 * bộ lọc chung riêng ở `tien-ban-truc-tiep.ts`). Mọi lượt đọc tiền quỹ — tổng của thẻ "Quỹ còn lại"
 * (`docTongNguon`) lẫn từng dòng của Sổ quỹ dòng chạy — PHẢI lấy `where` từ đây: mỗi bên tự viết là
 * sớm muộn trôi nhau (thêm/bớt một điều kiện ở một bên), và bảng chi tiết cộng ra số khác thẻ.
 *
 * Mỗi nguồn neo đúng CỘT NGÀY tiền thật vào/ra: đổi sang cột khác (vd ngày đồng bộ) là tiền nhảy kỳ.
 *
 * `ctx` (nợ phải trả): mốc M + lịch sử gắn nền tảng ads ↔ thẻ. `mocM` null ⇒ hai nguồn `chiPhi` /
 * `adsTiktokTruVi` y hệt bộ lọc cũ; bật ⇒ bỏ phần thẻ/ví ads đã gánh (`dieu-kien-chi-phi-tru-quy.ts`).
 */
export function boLocNguonQuy(khoang: KhoangNgayQuy, ctx: NguCanhLoc) {
  return {
    /** Ghi tay — mọi loại; chiều vào/ra suy từ `kind` lúc cộng, không lọc ở đây. */
    ghiTay: { date: khoang } satisfies Prisma.CashMovementWhereInput,
    /** TikTok chuyển về bank: CHỈ lệnh đã trả, theo mốc trả. */
    tiktokVeBank: { status: "PAID", paidTime: khoang } satisfies Prisma.TiktokPaymentWhereInput,
    /** Ví Shopee: CHỈ lệnh rút (có dấu — dòng đảo lệnh rút mang dương), theo mốc giao dịch ví. */
    shopeeRutVi: { type: "WITHDRAWAL", txnTime: khoang } satisfies Prisma.ShopeeSettlementWhereInput,
    /**
     * Sổ chi phí — MỌI danh mục (kể cả Nhập hàng: tiền thật ra khỏi quỹ dù không vào Lãi/Lỗ), mọi nguồn,
     * TRỪ tiền nạp quảng cáo lấy thẳng từ ví Shopee (chưa bao giờ vào quỹ) và phần đã có thẻ/ví gánh (sau mốc M): chi
     * trừ vào thẻ, ads nền tảng đã gắn thẻ, ads ví trả trước.
     */
    chiPhi: dieuKienChiPhiTruQuy(ctx, khoang) satisfies Prisma.ExpenseWhereInput,
    /** Ads TikTok sàn trừ thẳng vào ví, theo mốc tạo lệnh — chỉ phần trước khi thẻ gánh ads TikTok. */
    adsTiktokTruVi: dieuKienViTiktokCongLai(ctx, khoang) satisfies Prisma.TiktokAdsSettlementWhereInput,
    /** Thu nhập tài chính đã nhận, theo ngày tiền về. */
    thuNhap: { date: khoang } satisfies Prisma.ThuNhapWhereInput,
  };
}

/**
 * Client đọc đủ 7 nguồn quỹ + ngữ cảnh lọc — prisma gốc hoặc `tx` đang chạy (bước bật nợ phải trả đọc lại quỹ
 * cuối ngày trước M TRONG transaction, sau khoá EXCLUSIVE — không mượn thêm kết nối pool trong lúc giữ khoá).
 */
export type DbQuy = Pick<
  Prisma.TransactionClient,
  | "cashMovement"
  | "tiktokPayment"
  | "shopeeSettlement"
  | "expense"
  | "tiktokAdsSettlement"
  | "thuNhap"
  | "order"
  | "setting"
  | "ganNenTangThe"
  | "viAdsTraTruoc"
>;

/**
 * 7 lượt đọc song song → 9 con số của `TongNguon`. Kỳ rỗng (tu > den) là hợp lệ: mọi số 0.
 * Thiếu `ctx` ⇒ tự đọc tươi (`docNguCanhLoc()` trần) — caller đọc nhiều kỳ cùng lượt nên truyền một ctx.
 */
export async function docTongNguon(
  tu: Date | null,
  den: Date,
  ctx?: NguCanhLoc,
  db: DbQuy = prisma
): Promise<TongNguon> {
  if (tu !== null && startOfDay(tu) > endOfDay(den)) return { ...TONG_RONG };
  const khoang = bien(tu, den);
  const loc = boLocNguonQuy(khoang, ctx ?? (await docNguCanhLoc(db)));

  const [ghiTay, tiktok, shopee, chiPhi, adsVi, thuNhap, banTrucTiep] = await Promise.all([
    // Nhóm theo CẢ `cardId`: chiều của `ADS_TOPUP` phụ thuộc dòng (nạp bằng thẻ không chạm quỹ).
    db.cashMovement.groupBy({ by: ["kind", "cardId"], where: loc.ghiTay, _sum: { amount: true } }),
    db.tiktokPayment.aggregate({ where: loc.tiktokVeBank, _sum: { settlementValue: true } }),
    db.shopeeSettlement.aggregate({ where: loc.shopeeRutVi, _sum: { amount: true } }),
    db.expense.aggregate({ where: loc.chiPhi, _sum: { amount: true } }),
    db.tiktokAdsSettlement.aggregate({
      where: loc.adsTiktokTruVi,
      _sum: { settlementAmount: true },
    }),
    // Thu nhập ngoài bán hàng (hiện chỉ lãi sổ tiết kiệm). Tiền THẬT đã về tài khoản đúng ngày `date`
    // — KHÔNG phải số dự kiến, nên đường đọc này hợp lệ với lưới canh thư mục. Cùng `khoang` với các
    // nguồn trên: sai biên kỳ ở đây là lãi nhảy tháng, ĐẦU KỲ(N+1) lệch CUỐI KỲ(N).
    db.thuNhap.aggregate({ where: loc.thuNhap, _sum: { amount: true } }),
    // Cùng `khoang` với các nguồn trên — lệch biên là tiền bán nhảy tháng, ĐẦU KỲ(N+1) ≠ CUỐI KỲ(N).
    tongTienBanTrucTiep(khoang, db),
  ]);

  // Chiều vào/ra SUY từ `kind` (một định nghĩa duy nhất ở cash-movement-kinds) — không cột riêng.
  // `ADS_TOPUP`: không thẻ ⇒ nguồn riêng `napViTuBank`; có thẻ ⇒ KHONG_QUY, không vào nguồn nào.
  let ghiTayVao = 0;
  let ghiTayRa = 0;
  let napViTuBank = 0;
  for (const g of ghiTay) {
    const tien = g._sum.amount ?? 0;
    const chieu = chieuTien(g.kind, { coCard: g.cardId !== null });
    if (chieu === "KHONG_QUY") continue;
    if (g.kind === "ADS_TOPUP") napViTuBank += tien;
    else if (chieu === "IN") ghiTayVao += tien;
    else ghiTayRa += tien;
  }

  return {
    ghiTayVao,
    ghiTayRa,
    tiktokVeBank: tiktok._sum.settlementValue ?? 0,
    shopeeRutViCoDau: shopee._sum.amount ?? 0,
    chiPhi: chiPhi._sum.amount ?? 0,
    adsTiktokViCoDau: adsVi._sum.settlementAmount ?? 0,
    thuNhap: thuNhap._sum.amount ?? 0,
    banTrucTiep,
    napViTuBank,
  };
}

/** Ngày mở sổ = ngày dòng ghi tay ĐẦU TIÊN toàn bảng; null = chưa mở sổ (thẻ quỹ chỉ mời nhập quỹ). */
export async function ngayMoSo(db: Pick<Prisma.TransactionClient, "cashMovement"> = prisma): Promise<Date | null> {
  const r = await db.cashMovement.aggregate({ _min: { date: true } });
  return r._min.date ? startOfDay(r._min.date) : null;
}

/**
 * `ngayMoSo` NHỚ THEO REQUEST (React `cache` — phạm vi một lượt render server): tab Dòng tiền đọc D0 ở
 * nhiều nơi cùng lượt (thẻ Quỹ, ô ví sàn bên cạnh, banner dự báo ở layout) — mỗi nơi một query
 * `MIN(date)` giống hệt nhau. D0 chỉ đổi khi GHI `CashMovement`, mà lượt render không ghi bảng đó.
 *
 * CHỈ dùng trên đường đọc lúc RENDER. Server action / script vừa ghi rồi đọc PHẢI gọi `ngayMoSo()`
 * trần: ngoài lượt render, `cache` không nhớ gì (đo `react` 19.2.8 bản react-server gọi ngoài
 * render: 2 lời gọi = 2 lần chạy) — nhưng dựa vào chi tiết đó là mong manh, nên danh sách file được
 * dùng bản nhớ bị khoá ở `tests/unit/so-quy/ngay-mo-so-nho-theo-request.test.ts`.
 */
// Kiểu KHÔNG nhận `db`: bản nhớ chỉ dành cho prisma gốc (một `tx` đi qua đây là đọc nhầm bản cũ).
export const ngayMoSoTrongRequest: () => Promise<Date | null> = cache(ngayMoSo);

export type { DinhKyChuaGhi } from "@/lib/expenses/dinh-ky-chua-ghi";

type DbDinhKy = Pick<Prisma.TransactionClient, "recurringExpense" | "expense">;

/**
 * Đếm cặp (mẫu chi định kỳ active, tháng) có ngày đến hạn ∈ [D0, bienTren] mà CHƯA có Expense nào mang đúng
 * `recurringId` trong tháng đó (lõi thuần `demDinhKyChuaGhi`). CHỈ ĐỌC: không tự sinh Expense, không đổi số
 * quỹ/P&L nào. Đúng 1 query mẫu active + 1 query Expense rồi ghép trong bộ nhớ; không có mẫu active ⇒ rỗng
 * ngay, không query thêm.
 */
async function docDinhKyChuaGhiTrong(
  db: DbDinhKy,
  d0: Date,
  bienTren: Date,
  mocMDaBat: Date | null
): Promise<DinhKyChuaGhi> {
  if (bienTren < d0) return DINH_KY_RONG;
  const mau = await db.recurringExpense.findMany({
    where: { active: true },
    select: { id: true, dayOfMonth: true, activeFrom: true, categoryId: true },
  });
  if (mau.length === 0) return DINH_KY_RONG;
  // Mọi Expense định kỳ đã sinh từ tháng của D0 trở đi, của đúng các mẫu active.
  const daSinh = await db.expense.findMany({
    where: { recurringId: { in: mau.map((r) => r.id) }, date: { gte: startOfMonth(d0) } },
    select: { recurringId: true, date: true },
  });
  return demDinhKyChuaGhi({
    mau,
    daSinh: new Set(daSinh.map((e) => khoaDaSinh(e.recurringId ?? "", e.date))),
    d0,
    bienTren,
    mocMDaBat,
  });
}

/**
 * Cảnh báo thẻ Quỹ: đến hạn ∈ [D0, min(den, cuối ngày hôm nay)] — `ensureRecurringExpenses` chưa chạy cho
 * tháng đó (LAZY). M ĐÃ bật (nếu có) bỏ qua lần đến hạn bộ sinh cố ý không sinh.
 */
async function docDinhKyChuaGhi(d0: Date | null, den: Date): Promise<DinhKyChuaGhi> {
  if (d0 === null) return DINH_KY_RONG;
  const homNay = endOfDay(new Date());
  const bienTren = endOfDay(den) < homNay ? endOfDay(den) : homNay;
  if (bienTren < d0) return DINH_KY_RONG;
  return docDinhKyChuaGhiTrong(prisma, d0, bienTren, await docMocM());
}

/**
 * Điều kiện bật nợ phải trả: lần đến hạn ∈ [D0, cuối ngày M − 1] (và không quá hôm nay — chưa tới hạn thì bộ
 * sinh cũng chưa sinh) của mẫu active mà chưa có dòng. `mocM` là ngày ĐANG bật: CHỈ làm biên trên, KHÔNG làm
 * cổng bỏ qua (chưa bật ⇒ `mocMDaBat = null`). `db` = `tx` khi đọc trong transaction bước bật.
 */
export async function docDinhKyChuaGhiTruocM(
  mocM: Date,
  d0: Date | null,
  db: DbDinhKy = prisma
): Promise<DinhKyChuaGhi> {
  if (d0 === null) return DINH_KY_RONG;
  const cuoiTruocM = endOfDay(subDays(new Date(`${khoaNgayVn(mocM)}T00:00:00+07:00`), 1));
  const homNay = endOfDay(new Date());
  return docDinhKyChuaGhiTrong(db, startOfDay(d0), cuoiTruocM < homNay ? cuoiTruocM : homNay, null);
}

export type CanhBaoQuy = {
  /** Lệnh TikTok đã trả nhưng thiếu ngày ⇒ chưa vào quỹ. */
  tiktokPaidThieuNgay: number;
  shopeeViTuNgay: Date | null;
  shopeeViToiNgay: Date | null;
  /** Ví Shopee chỉ có dữ liệu SAU ngày mở sổ ⇒ thiếu tiền rút trước đó. */
  shopeeThieuTruocD0: boolean;
  shopeeChuaPhanLoai: number;
  /**
   * Mẫu chi định kỳ ACTIVE có tháng đến hạn trong [D0, hôm nay] mà `ensureRecurringExpenses` CHƯA
   * sinh Expense (tháng đó chưa ai mở xem — cơ chế LAZY) ⇒ Sổ chi phí đang THIẾU đúng khoản chi thật
   * đó, quỹ hiển thị cao hơn thực tế đúng bằng phần thiếu.
   */
  dinhKyChuaGhi: DinhKyChuaGhi;
  /**
   * Ads TikTok sàn ĐÃ trừ ví nhiều hơn phần ads ghi ở Sổ chi phí trong cùng cửa sổ [D0, to]. Quỹ
   * cộng lại NGUYÊN phần sàn trừ ví (không kẹp theo sổ) nên khi Sổ chi phí ads thiếu, quỹ phồng lên
   * đúng bằng phần chênh — phải kêu, đừng để tiền hiện ra từ hư không.
   */
  adsViVuotSo: boolean;
};

export type SoQuyThangDayDu = SoQuyThang & {
  /** Ads TikTok luỹ kế [D0, to]: Sổ chi phí ghi `soChiPhi`, sàn đã trừ ví `sanTruVi` ⇒ trả thẻ ≈ hiệu. */
  adsTiktok: { soChiPhi: number; sanTruVi: number };
  canhBao: CanhBaoQuy;
};

const ADS_RONG = { soChiPhi: 0, sanTruVi: 0 };

async function docCanhBao(
  d0: Date | null,
  den: Date,
  ads: { soChiPhi: number; sanTruVi: number }
): Promise<CanhBaoQuy> {
  const [tiktokPaidThieuNgay, viBien, shopeeLa, dinhKyChuaGhi] = await Promise.all([
    prisma.tiktokPayment.count({ where: { status: "PAID", paidTime: null } }),
    prisma.shopeeSettlement.aggregate({ _min: { txnTime: true }, _max: { txnTime: true } }),
    demGiaoDichShopeeChuaPhanLoai(),
    docDinhKyChuaGhi(d0, den),
  ]);
  const tuNgay = viBien._min.txnTime ?? null;
  return {
    tiktokPaidThieuNgay,
    shopeeViTuNgay: tuNgay,
    shopeeViToiNgay: viBien._max.txnTime ?? null,
    shopeeThieuTruocD0: d0 !== null && tuNgay !== null && startOfDay(tuNgay) > d0,
    shopeeChuaPhanLoai: shopeeLa.soDong,
    dinhKyChuaGhi,
    adsViVuotSo: ads.sanTruVi > ads.soChiPhi,
  };
}

async function docAdsTiktok(
  d0: Date,
  den: Date,
  ctx: NguCanhLoc
): Promise<{ soChiPhi: number; sanTruVi: number }> {
  const khoang = bien(d0, den);
  const loc = boLocNguonQuy(khoang, ctx);
  const [soSach, vi] = await Promise.all([
    // Ads TikTok của Sổ chi phí mà quỹ ĐANG TRỪ (cùng bộ lọc `chiPhi`): từ khi thẻ gánh ads TikTok, cả
    // dòng sổ lẫn phần ví cộng lại cùng bị cắt ở một mốc — so hai vế lệch mốc là cờ "ví vượt sổ" kêu sai.
    prisma.expense.aggregate({
      where: { AND: [loc.chiPhi, { categoryId: "ads", adsSource: "TIKTOK_ADS" }] },
      _sum: { amount: true },
    }),
    // Cùng bộ lọc với phần quỹ cộng lại — so hai số ads chỉ có nghĩa khi đọc đúng tập mà quỹ cộng.
    prisma.tiktokAdsSettlement.aggregate({
      where: loc.adsTiktokTruVi,
      _sum: { settlementAmount: true },
    }),
  ]);
  // `settlementAmount` lưu ÂM (sàn trừ ví) ⇒ đảo dấu để hiển thị số dương "sàn đã trừ ví".
  return { soChiPhi: soSach._sum.amount ?? 0, sanTruVi: -(vi._sum.settlementAmount ?? 0) };
}

/**
 * 4 số sổ quỹ của kỳ đang xem + quỹ tới hôm nay. ĐẦU KỲ là luỹ kế [D0, trước from] nên
 * `CUỐI KỲ(N) ≡ ĐẦU KỲ(N+1)` tự đúng theo cấu trúc, không cần bảng số dư.
 *
 * MỘT `ctx` cho mọi lượt đọc của lời gọi (đầu kỳ, trong kỳ, tới hôm nay, ads): đọc ctx riêng từng lượt
 * thì một lần bật xen giữa làm đầu kỳ và cuối kỳ tính theo hai công thức khác nhau.
 */
export async function tinhSoQuyThang(range: DateRange, ctxVao?: NguCanhLoc): Promise<SoQuyThangDayDu> {
  const [d0, ctx] = await Promise.all([
    ngayMoSoTrongRequest(),
    ctxVao ?? docNguCanhLocTrongRequest(),
  ]);
  if (d0 === null) {
    const canhBao = await docCanhBao(null, new Date(), ADS_RONG);
    return {
      ...ghepSoQuyThang(null, TONG_RONG, TONG_RONG, TONG_RONG, false),
      adsTiktok: ADS_RONG,
      canhBao,
    };
  }

  // Kỳ nằm TRỌN trước ngày mở sổ ⇒ chưa có sổ; 4 số 0 ở đây là "chưa có", không phải "bằng 0".
  if (endOfDay(range.to) < d0) {
    const [canhBao, toiHomNay] = await Promise.all([
      // Cảnh báo luỹ kế TỚI HÔM NAY (giống `toiHomNay` bên dưới) — không phải theo `range` đang xem,
      // vì kỳ này nằm TRỌN trước D0 nên chẳng có "range" nào để neo cửa sổ cảnh báo cả.
      docCanhBao(d0, new Date(), ADS_RONG),
      docTongNguon(d0, new Date(), ctx),
    ]);
    return {
      ...ghepSoQuyThang(d0, TONG_RONG, TONG_RONG, toiHomNay, true),
      adsTiktok: ADS_RONG,
      canhBao,
    };
  }

  const batDau = startOfDay(range.from) > d0 ? startOfDay(range.from) : d0;
  // MỘT mốc "bây giờ" cho cả quỹ hôm nay lẫn thu/chi tới hôm nay ⇒ đầu kỳ + thu − chi tới hôm nay = quỹ hôm nay.
  const now = new Date();
  // Kỳ còn ngày sau hôm nay (tháng đang chạy) ⇒ đọc thêm tổng [batDau, hôm nay] cho hai ô Thu / Chi; kỳ đã qua
  // thì tổng đó chính là `trongThang`, khỏi đọc lại.
  const kyConNgaySauHomNay = endOfDay(range.to) > endOfDay(now);
  const [truocThang, trongThang, toiHomNay, adsTiktok, trongThangToiHomNay] = await Promise.all([
    // Rỗng khi kỳ bắt đầu ngay tại D0 (không có ngày nào trước đó để cộng).
    batDau <= d0 ? Promise.resolve({ ...TONG_RONG }) : docTongNguon(d0, subDays(batDau, 1), ctx),
    docTongNguon(batDau, range.to, ctx),
    docTongNguon(d0, now, ctx),
    docAdsTiktok(d0, range.to, ctx),
    kyConNgaySauHomNay ? docTongNguon(batDau, now, ctx) : Promise.resolve(null),
  ]);
  // Cảnh báo chạy SAU: cờ `adsViVuotSo` so hai số ads của chính cửa sổ vừa đọc, không đọc lại DB.
  // `dinhKyChuaGhi` neo TỚI HÔM NAY (giống `toiHomNay` ở trên) — cảnh báo nói về quỹ hiện tại của
  // chủ shop, không đổi theo tháng đang xem trên màn hình.
  const canhBao = await docCanhBao(d0, new Date(), adsTiktok);

  return {
    ...ghepSoQuyThang(d0, truocThang, trongThang, toiHomNay, false, trongThangToiHomNay ?? trongThang),
    adsTiktok,
    canhBao,
  };
}
