"use client";

/**
 * "Ghi nợ phiếu": một phiếu nhập Pancake → nợ ai, bao nhiêu. Ghi chú phiếu chỉ ĐIỀN SẴN, người dùng xem rồi mới bấm.
 * Đóng hộp thoại là chưa ghi gì. Phiếu đã trả hết theo Sổ chi phí ⇒ không còn gì để chia, ghi với phần chia rỗng. Lệch trong ngưỡng làm tròn ⇒ nói rõ, server tự dồn vào phần lớn nhất.
 */
import { useState } from "react";
import { toast } from "sonner";

import { ghiNoPhieu } from "@/lib/actions/tach-no-nha-cung-cap";
import { formatVnd } from "@/lib/format";
import { MAX_AMOUNT_INPUT } from "@/lib/format-amount-input";
import { kiemChiaPhieu, viTriLonNhat } from "@/lib/no-phai-tra/tach-no/chia-no-theo-noi";
import { docGhiChuTachNo } from "@/lib/no-phai-tra/tach-no/doc-ghi-chu-tach-no";
import type { PhieuMoiChoGhiNo } from "@/lib/no-phai-tra/tach-no/kieu-nha-cung-cap";
import type { NhaCungCapGon } from "@/lib/no-phai-tra/tach-no/ten-nha-cung-cap";

import { dongGui, dongTuGoiY, tenDong, thieuTenHoacTien, trungNoi } from "./dong-chia";
import { useGuiLenMayChu } from "./gui-len-may-chu";
import { HopThoaiNcc } from "./hop-thoai-ncc";
import { KetQuaKiem } from "./ket-qua-kiem";
import { O_CHU_XAM } from "./lop-ncc";
import { OChiaNoi } from "./o-chia-noi";

/** "200 chiếc × 140.000 ₫"; vắng số lượng (không được xem giá vốn) ⇒ không suy đơn giá. */
function dongDonGia(p: PhieuMoiChoGhiNo): string | null {
  if (p.soLuong === null || p.soLuong <= 0) return null;
  const gia = p.tongTien / p.soLuong;
  const dau = Number.isInteger(gia) ? "" : "≈ ";
  return `${p.soLuong.toLocaleString("vi-VN")} chiếc × ${dau}${formatVnd(Math.round(gia))}`;
}

export function GhiNoPhieuModal({
  open,
  onOpenChange,
  phieu,
  noi,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  phieu: PhieuMoiChoGhiNo;
  noi: readonly NhaCungCapGon[];
}) {
  const [dong, setDong] = useState(() => dongTuGoiY(docGhiChuTachNo(phieu.ghiChu, noi), noi.length > 0));
  const { dangGui, gui } = useGuiLenMayChu(() => onOpenChange(false));

  const soTien = dong.map((d) => d.soTien);
  const kiem = kiemChiaPhieu(phieu.canChia, soTien);
  const thieu = dong.length === 0 || thieuTenHoacTien(dong, noi);
  const trung = trungNoi(dong, noi);
  const vuotTran = soTien.some((v) => v > MAX_AMOUNT_INPUT);
  const daTraHet = phieu.canChia === 0;
  const khop = daTraHet || (kiem.kieu !== "LECH" && !thieu && !trung && !vuotTran);
  const donGia = dongDonGia(phieu);

  const ghi = () =>
    gui(
      () => ghiNoPhieu({ uuid: phieu.uuid, canChia: phieu.canChia, dong: daTraHet ? [] : dongGui(dong, noi) }),
      (d) => toast.success(`Đã ghi nợ phiếu ${d.maPhieu}. Chưa trả tiền nên quỹ không đổi.`),
    );

  return (
    <HopThoaiNcc
      open={open}
      onOpenChange={onOpenChange}
      tieuDe={`Ghi nợ phiếu ${phieu.maPhieu}`}
      nhanNut="Ghi nợ"
      khoaNut={!khop}
      dangGui={dangGui}
      onGui={ghi}
    >
      <div>
        <b className="text-[22px] font-semibold text-tq-chu-dam tabular-nums">{formatVnd(phieu.tongTien)}</b>
        {donGia && <p className="text-[13px] text-tq-chu-phu">{donGia}</p>}
        {phieu.canChia < phieu.tongTien && (
          <p className="text-[13px] text-tq-chu" data-testid="ghi-no-da-tra-truoc">
            Đã trả {formatVnd(phieu.tongTien - phieu.canChia)} theo Sổ chi phí, còn phải chia {formatVnd(phieu.canChia)}.
          </p>
        )}
      </div>
      {phieu.ghiChu !== null && (
        <div className={`${O_CHU_XAM} break-words`}>
          <span className="block text-xs text-tq-chu-phu">Ghi chú trên Pancake</span>
          {phieu.ghiChu}
        </div>
      )}
      {!daTraHet && <OChiaNoi dong={dong} onDoi={setDong} noi={noi} conThieu={kiem.lech} />}
      {daTraHet ? (
        <KetQuaKiem loai="tot">Đã trả hết, không còn phần nào để chia.</KetQuaKiem>
      ) : kiem.kieu === "LECH" ? (
        <KetQuaKiem loai="xau">
          <span>
            {kiem.lech > 0 ? "Còn thiếu" : "Đang thừa"} <b>{formatVnd(Math.abs(kiem.lech))}</b> so với phiếu.
          </span>
        </KetQuaKiem>
      ) : thieu ? (
        <KetQuaKiem loai="vang">Còn dòng chưa điền đủ.</KetQuaKiem>
      ) : trung ? (
        <KetQuaKiem loai="xau">Một nơi đang có hai dòng, gộp lại thành một.</KetQuaKiem>
      ) : (
        <KetQuaKiem loai="tot">
          <b>Khớp với phiếu</b>
          <b className="tabular-nums">{formatVnd(phieu.canChia)}</b>
          {kiem.kieu === "LAM_TRON" && (
            <span className="basis-full">
              Lệch {formatVnd(Math.abs(kiem.lech))} do làm tròn, app tự {kiem.lech > 0 ? "cộng" : "trừ"} vào{" "}
              {tenDong(dong[viTriLonNhat(soTien)], noi)}.
            </span>
          )}
        </KetQuaKiem>
      )}
    </HopThoaiNcc>
  );
}
