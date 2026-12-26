"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { LOP_CHAN_FORM, LOP_HOP_THOAI_FORM, LOP_NUT_FORM } from "@/components/tai-chinh/ghi-nhanh/lop-hop-thoai-form";
import { TieuDeHopThoaiForm } from "@/components/tai-chinh/ghi-nhanh/tieu-de-hop-thoai-form";
import { luuSoDuChotThang } from "@/lib/actions/so-du-chot-thang";
import { formatVnd } from "@/lib/format";
import { formatAmountInput, loiVuotTranAmount, parseAmountInput, parseSignedAmountInput } from "@/lib/format-amount-input";
import { cauChenhLech, tinhChenhLechChot, type BanChot, type KhoanCauTruc } from "@/lib/so-quy/chenh-lech-chot";
import { cn } from "@/lib/utils";
import { CAU_VI_ADS_TRA_TRUOC, NGU_CANH_CHOT_CU, type NguCanhChot } from "@/lib/so-quy/ngu-canh-chot-no-phai-tra";

/**
 * Modal "Chốt số dư cuối tháng" — 3 ô: số dư thật trên tài khoản thanh toán (CHO ÂM — tài khoản có thể âm
 * thật), tiền mặt, ghi chú.
 * Tháng là ẩn (tháng đang xem), không có ô để tô.
 *
 * Xử lý lỗi từ action: `field` thuộc đúng 3 ô trên form ⇒ tô ô; MỌI trường hợp khác (không field,
 * hoặc field là ô không render như `thang`) ⇒ `toast.error`. Không được để câu báo rơi vào khoá không
 * ai đọc — bài học S7 23/09: chủ shop bấm Lưu, bị từ chối, mà màn hình im lặng tuyệt đối.
 *
 * Cả hai ô bằng 0 là giá trị HỢP LỆ (tài khoản rỗng) nên không chặn — nhưng đó cũng là dấu vết của
 * "quên gõ ô bank" ⇒ hỏi lại một nhịp (bấm Lưu lần hai mới gửi), cùng khuôn `hoiTruocD0` ở form
 * khoản tiền: hộp confirm gốc của trình duyệt bị trình duyệt chặn/nuốt và không dịch được.
 */

/** Ba khoá duy nhất có ô trên form — lỗi mang field ngoài tập này phải đi toast. */
const O_TREN_FORM = new Set(["soDuBank", "tienMat", "note"]);

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </label>
      {children}
      {error && <p className="text-xs text-error">{error}</p>}
    </div>
  );
}

/**
 * Hiện lại ô bank khi gõ: giữ dấu trừ đầu chuỗi kể cả khi chưa có chữ số nào ("-" đứng một mình),
 * nếu không dấu trừ bị nuốt ngay ký tự đầu và không bao giờ gõ được số âm. Số thì giao hẳn cho
 * `parseSignedAmountInput` (có test) — không tự cài lại phép kẹp/parse ở đây.
 */
function hienBank(raw: string): string {
  const dau = /^\s*[-−]/.test(raw) ? "-" : "";
  return dau + formatAmountInput(Math.abs(parseSignedAmountInput(raw)));
}

