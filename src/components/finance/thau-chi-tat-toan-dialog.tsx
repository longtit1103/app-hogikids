"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { LoiVuotTranTien, thuocTinhLoiVuotTran } from "@/components/ui/loi-vuot-tran-tien";
import { tatToanThauChi } from "@/lib/actions/tat-toan-thau-chi";
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import { formatVnd } from "@/lib/format";
import { formatAmountInput, MAX_AMOUNT_INPUT, parseAmountInput } from "@/lib/format-amount-input";
import { deXuatTatToan } from "@/lib/so-quy/lai-thau-chi";
import type { KhoanVayRow } from "@/lib/so-quy/khoan-vay-queries";
import type { KhoanVayLich } from "@/lib/so-quy/lich-tra-no";

import { ngayVn } from "./khoan-vay-form-fields";

/**
 * Hộp "Tất toán" DÀNH RIÊNG cho thấu chi (`kind = OVERDRAFT`, spec thấu chi §5–§6) — khác nút Tất
 * toán của vay kỳ hạn (`khoan-vay-row-actions.tsx`, đòi dư nợ đã về 0 và không ghi đồng nào): ở đây
 * tất toán LÀ một lượt ghi tiền — lãi chưa thu + TOÀN BỘ gốc còn lại, trong một transaction
 * (`tatToanThauChi`).
 *
 * Gốc KHÔNG sửa được: server luôn lấy trọn dư nợ còn lại tại `ngayTatToan`, client chỉ dựng lại
 * `KhoanVayLich` THUẦN từ `KhoanVayRow` để hiện trước số đó (không gọi server). Lãi vẫn sửa được —
 * ngân hàng có thể tính khác vài trăm đồng đề xuất (bất biến §9 spec thấu chi).
 */
function lichCuaRow(loan: KhoanVayRow): KhoanVayLich {
  return {
    kind: loan.kind,
    startDate: loan.startDate,
    firstDueDate: loan.firstDueDate,
    termMonths: loan.termMonths,
    annualRateBp: loan.annualRateBp,
    duNoMoSo: loan.duNoMoSo,
    giaiNgan: loan.giaiNgan,
    giaiNganNgay: loan.giaiNganNgay,
    // Thấu chi (kind = OVERDRAFT) không dùng hai field này (`deXuatKy` chỉ đọc `laiCoDinhMoiKy` ở
    // nhánh BULLET, `tienGuiBatBuocMoiKy` không ảnh hưởng `deXuatTatToan`) — pass-through cho đủ kiểu.
    laiCoDinhMoiKy: loan.laiCoDinhMoiKy,
    tienGuiBatBuocMoiKy: loan.tienGuiBatBuocMoiKy,
    // Lãi nhập gốc: dư nợ tất toán đã gồm mọi kỳ lãi ngân hàng cộng vào; lãi đoạn cuối tính trên dư nợ đó.
    laiNhapGoc: loan.laiNhapGoc,
    nhapGoc: loan.nhapGoc,
  };
}

