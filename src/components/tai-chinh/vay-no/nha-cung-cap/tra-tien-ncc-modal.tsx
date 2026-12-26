"use client";

/**
 * "Trả tiền" nhà cung cấp — MỘT hộp thoại, hai lối vào: nút tổng (chọn trả cho ai trước) và nút ở dòng của một nơi
 * (đã chọn sẵn). Mỗi lượt trả cho ĐÚNG MỘT nơi, app tự trừ phiếu cũ trước (`phanBoTraTien`, cùng hàm server dùng).
 *
 * - `yeuCauId` sinh mỗi lần mở: bấm lại sau khi mất phản hồi ⇒ `DA_GHI_ROI`, không ghi trùng.
 * - `vanTay` + danh sách phiếu chụp CÙNG LÚC mở hộp: có ai ghi/trả trong lúc đang mở ⇒ server từ chối, chưa ghi gì.
 */
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Input } from "@/components/ui/input";
import { LoiVuotTranTien, thuocTinhLoiVuotTran } from "@/components/ui/loi-vuot-tran-tien";
import { traTienNhaCungCap } from "@/lib/actions/tach-no-nha-cung-cap";
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import { formatVnd } from "@/lib/format";
import { formatAmountInput, MAX_AMOUNT_INPUT, parseAmountInput } from "@/lib/format-amount-input";
import { cauChiaThua, conNoCuaNoi, phanBoTraTien, phieuChiaThua } from "@/lib/no-phai-tra/tach-no/chia-no-theo-noi";
import type { DuLieuTraTien } from "@/lib/no-phai-tra/tach-no/kieu-nha-cung-cap";
import { chuanHoaTen } from "@/lib/no-phai-tra/tach-no/ten-nha-cung-cap";

import { ChonNoiTra, NOI_KHAC } from "./chon-noi-tra";
import { useGuiLenMayChu } from "./gui-len-may-chu";
import { HopThoaiNcc } from "./hop-thoai-ncc";
import { NHAN_O, NUT_CHU, O_NHAP, O_TIEN, SO_LON } from "./lop-ncc";
import { XemTruocTraTien } from "./xem-truoc-tra-tien";