export function SoDuChotThangFormModal({
  open,
  onOpenChange,
  thangIso,
  thangNhan,
  chot,
  cauTruc,
  nguCanhChot = NGU_CANH_CHOT_CU,
  cuoiKySo,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  thangIso: string;
  /** "MM/yyyy" do server format (TZ VN). */
  thangNhan: string;
  /** Có = chế độ sửa (prefill). */
  chot: (BanChot & { note: string }) | null;
  /** Để dặn đúng số: dư nợ thấu chi (chỉ nhắc, không vào phép so), đang gửi bao nhiêu. */
  cauTruc: KhoanCauTruc;
  /** Đã bật nợ phải trả trong/trước tháng này ⇒ bỏ câu "trừ nợ thẻ"; có ví trả trước ⇒ thêm gợi ý chênh âm. */
  nguCanhChot?: NguCanhChot;
  /**
   * Cuối kỳ của sổ quỹ tháng này (`tinhSoQuyThang`). Có ⇒ form tính chênh lệch NGAY khi gõ (cùng
   * `tinhChenhLechChot` + `cauChenhLech` với thẻ chốt) và nhắc gõ đúng số dư ngân hàng; vắng ⇒ y như cũ.
   */
  cuoiKySo?: number;
}) {
  const router = useRouter();
  const [bankRaw, setBankRaw] = useState("");
  const [tienMat, setTienMat] = useState(0);
  const [note, setNote] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [hoiCaHaiKhong, setHoiCaHaiKhong] = useState(false);

  useEffect(() => {
    if (!open) return;
    setBankRaw(chot ? hienBank(String(chot.soDuBank)) : "");
    setTienMat(chot?.tienMat ?? 0);
    setNote(chot?.note ?? "");
    setFieldErrors({});
    setHoiCaHaiKhong(false);
  }, [open, chot]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const soDuBank = parseSignedAmountInput(bankRaw);
    if (soDuBank === 0 && tienMat === 0 && !hoiCaHaiKhong) {
      setHoiCaHaiKhong(true);
      return;
    }
    setFieldErrors({});
    setSaving(true);
    try {
      const res = await luuSoDuChotThang({ thang: thangIso, soDuBank, tienMat, note });
      if (!res.ok) {
        if (res.field && O_TREN_FORM.has(res.field)) setFieldErrors({ [res.field]: res.error });
        else toast.error(res.error);
        return;
      }
      toast.success(`Đã chốt số dư tháng ${thangNhan}`);
      onOpenChange(false);
      router.refresh();
    } catch {
      toast.error("Lưu thất bại — kiểm tra kết nối");
    } finally {
      setSaving(false);
    }
  }

  // Gõ quá trần 2 tỷ: báo đỏ tại ô + khoá nút Lưu (server vẫn chặn). Ngân hàng cho âm ⇒ soi trị tuyệt đối.
  const loiTranBank = loiVuotTranAmount(Math.abs(parseSignedAmountInput(bankRaw)));
  const loiTranMat = loiVuotTranAmount(tienMat);

  // Kết quả so tại chỗ: chỉ khi host cho biết cuối kỳ sổ. Ô ngân hàng còn trống và chưa gõ tiền mặt ⇒ "Chờ nhập số"
  // (không so 0 với sổ — sẽ báo lệch giả đúng bằng cuối kỳ).
  const soDuBankHienTai = parseSignedAmountInput(bankRaw);
  const daGoSo = bankRaw.trim() !== "" || tienMat > 0;
  const ketQuaTaiCho =
    cuoiKySo === undefined || !daGoSo || loiTranBank || loiTranMat
      ? null
      : (() => {
          const { soChot, chenhLech } = tinhChenhLechChot({ soDuBank: soDuBankHienTai, tienMat }, cuoiKySo);
          return { soChot, chenhLech, cau: cauChenhLech(chenhLech, cauTruc, nguCanhChot) };
        })();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className={LOP_HOP_THOAI_FORM}>
        <TieuDeHopThoaiForm>
          {chot ? "Sửa số dư đã chốt" : "Chốt số dư cuối tháng"} {thangNhan}
        </TieuDeHopThoaiForm>
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <p className="text-xs text-muted-foreground">
            Gõ đúng số trên app ngân hàng (tổng các tài khoản THANH TOÁN) và tiền mặt đếm được vào ngày
            cuối tháng. Thẻ so với &quot;Cuối kỳ&quot; của sổ quỹ — không sửa sổ, chỉ chỉ ra chỗ lệch.
          </p>
          {cauTruc.tienDangGui > 0 && (
            <p className="text-xs text-warning">
              KHÔNG cộng sổ tiết kiệm / tiền gửi bắt buộc ({formatVnd(cauTruc.tienDangGui)}) vào số dư —
              số đó đã trừ khỏi quỹ rồi; cộng vào là thẻ báo lệch giả đúng bằng số đó.
            </p>
          )}
          {cauTruc.duNoThauChi > 0 && (
            <p className="text-xs text-muted-foreground">
              Dư nợ thấu chi {formatVnd(cauTruc.duNoThauChi)} theo dõi riêng ở Khoản vay — tiền thấu chi đã
              giải ngân vào tài khoản, nên gõ đúng số dư thật trên tài khoản, không cộng/trừ dư nợ.
            </p>
          )}
          <Field id="chot-so-du-bank" label="Số dư ngân hàng" error={fieldErrors.soDuBank ?? loiTranBank ?? undefined}>
            <Input
              id="chot-so-du-bank"
              inputMode="numeric"
              placeholder="0"
              value={bankRaw}
              onChange={(e) => setBankRaw(hienBank(e.target.value))}
            />
            <p className="text-xs text-muted-foreground">
              số dư thật trên tài khoản thanh toán — tài khoản đang âm thì gõ số âm, ví dụ -20.000.000
            </p>
            {/* Trước khi bật nợ phải trả: ads trả bằng thẻ tín dụng đã trừ sổ ngay ngày chạy, tiền chỉ rời ngân
                hàng lúc trả sao kê. SAU khi bật thì nợ thẻ nằm ngoài quỹ — ô ngân hàng gõ đúng số thật, không trừ gì. */}
            {nguCanhChot.sauBatNoPhaiTra ? (
              <p className="text-xs text-muted-foreground" data-testid="so-du-chot-sau-bat-no-phai-tra">
                Đã theo dõi nợ phải trả: gõ đúng số dư ngân hàng, KHÔNG trừ dư nợ thẻ — nợ thẻ nằm ngoài quỹ.
              </p>
            ) : (
              <p className="text-xs text-warning" data-testid="so-du-chot-nhac-the-tin-dung">
                Đang nợ thẻ tín dụng (quảng cáo chưa thanh toán sao kê)? Lấy số dư ngân hàng TRỪ dư nợ thẻ rồi
                mới gõ — sổ đã trừ chi phí quảng cáo ngay ngày chạy.
              </p>
            )}
            {nguCanhChot.coHoSoViAds && (
              <p className="text-xs text-muted-foreground" data-testid="so-du-chot-goi-y-vi-ads">
                Sổ nhiều hơn ngân hàng? {CAU_VI_ADS_TRA_TRUOC}
              </p>
            )}
          </Field>
          <Field id="chot-tien-mat" label="Tiền mặt" error={fieldErrors.tienMat ?? loiTranMat ?? undefined}>
            <Input
              id="chot-tien-mat"
              inputMode="numeric"
              placeholder="0"
              value={formatAmountInput(tienMat)}
              onChange={(e) => setTienMat(parseAmountInput(e.target.value))}
            />
          </Field>
          <Field id="chot-ghi-chu" label="Ghi chú" error={fieldErrors.note}>
            <Input
              id="chot-ghi-chu"
              maxLength={200}
              placeholder="ví dụ: đã trừ 2 khoản chưa ghi"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>
          {cuoiKySo !== undefined && (
            <div
              className="flex flex-col gap-1.5 rounded-lg border border-hairline p-3 text-sm"
              role="status"
              aria-live="polite"
              data-testid="so-du-chot-ket-qua"
              data-tone={ketQuaTaiCho ? ketQuaTaiCho.cau.tone : "cho"}
            >
              {ketQuaTaiCho === null ? (
                <p className="rounded-md bg-muted px-2.5 py-2 text-center font-semibold text-muted-foreground">
                  Chờ nhập số
                </p>
              ) : (
                <>
                  <div className="flex justify-between gap-3">
                    <span className="text-muted-foreground">Tiền thật (ngân hàng + tiền mặt)</span>
                    <b className="tabular-nums">{formatVnd(ketQuaTaiCho.soChot)}</b>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-muted-foreground">Cuối tháng theo sổ</span>
                    <b className="tabular-nums">{formatVnd(cuoiKySo)}</b>
                  </div>
                  <p
                    className={cn(
                      "rounded-md px-2.5 py-2 text-center font-semibold",
                      ketQuaTaiCho.cau.tone === "khop" ? "bg-tq-tot-nen text-tq-tot-chu" : "bg-tq-xau-nen text-tq-xau-chu",
                    )}
                  >
                    {ketQuaTaiCho.cau.tone === "khop"
                      ? ketQuaTaiCho.cau.nhan
                      : `Chênh lệch ${ketQuaTaiCho.chenhLech > 0 ? "+" : ""}${formatVnd(ketQuaTaiCho.chenhLech)}`}
                  </p>
                  {ketQuaTaiCho.cau.tone !== "khop" && (
                    <p className="text-xs text-muted-foreground">
                      <b>{ketQuaTaiCho.cau.nhan}.</b> {ketQuaTaiCho.cau.giaiThich}
                    </p>
                  )}
                </>
              )}
            </div>
          )}
          {cuoiKySo !== undefined && (
            <p className="text-xs text-muted-foreground">
              Gõ đúng số dư ngân hàng, KHÔNG trừ dư nợ thẻ hay thấu chi.
            </p>
          )}
          {hoiCaHaiKhong && (
            <p className="text-xs text-warning" data-testid="so-du-chot-hoi-ca-hai-khong">
              Cả số dư ngân hàng lẫn tiền mặt đang là 0 — đúng là tài khoản rỗng? Bấm Lưu lần nữa để xác nhận.
            </p>
          )}
          <DialogFooter className={LOP_CHAN_FORM}>
            <Button type="button" variant="outline" className={LOP_NUT_FORM} onClick={() => onOpenChange(false)}>
              Hủy
            </Button>
            <Button type="submit" className={LOP_NUT_FORM} disabled={saving || Boolean(loiTranBank) || Boolean(loiTranMat)}>
              {saving ? "Đang lưu…" : hoiCaHaiKhong ? "Lưu (xác nhận 0)" : "Lưu"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
