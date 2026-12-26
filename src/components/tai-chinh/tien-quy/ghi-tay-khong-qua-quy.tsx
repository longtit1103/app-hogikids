"use client";

/**
 * Nhóm "Khoản ghi tay không đi qua quỹ" (gập, dưới Sổ quỹ): dòng ghi tay có thật nhưng KHÔNG đổi quỹ — nạp ví
 * quảng cáo bằng thẻ (`ADS_TOPUP` có `cardId`: nợ thẻ tăng, quỹ chưa giảm). Sổ quỹ không có dòng này nên nếu
 * không có nhóm riêng thì sửa/xoá nó mất lối đi. Cùng menu ⋯ + cùng luật thao tác với dòng ghi tay thường.
 */
import { CASH_MOVEMENT_KIND_META } from "@/lib/cash-movements/cash-movement-kinds";
import type { CashMovementRow } from "@/lib/cash-movements/cash-movement-queries";
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import { formatVnd } from "@/lib/format";

import { DongSoQuyMenu } from "./dong-so-quy-menu";
import type { ThaoTacDong } from "./thao-tac-dong";

export function GhiTayKhongQuaQuy({
  dong,
  thaoTac,
  onSua,
  onXoa,
}: {
  dong: readonly CashMovementRow[];
  thaoTac: (row: CashMovementRow) => ThaoTacDong;
  onSua: (row: CashMovementRow) => void;
  onXoa: (row: CashMovementRow) => void;
}) {
  if (dong.length === 0) return null;
  return (
    <details className="border-t border-hairline" data-testid="ghi-tay-khong-qua-quy">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-4 text-[13.5px] font-semibold text-tq-chu-dam">
        Khoản ghi tay không đi qua quỹ ({dong.length})
      </summary>
      <p className="px-4 pb-2 text-xs text-tq-chu-phu">
        Nạp ví quảng cáo bằng thẻ: cộng vào nợ thẻ, quỹ chưa giảm — quỹ chỉ giảm khi trả thẻ.
      </p>
      <ul>
        {dong.map((row) => (
          <li
            key={row.id}
            data-testid="so-quy-khong-qua-quy-row"
            className="flex items-center gap-3 border-t border-hairline px-4 py-2 text-[13px]"
          >
            <span className="whitespace-nowrap text-tq-chu-phu">{formatNgayVn(row.date, "dd/MM")}</span>
            <span className="min-w-0 flex-1 text-tq-chu">
              {CASH_MOVEMENT_KIND_META[row.kind].label}
              {row.tenHoSoNo ? ` · ${row.tenHoSoNo}` : ""}
              {row.description.trim() ? ` — ${row.description.trim()}` : ""}
            </span>
            <span className="font-semibold tabular-nums whitespace-nowrap text-tq-chu">{formatVnd(row.amount)}</span>
            <DongSoQuyMenu thaoTac={thaoTac(row)} onSua={() => onSua(row)} onXoa={() => onXoa(row)} />
          </li>
        ))}
      </ul>
    </details>
  );
}
