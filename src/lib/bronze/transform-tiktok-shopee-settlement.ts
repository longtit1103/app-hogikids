import { ghiChiPhiNapAdsViShopee, laLanNapAds, type LanNapAdsVi } from "@/lib/ingest/nap-ads-vi-shopee-upsert";
import { mapShopeeWallet } from "@/lib/ingest/shopee-settlement-mapping";
import { upsertOneShopeeSettlement } from "@/lib/ingest/shopee-settlement-upsert";
import {
  mapAdsTxn,
  mapPayment,
  mapStatement,
} from "@/lib/ingest/tiktok-settlement-mapping";
import {
  upsertOneAdsSettlement,
  upsertOnePayment,
  upsertOneSettlement,
} from "@/lib/ingest/tiktok-settlement-upsert";

import { formatVnd } from "@/lib/format";
import { layCauHinhShop } from "@/lib/ket-noi/cau-hinh-shop";
import { prisma } from "@/lib/prisma";

import { quangCaoLapSql, saoKeLapSql } from "./ban-lap-tiktok";
import {
  chamMoc,
  latestAdsPayloads,
  latestPayloads,
  type RawRow,
  type TransformOptions,
  type TransformStats,
} from "./transform-raw-helpers";

/**
 * Nhánh "Tiền đã về" của transform (TikTok Shop settlement + ví Shopee). Dòng tiền ĐỐI CHIẾU,
 * ĐỘC LẬP P&L/doanh thu (bất biến #2) — tuyệt đối không lấy số ở đây sửa phí trong P&L. Ngoại lệ hẹp: tiền nạp quảng
 * cáo trừ từ ví Shopee (`transformShopeeWallet`).
 * Gọi từ `transform-from-raw.ts`.
 *
 * Ba nhánh TikTok truyền `mocPhienBan` của dòng kho thô xuống câu ghi (chốt CAS `nguonFetchedAt`): lượt transform đọc
 * ảnh cũ rồi ghi SAU lượt đọc ảnh mới thì bị từ chối (`*SkippedStale`), không kéo Silver lùi.
 */

/**
 * Id TikTok Shop Open API từ cấu hình. `null` (nguồn tuỳ chọn chưa bật) ⇒ nhánh transform BỎ QUA
 * kèm cảnh báo thay vì throw: đường ingest thường ngày đã bị `landRaw` chặn to tiếng từ trước khi
 * có gì để transform, còn lượt DỰNG LẠI toàn bảng của bản clone chưa bật TikTok Shop không được
 * chết chỉ vì thiếu một nguồn tuỳ chọn (Bronze của nguồn đó vốn rỗng).
 */
async function tiktokShopIdHoacBoQua(warnings: string[], nhanh: string): Promise<string | null> {
  const { tiktokShop } = await layCauHinhShop();
  if (!tiktokShop) {
    warnings.push(`Bỏ qua transform ${nhanh} — chưa cấu hình tiktokShopShopId (nguồn TikTok Shop tuỳ chọn).`);
  }
  return tiktokShop;
}

/**
 * Bản GỐC của các bản lặp trong lượt mà Silver đang thiếu (lượt trước chết giữa bước nạp và bước dựng) — phải dựng
 * cùng lượt: bỏ bản lặp mà gốc không có trong bảng là mất cả hai. `docVang` nhận mã gốc ngoài lượt, trả dòng còn thiếu.
 */
async function banGocVangSilver(
  rows: readonly RawRow[],
  lap: ReadonlyMap<string, { gocId: string }>,
  docVang: (ids: string[]) => Promise<RawRow[]>,
): Promise<RawRow[]> {
  const trongLuot = new Set(rows.map((r) => r.externalId));
  const goc = new Set(rows.flatMap((r) => lap.get(r.externalId)?.gocId ?? []).filter((id) => !trongLuot.has(id)));
  return goc.size === 0 ? [] : docVang([...goc]);
}

/**
 * TikTok Shop statement → Silver `TiktokSettlement`. Chỉ shop TikTok Shop.
 *
 * Sao kê LẶP (TikTok gửi lại dưới mã mới — `ban-lap-tiktok.ts`) không dựng, và dòng Silver của nó nếu lỡ có thì gỡ:
 * bản gốc đã nằm trong bảng, giữ cả hai là "Tiền đã về" và "Còn ở ví" đếm đôi.
 */
