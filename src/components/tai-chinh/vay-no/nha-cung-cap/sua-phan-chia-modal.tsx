"use client";

/**
 * "Sửa phần chia" của một phiếu đã trong sổ nợ. Chia thiếu được phép — phần thiếu nằm lại "chưa rõ của ai"; chia vượt
 * thì khoá. Chỉ đổi nợ ai, không ghi dòng tiền nào.
 */
import { useState } from "react";
import { toast } from "sonner";

import { suaPhanChiaPhieu } from "@/lib/actions/tach-no-nha-cung-cap";
import { formatVnd } from "@/lib/format";
import { MAX_AMOUNT_INPUT } from "@/lib/format-amount-input";
import type { PhieuConNo } from "@/lib/no-phai-tra/phieu-nhap-no-queries";
import { soCanChia } from "@/lib/no-phai-tra/tach-no/chia-no-theo-noi";
import type { NhaCungCapGon } from "@/lib/no-phai-tra/tach-no/ten-nha-cung-cap";

import { dongGui, themDong, thieuTenHoacTien, trungNoi, type DongNhap } from "./dong-chia";
import { useGuiLenMayChu } from "./gui-len-may-chu";
import { HopThoaiNcc } from "./hop-thoai-ncc";
import { KetQuaKiem } from "./ket-qua-kiem";
import { OChiaNoi } from "./o-chia-noi";

function dongBanDau(p: PhieuConNo, coDanhBa: boolean): DongNhap[] {
  if (p.dong.length === 0) return themDong([], coDanhBa, 0);
  return p.dong.map((d, i) => ({
    khoa: i + 1,
    noiId: d.nhaCungCapId,
    tenMoi: null,
    moTa: "",
    soTien: d.soTien,
    daTraRong: d.daTra > 0 || d.daHoan > 0 ? d.daTra - d.daHoan : null,
  }));
}

export function SuaPhanChiaModal({
  open,
  onOpenChange,
  phieu,
  noi,
  vanTay,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  phieu: PhieuConNo;
  noi: readonly NhaCungCapGon[];
  vanTay: string;
}) {
  const [dong, setDong] = useState(() => dongBanDau(phieu, noi.length > 0));
  const { dangGui, gui } = useGuiLenMayChu(() => onOpenChange(false));

  const canChia = soCanChia(phieu);
  // Dòng trống hẳn (chưa chọn nơi, chưa gõ số) không tính — phiếu chưa chia mở ra đã có sẵn một dòng như vậy.
  const coNoiDung = dong.filter((d) => d.soTien > 0 || d.noiId !== "" || (d.tenMoi ?? "") !== "");
  const conLai = canChia - coNoiDung.reduce((s, d) => s + d.soTien, 0);
  const thieu = thieuTenHoacTien(coNoiDung, noi);
  const trung = trungNoi(coNoiDung, noi);
  const vuotTran = coNoiDung.some((d) => d.soTien > MAX_AMOUNT_INPUT);
  const khongCoGiDeLuu = coNoiDung.length === 0 && phieu.dong.length === 0;
  const luuDuoc = conLai >= 0 && !thieu && !trung && !vuotTran && !khongCoGiDeLuu;

  const luu = () =>
    gui(
      () => suaPhanChiaPhieu({ phieuNhapId: phieu.id, vanTay, dong: dongGui(coNoiDung, noi) }),
      () => toast.success(`Đã sửa phần chia phiếu ${phieu.maPhieu}. Quỹ không đổi.`),
    );

  return (
    <HopThoaiNcc
      open={open}
      onOpenChange={onOpenChange}
      tieuDe={`Sửa phần chia phiếu ${phieu.maPhieu}`}
      nhanNut="Lưu phần chia"
      khoaNut={!luuDuoc}
      dangGui={dangGui}
      onGui={luu}
    >
      <div>
        <p className="text-[13px] text-tq-chu-phu">Phải chia</p>
        <b className="text-[22px] font-semibold text-tq-chu-dam tabular-nums">{formatVnd(canChia)}</b>
      </div>
      <OChiaNoi dong={dong} onDoi={setDong} noi={noi} conThieu={conLai} />
      {conLai < 0 ? (
        <KetQuaKiem loai="xau">
          <span>
            Đang thừa <b>{formatVnd(-conLai)}</b> so với phiếu.
          </span>
        </KetQuaKiem>
      ) : thieu ? (
        <KetQuaKiem loai="vang">Còn dòng chưa điền đủ.</KetQuaKiem>
      ) : trung ? (
        <KetQuaKiem loai="xau">Một nơi đang có hai dòng, gộp lại thành một.</KetQuaKiem>
      ) : conLai > 0 ? (
        <KetQuaKiem loai="vang">
          <span>
            Còn <b>{formatVnd(conLai)}</b> sẽ nằm lại &quot;chưa rõ của ai&quot;.
          </span>
        </KetQuaKiem>
      ) : (
        <KetQuaKiem loai="tot">
          <b>Khớp với phiếu</b>
          <b className="tabular-nums">{formatVnd(canChia)}</b>
        </KetQuaKiem>
      )}
    </HopThoaiNcc>
  );
}
