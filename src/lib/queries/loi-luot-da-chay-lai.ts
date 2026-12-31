import type { SyncKind } from "@/generated/prisma/client";

import { prisma } from "@/lib/prisma";

/**
 * Lỗi "hỏng cả lượt" mà lượt SAU của cùng workflow đã chạy trọn ⇒ thôi báo đỏ ngay, không đợi hết 48 giờ.
 *
 * Bằng chứng DUY NHẤT là dòng `luot-xong` do chính workflow gửi ở bước cuối, sau khi kéo đủ cửa sổ ngày mặc định. KHÔNG
 * suy từ các dòng OK của từng trang: lượt chết giữa chừng cũng để lại hàng chục dòng OK, đoán theo chúng là tắt đèn oan.
 * Lượt xong còn phải PHỦ ít nhất bằng số ngày của lượt hỏng (`phuNgay`): lượt 45 ngày hỏng thì lượt 3 ngày không bù được.
 *
 * Chỉ áp cho dòng workflow tự báo (`loi-luot-n8n`). Dòng lỗi của một trang (bản ghi bị bỏ, app trả 500) vẫn giữ đủ 48 giờ:
 * lượt sau có thể không dựng lại đúng bản ghi đó.
 */

/** `stats.mode` của dòng do workflow n8n báo lượt hỏng (`POST /api/ingest/loi-luot-n8n`). */
export const MODE_LOI_LUOT_N8N = "loi-luot-n8n";
/** `stats.mode` của dòng do workflow n8n báo lượt đã chạy trọn (cùng route). */
export const MODE_LUOT_XONG_N8N = "luot-xong-n8n";

const GIO_MS = 3_600_000;
/**
 * Hai lần hỏng cách nhau từ ngần này trở lên mà ở giữa không có lượt nào trọn ⇒ hỏng qua hai đêm. Chỉ số sản phẩm và video
 * TikTok khi đó mất hẳn một ngày, lượt sau không tự bù ⇒ giữ cảnh báo đủ 48 giờ để chủ shop còn thấy mà kéo bù.
 */
const CACH_HAI_DEM_MS = 20 * GIO_MS;
/**
 * Lần hỏng cách lượt trọn gần nhất từ ngần này ⇒ đêm ở giữa không chạy mà cũng không báo (mất điện, n8n chết) ⇒ coi như hỏng
 * hai đêm. Lượt đêm cách nhau 24 giờ, lỡ đúng một đêm là 48.
 */
const IM_LANG_QUA_DEM_MS = 44 * GIO_MS;
/** Nhìn lùi trước cửa sổ cảnh báo để thấy lần hỏng của đêm liền trước. */
const NHIN_LUI_LOI_MS = 48 * GIO_MS;
/** Nhìn lùi xa hơn để thấy lượt trọn gần nhất. Chỉ đọc khi đang có lỗi: hàm này chạy ở layout, tức mọi lần mở trang. */
const NHIN_LUI_XONG_MS = 14 * 24 * GIO_MS;

/** `phuNgay` null = dòng ghi trước khi workflow khai số ngày, hoặc lượt hỏng trước khi biết cửa sổ. */
export type DongLuotN8n = { id: string; workflow: string; luc: Date; phuNgay: number | null };

/** Id các dòng lỗi trong `loi` đã có lượt trọn chạy sau đó. Hàm thuần. */
export function chonLoiDaChayLai(loi: readonly DongLuotN8n[], xong: readonly DongLuotN8n[]): string[] {
  return loi
    .filter((e) => {
      const cungLuong = xong.filter((x) => x.workflow === e.workflow);
      if (!cungLuong.some((x) => x.luc > e.luc && (x.phuNgay ?? 0) >= (e.phuNgay ?? 0))) return false;
      const xongTruoc = Math.max(-Infinity, ...cungLuong.filter((x) => x.luc <= e.luc).map((x) => x.luc.getTime()));
      if (Number.isFinite(xongTruoc) && e.luc.getTime() - xongTruoc >= IM_LANG_QUA_DEM_MS) return false;
      const dauChuoiHong = Math.min(
        ...loi
          .filter((d) => d.workflow === e.workflow && d.luc <= e.luc && d.luc.getTime() > xongTruoc)
          // Lỗi cũ hơn nữa là chuyện khác: workflow vừa cài chưa có dấu xong nào, nối tới tận đó thì băng không bao giờ tắt.
          .filter((d) => e.luc.getTime() - d.luc.getTime() < IM_LANG_QUA_DEM_MS)
          .map((d) => d.luc.getTime()),
        e.luc.getTime(),
      );
      return e.luc.getTime() - dauChuoiHong < CACH_HAI_DEM_MS;
    })
    .map((e) => e.id);
}

/** Id các dòng lỗi cả lượt (từ `since`, thuộc `kinds`) không cần báo đỏ nữa. */
export async function idLoiLuotDaChayLai(since: Date, kinds: SyncKind[]): Promise<string[]> {
  const doc = async (mode: string, status: "OK" | "ERROR", tu: number, cacKind: SyncKind[]) => {
    const rows = await prisma.syncLog.findMany({
      where: {
        status,
        kind: { in: cacKind },
        startedAt: { gte: new Date(tu) },
        stats: { path: ["mode"], equals: mode },
      },
      select: { id: true, kind: true, startedAt: true, stats: true },
    });
    return rows.flatMap((r) => {
      const s = r.stats;
      const o = s !== null && typeof s === "object" && !Array.isArray(s) ? s : {};
      const { workflow, phuNgay } = o;
      // Thiếu tên workflow ⇒ không ghép được với lượt nào ⇒ lỗi đó giữ nguyên cảnh báo.
      return typeof workflow === "string" ? [{ id: r.id, kind: r.kind, workflow, luc: r.startedAt, phuNgay: typeof phuNgay === "number" ? phuNgay : null }] : [];
    });
  };
  const loi = await doc(MODE_LOI_LUOT_N8N, "ERROR", since.getTime() - NHIN_LUI_LOI_MS, kinds);
  const dangBao = loi.filter((e) => e.luc >= since);
  if (dangBao.length === 0) return [];
  const cacKind = [...new Set(dangBao.map((e) => e.kind))];
  return chonLoiDaChayLai(loi, await doc(MODE_LUOT_XONG_N8N, "OK", since.getTime() - NHIN_LUI_XONG_MS, cacKind));
}
