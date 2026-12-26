import { cauChiaThua, phieuChiaThua } from "@/lib/no-phai-tra/tach-no/chia-no-theo-noi";
import type { PhieuConNo } from "@/lib/no-phai-tra/phieu-nhap-no-queries";

import { MAU_XAU, NUT_CHU } from "./lop-ncc";

/** Dải báo ở đầu khối: phiếu nào đang chia thừa, kèm đường tới Sửa phần chia. Không có phiếu nào ⇒ không hiện gì. */
export function NhacChiaThua({
  phieu,
  onSuaChia,
}: {
  phieu: readonly PhieuConNo[];
  /** Vắng ⇒ người xem không được sửa. */
  onSuaChia?: (p: PhieuConNo) => void;
}) {
  const ds = phieuChiaThua(phieu);
  if (ds.length === 0) return null;
  return (
    <ul className={`rounded-[10px] px-3.5 py-2 text-sm ${MAU_XAU}`} data-testid="ncc-chia-thua">
      {ds.map((p) => (
        <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-3 py-1">
          <span>{cauChiaThua(p)}</span>
          {onSuaChia && (
            <button
              type="button"
              className={NUT_CHU}
              aria-label={`Sửa phần chia đang thừa của phiếu ${p.maPhieu}`}
              onClick={() => onSuaChia(p)}
            >
              Sửa phần chia
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
