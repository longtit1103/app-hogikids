import type { Prisma } from "@/generated/prisma/client";
import { gopBanPhienLive } from "@/lib/marketing/doc-phien-live";

type DbDoc = Pick<Prisma.TransactionClient, "$queryRaw">;
export type KetQuaSoiKhuonLive = {
  /** Có phiên mang giờ bắt đầu mà app không hiểu: TikTok đổi khuôn ⇒ dòng đồng bộ báo ĐỎ. */
  loi: string | null;
  /** Phiên thiếu một phần số: vẫn hiện được, chỉ ghi cảnh báo. */
  canhBao: string[];
};

/**
 * Soi các phiên live vừa thấy trong trang bằng CHÍNH bộ đọc của trang Marketing. Stream này không dựng Silver nên cổng
 * đối soát chung không chạm tới: TikTok đổi khuôn thì lượt đêm vẫn xanh mà phiên mới không hiện ở đâu.
 *
 * Soi mọi phiên THẤY trong trang, không riêng phiên vừa ghi: chạy lại cùng dữ liệu hỏng thì không dòng nào được ghi thêm,
 * soi riêng dòng mới là lượt sau tự xanh lại. Chỉ ĐỎ khi phiên thật sự không hiện được, tức không bản nào trong kho đọc
 * ra giờ (cùng luật chọn bản với `live-tiktok.ts`). Chỉ đọc; dữ liệu đã lưu nên phép soi hỏng thì chỉ cảnh báo.
 */
export async function soiKhuonPhienLive(
  db: DbDoc,
  phamVi: { shopId: string; seenIds: readonly string[] },
): Promise<KetQuaSoiKhuonLive> {
  try {
    return await soi(db, phamVi);
  } catch (err) {
    return { loi: null, canhBao: [`Không soi được khuôn phiên live (${err instanceof Error ? err.message : String(err)})`] };
  }
}

async function soi(
  db: DbDoc,
  { shopId, seenIds }: { shopId: string; seenIds: readonly string[] },
): Promise<KetQuaSoiKhuonLive> {
  if (seenIds.length === 0) return { loi: null, canhBao: [] };
  const rows = await db.$queryRaw<{ externalId: string; payload: unknown }[]>`
    SELECT "externalId", payload
    FROM "RawTiktokShopAnalyticsLive"
    WHERE "shopId" = ${shopId} AND "externalId" = ANY(${[...seenIds]}::text[])
    ORDER BY "externalId", "fetchedAt" DESC, "id" DESC
  `;
  const theoPhien = Map.groupBy(rows, (r) => r.externalId);
  let saiGio = 0;
  let thieuGio = 0;
  let dungBanCu = 0;
  let thieuSo = 0;
  let muonTien = 0;
  let viDu = "";
  for (const ban of theoPhien.values()) {
    const { phien: p, viTri: viTriTot, muonTien: muon } = gopBanPhienLive(ban.map((b) => b.payload));
    if (viTriTot > 0) dungBanCu++;
    if (muon) muonTien++;
    if (viTriTot === -1) {
      const tho = (ban[0].payload as { start_time?: unknown } | null)?.start_time;
      if (tho === undefined || tho === null || tho === "") thieuGio++;
      else {
        saiGio++;
        viDu ||= JSON.stringify(tho).slice(0, 40);
      }
    }
    if (p.gmvSan === null || p.donSku === null || p.khach === null) thieuSo++;
  }
  const tren = `/${theoPhien.size} phiên live`;
  const canhBao: string[] = [];
  if (thieuGio > 0) canhBao.push(`${thieuGio}${tren} không có giờ bắt đầu ⇒ không xếp được vào ngày nào trên trang Marketing`);
  if (dungBanCu > 0) canhBao.push(`${dungBanCu}${tren} có bản mới nhất không đọc được giờ bắt đầu ⇒ trang Marketing dùng bản cũ hơn`);
  if (muonTien > 0) canhBao.push(`${muonTien}${tren} có bản mới nhất không mang doanh số VND ⇒ trang Marketing dùng doanh số của bản khác trong kho, có thể đã cũ`);
  if (thieuSo > 0) canhBao.push(`${thieuSo}${tren} không đọc được doanh số, đơn hoặc khách ⇒ trang Marketing hiện "—"`);
  return {
    loi:
      saiGio > 0
        ? `${saiGio}${tren} có giờ bắt đầu sai khuôn (vd ${viDu}) — đã lưu kho thô nhưng trang Marketing ` +
          "không hiện được. Nhiều khả năng TikTok đổi khuôn: sửa `src/lib/marketing/doc-phien-live.ts` là hiện lại, không cần kéo lại."
        : null,
    canhBao,
  };
}
