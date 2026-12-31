import type { SyncKind } from "@/generated/prisma/client";

import { demTongTrungMocBangTien, type TrungMocTheoBang } from "@/lib/bronze/dem-trung-moc-phien-ban-bang-tien";
import { LA_LUOT_TRONG_NGAY, LICH_TRONG_NGAY } from "@/lib/ingest/lich-trong-ngay";
import { prisma } from "@/lib/prisma";
import { idLoiLuotDaChayLai, MODE_LOI_LUOT_N8N } from "@/lib/queries/loi-luot-da-chay-lai";

export { MODE_LOI_LUOT_N8N };

/** Mọi kind đồng bộ có thể sinh SyncLog. Thứ tự này cũng là thứ tự render cảnh báo. */
export const ALL_SYNC_KINDS: SyncKind[] = [
  "PANCAKE",
  "META_ADS",
  "TIKTOK_ADS",
  "TIKTOK_SHOP",
  // Chỉ số marketing TikTok Shop — luồng RIÊNG (workflow 02:30). CỐ Ý **không** nằm ở
  // `NON_DATA_SYNC_KINDS`: analytics hỏng là chỉ số marketing thiếu, đó vẫn là DỮ LIỆU, phải cảnh báo.
  "TIKTOK_SHOP_ANALYTICS",
  "BACKUP",
];

/**
 * Kind ĐỨNG NGOÀI cảnh báo đồng bộ. ĐỪNG "sửa lại cho đồng bộ" bằng cách nhét nó về danh sách
 * dưới — nó nằm đây có chủ đích:
 *
 * BACKUP — một lượt sao lưu hỏng KHÔNG làm thiếu một đồng doanh thu nào (số liệu vẫn đủ, chỉ là
 * thiếu điểm phục hồi). Để nó chung thì một lượt backup lỗi bật banner đỏ TOÀN APP "số liệu có
 * thể thiếu" suốt `ERROR_WINDOW_HOURS` giờ — khẳng định SAI về dữ liệu. Tệ hơn: lượt sau chạy lại
 * THÀNH CÔNG banner vẫn đỏ cho hết cửa sổ, trong khi thẻ "Sao lưu" ở Cài đặt › Dữ liệu (đọc dòng
 * BACKUP MỚI NHẤT) nói "ok" ⇒ hai chỗ trên cùng màn hình đá nhau. Câu cảnh báo chung ở
 * `sync-section.tsx` ("thường do token hết hạn, kiểm credentials trong n8n") cũng sai với backup:
 * nó chạy `pg_dump` trên host, không đi qua n8n, không có token nào.
 *
 * Tín hiệu backup lỗi KHÔNG bị nuốt, nhưng nó có nơi sở hữu RIÊNG chứ không biến mất khỏi màn
 * hình: thẻ "Sao lưu" (`lib/backup/trang-thai-sao-luu.ts` → `DataSection`) đọc dòng BACKUP MỚI
 * NHẤT — lượt gần nhất lỗi thì thẻ đỏ kèm nguyên văn lỗi, quá `GIO_QUA_HAN_SAO_LUU` giờ không có
 * bản mới thì thẻ cảnh báo — và banner toàn app có NHÁNH RIÊNG cho sao lưu (`ShellChrome`,
 * prop `saoLuuCoVanDe`) với chữ không dính dáng gì tới tính đầy đủ của số liệu.
 *
 * ĐỪNG tính bảng nhật ký đồng bộ là lưới an toàn cho ca này: bảng chỉ lấy 10 dòng mới nhất của
 * MỌI kind, mà một đêm sinh hàng trăm dòng ⇒ dòng BACKUP lỗi trôi
 * khỏi bảng ngay sau lượt đồng bộ đêm kế tiếp, tức chưa tới 24h — ngắn hơn cả `ERROR_WINDOW_HOURS`.
 */
export const NON_DATA_SYNC_KINDS: SyncKind[] = ["BACKUP"];

/**
 * Kind mà một lượt lỗi = một khoảng SỐ LIỆU chưa vào sổ (doanh thu, chi tiêu quảng cáo hoặc
 * "Tiền đã về") ⇒ đáng bật banner đỏ toàn app.
 *
 * Suy ra từ `ALL_SYNC_KINDS` chứ không liệt kê tay: kind mới thêm vào sẽ MẶC ĐỊNH được cảnh báo
 * (fail-loud), muốn đứng ngoài thì phải khai báo hẳn ở `NON_DATA_SYNC_KINDS` kèm lý do.
 */
export const DATA_SYNC_KINDS: SyncKind[] = ALL_SYNC_KINDS.filter(
  (kind) => !NON_DATA_SYNC_KINDS.includes(kind),
);

/** Cửa sổ soi lỗi: nightly chạy 1 lần/ngày nên 48h phủ ít nhất 1 chu kỳ + biên. */
export const ERROR_WINDOW_HOURS = 48;