export function TraTienNccModal({
  open,
  onOpenChange,
  du: duMoi,
  noiSan,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  du: DuLieuTraTien;
  /** Mở từ dòng của một nơi; vắng ⇒ người dùng chọn. */
  noiSan?: string;
}) {
  const [du, setDu] = useState(duMoi);
  const [yeuCauId, setYeuCauId] = useState("");
  const [noiChon, setNoiChon] = useState(noiSan ?? "");
  const [tenMoi, setTenMoi] = useState("");
  const [tong, setTong] = useState(0);
  const [ngay, setNgay] = useState("");
  const [loi, setLoi] = useState<{ tong?: string; ngay?: string }>({});
  const oTien = useRef<HTMLInputElement>(null);
  const { dangGui, gui } = useGuiLenMayChu(() => onOpenChange(false));

  useEffect(() => {
    if (!open) return;
    setDu(duMoi);
    setYeuCauId(crypto.randomUUID());
    setNoiChon(noiSan ?? "");
    setTenMoi("");
    setTong(0);
    setNgay(formatNgayVn(new Date(), "yyyy-MM-dd"));
    setLoi({});
    // Chủ ý không theo `duMoi`: trang tải lại lúc hộp đang mở thì giữ nguyên bộ số người dùng đang nhìn.
  }, [open, noiSan]);

  const homNay = formatNgayVn(new Date(), "yyyy-MM-dd");
  const khac = noiChon === NOI_KHAC;
  // Tên gõ trùng nơi đã có (bỏ dấu) ⇒ chính là nơi đó: xem trước phải trừ đúng nợ của họ.
  const trung = khac ? du.noi.find((n) => chuanHoaTen(n.ten) === chuanHoaTen(tenMoi)) : undefined;
  const noiId = khac ? (trung?.id ?? (tenMoi.trim() === "" ? "" : NOI_KHAC)) : noiChon;
  const ten = du.noi.find((n) => n.id === noiId)?.ten ?? tenMoi.trim();
  const dangNo = noiId === "" ? 0 : conNoCuaNoi(du.phieu, noiId);
  const coPhieu = noiId === "" || phanBoTraTien(du.phieu, noiId, 1) !== null;
  const [thua] = noiId === "" ? [] : phieuChiaThua(du.phieu, noiId);
  const phanBo = noiId === "" ? null : phanBoTraTien(du.phieu, noiId, tong);
  const ngayHopLe = ngay !== "" && ngay >= du.mocM && ngay <= homNay;
  const duDieuKien =
    yeuCauId !== "" && noiId !== "" && coPhieu && thua === undefined && tong > 0 && tong <= MAX_AMOUNT_INPUT && ngayHopLe;

  const ghi = () =>
    gui(
      () =>
        traTienNhaCungCap({
          yeuCauId,
          vanTay: du.vanTay,
          noi: noiId === NOI_KHAC ? { tenMoi: tenMoi.trim() } : { nhaCungCapId: noiId },
          tong,
          ngay: new Date(`${ngay}T00:00:00+07:00`),
        }),
      (d, code) => {
        if (code === "DA_GHI_ROI") toast.info("Đợt trả này đã được ghi rồi — không ghi thêm.");
        else toast.success(`Đã trả ${d.ten} ${formatVnd(d.tong)}`);
      },
      (truong, cau) => {
        if (truong !== "tong" && truong !== "ngay") return false;
        setLoi({ [truong]: cau });
        return true;
      },
    );

  return (
    <HopThoaiNcc
      open={open}
      onOpenChange={onOpenChange}
      tieuDe={noiSan ? `Trả tiền cho ${ten}` : "Trả tiền"}
      nhanNut="Ghi đã trả"
      khoaNut={!duDieuKien}
      dangGui={dangGui}
      onGui={ghi}
      tieuDiemDau={noiSan ? oTien : undefined}
    >
      {!noiSan && (
        <ChonNoiTra
          du={du}
          chon={noiChon}
          onChon={(id) => {
            setNoiChon(id);
            setTong(0);
            setLoi({});
          }}
          tenMoi={tenMoi}
          onTenMoi={setTenMoi}
        />
      )}
      {noiId !== "" && (
        <>
          {noiSan && (
            <div>
              <span className="text-[13px] text-tq-chu-phu">{dangNo < 0 ? "Đã trả dư" : "Còn nợ"}</span>
              <b className={`${SO_LON} text-[26px]`}>{formatVnd(Math.abs(dangNo))}</b>
            </div>
          )}
          {!coPhieu && <p className="text-sm text-tq-xau-chu">Nơi này chưa có phiếu nào</p>}
          {thua && <p className="text-sm text-tq-xau-chu">{cauChiaThua(thua)}</p>}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="tra-ncc-tong" className={NHAN_O}>
              Trả bao nhiêu
            </label>
            <Input
              ref={oTien}
              id="tra-ncc-tong"
              inputMode="numeric"
              placeholder="0"
              className={`${O_TIEN} h-[52px] text-[22px] md:text-[22px]`}
              {...thuocTinhLoiVuotTran(tong, "tra-ncc-tong-loi")}
              value={formatAmountInput(tong)}
              onChange={(e) => {
                setTong(parseAmountInput(e.target.value));
                setLoi({});
              }}
            />
            <LoiVuotTranTien value={tong} id="tra-ncc-tong-loi" />
            {loi.tong && <p className="text-xs text-tq-xau-chu">{loi.tong}</p>}
            {dangNo > 0 && (
              <button type="button" className={NUT_CHU} onClick={() => setTong(dangNo)}>
                Trả hết {formatVnd(dangNo)}
              </button>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="tra-ncc-ngay" className={NHAN_O}>
              Ngày trả
            </label>
            <Input
              id="tra-ncc-ngay"
              type="date"
              className={O_NHAP}
              value={ngay}
              min={du.mocM}
              max={homNay}
              onChange={(e) => {
                setNgay(e.target.value);
                setLoi({});
              }}
            />
            {loi.ngay && <p className="text-xs text-tq-xau-chu">{loi.ngay}</p>}
          </div>
          {tong > 0 && phanBo !== null && thua === undefined && <XemTruocTraTien tong={tong} dangNo={dangNo} phanBo={phanBo} />}
        </>
      )}
    </HopThoaiNcc>
  );
}
