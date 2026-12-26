import type { Prisma } from "@/generated/prisma/client";
import { formatVnd } from "@/lib/format";
import { prisma } from "@/lib/prisma";

import { type DoiChieuBanLap, doiChieuBanLap, quangCaoLapSql, saoKeLapSql } from "./ban-lap-tiktok";

/**
 * Rà bản lặp TikTok còn nằm trong Silver (cuối mỗi lượt đêm) và gỡ dòng sao kê bị ghi hai lần TRƯỚC khi app biết luật.
 * Lượt dựng thường ngày chỉ chạm mã vừa nạp nên không tự gỡ được dòng cũ. Luật nằm trọn ở `ban-lap-tiktok.ts`.
 */

type Dem = { so: number; tien: number };
export type KhaoSatBanLap = {
  khoTho: DoiChieuBanLap;
  /** Dòng `TiktokSettlement` là bản lặp, đang bị cộng đôi. */
  saoKe: Dem;
  /** Dòng `TiktokAdsSettlement` là bản lặp — bảng này chạm Sổ quỹ và nợ thẻ. */
  quangCao: Dem;
};

export async function khaoSatBanLap(db: Pick<Prisma.TransactionClient, "$queryRaw"> = prisma): Promise<KhaoSatBanLap> {
  const khoTho = await doiChieuBanLap(db);
  const [saoKe] = await db.$queryRaw<Dem[]>`
    SELECT count(*)::int AS so, COALESCE(SUM("settlementAmount"), 0)::float8 AS tien FROM "TiktokSettlement"
    WHERE "statementId" IN (SELECT "externalId" FROM (${saoKeLapSql()}) l)`;
  const [quangCao] = await db.$queryRaw<Dem[]>`
    SELECT count(*)::int AS so, COALESCE(SUM("settlementAmount"), 0)::float8 AS tien FROM "TiktokAdsSettlement"
    WHERE "transactionId" IN (SELECT "externalId" FROM (${quangCaoLapSql()}) l)`;
  return { khoTho, saoKe, quangCao };
}

/**
 * Câu lỗi cho nhật ký đồng bộ ở cuối lượt kéo; `null` = sạch. Đỏ khi hai cấp lệch tiền HOẶC Silver còn bản lặp (kho thô
 * khớp không nói gì về bảng mà màn hình đọc). Không bật cờ backlog. Bản thân phép rà hỏng thì chỉ cảnh báo — không chặn
 * lượt đã ghi xong.
 */
export async function loiBanLapTiktok(warnings: string[]): Promise<string | null> {
  try {
    const { khoTho: d, saoKe, quangCao } = await khaoSatBanLap();
    const loi: string[] = [];
    if (!d.khop) {
      loi.push(
        `hai cách nhận bản lặp LỆCH nhau: ${d.soSaoKe} sao kê (${formatVnd(d.tienSaoKe)}) so với ${d.soGiaoDich} giao dịch ` +
          `(${formatVnd(d.tienGiaoDich)})`,
      );
    }
    if (saoKe.so > 0) loi.push(`"Tiền đã về" đang đếm đôi ${saoKe.so} sao kê (${formatVnd(saoKe.tien)})`);
    if (quangCao.so > 0) loi.push(`Sổ quỹ đang đếm đôi ${quangCao.so} khoản quảng cáo (${formatVnd(quangCao.tien)})`);
    if (loi.length === 0) return null;
    return (
      `TikTok gửi lại sao kê dưới mã mới (KHÔNG phải lỗi token, dữ liệu đã nạp đủ): ${loi.join("; ")}. ` +
      (quangCao.so > 0
        ? `Khoản quảng cáo: bấm "Dựng lại từ kho thô" ở Cài đặt (script gỡ không chạm Sổ quỹ).`
        : `Chạy \`scripts/ra-sao-ke-tiktok-lap.ts\` để xem.`)
    );
  } catch (e) {
    warnings.push(`Không rà được sao kê TikTok lặp: ${e instanceof Error ? e.message : "lỗi lạ"}`);
    return null;
  }
}

/**
 * Gỡ dòng `TiktokSettlement` là bản lặp, trong MỘT transaction. Ném (không ghi gì) khi số đo lệch kỳ vọng người chạy đã
 * duyệt, khi hai cấp lệch tiền, khi có khoản quảng cáo lặp trong Silver (chạm Sổ quỹ — phải trình riêng),
 * hoặc khi bản gốc của một bản lặp không nằm trong Silver.
 * Chạy lại sau khi đã gỡ ⇒ trả 0.
 */
export async function goSaoKeLap(kyVong: Dem): Promise<number> {
  return prisma.$transaction(
    async (tx) => {
      const { khoTho, saoKe, quangCao } = await khaoSatBanLap(tx);
      if (khoTho.soSaoKe !== kyVong.so || khoTho.tienSaoKe !== kyVong.tien) {
        throw new Error(`Kho thô có ${khoTho.soSaoKe} sao kê lặp, ${khoTho.tienSaoKe}đ — khác kỳ vọng ${kyVong.so}, ${kyVong.tien}đ.`);
      }
      if (!khoTho.khop) throw new Error(`Hai cấp lệch tiền: sao kê ${khoTho.tienSaoKe}đ, giao dịch ${khoTho.tienGiaoDich}đ.`);
      if (quangCao.so > 0) throw new Error(`Có ${quangCao.so} khoản quảng cáo lặp trong Silver (chạm Sổ quỹ) — trình riêng trước.`);
      if (saoKe.so === 0) return 0;
      if (saoKe.so !== kyVong.so || saoKe.tien !== kyVong.tien) {
        throw new Error(`Silver có ${saoKe.so} dòng lặp, ${saoKe.tien}đ — khác kỳ vọng ${kyVong.so}, ${kyVong.tien}đ.`);
      }
      const [{ thieu }] = await tx.$queryRaw<{ thieu: number }[]>`
        SELECT count(*)::int AS thieu FROM (${saoKeLapSql()}) l
        WHERE NOT EXISTS (SELECT 1 FROM "TiktokSettlement" s WHERE s."statementId" = l."gocId")`;
      if (thieu > 0) throw new Error(`${thieu} sao kê lặp có bản gốc KHÔNG nằm trong Silver — gỡ là mất cả hai. Dựng lại từ kho thô trước.`);
      const daGo = await tx.$executeRaw`
        DELETE FROM "TiktokSettlement" WHERE "statementId" IN (SELECT "externalId" FROM (${saoKeLapSql()}) l)`;
      if (daGo !== kyVong.so) throw new Error(`Gỡ ${daGo} dòng, kỳ vọng ${kyVong.so} — cuộn lại.`);
      return daGo;
    },
    { timeout: 30_000 },
  );
}
