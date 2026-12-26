"use client";

import { XIcon } from "lucide-react";
import { useId } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LoiVuotTranTien, thuocTinhLoiVuotTran } from "@/components/ui/loi-vuot-tran-tien";
import { formatVnd } from "@/lib/format";
import { formatAmountInput, parseAmountInput } from "@/lib/format-amount-input";
import { TEN_NOI_TOI_DA } from "@/lib/no-phai-tra/tach-no/ten-nha-cung-cap";

import { KE, NUT_BO, O_NHAP, O_TIEN } from "./lop-ncc";

export type DongNoMoi = { khoa: number; ten: string; conNo: number | null };

/** Ô số "nơi đó nói mình còn nợ": trống = chưa hỏi (null), "0" = không nợ. */
function OSoNo({
  ref,
  nhan,
  giaTri,
  onDoi,
}: {
  ref?: React.Ref<HTMLInputElement>;
  nhan: string;
  giaTri: number | null;
  onDoi: (v: number | null) => void;
}) {
  const id = useId();
  return (
    <div>
      <Input
        ref={ref}
        className={O_TIEN}
        inputMode="numeric"
        placeholder="Chưa hỏi"
        aria-label={nhan}
        {...thuocTinhLoiVuotTran(giaTri, id)}
        value={giaTri === 0 ? "0" : formatAmountInput(giaTri ?? 0)}
        onChange={(e) => onDoi(/\d/.test(e.target.value) ? parseAmountInput(e.target.value) : null)}
      />
      <LoiVuotTranTien value={giaTri} id={id} />
    </div>
  );
}

export function ONoNoiDaCo({
  ref,
  ten,
  dangGhi,
  giaTri,
  onDoi,
}: {
  ref?: React.Ref<HTMLInputElement>;
  ten: string;
  dangGhi: number;
  giaTri: number | null;
  onDoi: (v: number | null) => void;
}) {
  return (
    <div className={`grid grid-cols-[minmax(0,1fr)_9.5rem] items-center gap-x-2.5 border-b py-2 ${KE}`}>
      <div className="min-w-0">
        <b className="block font-semibold break-words text-tq-chu-dam">{ten}</b>
        <span className="text-[13px] text-tq-chu-phu">
          App đang ghi {dangGhi < 0 ? "trả dư " : ""}
          {formatVnd(Math.abs(dangGhi))}
        </span>
      </div>
      <OSoNo ref={ref} nhan={`Số nợ ${ten} nói`} giaTri={giaTri} onDoi={onDoi} />
    </div>
  );
}

export function ONoNoiMoi({
  ref,
  thuTu,
  dong,
  tuNhanConTro,
  onDoi,
  onBo,
}: {
  ref?: React.Ref<HTMLInputElement>;
  thuTu: number;
  dong: DongNoMoi;
  tuNhanConTro: boolean;
  onDoi: (p: Partial<DongNoMoi>) => void;
  onBo: () => void;
}) {
  return (
    <div className={`grid grid-cols-[minmax(0,1fr)_8rem_2.75rem] items-center gap-x-2 border-b py-2 ${KE}`}>
      <Input
        ref={ref}
        className={O_NHAP}
        aria-label={`Tên nơi mới ${thuTu}`}
        placeholder="Tên nơi mới"
        maxLength={TEN_NOI_TOI_DA}
        autoFocus={tuNhanConTro}
        value={dong.ten}
        onChange={(e) => onDoi({ ten: e.target.value })}
      />
      <OSoNo nhan={`Số nợ nơi mới ${thuTu} nói`} giaTri={dong.conNo} onDoi={(conNo) => onDoi({ conNo })} />
      <Button type="button" variant="ghost" size="icon" className={NUT_BO} aria-label={`Bỏ nơi mới ${thuTu}`} onClick={onBo}>
        <XIcon aria-hidden />
      </Button>
    </div>
  );
}
