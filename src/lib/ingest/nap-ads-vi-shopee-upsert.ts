import type { Prisma } from "@/generated/prisma/client";

import { PHAN_LOAI_NAP_ADS, refIdNapAdsViShopee } from "@/lib/expenses/chi-phi-nap-ads-tu-vi-shopee";
import { formatVnd } from "@/lib/format";
import { laNgayTruocMocM } from "@/lib/no-phai-tra/chan-so-chi-phi-da-khoa";
import { docMocM, khoaChiaSeBatNoPhaiTra } from "@/lib/no-phai-tra/cong-bat-no-phai-tra";
import { prisma } from "@/lib/prisma";
import { khoaNgayVn } from "@/lib/so-quy/dong-chay-so-quy";

import { giuKhoaGhiChiTieuAds } from "./khoa-ghi-chi-tieu-ads";
import type { MappedShopeeSettlement } from "./shopee-settlement-mapping";

/**
 * Tiền nạp quảng cáo trừ từ ví Shopee → `Expense` (mỗi lần nạp một dòng, `source = "ADS_API"`).
 *
 * - `amount` = số tiền ra khỏi ví, ĐÃ gồm VAT ⇒ KHÔNG nhân VAT (khác `prepareAdsExpenseRow` của Meta/TikTok).
 * - `date` = 00:00 ngày VN của giao dịch ví; khoá `refId = SHOPEE_VI:<externalId>` ⇒ nhập chồng / dựng lại không nhân đôi.
 * - CHỈ chạm dòng `source = "ADS_API"` (cùng luật `upsertOneAdsExpense`): khoản chủ shop nhập tay không bao giờ bị sửa.
 * - Ngày < M bỏ cố ý (quỹ cuối M−1 đã chốt, Lãi/Lỗ các tháng đó đã đối chiếu) — đếm `skippedTruocM`, không `skipped`.
 * - LUÔN ghi, kể cả ngày đã có khoản Shopee Ads khác: quảng cáo Shopee có HAI đường nạp (trừ ví bán hàng, có trong file
 *   ví; nạp bằng thẻ, KHÔNG có trong file ví) và một ngày có thể có cả hai, đều là chi phí thật. Bỏ dòng ví vì "ngày đó
 *   đã có số" là thiếu chi phí câm. Khoản có `cardId` (nạp bằng thẻ) là hợp lệ, không nhắc; khoản KHÔNG thẻ cùng ngày có
 *   thể chính là lần nạp này được ghi tay ⇒ chỉ cảnh báo nghi trùng, chủ shop quyết.
 *
 * Dòng này KHÔNG BAO GIỜ trừ quỹ / nợ thẻ / ví ads trả trước — xem `chi-phi-nap-ads-tu-vi-shopee.ts`.
 */

const ADS_CATEGORY_ID = "ads";
const NGUON_SHOPEE_ADS = "SHOPEE_ADS";
const KENH_SHOPEE = "shopee";
const MO_TA = "Nạp quảng cáo Shopee từ ví bán hàng";

/** Một lần nạp: `amount` CÓ DẤU như trong ví (âm = tiền ra). */
export type LanNapAdsVi = { externalId: string; txnTime: Date; amount: number };

/** Dòng kho thô đã map có phải lần nạp quảng cáo không — kiểm lại loại + chiều tiền, không tin mỗi dấu phân loại. */
export function laLanNapAds(m: MappedShopeeSettlement, payload: unknown): boolean {
  const dau = typeof payload === "object" && payload !== null ? (payload as Record<string, unknown>).phanLoai : undefined;
  return dau === PHAN_LOAI_NAP_ADS && m.type === "OTHER" && m.amount < 0;
}

/** Client đọc đủ để quyết định — prisma gốc (xem trước, cổng đủ-dòng) hoặc `tx` của lượt ghi. */
type DbDoc = Pick<Prisma.TransactionClient, "expense" | "setting">;

const MS_MOT_NGAY = 24 * 60 * 60 * 1000;
const dauNgayVn = (d: Date) => new Date(`${khoaNgayVn(d)}T00:00:00+07:00`);
const nhanNgay = (khoa: string) => khoa.split("-").reverse().join("/");

/** Các cột suy ra được từ dòng ví — dùng cho cả tạo mới lẫn đưa dòng cũ về đúng bản gốc. */
function giaTriChiPhi(l: LanNapAdsVi) {
  return {
    date: dauNgayVn(l.txnTime),
    adsSource: NGUON_SHOPEE_ADS,
    channelId: KENH_SHOPEE,
    description: MO_TA,
    amount: -l.amount,
  };
}

