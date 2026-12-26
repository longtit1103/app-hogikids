"use client";

import { Input } from "@/components/ui/input";
import { formatVnd } from "@/lib/format";
import { conNoCuaNoi, tongGiaoDuoc } from "@/lib/no-phai-tra/tach-no/chia-no-theo-noi";
import type { DuLieuTraTien } from "@/lib/no-phai-tra/tach-no/kieu-nha-cung-cap";
import { TEN_NOI_TOI_DA } from "@/lib/no-phai-tra/tach-no/ten-nha-cung-cap";

import { NHAN_O, O_CHON_NOI, O_NHAP } from "./lop-ncc";

export const NOI_KHAC = "__noi_khac__";

/**
 * "Trả cho ai": nơi đang được ghi nợ (nợ nhiều trước). Còn nợ cũ chưa rõ của ai ⇒ thêm mọi nơi còn lại và "Nơi khác…",
 * vì người đó có thể chính là chủ khoản nợ cũ.
 */
export function ChonNoiTra({
  du,
  chon,
  onChon,
  tenMoi,
  onTenMoi,
}: {
  du: DuLieuTraTien;
  chon: string;
  onChon: (id: string) => void;
  tenMoi: string;
  onTenMoi: (ten: string) => void;
}) {
  const conNoCu = tongGiaoDuoc(du.phieu) > 0;
  const ds = du.noi
    .map((n) => ({ ...n, no: conNoCuaNoi(du.phieu, n.id) }))
    .filter((n) => n.no > 0 || conNoCu)
    .sort((a, b) => b.no - a.no);

  const oChon = (id: string, ten: string, phu: string) => (
    <label key={id} className={O_CHON_NOI}>
      <input
        type="radio"
        name="tra-ncc-noi"
        className="size-[18px] shrink-0 accent-tq-chu-dam"
        value={id}
        checked={chon === id}
        onChange={() => onChon(id)}
      />
      <b className="min-w-0 flex-1 font-semibold break-words text-tq-chu-dam">{ten}</b>
      <span className="text-[13px] whitespace-nowrap text-tq-chu-phu">{phu}</span>
    </label>
  );

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className={`${NHAN_O} mb-1.5`}>Trả cho ai</legend>
      {ds.map((n) => oChon(n.id, n.ten, n.no > 0 ? `nợ ${formatVnd(n.no)}` : n.no < 0 ? `trả dư ${formatVnd(-n.no)}` : ""))}
      {conNoCu && oChon(NOI_KHAC, "Nơi khác…", "")}
      {chon === NOI_KHAC && (
        <Input
          className={O_NHAP}
          aria-label="Tên nơi nhận tiền"
          placeholder="Tên nơi nhận tiền"
          maxLength={TEN_NOI_TOI_DA}
          autoFocus
          value={tenMoi}
          onChange={(e) => onTenMoi(e.target.value)}
        />
      )}
    </fieldset>
  );
}
