"use client";

/**
 * "Nhập nợ cũ": mỗi nơi nói mình còn nợ họ TỔNG bao nhiêu; app lấy số đó trừ phần đang ghi rồi rải phần chênh vào nợ
 * chưa rõ của ai (`raiNoCu`). Nơi chưa hỏi để trống. Không sửa dòng tiền cũ, quỹ không đổi.
 */
import { useRef, useState } from "react";
import { toast } from "sonner";

import { nhapNoCu } from "@/lib/actions/tach-no-nha-cung-cap";
import { formatVnd } from "@/lib/format";
import { MAX_AMOUNT_INPUT } from "@/lib/format-amount-input";
import { conNoCuaNoi, raiNoCu, tongGiaoDuoc } from "@/lib/no-phai-tra/tach-no/chia-no-theo-noi";
import type { PhieuConNo } from "@/lib/no-phai-tra/phieu-nhap-no-queries";
import type { NhapNoCuInput } from "@/lib/no-phai-tra/tach-no/kieu-nha-cung-cap";
import { chuanHoaTen, type NhaCungCapGon } from "@/lib/no-phai-tra/tach-no/ten-nha-cung-cap";

import { useGuiLenMayChu } from "./gui-len-may-chu";
import { HopThoaiNcc } from "./hop-thoai-ncc";
import { NUT_CHU, O_CHU_XAM } from "./lop-ncc";
import { KetQuaKiem } from "./ket-qua-kiem";
import { ONoNoiDaCo, ONoNoiMoi, type DongNoMoi } from "./o-no-tung-noi";

export function NhapNoCuModal({
  open,
  onOpenChange,
  phieu,
  noi,
  vanTay,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  phieu: readonly PhieuConNo[];
  noi: readonly NhaCungCapGon[];
  vanTay: string;
}) {
  // null = chưa hỏi; 0 là một câu trả lời thật ("không nợ gì").
  const [so, setSo] = useState<Record<string, number | null>>({});
  const [moi, setMoi] = useState<DongNoMoi[]>(() => (noi.length === 0 ? [{ khoa: 1, ten: "", conNo: null }] : []));
  const oDau = useRef<HTMLInputElement>(null);
  const { dangGui, gui } = useGuiLenMayChu(() => onOpenChange(false));

  const noCu = tongGiaoDuoc(phieu);
  const daGo = moi.filter((m) => m.ten.trim() !== "" || m.conNo !== null);
  const thieuTen = daGo.some((m) => m.ten.trim() === "");
  const tatCaTen = [...noi.map((n) => n.ten), ...daGo.map((m) => m.ten)].map(chuanHoaTen).filter((t) => t !== "");
  const trungTen = new Set(tatCaTen).size < tatCaTen.length;

  const muc: NhapNoCuInput["muc"] = [
    ...noi.flatMap((n) => (so[n.id] == null ? [] : [{ nhaCungCapId: n.id, conNo: so[n.id] as number }])),
    ...daGo.flatMap((m) => (m.ten.trim() === "" || !m.conNo ? [] : [{ tenMoi: m.ten.trim(), conNo: m.conNo }])),
  ];
  // Xem trước: nơi mới chưa có id — mượn tên làm khoá (chưa có phần nào trong phiếu nên số đang ghi là 0).
  const kq = raiNoCu(
    phieu,
    muc.map((m) => ({ nhaCungCapId: "nhaCungCapId" in m ? m.nhaCungCapId : `moi:${m.tenMoi}`, conNo: m.conNo })),
  );
  const themTong = kq.ok ? noCu - kq.conLai : 0;
  const vuotTran = muc.some((m) => m.conNo > MAX_AMOUNT_INPUT);
  const luuDuoc = kq.ok && themTong > 0 && !thieuTen && !trungTen && !vuotTran;

  const luu = () =>
    gui(
      () => nhapNoCu({ vanTay, muc }),
      () => toast.success("Đã lưu nợ cũ. Quỹ không đổi."),
    );

  return (
    <HopThoaiNcc
      open={open}
      onOpenChange={onOpenChange}
      tieuDe="Nhập nợ cũ"
      nhanNut="Lưu"
      khoaNut={!luuDuoc}
      dangGui={dangGui}
      onGui={luu}
      tieuDiemDau={oDau}
    >
      <p>Hỏi từng nơi: hôm nay mình còn nợ tổng cộng bao nhiêu? Nơi nào chưa hỏi thì để trống.</p>
      <div>
        {noi.map((n, i) => (
          <ONoNoiDaCo
            key={n.id}
            ref={i === 0 ? oDau : undefined}
            ten={n.ten}
            dangGhi={conNoCuaNoi(phieu, n.id)}
            giaTri={so[n.id] ?? null}
            onDoi={(v) => setSo((s) => ({ ...s, [n.id]: v }))}
          />
        ))}
        {moi.map((m, i) => (
          <ONoNoiMoi
            key={m.khoa}
            ref={noi.length === 0 && i === 0 ? oDau : undefined}
            thuTu={i + 1}
            dong={m}
            tuNhanConTro={i > 0 || noi.length > 0}
            onDoi={(p) => setMoi((ds) => ds.map((x) => (x.khoa === m.khoa ? { ...x, ...p } : x)))}
            onBo={() => setMoi((ds) => ds.filter((x) => x.khoa !== m.khoa))}
          />
        ))}
        <button
          type="button"
          className={NUT_CHU}
          onClick={() =>
            setMoi((ds) => [...ds, { khoa: ds.reduce((a, x) => Math.max(a, x.khoa), 0) + 1, ten: "", conNo: null }])
          }
        >
          + Thêm nơi
        </button>
      </div>
      {thieuTen ? (
        <KetQuaKiem loai="vang">Còn dòng chưa có tên nơi.</KetQuaKiem>
      ) : trungTen ? (
        <KetQuaKiem loai="xau">Tên nơi mới trùng nơi đã có trong danh sách.</KetQuaKiem>
      ) : muc.length === 0 ? (
        <p className={O_CHU_XAM}>
          Nợ cũ chưa rõ của ai: <b>{formatVnd(noCu)}</b>
        </p>
      ) : !kq.ok && kq.loai === "THAP_HON" ? (
        <KetQuaKiem loai="xau">
          {noi.find((n) => n.id === kq.nhaCungCapId)?.ten}: thấp hơn số app đang ghi. Hỏi lại nơi đó.
        </KetQuaKiem>
      ) : !kq.ok && kq.loai === "VUOT" ? (
        <KetQuaKiem loai="xau">
          <span>
            Nhiều hơn app <b>{formatVnd(kq.vuot)}</b>. Có thể app đang thiếu phiếu, cần kiểm lại.
          </span>
        </KetQuaKiem>
      ) : kq.ok && kq.conLai === 0 ? (
        <KetQuaKiem loai="tot">
          <b>Khớp hết nợ cũ</b>
        </KetQuaKiem>
      ) : kq.ok ? (
        <KetQuaKiem loai="vang">
          <span>
            Còn <b>{formatVnd(kq.conLai)}</b> chưa rõ của ai. Cứ lưu, nhập tiếp sau.
          </span>
        </KetQuaKiem>
      ) : null}
    </HopThoaiNcc>
  );
}
