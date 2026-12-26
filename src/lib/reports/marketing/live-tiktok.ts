import { addDays, format, subDays } from "date-fns";

import type { DateRange } from "@/lib/date-range";
import { shopIdsChoVai } from "@/lib/ket-noi/cau-hinh-shop";
import { BAT_DAU_VN_SQL, docPhienLive, gopBanPhienLive, isoGioVn } from "@/lib/marketing/doc-phien-live";
import { prisma } from "@/lib/prisma";

import { mocDuLieuSanSang } from "./moc-du-lieu-san-sang";
import { type CuaAi, LOAI_TAI_KHOAN_SHOP } from "./video-tiktok";

/**
 * BẢNG PHIÊN LIVE (tab Nội dung) — `RawTiktokShopAnalyticsLive`, 1 dòng/PHIÊN (khoá = id phiên).
 *
 * KHÔNG có `soNgayThieu` ở đây và đó là CÓ CHỦ ĐÍCH: phiên live là thực thể có id riêng, không
 * phải chuỗi ngày — đếm "ngày thiếu" cho nó là bịa ra một chiều dữ liệu không tồn tại.
 *
 * Kho thô có hai khuôn (API 202509 và 202609, xem `doc-phien-live.ts`), và một phiên có thể có bản ở cả hai: chọn MỘT bản
 * cho mỗi phiên TRƯỚC khi lọc kỳ, nên phiên chỉ đếm một lần kể cả khi hai bản ghi giờ bắt đầu khác nhau.
 *
 * Phiên là của SHOP hay KOC: theo `creator.author_type` nếu TikTok có ghi (khuôn 202609). Không có thì là của shop khi có
 * `interaction_performance` (bản 202509 chỉ trả cho tài khoản của shop; bản 202609 thì KOC cũng có), hoặc tên tài khoản trùng một tài khoản shop đã đăng
 * video; còn lại là của KOC.
 *
 * BẤT BIẾN #2: số sàn tự nhận công — tham khảo, không vào `pnl.ts`.
 */
export type PhienLive = {
  id: string;
  tieuDe: string | null;
  taiKhoan: string | null;
  /** ISO giờ VN, suy từ `start_time`. */
  batDau: string;
  /** `end_time − start_time`, giây. Sàn KHÔNG trả `duration` cho phiên của creator (A4). */
  thoiLuongGiay: number | null;
  donSku: number | null;
  gmvSan: number | null;
  khach: number | null;
  clickSangDon: number | null;
  spThemVaoLive: number | null;
  /** true khi là phiên của tài khoản shop/marketing và TikTok có trả số tương tác. */
  coTuongTac: boolean;
  cua: CuaAi;
};

export type LiveTiktok = {
  phien: PhienLive[];
  /** false ⇒ UI ẨN cả cụm cột tương tác + hiện chú thích của A4. */
  coCotTuongTac: boolean;
  mocSanSang: string | null;
  /**
   * Phiên có trong kho thô mà KHÔNG bản nào đọc ra giờ bắt đầu, nên không nằm trong `phien` của kỳ nào. Chỉ đếm phiên có
   * thể thuộc kỳ đang xem.
   */
  soPhienKhongRoNgay: number;
};

type HangLive = { externalId: string; payload: unknown; batDauVn: string | null; fetchedAt: Date };

/** Tìm tài khoản shop trong video từ chừng này ngày trước kỳ: shop live mà cả kỳ không đăng video nào vẫn nhận ra được. */
const SO_NGAY_TIM_TAI_KHOAN_SHOP = 60;

async function taiKhoanShop(range: DateRange, shopIds: string[]): Promise<Set<string>> {
  const rows = await prisma.$queryRaw<{ ten: string }[]>`
    SELECT DISTINCT lower(t.ten) AS ten
    FROM "RawTiktokShopAnalyticsVideo" v,
      LATERAL (VALUES (v.payload->>'username'), (v.payload->'creator'->>'user_name')) t(ten)
    WHERE v."shopId" = ANY(${shopIds}::text[])
      AND left(v."externalId", 10) >= ${format(subDays(range.from, SO_NGAY_TIM_TAI_KHOAN_SHOP), "yyyy-MM-dd")}
      AND left(v."externalId", 10) <= ${format(range.to, "yyyy-MM-dd")}
      AND v.payload->'creator'->>'author_type' = ANY(${[...LOAI_TAI_KHOAN_SHOP]}::text[])
      AND t.ten <> ''
  `;
  return new Set(rows.map((r) => r.ten));
}

/** Doanh số của các phiên mà bản đang chọn không có số VND, tìm ở mọi bản khác của chính phiên đó (`gopBanPhienLive`). */
async function doanhSoTuBanKhac(ids: string[], shopIds: string[]): Promise<Map<string, number | null>> {
  if (ids.length === 0) return new Map();
  const rows = await prisma.$queryRaw<{ externalId: string; payload: unknown }[]>`
    SELECT "externalId", payload FROM "RawTiktokShopAnalyticsLive"
    WHERE "shopId" = ANY(${shopIds}::text[]) AND "externalId" = ANY(${ids}::text[])
    ORDER BY "externalId", "fetchedAt" DESC, "id" DESC
  `;
  return new Map(
    [...Map.groupBy(rows, (r) => r.externalId)].map(([id, ban]) => [id, gopBanPhienLive(ban.map((b) => b.payload)).phien.gmvSan]),
  );
}

