import { Button } from "@/components/ui/button";
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import { formatVnd } from "@/lib/format";
import type { PhieuMoiChoGhiNo } from "@/lib/no-phai-tra/tach-no/kieu-nha-cung-cap";

import { HUY_HIEU, KE, MAU_DEM, NUT_CHINH, THE, TIEU_DE_PHU } from "./lop-ncc";

/** "Phiếu mới từ Pancake": đã nhập hàng mà chưa ghi nợ. Mỗi dòng đúng MỘT nút. Rỗng ⇒ ẩn cả mục. */
export function PhieuMoiChoGhiNoList({
  phieu,
  onGhiNo,
}: {
  phieu: readonly PhieuMoiChoGhiNo[];
  /** Vắng ⇒ người xem không được ghi. */
  onGhiNo?: (p: PhieuMoiChoGhiNo) => void;
}) {
  if (phieu.length === 0) return null;
  return (
    <div data-testid="ncc-phieu-moi">
      <h3 className={`${TIEU_DE_PHU} flex items-center gap-2`}>
        Phiếu mới từ Pancake <span className={`${HUY_HIEU} ${MAU_DEM} font-bold`}>{phieu.length}</span>
      </h3>
      <p className="mt-1 mb-2 text-[13px] text-tq-chu-phu">Ghi mình nợ ai trong phiếu này. Chưa trả tiền.</p>
      <ul className={THE}>
        {phieu.map((p) => (
          <li
            key={p.uuid}
            className={`flex flex-col gap-2.5 border-b px-4 py-3 last:border-0 min-[481px]:flex-row min-[481px]:items-center min-[481px]:gap-3.5 ${KE}`}
          >
            <div className="min-w-0 flex-1">
              <p>
                <b className="font-semibold text-tq-chu-dam">{p.maPhieu}</b> · {formatNgayVn(p.ngay, "dd/MM")}
                {p.soLuong !== null && <> · {p.soLuong.toLocaleString("vi-VN")} chiếc</>} ·{" "}
                <b className="font-semibold whitespace-nowrap text-tq-chu-dam">{formatVnd(p.tongTien)}</b>
              </p>
              {p.ghiChu !== null && <p className="text-[13px] break-words text-tq-chu-phu">{p.ghiChu}</p>}
            </div>
            {onGhiNo && (
              <Button
                type="button"
                className={`${NUT_CHINH} shrink-0 min-[481px]:w-[104px]`}
                aria-label={`Ghi nợ phiếu ${p.maPhieu}`}
                onClick={() => onGhiNo(p)}
              >
                Ghi nợ
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