const COT_SO_SANH = {
  refId: true,
  source: true,
  amount: true,
  date: true,
  adsSource: true,
  channelId: true,
  description: true,
} satisfies Prisma.ExpenseSelect;
type DongDaCo = Prisma.ExpenseGetPayload<{ select: typeof COT_SO_SANH }>;

export type PhanLoaiLanNap = {
  /** Chưa có chi phí nào mang khoá này ⇒ phải ghi. Còn phần tử sau lượt ghi = thiếu chi phí thật. */
  thieu: LanNapAdsVi[];
  /** Đã có dòng máy ghi. */
  daCo: { lan: LanNapAdsVi; dong: DongDaCo }[];
  /** Ngày < M — bỏ cố ý. */
  truocM: LanNapAdsVi[];
  /** Khoá đang thuộc một khoản không do máy ghi — giữ khoản đó. */
  khoaThuocSoTay: LanNapAdsVi[];
  /** Câu cho chủ shop: nghi trùng (mỗi ngày một câu), khoá trùng khoản tay, số dòng bỏ vì trước M. */
  canhBao: string[];
};

/** Tách lần nạp trước mốc M (không có gì để tách khi chưa bật). */
function tachLanNapTruocM(lanNap: readonly LanNapAdsVi[], mocM: Date | null) {
  const truocM: LanNapAdsVi[] = [];
  const conLai: LanNapAdsVi[] = [];
  for (const l of lanNap) (laNgayTruocMocM(l.txnTime, mocM) ? truocM : conLai).push(l);
  return { truocM, conLai };
}

/**
 * Xếp từng lần nạp vào đúng MỘT nhóm theo sổ hiện tại. MỘT luật dùng chung cho lượt ghi, lượt tự chữa, cổng đủ-dòng và
 * màn xem trước: mỗi nơi tự đoán "bỏ cố ý hay thiếu" là nhập lại file báo lỗi oan, hoặc báo xong khi chi phí còn thiếu.
 */
async function xepLanNap(truocM: LanNapAdsVi[], conLai: LanNapAdsVi[], db: DbDoc): Promise<PhanLoaiLanNap> {
  const kq: PhanLoaiLanNap = { thieu: [], daCo: [], truocM, khoaThuocSoTay: [], canhBao: [] };
  if (truocM.length > 0) {
    kq.canhBao.push(
      `Bỏ qua ${truocM.length} lần nạp quảng cáo Shopee trước ngày bật theo dõi nợ (giữ số đã chốt)`,
    );
  }
  if (conLai.length === 0) return kq;

  const moc = conLai.map((l) => dauNgayVn(l.txnTime).getTime());
  const tu = new Date(moc.reduce((a, b) => Math.min(a, b)));
  const den = new Date(moc.reduce((a, b) => Math.max(a, b)) + MS_MOT_NGAY);
  const [dongTheoKhoa, khoanKhongThe] = await Promise.all([
    db.expense.findMany({
      where: { refId: { in: conLai.map((l) => refIdNapAdsViShopee(l.externalId)) } },
      select: COT_SO_SANH,
    }),
    db.expense.findMany({
      where: {
        categoryId: ADS_CATEGORY_ID,
        adsSource: NGUON_SHOPEE_ADS,
        source: { not: "ADS_API" },
        cardId: null,
        date: { gte: tu, lt: den },
      },
      select: { date: true, amount: true },
    }),
  ]);

  const theoKhoa = new Map(dongTheoKhoa.map((d) => [d.refId, d]));
  const napTheoNgay = new Map<string, { soLan: number; tong: number }>();
  for (const l of conLai) {
    const dong = theoKhoa.get(refIdNapAdsViShopee(l.externalId));
    const ngay = khoaNgayVn(l.txnTime);
    if (dong !== undefined && dong.source !== "ADS_API") {
      kq.khoaThuocSoTay.push(l);
      kq.canhBao.push(
        `Lần nạp quảng cáo Shopee ngày ${nhanNgay(ngay)} trùng khoá với một khoản không do máy ghi: giữ khoản đó`,
      );
      continue;
    }
    if (dong === undefined) kq.thieu.push(l);
    else kq.daCo.push({ lan: l, dong });
    const n = napTheoNgay.get(ngay) ?? { soLan: 0, tong: 0 };
    n.soLan++;
    n.tong -= l.amount;
    napTheoNgay.set(ngay, n);
  }

  const tayTheoNgay = new Map<string, number>();
  for (const e of khoanKhongThe) {
    const ngay = khoaNgayVn(e.date);
    tayTheoNgay.set(ngay, (tayTheoNgay.get(ngay) ?? 0) + e.amount);
  }
  for (const [ngay, tay] of [...tayTheoNgay].sort(([a], [b]) => a.localeCompare(b))) {
    const nap = napTheoNgay.get(ngay);
    if (nap === undefined) continue;
    kq.canhBao.push(
      `Nghi trùng ngày ${nhanNgay(ngay)}: sổ có ${formatVnd(tay)} Shopee Ads ghi tay (không gắn thẻ), ví có ` +
        `${nap.soLan} lần nạp ${formatVnd(nap.tong)}. Nếu là một khoản thì xoá khoản ghi tay`,
    );
  }
  return kq;
}

