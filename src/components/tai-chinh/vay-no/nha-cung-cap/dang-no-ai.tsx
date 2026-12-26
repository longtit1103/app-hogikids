"use client";

/**
 * "Đang nợ ai": mỗi nơi một dòng với đúng MỘT nút "Trả tiền", bấm tên thì xổ nợ theo phiếu + các lần đã trả. Dòng cuối
 * là nợ cũ chưa rõ của ai (cùng số hộp "Nhập nợ cũ" nhận); tiền đã trả mà chưa rõ cho ai nói riêng một dòng chữ. Số theo nơi chỉ CHIA số còn nợ của phiếu (`gomTheoNoi`), không tính lại.
 */
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { formatVnd } from "@/lib/format";
import type { PhieuConNo } from "@/lib/no-phai-tra/phieu-nhap-no-queries";
import { gomTheoNoi, phanAmChuaTen, tongGiaoDuoc } from "@/lib/no-phai-tra/tach-no/chia-no-theo-noi";
import type { LanTraNhaCungCap } from "@/lib/no-phai-tra/tach-no/kieu-nha-cung-cap";
import type { NhaCungCapGon } from "@/lib/no-phai-tra/tach-no/ten-nha-cung-cap";

import { DongNoiNo, HANG_NOI, NUT_DONG, TIEN_NOI } from "./dong-noi-no";
import { KE, NUT_PHU, THE, TIEU_DE_PHU } from "./lop-ncc";

export function DangNoAi({
  phieu,
  noi,
  lanTra,
  onTra,
  onSuaTen,
  onNhapNoCu,
}: {
  phieu: readonly PhieuConNo[];
  noi: readonly NhaCungCapGon[];
  lanTra: readonly LanTraNhaCungCap[];
  /** Ba hàm vắng ⇒ người xem không được ghi. */
  onTra?: (noiId: string) => void;
  onSuaTen?: (noiId: string) => void;
  onNhapNoCu?: () => void;
}) {
  const [dangXem, setDangXem] = useState<string | null>(null);
  const ds = gomTheoNoi(phieu, noi);
  const noCu = tongGiaoDuoc(phieu);
  const traChuaTen = phanAmChuaTen(phieu);

  return (
    <div data-testid="ncc-dang-no">
      <h3 className={`${TIEU_DE_PHU} mb-2`}>Đang nợ ai</h3>
      <div className={THE}>
        {ds.length === 0 && noCu <= 0 && <p className="px-4 py-4 text-[13px] text-tq-chu-phu">Chưa ghi nợ nơi nào.</p>}
        {ds.map((n) => (
          <DongNoiNo
            key={n.id}
            noi={n}
            lanTra={lanTra.filter((t) => t.nhaCungCapId === n.id)}
            mo={dangXem === n.id}
            onMo={() => setDangXem((x) => (x === n.id ? null : n.id))}
            onTra={onTra && (() => onTra(n.id))}
            onSuaTen={onSuaTen && (() => onSuaTen(n.id))}
          />
        ))}
        {noCu > 0 && (
          <div className={`border-b last:border-0 ${KE}`} data-testid="ncc-no-cu">
            <div className={HANG_NOI}>
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <span className="w-2.5 shrink-0" aria-hidden />
                <span className="min-w-0">
                  <b className="block text-[15.5px] font-semibold break-words text-tq-chu-dam">Nợ cũ chưa rõ của ai</b>
                  <span className="block text-[13px] text-tq-chu-phu">Hỏi từng nơi rồi nhập vào</span>
                </span>
              </div>
              <span className={TIEN_NOI}>{formatVnd(noCu)}</span>
              {onNhapNoCu && (
                <Button type="button" variant="outline" className={`${NUT_PHU} ${NUT_DONG}`} onClick={onNhapNoCu}>
                  Nhập số
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
      {traChuaTen > 0 && (
        <p className="mt-2 px-1 text-[13px] text-tq-chu-phu" data-testid="ncc-tra-chua-ten">
          Ngoài ra đã trả {formatVnd(traChuaTen)} chưa rõ cho ai (phiếu huỷ hoặc trả quá tổng phiếu), chưa trừ vào các số trên.
        </p>
      )}
    </div>
  );
}
