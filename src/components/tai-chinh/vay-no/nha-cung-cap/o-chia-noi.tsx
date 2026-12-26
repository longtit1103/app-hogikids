"use client";

import { XIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LoiVuotTranTien, thuocTinhLoiVuotTran } from "@/components/ui/loi-vuot-tran-tien";
import { formatVnd } from "@/lib/format";
import { formatAmountInput, parseAmountInput } from "@/lib/format-amount-input";
import { TEN_NOI_TOI_DA, type NhaCungCapGon } from "@/lib/no-phai-tra/tach-no/ten-nha-cung-cap";

import { themDong, type DongNhap } from "./dong-chia";
import { HUY_HIEU, MAU_VANG, NHAN_O, NUT_BO, NUT_CHU, O_NHAP, O_TIEN } from "./lop-ncc";

const NOI_MOI = "+";

/** Danh sách ô "nợ ai, bao nhiêu": chọn nơi đã có hoặc gõ tên nơi mới, số tiền, bỏ dòng, thêm nơi. */
export function OChiaNoi({
  dong,
  onDoi,
  noi,
  conThieu,
}: {
  dong: DongNhap[];
  onDoi: (d: DongNhap[]) => void;
  noi: readonly NhaCungCapGon[];
  /** Phần chưa chia — điền sẵn cho dòng thêm. */
  conThieu: number;
}) {
  // Chỉ dòng VỪA thêm / vừa chuyển sang gõ tên mới được nhận con trỏ — không giật con trỏ lúc hộp thoại mở.
  const [nhanConTro, setNhanConTro] = useState<number | null>(null);
  const sua = (khoa: number, p: Partial<DongNhap>) => onDoi(dong.map((d) => (d.khoa === khoa ? { ...d, ...p } : d)));

  return (
    <fieldset className="flex flex-col gap-2.5">
      <legend className={`${NHAN_O} mb-1.5`}>Nợ ai, bao nhiêu</legend>
      {dong.map((d, i) => (
        <div key={d.khoa} className="grid grid-cols-[minmax(0,1fr)_8rem_2.75rem] items-center gap-x-2 gap-y-1">
          {d.tenMoi !== null ? (
            <span className="relative block">
              <Input
                className={`${O_NHAP} pr-[4.5rem]`}
                aria-label={`Tên nơi mới ${i + 1}`}
                placeholder="Tên nơi mới"
                maxLength={TEN_NOI_TOI_DA}
                autoFocus={nhanConTro === d.khoa}
                value={d.tenMoi}
                onChange={(e) => sua(d.khoa, { tenMoi: e.target.value })}
              />
              <span className={`${HUY_HIEU} ${MAU_VANG} pointer-events-none absolute top-1/2 right-2 -translate-y-1/2`}>
                nơi mới
              </span>
            </span>
          ) : (
            <select
              className={O_NHAP}
              aria-label={`Nơi nợ ${i + 1}`}
              autoFocus={nhanConTro === d.khoa}
              disabled={d.daTraRong !== null}
              value={d.noiId}
              onChange={(e) => {
                if (e.target.value !== NOI_MOI) return sua(d.khoa, { noiId: e.target.value });
                setNhanConTro(d.khoa);
                sua(d.khoa, { noiId: "", tenMoi: "" });
              }}
            >
              <option value="">Chọn nơi…</option>
              {noi.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.ten}
                </option>
              ))}
              <option value={NOI_MOI}>+ Nơi mới…</option>
            </select>
          )}
          <Input
            className={O_TIEN}
            inputMode="numeric"
            placeholder="0"
            aria-label={`Số tiền ${i + 1}`}
            {...thuocTinhLoiVuotTran(d.soTien, `chia-${d.khoa}-loi`)}
            value={d.daTraRong !== null && d.soTien === 0 ? "0" : formatAmountInput(d.soTien)}
            onChange={(e) => sua(d.khoa, { soTien: parseAmountInput(e.target.value) })}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={NUT_BO}
            aria-label={`Bỏ dòng ${i + 1}`}
            disabled={d.daTraRong !== null}
            onClick={() => onDoi(dong.filter((x) => x.khoa !== d.khoa))}
          >
            <XIcon aria-hidden />
          </Button>
          {d.daTraRong !== null && (
            <p className="col-span-3 text-xs text-tq-chu-phu">
              {d.daTraRong === 0 ? "Nơi này đã trả rồi hoàn đủ" : `Đã trả ${formatVnd(d.daTraRong)} cho nơi này`} trong phiếu — không
              đổi nơi, không bỏ dòng. Không còn nợ phần này thì gõ 0.
            </p>
          )}
          <div className="col-span-3 empty:hidden">
            <LoiVuotTranTien value={d.soTien} id={`chia-${d.khoa}-loi`} />
          </div>
        </div>
      ))}
      <button
        type="button"
        className={NUT_CHU}
        onClick={() => {
          const moi = themDong(dong, noi.length > 0, Math.max(0, conThieu));
          setNhanConTro(moi[moi.length - 1].khoa);
          onDoi(moi);
        }}
      >
        + Thêm nơi
      </button>
    </fieldset>
  );
}