/** `xepLanNap` trên sổ hiện tại, ngoài transaction — CHỈ ĐỌC (xem trước, tự chữa, cổng đủ-dòng). */
export async function phanLoaiLanNapAds(lanNap: readonly LanNapAdsVi[]): Promise<PhanLoaiLanNap> {
  const { truocM, conLai } = tachLanNapTruocM(lanNap, lanNap.length === 0 ? null : await docMocM());
  return xepLanNap(truocM, conLai, prisma);
}

/** Số lần nạp đã có khoản chi tương ứng, kể cả lần trước mốc M được ghi từ hồi chưa bật. CHỈ ĐỌC (xem trước). */
export async function demLanNapDaCoChiPhi(lanNap: readonly LanNapAdsVi[]): Promise<number> {
  if (lanNap.length === 0) return 0;
  return prisma.expense.count({ where: { refId: { in: lanNap.map((l) => refIdNapAdsViShopee(l.externalId)) } } });
}

/** Bộ đếm mà lượt ghi chạm tới (`TransformStats` thoả kiểu này). */
export type NapAdsStats = {
  adsExpensesUpserted: number;
  skipped: number;
  skippedTruocM: number;
  boQuaCoChuDich: number;
};

/**
 * Ghi cả loạt lần nạp trong MỘT transaction. Khoá chung với bước bật là câu ĐẦU (vô điều kiện), M đọc SAU khoá — cùng
 * luật `importAdsExpenses`; rồi khoá ghi chi tiêu ads để hai lượt nhập cùng file không cùng thấy "chưa có".
 *
 * Lỗi DB ⇒ không dòng nào được ghi, MỌI lần nạp của lượt tính `skipped` (action báo lỗi to, nhập lại file tự chữa).
 */
export async function ghiChiPhiNapAdsViShopee(
  lanNap: readonly LanNapAdsVi[],
  stats: NapAdsStats,
  warnings: string[],
): Promise<void> {
  if (lanNap.length === 0) return;
  try {
    const kq = await prisma.$transaction(
      async (tx) => {
        await khoaChiaSeBatNoPhaiTra(tx);
        await giuKhoaGhiChiTieuAds(tx);
        // KHÔNG qua cổng `chanSoChiPhiDaKhoa` (cổng từ chối cả lượt): dòng < M được tách ra và bỏ, phần còn lại ghi.
        const { truocM, conLai } = tachLanNapTruocM(lanNap, await docMocM(tx));
        const pl = await xepLanNap(truocM, conLai, tx);
        if (pl.thieu.length > 0) {
          await tx.expense.createMany({
            data: pl.thieu.map((l) => ({
              ...giaTriChiPhi(l),
              categoryId: ADS_CATEGORY_ID,
              source: "ADS_API" as const,
              refId: refIdNapAdsViShopee(l.externalId),
            })),
          });
        }
        for (const { lan, dong } of pl.daCo) {
          const dung = giaTriChiPhi(lan);
          const khop =
            dong.amount === dung.amount &&
            dong.date.getTime() === dung.date.getTime() &&
            dong.adsSource === dung.adsSource &&
            dong.channelId === dung.channelId &&
            dong.description === dung.description;
          if (khop) continue;
          await tx.expense.updateMany({
            where: { refId: refIdNapAdsViShopee(lan.externalId), source: "ADS_API" },
            data: { ...dung, categoryId: ADS_CATEGORY_ID },
          });
        }
        return pl;
      },
      // Thời gian NẰM CHỜ khoá ads tính vào hạn transaction; bên kia giữ khoá tới 60s (`/api/ingest/ads`).
      { timeout: 60_000, maxWait: 10_000 },
    );
    stats.adsExpensesUpserted += kq.thieu.length + kq.daCo.length;
    stats.skippedTruocM += kq.truocM.length;
    stats.boQuaCoChuDich += kq.khoaThuocSoTay.length;
    warnings.push(...kq.canhBao);
  } catch (e) {
    stats.skipped += lanNap.length;
    warnings.push(
      `Chưa ghi được chi phí của ${lanNap.length} lần nạp quảng cáo Shopee: ${e instanceof Error ? e.message : "lỗi ghi"}`,
    );
  }
}