export function ThauChiTatToanDialog({
  loan,
  open,
  onOpenChange,
}: {
  loan: KhoanVayRow;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const router = useRouter();
  const idLoiLai = `${useId()}-lai`;
  const homNay = formatNgayVn(new Date(), "yyyy-MM-dd");
  const [ngay, setNgay] = useState(homNay);
  const [goc, setGoc] = useState(0);
  const [lai, setLai] = useState(0);
  const [de, setDe] = useState<{ tuNgay: Date; soNgay: number } | null>(null);
  /**
   * Con dấu `lastDueHandled` của CHÍNH lượt tính `lai` đang hiện — gửi lên server đúng giá trị này, KHÔNG
   * đọc lại `loan.lastDueHandled` lúc bấm. Prop có thể đổi khi hộp đang mở (trang tự làm mới sau lượt duyệt
   * kỳ về muộn): gửi lãi tính từ ảnh cũ kèm con dấu ảnh mới thì cổng "ảnh chụp còn tươi" ở server so khớp
   * và nhận ⇒ Lãi/Lỗ thừa đúng lãi kỳ vừa duyệt. Lãi + con dấu phải là MỘT ảnh chụp.
   */
  const [conDauDaTinh, setConDauDaTinh] = useState<Date | null>(loan.lastDueHandled);
  const [dangChay, setDangChay] = useState(false);

  /**
   * Ngày tất toán phải TỪ con dấu kỳ lãi đã duyệt trở đi — `tatToanThauChi` fencing đúng luật đó. Đúng
   * NGÀY con dấu thì đề xuất lãi 0 (đoạn cuối 0 ngày) nhưng KHÔNG khoá ô Lãi: hộp không biết kỳ đó có
   * dòng lãi thật hay được duyệt kiểu "ngân hàng không thu" (khi đó ngân hàng có thể thu dồn lúc tất
   * toán) — server tra dòng lãi kỳ rồi mới quyết. Nói ra ở hộp (min + hint + nút mờ) thay vì để chủ
   * shop bấm rồi mới nhận câu lỗi: hộp vẫn hiện đủ gốc/lãi nên trông như một lượt ghi hợp lệ.
   *
   * Mọi phép so ở đây chạy trên KHOÁ NGÀY VN `yyyy-MM-dd` (cùng hệ với chuỗi của `<input type=date>` và
   * với chữ in ra): `startOfDay`/`format` của date-fns theo múi giờ TRÌNH DUYỆT — máy ở múi khác VN
   * cắt con dấu (00:00 VN) sang ngày hôm trước/hôm sau, chặn sai một ngày và in lệch ngày.
   */
  const khoaConDau = loan.lastDueHandled === null ? null : formatNgayVn(loan.lastDueHandled, "yyyy-MM-dd");
  const ngayToiThieu = khoaConDau ?? undefined;
  // Hai chuỗi `yyyy-MM-dd` so từ điển = so ngày.
  const ngaySomQua = khoaConDau !== null && Boolean(ngay) && ngay < khoaConDau;
  const cungNgayKy = khoaConDau !== null && ngay === khoaConDau;

  /** Tính lại Gốc/Lãi ở CLIENT (thuần, không gọi server) mỗi khi đổi ngày tất toán. */
  function tinhLai(ngayMoi: string) {
    if (!ngayMoi) return;
    const dx = deXuatTatToan(lichCuaRow(loan), loan.traGoc, loan.lastDueHandled, ngayVn(ngayMoi));
    setGoc(dx.goc);
    setLai(dx.lai);
    setDe({ tuNgay: dx.tuNgay, soNgay: dx.soNgay });
    setConDauDaTinh(loan.lastDueHandled);
  }

  useEffect(() => {
    if (!open) return;
    const homNayMoi = formatNgayVn(new Date(), "yyyy-MM-dd");
    setNgay(homNayMoi);
    tinhLai(homNayMoi);
    // Chủ ý chỉ nạp lại khi mở hộp thoại / đổi bản ghi — không chạy theo các state còn lại.
  }, [open, loan.id]);

  // Đầu vào của đề xuất đổi khi hộp đang mở (trang làm mới muộn sau lượt duyệt kỳ / trả bớt gốc) ⇒ tính
  // lại lãi + gốc cho ĐÚNG ngày đang chọn (không kéo ngày về hôm nay). Không tính lại thì ô Lãi kẹt số của
  // ảnh cũ (đoạn kỳ vừa duyệt, dư nợ trước lần trả bớt) mà server không có ảnh chụp nào để bắt.
  // Deps là dấu vân tay CHUỖI của mọi đầu vào chứ không phải các mảng: trang làm mới trả mảng MỚI cùng
  // giá trị ở mỗi lượt — so theo danh tính là đè số chủ shop đã sửa tay theo giấy báo ngân hàng.
  const vanTayDauVao = JSON.stringify([lichCuaRow(loan), loan.traGoc, loan.lastDueHandled]);
  useEffect(() => {
    if (!open) return;
    tinhLai(ngay);
    // Chỉ chạy theo dấu vân tay; `ngay` đọc giá trị hiện tại, đổi ngày đã có `onChange` tự tính lại.
  }, [vanTayDauVao]);

  async function xacNhan() {
    setDangChay(true);
    try {
      const res = await tatToanThauChi({
        loanId: loan.id,
        ngayTatToan: ngayVn(ngay),
        lai,
        // Ảnh chụp con dấu CỦA lượt tính `lai` (xem `conDauDaTinh`): tab này mở từ trước một lượt
        // duyệt kỳ lãi ở nơi khác thì `lai` đang tính trùng ngày — server từ chối thay vì ghi đè lên
        // Sổ chi phí.
        conDauDaThay: conDauDaTinh,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        `Đã tất toán ${loan.name}: lãi ${formatVnd(res.data.lai)} + gốc ${formatVnd(res.data.goc)}`
      );
      onOpenChange(false);
      router.refresh();
    } catch {
      toast.error("Lưu thất bại — kiểm tra kết nối");
    } finally {
      setDangChay(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Tất toán {loan.name}</DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Ngày tất toán
            <Input
              type="date"
              min={ngayToiThieu}
              max={homNay}
              value={ngay}
              onChange={(e) => {
                setNgay(e.target.value);
                tinhLai(e.target.value);
              }}
            />
          </label>
          {ngaySomQua && loan.lastDueHandled !== null && (
            <p className="text-xs text-error">
              Kỳ lãi ngày {formatNgayVn(loan.lastDueHandled, "dd/MM/yyyy")} đã duyệt — chọn từ ngày đó trở đi.
            </p>
          )}
          {cungNgayKy && loan.lastDueHandled !== null && (
            <p className="text-xs text-muted-foreground">
              Kỳ lãi ngày {formatNgayVn(loan.lastDueHandled, "dd/MM/yyyy")} đã duyệt — lãi đoạn cuối mặc định 0;
              chỉ nhập nếu ngân hàng thu thêm (kỳ đã ghi lãi thì sửa dòng lãi kỳ ở Sổ chi phí).
            </p>
          )}

          {/* Gốc CHỈ ĐỌC — chủ shop không tự ý giảm gốc phải trả, server tính lại y hệt khi ghi. */}
          <div className="flex flex-col gap-1">
            <p className="text-xs text-muted-foreground">Gốc (dư nợ còn lại)</p>
            <p className="text-right font-serif text-ink tabular-nums">{formatVnd(goc)}</p>
          </div>

          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            {/* Mốc tính lãi in ra để chủ shop soi được: hộp mở từ ảnh chụp cũ (kỳ lãi vừa duyệt ở
                tab khác) sẽ hiện mốc SAI, nhìn là biết phải tải lại trang. */}
            {de === null
              ? "Lãi"
              : `Lãi — từ ${formatNgayVn(de.tuNgay, "dd/MM/yyyy")}, ${de.soNgay} ngày`}
            <Input
              inputMode="numeric"
              aria-label="Lãi"
              {...thuocTinhLoiVuotTran(lai, idLoiLai)}
              value={formatAmountInput(lai)}
              onChange={(e) => setLai(parseAmountInput(e.target.value))}
              className="text-right"
            />
            <LoiVuotTranTien value={lai} id={idLoiLai} />
          </label>
        </div>

        <p className="text-sm text-ink">
          Ghi lãi {formatVnd(lai)} vào Sổ chi phí + trả gốc {formatVnd(goc)} — khoản sẽ đóng. Chỉ bấm
          khi đã chuyển tiền cho ngân hàng.
        </p>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Huỷ
          </Button>
          <Button type="button" disabled={dangChay || ngaySomQua || !ngay || lai > MAX_AMOUNT_INPUT} onClick={xacNhan}>
            {dangChay ? "Đang ghi…" : "Đã chuyển tiền — tất toán"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