export async function transformTiktokStatements(
  stats: TransformStats,
  warnings: string[],
  opts: TransformOptions,
): Promise<void> {
  const { externalIds, checkpoint } = opts;
  const shopIdTiktok = await tiktokShopIdHoacBoQua(warnings, "tiktok/statements");
  if (!shopIdTiktok) return;
  const rows = await latestPayloads("RawTiktokShopStatement", {
    shopId: shopIdTiktok,
    externalIds,
  });
  if (rows.length === 0) return;
  const lap = new Map(
    (await prisma.$queryRaw<{ externalId: string; gocId: string; rong: string }[]>`
      SELECT "externalId", "gocId", rong::text AS rong FROM (${saoKeLapSql()}) l`).map((r) => [r.externalId, r]),
  );
  rows.push(
    ...(await banGocVangSilver(rows, lap, async (ids) => {
      const co = await prisma.tiktokSettlement.findMany({ where: { statementId: { in: ids } }, select: { statementId: true } });
      const vang = ids.filter((id) => !co.some((c) => c.statementId === id));
      return latestPayloads("RawTiktokShopStatement", { shopId: shopIdTiktok, externalIds: vang });
    })),
  );
  const boQua: string[] = [];
  let iSt = 0;
  for (const row of rows) {
    await chamMoc(checkpoint, iSt++);
    if (lap.has(row.externalId)) {
      boQua.push(row.externalId);
      stats.settlementsBoQuaBanLap++;
      continue;
    }
    const m = mapStatement(row.externalId, row.shopId, row.payload);
    if (!m) {
      stats.skipped++;
      warnings.push(
        `Bỏ qua statement ${row.externalId}: payload thiếu statement_time / hỏng shape`,
      );
      continue;
    }
    await upsertOneSettlement(m, row.payload, row.mocPhienBan, stats, warnings);
  }
  if (boQua.length > 0) {
    await checkpoint?.();
    const { count } = await prisma.tiktokSettlement.deleteMany({ where: { statementId: { in: boQua } } });
    const tong = boQua.reduce((s, ma) => s + Number(lap.get(ma)?.rong ?? 0), 0);
    warnings.push(
      `Bỏ qua ${boQua.length} sao kê TikTok gửi lại dưới mã mới (tổng ${formatVnd(tong)}) — bản gốc đã tính` +
        (count > 0 ? `; gỡ ${count} dòng từng bị ghi hai lần` : ""),
    );
  }
}

/**
 * Khoản trừ tiền quảng cáo trong statement → Silver `TiktokAdsSettlement`. Khoản LẶP (gửi lại dưới mã mới) không dựng
 * và bị gỡ nếu lỡ có: bảng này được cộng lại vào Sổ quỹ và trừ khỏi nợ thẻ, đếm đôi là sai tiền thật.
 */
export async function transformTiktokAdsTxns(
  stats: TransformStats,
  warnings: string[],
  opts: TransformOptions,
): Promise<void> {
  const { externalIds, checkpoint } = opts;
  const shopIdTiktok = await tiktokShopIdHoacBoQua(warnings, "tiktok/statement_transactions");
  if (!shopIdTiktok) return;
  // [C2] Ads nhận diện cross-version (chống re-fetch rớt `type`) — xem latestAdsPayloads.
  const rows = await latestAdsPayloads({
    shopId: shopIdTiktok,
    externalIds,
  });
  if (rows.length === 0) return;
  // Tìm bản lặp trên TOÀN BẢNG dù lượt này chỉ dựng vài mã: bản gốc nằm ở lượt kéo trước.
  const lap = new Map(
    (await prisma.$queryRaw<{ externalId: string; gocId: string }[]>`${quangCaoLapSql()}`).map((r) => [r.externalId, r]),
  );
  rows.push(
    ...(await banGocVangSilver(rows, lap, async (ids) => {
      const co = await prisma.tiktokAdsSettlement.findMany({ where: { transactionId: { in: ids } }, select: { transactionId: true } });
      const vang = ids.filter((id) => !co.some((c) => c.transactionId === id));
      return latestAdsPayloads({ shopId: shopIdTiktok, externalIds: vang });
    })),
  );
  const boQua: string[] = [];
  let iTx = 0;
  for (const row of rows) {
    await chamMoc(checkpoint, iTx++);
    if (lap.has(row.externalId)) {
      boQua.push(row.externalId);
      continue;
    }
    const m = mapAdsTxn(row.externalId, row.shopId, row.payload);
    if (!m) {
      stats.skipped++;
      warnings.push(
        `Bỏ qua ads-txn ${row.externalId}: payload thiếu order_create_time / hỏng shape`,
      );
      continue;
    }
    await upsertOneAdsSettlement(m, row.payload, row.mocPhienBan, stats, warnings);
  }
  if (boQua.length > 0) {
    await checkpoint?.();
    const { count } = await prisma.tiktokAdsSettlement.deleteMany({ where: { transactionId: { in: boQua } } });
    warnings.push(
      `Bỏ qua ${boQua.length} khoản quảng cáo trừ ví TikTok gửi lại dưới mã mới — bản gốc đã tính` +
        (count > 0 ? `; gỡ ${count} dòng từng bị ghi hai lần (Sổ quỹ, nợ thẻ đổi theo)` : ""),
    );
  }
}