/**
 * Id các dòng ERROR không báo đỏ — ba hàm đọc lỗi dưới đây đều trừ chúng ra, để băng đỏ và khối cảnh báo ở Cài đặt luôn nói
 * cùng một điều. Gồm hai loại:
 * - lượt quảng cáo TRONG NGÀY: có nhãn "số tạm" riêng (`tinh-trang-ads-trong-ngay.ts`), lượt đêm hỏng vẫn báo đỏ;
 * - lượt n8n hỏng mà lượt sau của cùng workflow đã chạy trọn (`loi-luot-da-chay-lai.ts`).
 */
async function idLoiKhongBaoDo(since: Date): Promise<string[]> {
  const [trongNgay, daChayLai] = await Promise.all([
    prisma.syncLog.findMany({
      where: { status: "ERROR", startedAt: { gte: since }, kind: { in: DATA_SYNC_KINDS }, ...LA_LUOT_TRONG_NGAY },
      select: { id: true },
    }),
    idLoiLuotDaChayLai(since, DATA_SYNC_KINDS),
  ]);
  return [...trongNgay.map((d) => d.id), ...daChayLai];
}

/**
 * Kind ẢNH HƯỞNG SỐ LIỆU nào có BẤT KỲ log ERROR nào trong `ERROR_WINDOW_HOURS` gần đây → cảnh báo đỏ (trừ các dòng ở
 * `idLoiKhongBaoDo`: lượt hỏng mà lượt sau đã chạy trọn thì tắt ngay).
 *
 * Luật cũ ("2 log gần nhất của kind đều ERROR") KHÔNG BAO GIỜ bật: mỗi lần chạy một
 * kind đẻ NHIỀU SyncLog (mỗi trang/POST một dòng). Khi chỉ trang cuối lỗi mà các trang
 * trước OK, 2 dòng mới nhất = [ERROR, OK] ⇒ không đủ 2 ERROR liên tiếp ⇒ UI sơn xanh
 * trong khi hệ đang mất dữ liệu. Đổi sang "có bất kỳ ERROR nào gần đây" — hợp triết lý
 * fail-loud: một POST lỗi = một khoảng dữ liệu chưa vào sổ.
 *
 * Dùng ở CẢ trang Cài đặt (chi tiết theo kind) LẪN layout toàn app (banner sticky) —
 * để chủ shop không đọc nhầm số P&L khi đồng bộ đang hỏng ở bất kỳ màn nào. Cố ý KHÔNG trả
 * `NON_DATA_SYNC_KINDS` (xem lý do ở hằng đó): cảnh báo của chúng có nơi sở hữu riêng.
 */
export async function getRecentDataErrorKinds(): Promise<SyncKind[]> {
  const since = new Date(Date.now() - ERROR_WINDOW_HOURS * 60 * 60 * 1000);
  const rows = await prisma.syncLog.findMany({
    where: {
      status: "ERROR",
      startedAt: { gte: since },
      kind: { in: DATA_SYNC_KINDS },
      id: { notIn: await idLoiKhongBaoDo(since) },
    },
    distinct: ["kind"],
    select: { kind: true },
  });
  const found = new Set(rows.map((r) => r.kind));
  return DATA_SYNC_KINDS.filter((k) => found.has(k));
}

/**
 * 10 dòng nhật ký mới nhất cho bảng ở Cài đặt, KHÔNG gồm lượt quảng cáo trong ngày: vài trăm dòng mỗi ngày của nó đẩy trôi mọi
 * dòng khác. SQL thô vì `IS DISTINCT FROM` giữ được dòng `stats` rỗng, còn phủ định JSON của Prisma thì làm rơi chúng.
 */
