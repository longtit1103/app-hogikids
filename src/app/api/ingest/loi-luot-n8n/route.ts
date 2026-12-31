import { z } from "zod";

import type { SyncKind } from "@/generated/prisma/client";
import { routeQuaCua } from "@/lib/backup/cong-ghi-toan-cuc";
import { docBodyCoTran } from "@/lib/ingest/doc-body-co-tran";
import { requireIngestSecret } from "@/lib/ingest/ingest-auth";
import { LICH_TRONG_NGAY } from "@/lib/ingest/lich-trong-ngay";
import { LUOT_ID_HOP_LE } from "@/lib/no-phai-tra/dau-luot-hoa-don-tiktok";
import { prisma } from "@/lib/prisma";
import { MODE_LOI_LUOT_N8N, MODE_LUOT_XONG_N8N } from "@/lib/queries/loi-luot-da-chay-lai";

/**
 * POST /api/ingest/loi-luot-n8n — workflow n8n báo một lượt HỎNG về app. Ghi thẳng MỘT dòng `SyncLog` ERROR (không qua
 * `withSyncLog` — lượt chạy ngoài app, cùng khuôn `backup-log`).
 *
 * Vì sao cần: lỗi xảy ra PHÍA NGUỒN (token TikTok/Meta chết, VAT đo ngoài dải, advertiser hỏng, nhánh tín dụng/hoá đơn
 * hỏng, Meta từ chối hay giới hạn tốc độ, thiếu khoá Setting…) không chạm route ingest nào ⇒ app không có dòng `SyncLog`
 * nào, chỉ n8n có execution đỏ ⇒ banner đồng bộ (`getRecentDataErrorKinds`, cửa sổ 48h) im lặng, chủ shop không thấy trên
 * app. Workflow bắt mọi lỗi của lượt, POST câu lỗi tới đây rồi NÉM TIẾP (execution vẫn đỏ).
 *
 * Dòng mang `stats.mode = "loi-luot-n8n"` + `workflow` (+ `luotId` = id execution n8n khi có) và KHÔNG mang `stream` ⇒
 * cổng chốt sao kê thẻ (lọc `stats.stream` hoá đơn) không đọc nhầm nó thành trang hoá đơn hỏng.
 * `kind` chỉ nhận đúng các luồng ĐÃ nối báo lỗi lượt (`KIND_BAO_LOI_LUOT`). Nối thêm workflow nào thì thêm kind đó.
 * `PANCAKE` là lượt ĐÊM (`pancake-nightly`): dòng này có thể rơi đúng lúc chủ shop bấm "Đồng bộ ngay" nên
 * `getTienDoDongBoNgay` loại nó khỏi phép đếm của nút. Lượt "Đồng bộ ngay" không gửi về đây — nó tự báo lỗi kéo ở bước
 * cuối (`dem-gia-von`). `BACKUP` có route và nơi hiển thị riêng.
 *
 * Thân `{ kind, workflow, luotId?, xong: true, phuNgay }` = lượt đã chạy TRỌN: ghi một dòng OK `stats.mode = "luot-xong-n8n"`, băng đỏ
 * của lần hỏng trước đó cùng workflow tắt ngay (`loi-luot-da-chay-lai.ts`). Lượt trong ngày không gửi: lỗi của nó vốn không
 * bật băng đỏ.
 */

/** Các luồng có workflow n8n gửi lỗi lượt về đây. */
const KIND_BAO_LOI_LUOT: readonly SyncKind[] = [
  "TIKTOK_ADS",
  "META_ADS",
  "TIKTOK_SHOP",
  "TIKTOK_SHOP_ANALYTICS",
  "PANCAKE",
];

const KHUON_WORKFLOW = /^[a-z0-9-]{1,64}$/;
/** Câu lỗi tối đa — n8n tự cắt trước khi gửi (`baoLoiLuotVeApp`); quá trần là workflow lạ ⇒ 400. */
const TRAN_CAU_LOI_LUOT_N8N = 4000;
/** Trần thân request — body hợp lệ cỡ vài KB; chặn trước khi parse. */
const TRAN_BODY_BYTE = 16 * 1024;

