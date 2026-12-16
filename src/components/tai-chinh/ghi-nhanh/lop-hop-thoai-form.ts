/**
 * Lớp CSS dùng chung cho hộp thoại của bốn form ghi tiền (chi phí, khoản tiền, trả tiền hàng, chốt số dư):
 * từ 768px là hộp 480px giữa màn; dưới 768px là tờ phủ KÍN màn hình (tiêu đề + nút đóng ở đầu, nút Lưu dính
 * đáy, vùng nội dung tự cuộn) và mọi ô nhập / ô chọn / ô ghi chú cao ≥44px. Ghi đè lên lớp mặc định của
 * `DialogContent` (cn/tailwind-merge giữ lớp sau). Cột lưới `minmax(0,1fr)`: ô ngày / nhóm chọn rộng không kéo hộp
 * vượt 480px (vượt là nút Lưu bị cắt mép phải).
 */
export const LOP_HOP_THOAI_FORM =
  "max-md:inset-0 max-md:top-0 max-md:left-0 max-md:h-dvh max-md:max-h-none max-md:w-full max-md:max-w-none max-md:translate-x-0 max-md:translate-y-0 max-md:rounded-none max-md:content-start max-md:overflow-y-auto max-md:pt-[calc(1rem+env(safe-area-inset-top))] max-md:pb-[calc(1rem+env(safe-area-inset-bottom))] md:max-h-[88vh] md:max-w-[480px] md:overflow-y-auto grid-cols-[minmax(0,1fr)] max-md:[&_[data-slot=input]]:min-h-11 max-md:[&_[data-slot=select-trigger]]:min-h-11 max-md:[&_textarea]:min-h-24";

/** Nút trong chân form: chạm ≥44px ở điện thoại. */
export const LOP_NUT_FORM = "max-md:min-h-11";

/** Chân form: dính đáy ở điện thoại để nút Lưu luôn bấm được dù nội dung dài. */
export const LOP_CHAN_FORM =
  "max-md:sticky max-md:bottom-0 max-md:-mb-4 max-md:border-t max-md:bg-popover";