/** Workflow hỏi lùi tối đa chừng này ngày (`MAX_MANUAL_DAYS`), nên phiên của kỳ không thể tới kho muộn hơn. */
const SO_NGAY_KEO_LUI_TOI_DA = 90;

export async function liveTiktok(range: DateRange, opts?: { cua?: CuaAi }): Promise<LiveTiktok> {
  const tu = format(range.from, "yyyy-MM-dd");
  const den = format(range.to, "yyyy-MM-dd");
  const toiKhoTu = format(subDays(range.from, 1), "yyyy-MM-dd");
  const shopIds = await shopIdsChoVai(["tiktokShop"]);

  const [rows, moc, cuaShop] = await Promise.all([
    // Bản đọc được giờ bắt đầu đứng trước (false < true), rồi mới tới bản mới nhất: TikTok gửi lại một bản hỏng thì phiên
    // vẫn hiện theo bản tốt gần nhất. Payload nối sau cùng để phép xếp không phải kéo theo cả JSON.
    // Phiên không thể vào kho trước khi diễn ra ⇒ bỏ được mọi dòng cũ hơn đầu kỳ, khỏi quét cả bảng. Lùi thêm một ngày vì
    // `fetchedAt` không mang múi giờ. Bản hỏng giờ mà bản cũ hơn (đã bỏ) đọc được thì phiên thuộc kỳ trước, không phải
    // phiên không rõ ngày.
    prisma.$queryRaw<HangLive[]>`
      WITH ban AS (
        SELECT "id", "shopId", "externalId", "fetchedAt", ${BAT_DAU_VN_SQL} AS "batDauVn"
        FROM "RawTiktokShopAnalyticsLive"
        WHERE "shopId" = ANY(${shopIds}::text[])
          AND "fetchedAt" >= ${toiKhoTu}::timestamp
      ), chot AS (
        SELECT DISTINCT ON ("shopId", "externalId") "id", "batDauVn"
        FROM ban
        ORDER BY "shopId", "externalId", ("batDauVn" IS NULL), "fetchedAt" DESC, "id" DESC
      )
      SELECT r."externalId", r.payload, r."fetchedAt", c."batDauVn"
      FROM chot c JOIN "RawTiktokShopAnalyticsLive" r ON r."id" = c."id"
      WHERE left(c."batDauVn", 10) BETWEEN ${tu} AND ${den}
        OR (c."batDauVn" IS NULL AND NOT EXISTS (
          SELECT 1 FROM "RawTiktokShopAnalyticsLive" cu
          WHERE cu."shopId" = r."shopId" AND cu."externalId" = r."externalId"
            AND cu."fetchedAt" < ${toiKhoTu}::timestamp AND ${BAT_DAU_VN_SQL} IS NOT NULL
        ))
    `,
    mocDuLieuSanSang(),
    taiKhoanShop(range, shopIds),
  ]);

  const phien: PhienLive[] = [];
  let soPhienKhongRoNgay = 0;
  const toiKhoMuonNhat = addDays(range.to, SO_NGAY_KEO_LUI_TOI_DA + 2);
  for (const r of rows) {
    const { loai, batDau, ketThuc, ...p } = docPhienLive(r.payload);
    const cua: CuaAi =
      loai ?? (p.coTuongTac || (p.taiKhoan !== null && cuaShop.has(p.taiKhoan.toLowerCase())) ? "shop" : "koc");
    if (opts?.cua && opts.cua !== cua) continue;
    if (batDau === null) {
      if (r.fetchedAt <= toiKhoMuonNhat) soPhienKhongRoNgay++;
      continue;
    }
    phien.push({
      id: r.externalId,
      ...p,
      batDau: isoGioVn(batDau),
      thoiLuongGiay: ketThuc === null ? null : ketThuc - batDau,
      cua,
    });
  }

  const buTien = await doanhSoTuBanKhac(phien.filter((p) => p.gmvSan === null).map((p) => p.id), shopIds);
  for (const p of phien) p.gmvSan ??= buTien.get(p.id) ?? null;

  // Mới nhất trước, như mọi bảng có mốc thời gian trong app. Riêng live của KOC xếp theo doanh số: đo thật thì
  // quá nửa số phiên không ra đơn, xếp theo ngày là chôn mất phiên có bán.
  const moiTruoc = (a: PhienLive, b: PhienLive) => (a.batDau < b.batDau ? 1 : a.batDau > b.batDau ? -1 : a.id < b.id ? 1 : -1);
  phien.sort(opts?.cua === "koc" ? (a, b) => (b.gmvSan ?? -1) - (a.gmvSan ?? -1) || moiTruoc(a, b) : moiTruoc);

  return {
    phien,
    coCotTuongTac: phien.some((p) => p.coTuongTac),
    mocSanSang: moc.lives,
    soPhienKhongRoNgay,
  };
}