/** Chỉ hai luồng này có lượt trong ngày. Dấu `lich` tắt băng đỏ, kind khác mang nó là che lỗi thật. */
const KIND_CO_LUOT_TRONG_NGAY: readonly string[] = ["TIKTOK_ADS", "META_ADS"];

/** Số ngày lượt đó phủ — lượt sau phủ ít hơn thì không tắt được băng đỏ của lượt hỏng (`loi-luot-da-chay-lai.ts`). */
const PHU_NGAY_HOP_LE = z.number().int().min(1).max(5000);

const loiLuotSchema = z.object({
  kind: z.string().refine((k) => (KIND_BAO_LOI_LUOT as readonly string[]).includes(k), {
    message: "kind chưa nối báo lỗi lượt n8n",
  }),
  workflow: z.string().regex(KHUON_WORKFLOW),
  luotId: z.string().regex(LUOT_ID_HOP_LE).optional(),
  loi: z.string().min(1).max(TRAN_CAU_LOI_LUOT_N8N),
  lich: z.literal(LICH_TRONG_NGAY).optional(),
  phuNgay: PHU_NGAY_HOP_LE.optional(),
}).refine((b) => b.lich === undefined || KIND_CO_LUOT_TRONG_NGAY.includes(b.kind), {
  message: "kind này không có lượt trong ngày",
});

const luotXongSchema = z.strictObject({
  kind: loiLuotSchema.shape.kind,
  workflow: loiLuotSchema.shape.workflow,
  luotId: loiLuotSchema.shape.luotId,
  xong: z.literal(true),
  phuNgay: PHU_NGAY_HOP_LE,
});

export async function POST(req: Request): Promise<Response> {
  const unauthorized = requireIngestSecret(req);
  if (unauthorized) return unauthorized;

  // Đang phục hồi ⇒ 503: dòng ghi lúc này bị bản lùi xoá mất dù sao; n8n vẫn đỏ nên tín hiệu không mất hẳn.
  return routeQuaCua(() => xuLyPost(req));
}

/** Thân POST sau cửa ghi (đếm suốt request — lượt phục hồi chờ nó xong). */
async function xuLyPost(req: Request): Promise<Response> {
  const doc = await docBodyCoTran(req, TRAN_BODY_BYTE).catch(() => null);
  if (doc === null) {
    return Response.json({ ok: false, error: "invalid json" }, { status: 400 });
  }
  if (!doc.ok) {
    return Response.json(
      { ok: false, error: `body ${doc.bytes} byte vượt trần ${TRAN_BODY_BYTE} byte` },
      { status: 413 },
    );
  }

  let body: unknown;
  try {
    body = JSON.parse(doc.text);
  } catch {
    return Response.json({ ok: false, error: "invalid json" }, { status: 400 });
  }

  if (typeof body === "object" && body !== null && "xong" in body) {
    const xong = luotXongSchema.safeParse(body);
    if (!xong.success) {
      return Response.json({ ok: false, error: "invalid body", issues: xong.error.issues }, { status: 400 });
    }
    const { kind, workflow, luotId, phuNgay } = xong.data;
    await prisma.syncLog.create({
      data: {
        kind: kind as SyncKind,
        status: "OK",
        finishedAt: new Date(),
        stats: { mode: MODE_LUOT_XONG_N8N, workflow, phuNgay, ...(luotId ? { luotId } : {}) },
      },
    });
    return Response.json({ ok: true });
  }

  const parsed = loiLuotSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ ok: false, error: "invalid body", issues: parsed.error.issues }, { status: 400 });
  }

  const { kind, workflow, luotId, loi, lich, phuNgay } = parsed.data;
  await prisma.syncLog.create({
    data: {
      kind: kind as SyncKind,
      status: "ERROR",
      finishedAt: new Date(),
      error: loi,
      stats: { mode: MODE_LOI_LUOT_N8N, workflow, ...(lich ? { lich } : {}), ...(luotId ? { luotId } : {}), ...(phuNgay ? { phuNgay } : {}) },
    },
  });
  return Response.json({ ok: true });
}