/** Lệnh rút tiền TikTok Shop → Silver `TiktokPayment`. */
export async function transformTiktokPayments(
  stats: TransformStats,
  warnings: string[],
  opts: TransformOptions,
): Promise<void> {
  const { externalIds, checkpoint } = opts;
  const shopIdTiktok = await tiktokShopIdHoacBoQua(warnings, "tiktok/payments");
  if (!shopIdTiktok) return;
  let iPay = 0;
  for (const row of await latestPayloads("RawTiktokShopPayment", {
    shopId: shopIdTiktok,
    externalIds,
  })) {
    await chamMoc(checkpoint, iPay++);
    const m = mapPayment(row.externalId, row.shopId, row.payload);
    if (!m) {
      stats.skipped++;
      warnings.push(`Bỏ qua payment ${row.externalId}: payload hỏng shape`);
      continue;
    }
    // PAID mà thiếu paid_time: card "Đã rút về bank" lọc `status=PAID AND paidTime ∈ kỳ`, mà
    // paidTime NULL bị filter ngày loại ở MỌI kỳ — lệnh rút biến mất khỏi hiển thị trong im
    // lặng. Vẫn ghi Silver (giữ dữ liệu thật, không đoán ngày thay sàn) nhưng phải kêu to.
    if (m.status === "PAID" && !m.paidTime) {
      warnings.push(
        `Payment ${m.paymentId} trạng thái PAID nhưng THIẾU paid_time — sẽ không hiện vào ` +
          `"Đã rút về bank" ở bất kỳ kỳ nào. Kiểm payload TikTok của lệnh rút này.`,
      );
    }
    await upsertOnePayment(m, row.payload, row.mocPhienBan, stats, warnings);
  }
}

/**
 * Ví Shopee (import file tay) → Silver `ShopeeSettlement`. Chỉ shop Shopee (vai `shopee`).
 *
 * NGOẠI LỆ duy nhất của file này chạm P&L: dòng nạp quảng cáo trừ từ ví sinh thêm một `Expense` (không trừ quỹ — xem
 * `nap-ads-vi-shopee-upsert.ts`). Chạy ở CẢ lượt nhập lẫn lượt dựng lại, không cần cờ `rebuild`: file ví là nguồn duy
 * nhất của khoản này. Chỉ dựng cho dòng đã vào Silver; dòng Silver lỗi đã tự tính `skipped`.
 */
export async function transformShopeeWallet(
  stats: TransformStats,
  warnings: string[],
  opts: TransformOptions,
): Promise<void> {
  const { externalIds, checkpoint } = opts;
  const { shopee } = await layCauHinhShop();
  const lanNapAds: LanNapAdsVi[] = [];
  let iSh = 0;
  for (const row of await latestPayloads("RawShopeeWalletTxn", {
    shopId: shopee,
    externalIds,
  })) {
    await chamMoc(checkpoint, iSh++);
    const m = mapShopeeWallet(row.externalId, row.shopId, row.payload);
    if (!m) {
      stats.skipped++;
      warnings.push(
        `Bỏ qua shopee-txn ${row.externalId}: payload thiếu txnTime/amount / hỏng shape`,
      );
      continue;
    }
    const daVaoSilver = await upsertOneShopeeSettlement(m, row.payload, stats, warnings);
    if (daVaoSilver && laLanNapAds(m, row.payload)) lanNapAds.push(m);
  }
  if (lanNapAds.length === 0) return;
  await checkpoint?.();
  await ghiChiPhiNapAdsViShopee(lanNapAds, stats, warnings);
}
