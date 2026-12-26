"use client";

import { useState } from "react";
import { toast } from "sonner";

import { Input } from "@/components/ui/input";
import { suaNhaCungCap } from "@/lib/actions/tach-no-nha-cung-cap";
import { chuanHoaTen, TEN_NOI_TOI_DA, type NhaCungCapGon } from "@/lib/no-phai-tra/tach-no/ten-nha-cung-cap";

import { useGuiLenMayChu } from "./gui-len-may-chu";
import { HopThoaiNcc } from "./hop-thoai-ncc";
import { NHAN_O, O_NHAP } from "./lop-ncc";

/** Sửa tên + loại hàng của một nơi nợ (gõ sai lúc ghi nợ phiếu đầu tiên là chuyện thường). */
export function SuaNhaCungCapModal({
  open,
  onOpenChange,
  noi,
  tatCa,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  noi: NhaCungCapGon;
  tatCa: readonly NhaCungCapGon[];
}) {
  const [ten, setTen] = useState(noi.ten);
  const [moTa, setMoTa] = useState(noi.moTa);
  const { dangGui, gui } = useGuiLenMayChu(() => onOpenChange(false));

  const trung = tatCa.some((n) => n.id !== noi.id && chuanHoaTen(n.ten) === chuanHoaTen(ten));

  return (
    <HopThoaiNcc
      open={open}
      onOpenChange={onOpenChange}
      tieuDe={`Sửa tên ${noi.ten}`}
      nhanNut="Lưu"
      khoaNut={ten.trim() === "" || trung}
      dangGui={dangGui}
      onGui={() =>
        gui(
          () => suaNhaCungCap({ id: noi.id, ten: ten.trim(), moTa: moTa.trim() }),
          () => toast.success("Đã sửa tên nhà cung cấp"),
        )
      }
    >
      <label className="flex flex-col gap-1.5">
        <span className={NHAN_O}>Tên</span>
        <Input className={O_NHAP} maxLength={TEN_NOI_TOI_DA} value={ten} onChange={(e) => setTen(e.target.value)} />
      </label>
      {trung && <p className="text-sm text-tq-xau-chu">Đã có nơi khác mang tên này.</p>}
      <label className="flex flex-col gap-1.5">
        <span className={NHAN_O}>Loại hàng (không bắt buộc)</span>
        <Input className={O_NHAP} maxLength={TEN_NOI_TOI_DA} value={moTa} onChange={(e) => setMoTa(e.target.value)} />
      </label>
    </HopThoaiNcc>
  );
}
