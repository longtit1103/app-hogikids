import { formatVnd } from "@/lib/format";
import { conNoSauTra, type PhanBoTra } from "@/lib/no-phai-tra/tach-no/chia-no-theo-noi";

import { O_CHU_XAM } from "./lop-ncc";

const HANG = "flex justify-between gap-3 py-1";

/** Xem trước một lượt trả: còn nợ sau trả, quỹ giảm, trừ vào phiếu nào, lấy bao nhiêu từ nợ cũ, trả dư. */
export function XemTruocTraTien({ tong, dangNo, phanBo }: { tong: number; dangNo: number; phanBo: PhanBoTra }) {
  const tuNoCu = phanBo.themPhan.reduce((s, t) => s + t.soTien, 0);
  return (
    <div className={O_CHU_XAM} data-testid="tra-ncc-xem-truoc">
      {phanBo.traDu > 0 ? (
        <div className={HANG}>
          <b>Trả dư</b>
          <b className="tabular-nums">{formatVnd(phanBo.traDu)}</b>
        </div>
      ) : (
        <div className={HANG}>
          <b>Sau khi trả còn nợ</b>
          <b className="tabular-nums">{formatVnd(conNoSauTra(dangNo, phanBo, tong))}</b>
        </div>
      )}
      <div className={HANG}>
        <span>Quỹ giảm</span>
        <span className="tabular-nums">{formatVnd(tong)}</span>
      </div>
      {tuNoCu > 0 && <p className="py-1">Lấy từ nợ cũ chưa rõ của ai: {formatVnd(tuNoCu)}</p>}
      {phanBo.tra.length > 0 && (
        <div className={HANG}>
          <span>Trừ vào phiếu</span>
          <span className="text-right tabular-nums">
            {phanBo.tra.map((t) => (
              <span key={t.phieuNhapId} className="block">
                {t.maPhieu}: {formatVnd(t.soTien)}
                {t.het ? " (hết phần nơi này)" : ""}
              </span>
            ))}
          </span>
        </div>
      )}
      {phanBo.traDu > 0 && <p className="text-[13px] text-tq-chu-phu">Phần dư tự trừ vào phiếu sau.</p>}
    </div>
  );
}
