import { ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import { formatVnd } from "@/lib/format";
import type { NoCuaNoi } from "@/lib/no-phai-tra/tach-no/chia-no-theo-noi";
import type { LanTraNhaCungCap } from "@/lib/no-phai-tra/tach-no/kieu-nha-cung-cap";

import { HUY_HIEU, KE, MAU_TOT, MAU_VANG, NEN_CHI_TIET, NUT_CHU, NUT_PHU } from "./lop-ncc";

export const HANG_NOI = "flex items-center gap-2.5 px-3 py-2.5 min-[481px]:gap-3.5 min-[481px]:px-4 min-[481px]:py-3";
/** Nút của dòng rộng cố định để thẳng cột bên phải. */
export const NUT_DONG = "w-[84px] shrink-0 px-0 min-[481px]:w-[104px]";
export const TIEN_NOI = "text-[15.5px] font-semibold whitespace-nowrap text-tq-chu-dam tabular-nums min-[481px]:text-[17px]";

const DONG_CT = "flex justify-between gap-3 py-[5px] text-[13.5px]";

/** Số bên phải của một nơi: còn nợ / hết nợ / đã trả dư. */
function SoNo({ conNo }: { conNo: number }) {
  if (conNo < 0) return <span className={`${HUY_HIEU} ${MAU_VANG} text-right`}>Trả dư {formatVnd(-conNo)}</span>;
  if (conNo === 0) return <span className={`${HUY_HIEU} ${MAU_TOT} whitespace-nowrap`}>Hết nợ</span>;
  return <span className={TIEN_NOI}>{formatVnd(conNo)}</span>;
}

function PhanTrongPhieu({ p }: { p: NoCuaNoi["phieu"][number] }) {
  if (p.daHuy) {
    return <span className="text-right">phiếu huỷ{p.conNo < 0 ? ` · cần thu hồi ${formatVnd(-p.conNo)}` : ""}</span>;
  }
  if (p.conNo < 0) return <span className="text-right">{formatVnd(p.soTien)} · trả dư {formatVnd(-p.conNo)}</span>;
  if (p.conNo === 0) {
    return (
      <span className="text-right">
        {formatVnd(p.soTien)} <span className={`${HUY_HIEU} ${MAU_TOT}`}>Đã trả</span>
      </span>
    );
  }
  if (p.conNo < p.soTien) {
    return (
      <span className="text-right">
        còn {formatVnd(p.conNo)} / {formatVnd(p.soTien)}
      </span>
    );
  }
  return <span className="text-right">{formatVnd(p.soTien)}</span>;
}

export function DongNoiNo({
  noi,
  lanTra,
  mo,
  onMo,
  onTra,
  onSuaTen,
}: {
  noi: NoCuaNoi;
  lanTra: readonly LanTraNhaCungCap[];
  mo: boolean;
  onMo: () => void;
  onTra?: () => void;
  onSuaTen?: () => void;
}) {
  const soPhieu = noi.phieu.filter((p) => p.conNo > 0).length;
  const phu = [noi.moTa, soPhieu > 0 ? `${soPhieu} phiếu` : ""].filter(Boolean).join(" · ");
  const idChiTiet = `ncc-chi-tiet-${noi.id}`;

  return (
    <div className={`border-b last:border-0 ${KE}`} data-testid="ncc-dong-noi">
      <div className={HANG_NOI}>
        <button
          type="button"
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 text-left"
          aria-expanded={mo}
          aria-controls={mo ? idChiTiet : undefined}
          onClick={onMo}
        >
          <ChevronRight
            className={`-mx-0.5 size-3.5 shrink-0 text-tq-chu-phu transition-transform motion-reduce:transition-none ${mo ? "rotate-90" : ""}`}
            aria-hidden
          />
          <span className="min-w-0">
            <b className="block text-[15.5px] font-semibold break-words text-tq-chu-dam">{noi.ten}</b>
            {phu && <span className="block text-[13px] text-tq-chu-phu">{phu}</span>}
          </span>
        </button>
        <SoNo conNo={noi.conNo} />
        {onTra && (
          <Button
            type="button"
            variant="outline"
            className={`${NUT_PHU} ${NUT_DONG}`}
            aria-label={`Trả tiền cho ${noi.ten}`}
            onClick={onTra}
          >
            Trả tiền
          </Button>
        )}
      </div>
      {mo && (
        <div
          id={idChiTiet}
          className={`grid gap-x-8 gap-y-3.5 border-t py-3 pr-4 pl-4 min-[481px]:pl-9 md:grid-cols-2 ${KE} ${NEN_CHI_TIET}`}
        >
          <div className="min-w-0">
            <h4 className="mb-1 font-sans text-[12.5px] font-semibold text-tq-chu-phu">Nợ theo phiếu</h4>
            {noi.phieu.length === 0 && <p className="text-[13px] text-tq-chu-phu">Chưa có phiếu.</p>}
            {noi.phieu.map((p) => (
              <div key={p.phieuNhapId} className={DONG_CT}>
                <span className="whitespace-nowrap">
                  {p.maPhieu} · {formatNgayVn(p.ngayPhieu, "dd/MM")}
                </span>
                <PhanTrongPhieu p={p} />
              </div>
            ))}
          </div>
          <div className="min-w-0">
            <h4 className="mb-1 font-sans text-[12.5px] font-semibold text-tq-chu-phu">Các lần đã trả</h4>
            {lanTra.length === 0 && <p className="text-[13px] text-tq-chu-phu">Chưa trả lần nào.</p>}
            {lanTra.map((t) => (
              <div key={t.id} className={DONG_CT}>
                <span>
                  {formatNgayVn(t.ngay, "dd/MM")}
                  {t.hoan ? " · nơi này hoàn lại" : ""}
                </span>
                <span className="tabular-nums">{formatVnd(t.soTien)}</span>
              </div>
            ))}
          </div>
          {onSuaTen && (
            <button type="button" className={NUT_CHU} aria-label={`Sửa tên ${noi.ten}`} onClick={onSuaTen}>
              Sửa tên
            </button>
          )}
        </div>
      )}
    </div>
  );
}
