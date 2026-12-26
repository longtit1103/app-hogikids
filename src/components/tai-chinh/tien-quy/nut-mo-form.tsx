"use client";

/**
 * Nút mở một form "+ Ghi" từ trong khối của tab Tiền & quỹ (qua `moForm`, không tự import form/action).
 * Form không mở được cho người xem này (thiếu quyền, chưa có provider) ⇒ không vẽ gì — nút không bao giờ
 * mời một việc server chắc chắn từ chối.
 */
import { useGhiNhanh, type YeuCauMoForm } from "@/components/tai-chinh/ghi-nhanh-ngu-canh";
import { cn } from "@/lib/utils";

export function NutMoForm({
  yeuCau,
  nhan,
  nhanh = false,
  className,
}: {
  yeuCau: YeuCauMoForm;
  nhan: string;
  /** true = nút nhấn mạnh (nền đậm). */
  nhanh?: boolean;
  className?: string;
}) {
  const { moForm, duocMo } = useGhiNhanh();
  if (!duocMo(yeuCau.loai)) return null;
  return (
    <button
      type="button"
      onClick={() => moForm(yeuCau)}
      className={cn(
        "inline-flex min-h-11 items-center justify-center rounded-lg border px-3.5 text-[13px] font-medium whitespace-nowrap md:min-h-9",
        nhanh ? "border-tq-chu-dam bg-tq-chu-dam text-white" : "border-hairline bg-white text-tq-chu hover:text-tq-chu-dam",
        className,
      )}
    >
      {nhan}
    </button>
  );
}