export async function docNhatKyDongBoGanNhat() {
  const ids = await prisma.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "SyncLog" WHERE "stats"->>'lich' IS DISTINCT FROM ${LICH_TRONG_NGAY}
    ORDER BY "startedAt" DESC LIMIT 10`;
  return prisma.syncLog.findMany({ where: { id: { in: ids.map((d) => d.id) } }, orderBy: { startedAt: "desc" } });
}

export type LoiLuotN8n = { luc: Date; error: string | null };

/**
 * Câu lỗi lượt n8n MỚI NHẤT của từng kind trong `ERROR_WINDOW_HOURS` — cho khối cảnh báo ở Cài đặt.
 *
 * Vì sao không trông vào bảng nhật ký: bảng chỉ giữ 10 dòng mới nhất mọi kind, một đêm đẻ hơn 400 dòng ⇒ dòng lỗi lượt
 * 01:15 trôi khỏi bảng trước sáng (cùng lý do ở `NON_DATA_SYNC_KINDS`). Không có khối này thì banner đỏ bật mà chủ shop
 * không đọc được câu lỗi trên app. Lọc JSON DƯƠNG (`path`/`equals`) ⇒ dòng `stats` NULL tự rơi ra.
 */
export async function getLoiLuotN8nGanNhat(): Promise<Map<SyncKind, LoiLuotN8n>> {
  const since = new Date(Date.now() - ERROR_WINDOW_HOURS * 60 * 60 * 1000);
  const rows = await prisma.syncLog.findMany({
    where: {
      status: "ERROR",
      startedAt: { gte: since },
      kind: { in: DATA_SYNC_KINDS },
      stats: { path: ["mode"], equals: MODE_LOI_LUOT_N8N },
      id: { notIn: await idLoiKhongBaoDo(since) },
    },
    orderBy: [{ startedAt: "desc" }, { id: "desc" }],
    distinct: ["kind"],
    select: { kind: true, startedAt: true, error: true },
  });
  return new Map(rows.map((r) => [r.kind, { luc: r.startedAt, error: r.error }]));
}

/** Câu lỗi thật của một kind: `caLuot` = n8n báo hỏng cả lượt, `dong` = dòng nhật ký lỗi thường mới nhất có ghi lý do. */
export type LoiDongBoGanNhat = { caLuot: LoiLuotN8n | null; dong: LoiLuotN8n | null };

/**
 * Câu lỗi THẬT để hiện cạnh cảnh báo của từng kind trong `ERROR_WINDOW_HOURS`. Trả CẢ HAI loại, không chọn một: lời báo
 * của lượt gửi SAU CÙNG nên luôn mới hơn, mà app trả 500 thì nó chỉ còn "status code 500" — lý do nằm ở dòng thường.
 * Kind vắng mặt = app không biết lý do.
 */
export async function getLoiDongBoGanNhat(): Promise<Map<SyncKind, LoiDongBoGanNhat>> {
  const since = new Date(Date.now() - ERROR_WINDOW_HOURS * 60 * 60 * 1000);
  const trongCuaSo = { status: "ERROR" as const, startedAt: { gte: since }, kind: { in: DATA_SYNC_KINDS } };
  const [caLuot, idLoiLuot, idKhongBaoDo] = await Promise.all([
    getLoiLuotN8nGanNhat(),
    // Lọc DƯƠNG rồi trừ theo id: phủ định trên JSON ra NULL ở dòng thiếu `mode`, làm rơi cả dòng lỗi thường.
    prisma.syncLog.findMany({
      where: { ...trongCuaSo, stats: { path: ["mode"], equals: MODE_LOI_LUOT_N8N } },
      select: { id: true },
    }),
    idLoiKhongBaoDo(since),
  ]);
  const dong = await prisma.syncLog.findMany({
    where: { ...trongCuaSo, error: { not: "" }, id: { notIn: [...idLoiLuot.map((d) => d.id), ...idKhongBaoDo] } },
    orderBy: [{ startedAt: "desc" }, { id: "desc" }],
    distinct: ["kind"],
    select: { kind: true, startedAt: true, error: true },
  });

  const kq = new Map<SyncKind, LoiDongBoGanNhat>();
  for (const [kind, l] of caLuot) if (l.error) kq.set(kind, { caLuot: l, dong: null });
  for (const d of dong) {
    if (d.error) kq.set(d.kind, { caLuot: kq.get(d.kind)?.caLuot ?? null, dong: { luc: d.startedAt, error: d.error } });
  }
  return kq;
}

/**
 * Cache ngắn cho banner "trùng mốc phiên bản kho thô tiền". Đo 25/11 trên bản sao cỡ prod (hơn chục nghìn dòng ở
 * `RawTiktokShopTransaction`): ~50 ms + ~90 ms chỉ cho MỘT bảng — vượt xa ngân sách 20 ms của một nguồn cảnh báo ở layout
 * (đọc ở MỌI request). Tín hiệu này bền (Bronze không dọn, trùng mốc đứng yên tới khi khoá có bản mới) nên trễ tối đa
 * `TTL_TRUNG_MOC_MS` là vô hại; app chạy MỘT tiến trình nên cache trong bộ nhớ là đủ. Lỗi KHÔNG được nhớ (lượt sau thử lại),
 * nhiều request đồng thời dùng chung MỘT lượt đo.
 */
export const TTL_TRUNG_MOC_MS = 10 * 60_000;
let cacheTrungMoc: { luc: number; ketQua: TrungMocTheoBang[] } | null = null;
let dangDoTrungMoc: Promise<TrungMocTheoBang[]> | null = null;

/** Xoá cache — chỉ cho test. */
export function xoaCacheTrungMocBronzeTien(): void {
  cacheTrungMoc = null;
  dangDoTrungMoc = null;
}

/** Bảng tiền TikTok còn khoá trùng mốc / lặp trong trang (toàn bảng). Rỗng = sạch. Cache `TTL_TRUNG_MOC_MS`. */
export async function getTrungMocBronzeTien(now: number = Date.now()): Promise<TrungMocTheoBang[]> {
  if (cacheTrungMoc !== null && now - cacheTrungMoc.luc < TTL_TRUNG_MOC_MS) return cacheTrungMoc.ketQua;
  if (dangDoTrungMoc === null) {
    dangDoTrungMoc = demTongTrungMocBangTien(prisma)
      .then((ketQua) => {
        cacheTrungMoc = { luc: now, ketQua };
        return ketQua;
      })
      .finally(() => {
        dangDoTrungMoc = null;
      });
  }
  return dangDoTrungMoc;
}
