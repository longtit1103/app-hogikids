import { createHash } from "node:crypto";

import { prisma } from "@/lib/prisma";
import { DATA_SYNC_KINDS } from "@/lib/queries/sync-health";

/** Chỉ soi lượt đồng bộ bắt đầu trong khoảng này: đi được index `[kind, startedAt]`, không quét cả nhật ký. */
const CUA_SO_NHAT_KY_MS = 24 * 3600 * 1000;

/**
 * Dấu mốc "dữ liệu máy đổi lần cuối" — chuỗi băm, CHỈ để so bằng/khác. Trang đang mở hỏi dấu này đều đặn, khác lần dựng
 * trước thì dựng lại màn hình. Băm vì ai đăng nhập cũng hỏi được, mà giờ đơn gần nhất là thông tin của người có quyền xem đơn.
 *
 * Gồm: đơn (`Order.syncedAt`), tồn từ webhook (`Variant.stockUpdatedAt`), sản phẩm từ API (`Variant.syncedAt`), lượt đồng bộ
 * SỐ LIỆU kết thúc gần nhất (chi tiêu quảng cáo, tiền đã về…) và sự kiện webhook mới nhất kèm kết cục của nó. Phần cuối cần
 * vì `stockUpdatedAt` là giờ SỰ KIỆN bên Pancake: hai mã về lệch thứ tự thì số lớn nhất đứng yên dù tồn vừa đổi.
 * KHÔNG gồm dữ liệu nhập tay (`Expense`, `CashMovement`): vài trang tự ghi khoản định kỳ lúc dựng, đưa vào đây là mỗi lần
 * làm mới lại đẻ một lần làm mới nữa.
 */
export async function docMocDuLieu(bayGio: Date = new Date()): Promise<string> {
  const [don, bienThe, luot, suKien] = await Promise.all([
    prisma.order.aggregate({ _max: { syncedAt: true } }),
    prisma.variant.aggregate({ _max: { syncedAt: true, stockUpdatedAt: true } }),
    prisma.syncLog.aggregate({
      _max: { finishedAt: true },
      where: {
        kind: { in: DATA_SYNC_KINDS },
        startedAt: { gte: new Date(bayGio.getTime() - CUA_SO_NHAT_KY_MS) },
      },
    }),
    prisma.rawPancakeWebhookEvent.findFirst({
      orderBy: { receivedAt: "desc" },
      select: { id: true, processedAs: true },
    }),
  ]);
  const phan = [don._max.syncedAt, bienThe._max.stockUpdatedAt, bienThe._max.syncedAt, luot._max.finishedAt, suKien];
  return createHash("sha256").update(JSON.stringify(phan)).digest("base64url").slice(0, 22);
}
